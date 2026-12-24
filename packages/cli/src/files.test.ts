import { realpathSync } from 'node:fs';
import {
  mkdtemp,
  mkdir,
  rm,
  writeFile,
  symlink,
  unlink,
  truncate,
} from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseJournal, balances } from '@jledger/core';
import {
  MAX_BYTES,
  readJournal,
  readSources,
  resolveFiles,
  selectFiles,
} from './files.js';
// macOS tmpdir() can start with /var, a symlink to /private/var.
const tempRoot = realpathSync(tmpdir());
let root = '';
afterEach(async () => {
  if (root) await rm(root, { recursive: true, force: true });
  root = '';
});

describe('journal file selection', () => {
  it('explicit files win over LEDGER_FILE and home fallback', () => {
    expect(selectFiles(['one', 'two'], 'env', '/home/test')).toEqual([
      'one',
      'two',
    ]);
    expect(selectFiles([], 'env', '/home/test')).toEqual(['env']);
    expect(selectFiles(undefined, undefined, '/home/test')).toEqual([
      '/home/test/.hledger.journal',
    ]);
    expect(selectFiles([], '  ', '/home/test')).toEqual([
      '/home/test/.hledger.journal',
    ]);
  });
  it('expands LEDGER_FILE glob to the first alphabetical file, but not explicit paths', async () => {
    root = await mkdtemp(join(tempRoot, 'jledger-files-'));
    await writeFile(join(root, 'b.journal'), 'second');
    await writeFile(join(root, 'a.journal'), 'first');
    expect(await resolveFiles([], `${root}/*.journal`)).toEqual([
      join(root, 'a.journal'),
    ]);
    await expect(
      resolveFiles([`${root}/*.journal`], 'ignored'),
    ).rejects.toThrow();
    await expect(resolveFiles([], `${root}/*.missing`)).rejects.toThrow(
      'matched no files',
    );
  });
  it('rejects duplicates, distinguishes basename collisions and rejects invalid UTF-8', async () => {
    root = await mkdtemp(join(tempRoot, 'jledger-files-'));
    await mkdir(join(root, 'nested'));
    const a = join(root, 'a.journal');
    const b = join(root, 'nested/a.journal');
    await writeFile(a, 'one');
    await writeFile(b, 'two');
    await expect(resolveFiles([a, a])).rejects.toThrow('more than once');
    expect((await readSources([a, b])).map((s) => s.name)).toEqual([
      'a.journal',
      'nested/a.journal',
    ]);
    await writeFile(a, Buffer.from([0xff]));
    await expect(readSources([a])).rejects.toThrow();
  });
  it('maps selected nested paths without discovering unselected include targets', async () => {
    root = await mkdtemp(join(tempRoot, 'jledger-includes-'));
    await mkdir(join(root, 'monthly exports'));
    const main = join(root, 'main.journal');
    const child = join(root, 'monthly exports/child journal.journal');
    await writeFile(main, 'include monthly exports/child journal.journal\n');
    await writeFile(
      child,
      '2026-01-01 Included\n  expenses:food  1.23 USD\n  assets:cash\n',
    );
    const selected = await resolveFiles([main, child], 'ignored');
    const sources = await readSources(selected);
    expect(sources.map((s) => s.name)).toEqual([
      'main.journal',
      'monthly exports/child journal.journal',
    ]);
    const journal = parseJournal(sources);
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions).toHaveLength(1);
    expect(journal.transactions[0]!.source.file).toBe(
      'monthly exports/child journal.journal',
    );
    const missing = parseJournal(await readSources(await resolveFiles([main])));
    expect(missing.diagnostics[0]!.code).toBe('include-missing');
    expect(() => balances(missing)).toThrow('reports are disabled');
  });

  it('rejects selected-path symlink substitution on reread and symlink aliases on selection', async () => {
    root = await mkdtemp(join(tempRoot, 'jledger-includes-'));
    const main = join(root, 'main.journal');
    const secret = join(root, 'unselected.journal');
    await writeFile(main, 'selected');
    await writeFile(secret, 'unselected');
    const selected = await resolveFiles([main]);
    await unlink(main);
    await symlink(secret, main);
    await expect(readSources(selected)).rejects.toThrow('path changed');
    await expect(resolveFiles([main, secret])).rejects.toThrow(
      'more than once',
    );
  });

  it('rejects directories and oversized files before decoding', async () => {
    root = await mkdtemp(join(tempRoot, 'jledger-includes-'));
    await expect(readSources([root])).rejects.toThrow();
    const oversized = join(root, 'oversized.journal');
    await writeFile(oversized, '');
    await truncate(oversized, MAX_BYTES + 1);
    await expect(readSources([oversized])).rejects.toThrow('256 MiB');
  });
  it.skipIf(process.platform === 'win32')(
    'rejects a named pipe without waiting for a writer',
    async () => {
      root = await mkdtemp(join(tempRoot, 'jledger-includes-'));
      const pipe = join(root, 'pipe.journal');
      execFileSync('mkfifo', [pipe]);
      await expect(readSources([pipe])).rejects.toThrow('regular file');
    },
  );
});

it('uses the local calendar year at parse time unless the journal declares a year', async () => {
  root = await mkdtemp(join(tempRoot, 'jledger-year-'));
  const file = join(root, 'dates.journal');
  await writeFile(
    file,
    '2/29 Leap\n  a  1 USD\n  b\nY2022\n1/1 Explicit\n  a  2 USD\n  b\n',
  );
  const files = await resolveFiles([file]);
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date(2024, 0, 1, 0, 1));
    const journal = await readJournal(files);
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions[0]).toMatchObject({
      date: '2024-02-29',
      fallbackYear: '2024',
    });
    expect(journal.transactions[1]).toMatchObject({
      date: '2022-01-01',
      inferredYear: { year: '2022' },
    });
    vi.setSystemTime(new Date(2025, 0, 1, 0, 1));
    expect((await readJournal(files)).diagnostics[0]).toMatchObject({
      code: 'date',
      line: 1,
    });
  } finally {
    vi.useRealTimers();
  }
});

it('checks exact canonical accounts on request across selected files', async () => {
  root = await mkdtemp(join(tempRoot, 'jledger-strict-'));
  const main = join(root, 'main.journal');
  const child = join(root, 'child.journal');
  await writeFile(
    main,
    'alias home = household\napply account home\ninclude child.journal\naccount cash\naccount food\n',
  );
  await writeFile(
    child,
    '2025-01-01 Meal\n  food:cafe  1 USD\n  cash\n2025-01-02 Meal\n  food:cafe  2 USD\n  cash\n',
  );
  expect((await readJournal([main, child])).diagnostics).toEqual([]);
  const strict = await readJournal([main, child], { strictAccounts: true });
  expect(strict.diagnostics).toEqual([
    expect.objectContaining({
      code: 'undeclared-account',
      line: 2,
      file: expect.stringContaining('child.journal'),
      message: expect.stringContaining('household:food:cafe'),
    }),
  ]);
  expect(() => balances(strict)).toThrow('reports are disabled');
});
