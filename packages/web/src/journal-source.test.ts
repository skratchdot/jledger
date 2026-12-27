import { expect, it, vi } from 'vitest';
import { JournalEngine } from './journal-engine';
import { SourceExcerptIndex } from './source-excerpt';
import type { Request } from './journal.worker';

it('reads bounded pages of invalid files by index and replaces cached sources', async () => {
  const engine = new JournalEngine();
  const lines = Array.from({ length: 302 }, (_, i) => 'bad ' + (i + 1));
  const summary = engine.load([
    { name: 'same', text: 'one' },
    { name: 'same', text: lines.join('\r\n') + '\r\n' },
  ]);
  expect(summary.diagnosticCount).toBeGreaterThan(0);
  expect(await engine.sourcePage(1, 300)).toEqual({
    fileIndex: 1,
    start: 251,
    lines: lines.slice(250, 300),
    truncated: false,
    total: 302,
  });
  expect(await engine.sourcePage(1, 999)).toMatchObject({
    start: 301,
    lines: lines.slice(300),
  });
  expect(await engine.sourcePage(0, 1)).toMatchObject({ lines: ['one'] });
  await expect(engine.sourcePage(2, 1)).rejects.toThrow();
  await expect(engine.sourcePage(0, 0)).rejects.toThrow();
  const pending = engine.sourcePage(0, 1);
  engine.load([{ name: 'same', text: '' }]);
  expect(await pending).toBeNull();
  expect(await engine.sourcePage(0, 1)).toMatchObject({
    lines: [''],
    total: 1,
  });
});

it('limits each line without splitting surrogate pairs or losing blank lines', async () => {
  const engine = new JournalEngine();
  const first = ';'.repeat(998);
  engine.load([
    {
      name: 'wide',
      text: first + '🚲'.repeat(10000) + '\r\n\r\n' + first + '🚲',
    },
  ]);
  expect(await engine.sourcePage(0, 1)).toMatchObject({
    truncated: true,
    lines: [first + '…', '', first + '🚲'],
    total: 3,
  });
});

it('resumes interrupted indexing and shares checkpoints with transaction excerpts', async () => {
  const index = new SourceExcerptIndex('a\n'.repeat(262144) + 'last');
  expect(await index.page(0, 1, () => true)).toBeNull();
  const tail = await index.page(0, 262145, () => false);
  expect(tail?.lines.at(-1)).toBe('last');
  expect(tail?.total).toBe(262145);
  expect(index.excerpt(262144, 262145)).toBe('a\nlast');
  const terminal = new SourceExcerptIndex('x\n'.repeat(256));
  terminal.excerpt(1, 256);
  expect((await terminal.page(0, 256, () => false))?.total).toBe(256);
});

it('ignores stale or cancelled source messages and isolates source errors', async () => {
  const port: {
    onmessage?: (event: { data: Request }) => Promise<void>;
    postMessage: ReturnType<typeof vi.fn>;
  } = { postMessage: vi.fn() };
  vi.stubGlobal('self', port);
  try {
    await import('./journal.worker');
    const send = (data: Request) => port.onmessage!({ data });
    await send({ type: 'load', id: 1, sources: [{ name: 'a', text: 'bad' }] });
    port.postMessage.mockClear();
    const request = {
      type: 'source',
      id: 2,
      loadId: 1,
      fileIndex: 0,
      line: 1,
    } as const;
    await send({ ...request, loadId: 0 });
    const cancelled = send(request);
    await send({ type: 'cancel-source', id: 2, loadId: 1 });
    await cancelled;
    expect(port.postMessage).not.toHaveBeenCalled();
    await Promise.all([
      send({ ...request, id: 3 }),
      send({ ...request, id: 4 }),
    ]);
    expect(port.postMessage).toHaveBeenCalledTimes(1);
    expect(port.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ id: 4, type: 'source', loadId: 1 }),
    );
    await send({ ...request, id: 5, fileIndex: 1 });
    expect(port.postMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 5, type: 'source-error', loadId: 1 }),
    );
  } finally {
    vi.unstubAllGlobals();
  }
});
