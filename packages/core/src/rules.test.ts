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
