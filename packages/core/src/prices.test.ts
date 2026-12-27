import { expect, it } from 'vitest';
import { balances, createPriceLookup, parseJournal } from './index.js';

const parse = (text: string) => parseJournal([{ name: 'quotes', text }]);

it('looks up the last direct quote as of a day without reordering the source or using future prices', () => {
  const journal = parse(`P 2024-04-01 EUR 1.234567890123456789 USD
P 2024-01-01 21:30 EUR 2 USD
P 2024-01-01 09:00:00 EUR 3 USD
P 2024-01-01 EUR 4 GBP
P 2024-01-01 GBP 1.2 CAD
2024-01-02 Lunch
  expenses:food  5 EUR
  assets:cash`);
  expect(journal.diagnostics).toEqual([]);
  const lookup = createPriceLookup(journal);
  expect(lookup('EUR', 'USD', '2023-12-31')).toBeUndefined();
  expect(lookup('EUR', 'USD', '2024-01-01')).toMatchObject({
    time: '09:00:00',
    amount: { quantity: '3' },
    source: { file: 'quotes', line: 3 },
  });
  expect(lookup('EUR', 'USD', '2024-03-31')).toBe(journal.prices[2]);
  expect(lookup('EUR', 'USD', '2024-04-01')?.amount.quantity).toBe(
    '1.234567890123456789',
  );
  expect(lookup('EUR', 'GBP', '2024-04-01')?.amount.quantity).toBe('4');
  expect(lookup('USD', 'EUR', '2024-04-01')).toBeUndefined();
  expect(lookup('EUR', 'CAD', '2024-04-01')).toBeUndefined();
  expect(() => lookup('EUR', 'CAD', '2024-02-30')).toThrow(RangeError);
  expect(
    balances(journal).flatMap((b) => b.amounts.map((a) => a.commodity)),
  ).toEqual(['EUR', 'EUR']);
});

it('replays scoped years and formats through includes and retains price provenance', () => {
  const journal = parseJournal([
    {
      name: 'main',
      text: 'Y2024\nD 1,00 USD\ninclude child\nY2025\ninclude child',
    },
    { name: 'child', text: 'P 1/2 "ABC 1" 1,25 ; first' },
  ]);
  expect(journal.diagnostics).toEqual([]);
  expect(journal.prices.map((p) => p.date)).toEqual([
    '2024-01-02',
    '2025-01-02',
  ]);
  expect(journal.prices[0]).toMatchObject({
    commodity: 'ABC 1',
    amount: { commodity: 'USD', quantity: '1.25' },
    source: { file: 'child', line: 1 },
  });
  expect(journal.transactions).toHaveLength(0);
});

it.each([
  'P',
  'P 1/2 EUR 1 USD',
  'P 2024-02-30 USD 1 EUR',
  'P 2024-01-01 24:00 EUR 1 USD',
  'P 2024-01-01 10:30:60 EUR 1 USD',
  'P 2024-01-01 11:00:00+0100 EUR 1 USD',
  'P 2024-01-01 USD 1 EUR @ 2 GBP',
  'P 2024-01-01 EUR 1.0 USD = 1 USD',
  'P 2024-01-01 ABC1 2 USD',
  'P 2024-01-01 "unclosed 2 USD',
])('disables prices and balances for %s', (line) => {
  const journal = parse('2024-01-01 T\n  A  1 USD\n  B\n' + line);
  expect(journal.diagnostics[0]).toMatchObject({
    code: 'market-price',
    line: 4,
  });
  expect(() => createPriceLookup(journal)).toThrow('reports are disabled');
  expect(() => balances(journal)).toThrow('reports are disabled');
});
