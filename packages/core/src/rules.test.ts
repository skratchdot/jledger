import { expect, it } from 'vitest';
import {
  parseJournal,
  parseJournalSyntax,
  printJournalSyntax,
  balances,
  createPriceLookup,
  accountHierarchy,
} from './index.js';

const sale = '2026-03-01 Sale\n  expenses:food  10 USD\n  assets:cash\n';
it.each([
  ['= expenses', 'automatic-rule'],
  ['= /expenses/', 'automatic-rule'],
  ['~ monthly', 'periodic-rule'],
  ['~ every 2 weeks from 2026-01-01', 'periodic-rule'],
])('reports one diagnostic at the source of %s', (rule, code) => {
  const child = {
    name: 'child',
    text:
      sale +
      rule +
      '\n  ; a comment\n  expenses:fee  1 USD\n  assets:cash  -1 USD\n' +
      sale,
  };
  const syntax = parseJournalSyntax(child);
  expect(syntax.lines[3]?.kind).toBe(code);
  expect(printJournalSyntax(syntax)).toBe(child.text);
  const journal = parseJournal([
    { name: 'main', text: 'include child' },
    child,
  ]);
  expect(journal.diagnostics).toEqual([
    expect.objectContaining({ file: 'child', line: 4, code }),
  ]);
  expect(journal.transactions.map((t) => t.source.line)).toEqual([1, 8]);
  for (const report of [balances, accountHierarchy, createPriceLookup])
    expect(() => report(journal)).toThrow('reports are disabled');
});

it('reports independent rules and subsequent errors without evaluating rule bodies', () => {
  const journal = parseJournal([
    {
      name: 'main',
      text: '= expenses\n  A  1\n~ monthly\n  B  -1\n2026-02-30 Invalid\n',
    },
  ]);
  expect(journal.diagnostics.map((d) => [d.code, d.line])).toEqual([
    ['automatic-rule', 1],
    ['periodic-rule', 3],
    ['date', 5],
  ]);
});

it('leaves commented rules and punctuation in descriptions alone', () => {
  const journal = parseJournal([
    {
      name: 'main',
      text:
        'comment\n~ monthly\n= expenses\nend comment\n; = test\n' +
        sale.replace('Sale', 'Sale ~ half = five'),
    },
  ]);
  expect(journal.diagnostics).toEqual([]);
  expect(journal.transactions[0]?.description).toBe('Sale ~ half = five');
});

const monthly = '~ Monthly from 2024-11-01 to 2025-01-01';
it('retains comment selectors and dated monthly templates without applying them', () => {
  const journal = parseJournal([
    {
      name: 'main',
      text: `= expenses:food
    ; Recurring: Food
    ; Period: 1 * ?
= expr payee=~/Sale/
    ; Recurring: Sale
${monthly}
    expenses:food  15000.01 INR
    assets:cash
    expenses:tax  0.09 INR
${sale}`,
    },
  ]);
  expect(journal.diagnostics).toEqual([]);
  expect(journal.rules).toMatchObject([
    {
      kind: 'automatic-rule',
      source: { file: 'main', line: 1 },
      selector: { kind: 'account', pattern: 'expenses:food' },
      tags: [
        { name: 'Recurring', value: 'Food', source: { line: 2 } },
        { name: 'Period', value: '1 * ?', source: { line: 3 } },
      ],
    },
    {
      kind: 'automatic-rule',
      selector: { kind: 'payee', pattern: 'Sale' },
      tags: [{ name: 'Recurring', value: 'Sale' }],
    },
    {
      kind: 'periodic-rule',
      frequency: 'monthly',
      from: '2024-11-01',
      to: '2025-01-01',
      postings: [
        { account: 'expenses:food', inferred: false },
        {
          account: 'assets:cash',
          source: { line: 8 },
          inferred: true,
          amount: { quantity: '-15000.10', commodity: 'INR' },
        },
        { account: 'expenses:tax', inferred: false },
      ],
    },
  ]);
  expect(journal.transactions).toHaveLength(1);
  expect(journal.transactions[0]?.tags).toBeUndefined();
  expect(journal.transactions[0]?.postings[0]?.tags).toBeUndefined();
  expect(balances(journal)).toEqual(
    balances(parseJournal([{ name: 'main', text: sale }])),
  );
});

it('retains explicitly balanced templates at end of included file with inherited decimal marks', () => {
  const journal = parseJournal([
    { name: 'main', text: 'decimal-mark ,\ninclude child' },
    { name: 'child', text: monthly + '\n  A  0,20 EUR\n  B  -0,20 EUR' },
  ]);
  expect(journal.diagnostics).toEqual([]);
  expect(journal.rules).toMatchObject([
    {
      source: { file: 'child', line: 1 },
      postings: [
        { amount: { quantity: '0.20' } },
        { amount: { quantity: '-0.20' } },
      ],
    },
  ]);
  expect(journal.transactions).toEqual([]);
});

it.each([
  '= expr payee=~/.*/\n  ; Recurring: x',
  '= expenses\n  ; Recurring: x\n  expenses:fee  1 USD\n  assets',
  '= expenses\n  ; just a comment',
  '= /expenses/\n  ; Recurring: x',
  '~ monthly from 2024-02-30 to 2025-03-01\n  A  1 USD\n  B',
  '~ monthly from 2025-03-01 to 2025-03-01\n  A  1 USD\n  B',
  '~ monthly from 2025-03-01 to 2024-03-01\n  A  1 USD\n  B',
  monthly + '\n  A  1 USD\n  B  -0.999999999999999999 USD',
  monthly + '\n  A  1 USD\n  B  -1 EUR',
  monthly + '\n  A  1 USD\n  B\n  C',
  monthly + '\n  A  1 USD @ 2 EUR\n  B',
  monthly + '\n  A  1 USD = 2 USD\n  B',
  monthly + '\n  A  invalid\n  B',
  monthly + '\n  A::B  1 USD\n  B',
])('rejects unsafe or unsupported rule %s', (text) => {
  const journal = parseJournal([{ name: 'main', text }]);
  expect(journal.rules).toBeUndefined();
  expect(journal.diagnostics).toMatchObject([
    {
      line: 1,
      code: text.startsWith('=') ? 'automatic-rule' : 'periodic-rule',
    },
  ]);
  expect(() => balances(journal)).toThrow('reports are disabled');
});
