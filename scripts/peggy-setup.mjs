import { beforeAll, expect, vi } from 'vitest';

// Substitute only the scanner consumed by parseJournal in this test run.
vi.mock('../packages/core/src/syntax.js', async (original) => ({
  ...(await original()),
  scanJournalLines: vi.fn((await import('./peggy.mjs')).scanJournalLines),
}));

// Catch module resolution changes that would silently test the baseline twice.
beforeAll(async () => {
  const { parseJournal, scanJournalLines } =
    await import('../packages/core/src/index.js');
  const source = { name: 'probe.journal', text: '; scanner probe' };
  parseJournal([source]);
  expect(scanJournalLines).toHaveBeenCalledWith(source);
  scanJournalLines.mockClear();
});
