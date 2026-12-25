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

it('keeps a parenthesized label in a real account and matches its declaration', () => {
  const account = 'expenses:reading:books/magazines:news stand (terminal)';
  const result = parseJournal(
    [
      {
        name: 'labels.journal',
        text: `account ${account}
account assets:cash
2025-01-01 Reading
  ${account}  3.25
  assets:cash`,
      },
    ],
    { strictAccounts: true },
  );
  expect(result.diagnostics).toEqual([]);
  const [purchase, cash] = result.transactions[0]!.postings;
  expect(purchase).toMatchObject({
    account,
    amount: { quantity: '3.25', commodity: '' },
  });
  expect(purchase).not.toHaveProperty('virtual');
  expect(cash?.amount.quantity).toBe('-3.25');
});

it('distinguishes literal labels from outer virtual wrappers and scope prefixes', () => {
  const result = parse(`apply account travel (work)
2025-01-01 Trip
  shop (north):books  1
  cash
  (memo (points))  2
  [budget (books)]  3
  [budget (other)]
end apply account`);
  expect(result.diagnostics).toEqual([]);
  expect(
    result.transactions[0]!.postings.map((p) => [p.account, p.virtual]),
  ).toEqual([
    ['travel (work):shop (north):books', undefined],
    ['travel (work):cash', undefined],
    ['travel (work):memo (points)', 'unbalanced'],
    ['travel (work):budget (books)', 'balanced'],
    ['travel (work):budget (other)', 'balanced'],
  ]);
});

it.each(['shop (north', 'shop north)', 'shop )(north', 'shop (north:books)'])(
  'rejects broken account labels in %s',
  (name) => {
    const journal = parse(`2025-01-01 Trip\n  ${name}  1\n  cash`);
    expect(journal.diagnostics[0]?.code).toBe('account');
    expect(() => balances(journal)).toThrow('reports are disabled');
  },
);
