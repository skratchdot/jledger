import { expect, it } from 'vitest';
import { balances, parseJournal } from './index.js';

const parse = (text: string) => parseJournal([{ name: 'test.journal', text }]);

it('keeps interleaved residuals, annotations and aliases in source order', () => {
  const result = parse(`alias Old = New
2024-01-01 * Trip
  [Old]
  Cash
  ! (Old)  1 POINT ; date:2024-01-02
  A  1 USD
  [B]  2 EUR @ 3 USD
  C  3 EUR
  [D]  4 GBP`);
  expect(result.diagnostics).toEqual([]);
  const rows = result.transactions[0]!.postings;
  expect(
    rows.map((p) => [
      p.account,
      p.amount.quantity,
      p.amount.commodity,
      p.virtual ?? 'real',
    ]),
  ).toEqual([
    ['New', '-4', 'GBP', 'balanced'],
    ['New', '-6', 'USD', 'balanced'],
    ['Cash', '-3', 'EUR', 'real'],
    ['Cash', '-1', 'USD', 'real'],
    ['New', '1', 'POINT', 'unbalanced'],
    ['A', '1', 'USD', 'real'],
    ['B', '2', 'EUR', 'balanced'],
    ['C', '3', 'EUR', 'real'],
    ['D', '4', 'GBP', 'balanced'],
  ]);
  expect(rows[4]).toMatchObject({
    date: '2024-01-02',
    status: '!',
    source: { line: 5 },
    accountAlias: { originalAccount: 'Old' },
  });
});
it('uses the shared account for later assignments and running assertions', () => {
  const result = parse(`2024-01-01 Memo
  (A)  1 USD
  [A]  2 USD
  [B]
  A  4 USD = 7 USD
  C
2024-01-02 Target
  A  = 9 USD
  C`);
  expect(result.diagnostics).toEqual([]);
  expect(result.transactions[1]!.postings[0]!.amount.quantity).toBe('2');
});
it('keeps missing memo amounts unitless under a default commodity', () => {
  const result = parse('D 1.00 USD\n2024-01-01 Memo\n  (A)');
  expect(result.diagnostics).toEqual([]);
  expect(result.transactions[0]!.postings[0]).toMatchObject({
    amount: { commodity: '', quantity: '0' },
    inferred: true,
  });
});
it.each([
  '(A]',
  '[A)',
  '()',
  '[]',
  '((A))',
  '[ A ]',
  '(A)  = 3 USD @ 2 EUR',
  '[A]\n  [B]  -1 USD\n  A  = 1 USD',
])('rejects ambiguous or unsupported virtual forms %s', (fragment) => {
  const journal = parse(
    '2024-01-01 Invalid\n  ' + fragment + '\n  C  1 USD\n  D',
  );
  expect(journal.diagnostics.length).toBeGreaterThan(0);
  expect(() => balances(journal)).toThrow('reports are disabled');
});
