import { it, expect } from 'vitest';
import { parseJournal, balances } from './index.js';

const meal = '2025-01-01 Meal\n  food  5 USD\n  cash\n';
const parse = (text: string) => parseJournal([{ name: 'main', text }]);

it('restores account scope after includes and isolates independent roots', () => {
  const journal = parseJournal([
    { name: 'main', text: 'apply account home\ninclude child\n' + meal },
    {
      name: 'child',
      text:
        'apply account joint\n' +
        meal +
        'end apply account\nend apply account\n' +
        meal,
    },
    { name: 'other', text: meal },
  ]);
  expect(journal.diagnostics).toEqual([]);
  expect(journal.transactions.map((tx) => tx.postings[0]?.account)).toEqual([
    'home:joint:food',
    'food',
    'home:food',
    'food',
  ]);
});

it('prefixes before aliases, keeping virtual groups and scoped assertions intact', () => {
  const journal = parse(
    'alias home = household\napply account home\naccount food  ; type:X\n2025-01-01 Meal\n  food  5 USD = 5 USD\n  cash\n  (memo)  1 USD\n  [fund]  2 USD\n  [offset]\nend apply account\n',
  );
  expect(journal.diagnostics).toEqual([]);
  expect(journal.accountDeclarations[0]?.account).toBe('household:food');
  expect(journal.transactions[0]?.postings.map((p) => p.account)).toEqual([
    'household:food',
    'household:cash',
    'household:memo',
    'household:fund',
    'household:offset',
  ]);
});

it.each([
  'apply account',
  'apply account home::food',
  'apply account home  ; note',
  'apply account (home)',
  'end apply account',
  'apply account home\nend apply account extra',
  'apply account ' + 'x'.repeat(1024),
])('rejects unsafe scope %s', (directive) => {
  const journal = parse(meal + directive + '\n' + meal);
  expect(journal.diagnostics[0]?.code).toBe('account-scope');
  expect(() => balances(journal)).toThrow('reports are disabled');
});
