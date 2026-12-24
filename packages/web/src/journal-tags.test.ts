import { expect, it } from 'vitest';
import { JournalEngine } from './journal-engine';

it('resolves tags only for selected details and resets account inheritance on replacement', async () => {
  const engine = new JournalEngine();
  const name = 'tags.journal';
  const text = `account expenses  ; team: travel
2026-05-01 Lunch  ; trip: Paris
  expenses:food  2 USD  ; meal: lunch
  assets:cash
    ; receipt: paid
`;
  expect(engine.load([{ name, text }]).diagnostics).toEqual([]);
  await engine.query({
    query: '',
    month: '',
    dateFrom: '',
    dateTo: '',
    account: '',
    commodity: 'USD',
    status: 'all',
  });
  const row = engine.rows(0, 1)[0]!;
  expect(row).not.toHaveProperty('tags');
  expect(row.postings[0]).not.toHaveProperty('tags');
  const detail = engine.detail(row.id)!;
  expect(detail.detailTags).toMatchObject([
    { name: 'trip', value: 'Paris', source: { line: 2 } },
    { name: 'meal', postingIndex: 0, inherited: false, source: { line: 3 } },
    { name: 'team', postingIndex: 0, inherited: true, source: { line: 1 } },
    { name: 'receipt', postingIndex: 1, inherited: false, source: { line: 5 } },
  ]);
  expect(detail.tagsTruncated).toBe(false);
  expect(detail.excerpt).toContain('receipt: paid');
  expect(engine.rows(0, 1)[0]!.postings[0]).not.toHaveProperty('tags');
  engine.load([
    { name, text: '2026-05-01 Lunch\n  expenses:food  2 USD\n  assets:cash' },
  ]);
  expect(engine.detail(row.id)!.detailTags).toEqual([]);
});

it('bounds inherited and explicit tags together and distinguishes exact capacity from overflow', () => {
  const engine = new JournalEngine();
  for (const count of [24, 25]) {
    const tags = Array.from({ length: count }, (_, i) => 'label: ' + i).join(
      ', ',
    );
    const text = `account expenses  ; ${tags}
2026-05-01 Lunch  ; trip: Paris
  expenses:food  1 USD  ; meal: lunch
  expenses:snack  1 USD
  assets:cash
`;
    expect(engine.load([{ name: 'tags', text }]).diagnostics).toEqual([]);
    const detail = engine.detail(0)!;
    expect(detail.detailTags).toHaveLength(50);
    expect(detail.tagsTruncated).toBe(count === 25);
  }
});
