import { expect, it } from 'vitest';
import { parseJournal, splitDescription, balances } from './index.js';

it.each([
  ['Cafe', 'Cafe', 'Cafe'],
  ['Corner  Cafe  |   lunch | work', 'Corner  Cafe', 'lunch | work'],
  ['| coffee', '', 'coffee'],
  ['Coffee|', 'Coffee', ''],
  ['', '', ''],
])('splits %s at the first pipe', (description, payee, note) => {
  expect(splitDescription(description)).toEqual({ payee, note });
});

it('retains declaration order, exact spelling, duplicates and include locations', () => {
  const journal = parseJournal([
    {
      name: 'main',
      text: 'payee Café  Deux ; note\ninclude child\ntag meal ; category\n2024-01-01 ! (42) Unlisted | tea ; comment\n  X  1 USD\n  Y',
    },
    { name: 'child', text: 'tag meal\ntag a;b\npayee Café  Deux' },
  ]);
  expect(journal.diagnostics).toEqual([]);
  expect(journal.metadataDeclarations).toEqual([
    { kind: 'payee', name: 'Café  Deux', source: { file: 'main', line: 1 } },
    { kind: 'tag', name: 'meal', source: { file: 'child', line: 1 } },
    { kind: 'tag', name: 'a;b', source: { file: 'child', line: 2 } },
    { kind: 'payee', name: 'Café  Deux', source: { file: 'child', line: 3 } },
    { kind: 'tag', name: 'meal', source: { file: 'main', line: 3 } },
  ]);
  expect(journal.transactions[0]).toMatchObject({
    code: '42',
    status: '!',
    description: 'Unlisted | tea',
  });
});
it.each([
  'payee',
  'payee ; comment',
  'tag',
  'tag bad name',
  'tag project\n  assert value',
  'payee Cafe\n  alias Store',
])('rejects invalid declarations or unchecked rules %s', (line) => {
  const journal = parseJournal([
    { name: 'main', text: line + '\n2024-01-01 Sale\n  A  1 USD\n  B' },
  ]);
  expect(journal.diagnostics.length).toBeGreaterThan(0);
  expect(() => balances(journal)).toThrow('reports are disabled');
});
