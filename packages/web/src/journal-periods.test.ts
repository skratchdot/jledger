import { expect, it } from 'vitest';
import { JournalEngine } from './journal-engine';
import { journalPeriods } from './journal-periods';

it('anchors each commodity to its latest effective date, ignoring price dates and header order', () => {
  const engine = new JournalEngine();
  const summary = engine.load([
    {
      name: 'archive',
      text: `P 2026-01-01 EUR 2 USD
2024-04-01 Exchange
  assets:bank  10 USD  ; date:2024-02-29
  equity  -10 USD  ; date:2024-02-20
2024-01-01 Opening
  assets:bank  1 EUR  ; date:2025-03-31
  equity
2024-01-02 Unitless
  assets:points  2
  equity
`,
    },
  ]);
  expect(summary.diagnostics).toEqual([]);
  expect(summary.latestPostingDates).toEqual(
    new Map([
      ['USD', '2024-02-29'],
      ['EUR', '2025-03-31'],
      ['', '2024-01-02'],
    ]),
  );
  expect(engine.load([]).latestPostingDates?.size).toBe(0);
  expect(
    engine.load([{ name: 'bad', text: 'include missing' }]).latestPostingDates,
  ).toBeUndefined();
});

it('uses inclusive UTC days across leap days and year boundaries', () => {
  expect(journalPeriods('2024-03-01')['Last 30 days']).toEqual({
    month: '',
    dateFrom: '2024-02-01',
    dateTo: '2024-03-01',
  });
  expect(journalPeriods('2025-01-01')['Last 30 days']?.dateFrom).toBe(
    '2024-12-03',
  );
  expect(journalPeriods('2024-02-12')['Latest month']).toEqual({
    month: '2024-02',
    dateFrom: '2024-02-01',
    dateTo: '2024-02-29',
  });
  expect(journalPeriods('0001-01-15')['Last 30 days']).toBeUndefined();
  expect(journalPeriods('9999-12-31')['Year to date']).toEqual({
    month: '',
    dateFrom: '9999-01-01',
    dateTo: '9999-12-31',
  });
});
