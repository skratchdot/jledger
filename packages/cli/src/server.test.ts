import { realpathSync } from 'node:fs';
import { mkdtemp, mkdir, rm, writeFile, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request, type Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseJournal } from '@jledger/core';
import { createJournalServer } from './server.js';
// macOS tmpdir() can start with /var, a symlink to /private/var.
const tempRoot = realpathSync(tmpdir());
let root: string, base: string, server: Server;
beforeEach(async () => {
  root = await mkdtemp(join(tempRoot, 'jledger-server-'));
  await mkdir(join(root, 'public'));
  await writeFile(join(root, 'public/index.html'), '<h1>Explorer</h1>');
  await writeFile(join(root, 'private.journal'), '2024-01-01\n  a  1\n  b\n');
  server = await createJournalServer(
    [join(root, 'private.journal')],
    join(root, 'public'),
  );
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
});
afterEach(async () => {
  server?.closeAllConnections();
  if (server)
    await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(root, { recursive: true, force: true });
});
describe('private read-only server', () => {
  it('serves the explorer and only selected journals, uncached', async () => {
    expect(await (await fetch(base)).text()).toContain('Explorer');
    const response = await fetch(`${base}/api/journals`);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    expect(await response.json()).toEqual([
      { name: 'private.journal', text: '2024-01-01\n  a  1\n  b\n' },
    ]);
    await writeFile(join(root, 'private.journal'), 'updated');
    expect(await (await fetch(`${base}/api/journals`)).json()).toEqual([
      { name: 'private.journal', text: 'updated' },
    ]);
  });
  it('leaves yearless source intact for the explorer to resolve at import time', async () => {
    const text = '1/2 New year\n  a  1 USD\n  b\n';
    await writeFile(join(root, 'private.journal'), text);
    const response = await fetch(`${base}/api/journals`);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const sources = await response.json();
    expect(sources).toEqual([{ name: 'private.journal', text }]);
    for (const defaultYear of ['2024', '2025']) {
      const journal = parseJournal(sources, { defaultYear });
      expect(journal.transactions[0]).toMatchObject({
        date: defaultYear + '-01-02',
        fallbackYear: defaultYear,
      });
    }
    expect((await fetch(`${base}/api/journals?defaultYear=2024`)).status).toBe(
      400,
    );
  });
  it('rejects writes, arbitrary path requests, cross-origin requests and rebinding hosts', async () => {
    expect(
      (await fetch(`${base}/api/journals`, { method: 'POST' })).status,
    ).toBe(405);
    expect((await fetch(`${base}/api/journals?file=/etc/passwd`)).status).toBe(
      400,
    );
    expect((await fetch(`${base}/private.journal`)).status).toBe(404);
    expect(
      (
        await fetch(`${base}/api/journals`, {
          headers: { Origin: 'https://evil.example' },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await fetch(`${base}/api/journals`, {
          headers: { 'Sec-Fetch-Site': 'cross-site' },
        })
      ).status,
    ).toBe(403);
    const status = await new Promise<number | undefined>((resolve, reject) => {
      const req = request(
        base + '/api/journals',
        { headers: { Host: 'evil.example' } },
        (res) => {
          res.resume();
          resolve(res.statusCode);
        },
      );
      req.on('error', reject);
      req.end();
    });
    expect(status).toBe(403);
  });
  it('does not follow static symlinks outside the asset directory', async () => {
    await symlink(join(root, 'private.journal'), join(root, 'public/leak.js'));
    expect((await fetch(`${base}/leak.js`)).status).toBe(404);
  });
  it('serves selected include bundles but never discovers new include targets on reload', async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    const main = join(root, 'main.journal');
    const child = join(root, 'child journal.journal');
    await writeFile(main, 'include child journal.journal\n');
    await writeFile(child, '2026-01-01 Included\n  a  1 USD\n  b\n');
    server = await createJournalServer([main, child], join(root, 'public'));
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    const address = server.address();
    const url = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}/api/journals`;
    const sources = await (await fetch(url)).json();
    expect(parseJournal(sources).diagnostics).toEqual([]);
    expect(parseJournal(sources).transactions).toHaveLength(1);
    await writeFile(
      join(root, 'unselected journal.journal'),
      'must never be served',
    );
    await writeFile(main, 'include unselected journal.journal\n');
    const response = await fetch(url);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const reloaded = await response.json();
    expect(reloaded.map((s: { name: string }) => s.name)).toEqual([
      'main.journal',
      'child journal.journal',
    ]);
    expect(JSON.stringify(reloaded)).not.toContain('must never be served');
    expect(parseJournal(reloaded).diagnostics[0]!.code).toBe('include-missing');
  });
});
