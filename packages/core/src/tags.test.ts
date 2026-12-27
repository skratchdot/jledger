import { expect, it } from 'vitest';
import { createPostingTagResolver, parseJournal } from './index.js';

it('keeps tags on their original lines through aliases, dates, includes and mixed inference', () => {
  const journal = parseJournal([
    {
      name: 'root',
      text: 'account assets  ; team:one, owner:Alex\ninclude trip\naccount assets:cash  ; team:two, owner:Alex\naccount asset  ; other:no',
    },
    {
      name: 'trip',
      text: `alias Wallet = assets:cash
2024-01-01 Coffee  ; project:home, project:work
  ; route: A:B
  ! Wallet  ; date:1/2, owner:Alex, owner:Alex
    ; receipt:
  X  1 USD
  Y  2 EUR
`,
    },
  ]);
  expect(journal.diagnostics).toEqual([]);
  const tx = journal.transactions[0]!;
  expect(tx.tags?.map((t) => [t.name, t.value, t.source.line])).toEqual([
    ['project', 'home', 2],
    ['project', 'work', 2],
    ['route', 'A:B', 3],
  ]);
  const resolve = createPostingTagResolver(journal);
  for (const p of tx.postings.slice(0, 2)) {
    expect(p.date).toBe('2024-01-02');
    expect(
      resolve(p).map((t) => [t.name, t.value, t.source.file, t.source.line]),
    ).toEqual([
      ['date', '1/2', 'trip', 4],
      ['owner', 'Alex', 'trip', 4],
      ['owner', 'Alex', 'trip', 4],
      ['receipt', '', 'trip', 5],
      ['team', 'two', 'root', 3],
      ['team', 'one', 'root', 1],
    ]);
    expect(p.tags).toHaveLength(4);
    for (const limit of [0, 1, 4, 5, 6, 7])
      expect(resolve(p, limit)).toEqual(resolve(p).slice(0, limit));
  }
  expect(resolve(tx.postings[2]!)).toEqual([]);
});

it('leaves free text alone and keeps colons and spaces in values', () => {
  const journal = parseJournal([
    {
      name: 'a',
      text: `2026-01-01 A ; text, empty:, foo: a  b: c, 旅行:東京, :marker:
  A  1 ; narrative without tags
  B
`,
    },
  ]);
  expect(journal.diagnostics).toEqual([]);
  const tx = journal.transactions[0]!;
  expect(tx.tags?.map((t) => [t.name, t.value])).toEqual([
    ['empty', ''],
    ['foo', 'a  b: c'],
    ['旅行', '東京'],
    ['marker', ''],
  ]);
  expect(tx.postings[0]!.tags).toBeUndefined();
});

it('never resolves tags on invalid financial input', () => {
  const journal = parseJournal([
    { name: 'a', text: 'account A  ; type:unknown' },
  ]);
  expect(() => createPostingTagResolver(journal)).toThrow(
    'reports are disabled',
  );
});
