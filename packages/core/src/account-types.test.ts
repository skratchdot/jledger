import { describe, expect, it } from 'vitest';
import {
  accountHierarchy,
  balances,
  createAccountTypeResolver,
  matchesAccountType,
  parseJournal,
  type AccountType,
} from './index.js';
const parse = (declarations: string) =>
  parseJournal([
    {
      name: 'types.journal',
      text: `${declarations}\n\n2026-01-01 Synthetic\n  expenses:food  0.10 USD\n  assets:cash`,
    },
  ]);

describe('journal account types', () => {
  it.each(['  ; :type:X', '\n  ; team:home, ::type:expense, type:R'])(
    'classifies a colon-prefixed tag consistently with inherited metadata %s',
    (suffix) => {
      const journal = parse('account food' + suffix);
      const tag = journal.accountDeclarations[0]!.tags!.find(
        (t) => t.name === 'type',
      )!;
      expect(createAccountTypeResolver(journal)('food:lunch')).toMatchObject({
        type: 'X',
        origin: 'declared',
        source: tag.source,
      });
    },
  );
  it('rejects an invalid first colon-prefixed type and ignores nested values', () => {
    const invalid = parse('account food  ; :type:bad, type:X');
    expect(invalid.diagnostics[0]?.code).toBe('account-type');
    expect(() => balances(invalid)).toThrow('reports are disabled');
    const nested = parse('account food  ; note::type:X');
    expect(createAccountTypeResolver(nested)('food').type).toBeNull();
  });
  it('retains declaration and continuation-tag locations and applies later declarations globally', () => {
    const journal = parseJournal([
      {
        name: 'types.journal',
        text: '2026-01-01 Synthetic\n  dépenses:repas  0.10 USD\n  assets:cash\n\naccount dépenses\n  ; ordinary note\n  ; type: Expense',
      },
    ]);
    expect(journal.diagnostics).toEqual([]);
    expect(journal.accountDeclarations).toEqual([
      {
        account: 'dépenses',
        source: { file: 'types.journal', line: 5 },
        type: 'X',
        typeSource: { file: 'types.journal', line: 7 },
        tags: [
          {
            name: 'type',
            value: 'Expense',
            source: { file: 'types.journal', line: 7 },
          },
        ],
      },
    ]);
    expect(createAccountTypeResolver(journal)('dépenses:repas')).toEqual({
      type: 'X',
      origin: 'declared',
      account: 'dépenses',
      source: { file: 'types.journal', line: 7 },
    });
  });
  it('uses exact account segments and child overrides before English defaults', () => {
    const journal = parse(
      'account expenses  ; type:A\naccount expenses:food  ; type:X\naccount dépenses  ; type:R',
    );
    const classify = createAccountTypeResolver(journal);
    expect(classify('expenses:clearing').type).toBe('A');
    expect(classify('expenses:food').type).toBe('X');
    expect(classify('expenses:food:coffee').account).toBe('expenses:food');
    expect(classify('dépenses').type).toBe('R');
    expect(classify('dépenses2').type).toBeNull();
    expect(classify('Expenses:clearing').origin).toBe('inferred');
    expect(
      balances(journal).find((b) => b.account === 'expenses:food')?.amounts,
    ).toEqual([{ commodity: 'USD', quantity: '0.10' }]);
  });
  it('retains first provenance for matching repeated declarations and ignores untyped redeclarations', () => {
    const classify = createAccountTypeResolver(
      parse(
        'account expenses  ; type:X\naccount expenses\naccount expenses  ; type:expense',
      ),
    );
    expect(classify('expenses:food').source).toEqual({
      file: 'types.journal',
      line: 1,
    });
  });
  it.each([
    ['account food  ; type:R, type:X', 'R', 1],
    ['account food  ; type:X, type:Q', 'X', 1],
    ['account food  ; type:X\n  ; type:R', 'X', 1],
    ['account food  ; Type:Q\n  ; type:expense', 'X', 2],
    ['account food  ; note: type:Q, type:X', 'X', 1],
    ['account food  ; type:X\naccount food  ; type:A', 'X', 1],
    ['account food  ; type:A\naccount food  ; type:X', 'X', 2],
    ['account food  ; type:G\naccount food  ; type:V', 'G', 1],
  ] as const)(
    'resolves repeated tags and declarations: %s',
    (text, type, line) => {
      const journal = parse(text);
      expect(journal.diagnostics).toEqual([]);
      expect(createAccountTypeResolver(journal)('food:meal')).toMatchObject({
        type,
        origin: 'declared',
        source: { file: 'types.journal', line },
      });
    },
  );
  it.each(['Type:X', 'type :X', 'note: type:X'])(
    'ignores non-type metadata %s',
    (comment) => {
      const journal = parse('account food  ; ' + comment);
      expect(journal.diagnostics).toEqual([]);
      expect(createAccountTypeResolver(journal)('food:meal').type).toBeNull();
    },
  );
  it.each([' ', '\t', ''])(
    'keeps semicolons in names with insufficient spacing %j',
    (space) => {
      const journal = parse('account food' + space + '; type:X');
      expect(journal.diagnostics).toEqual([]);
      expect(journal.accountDeclarations[0]!.account).toBe(
        'food' + (space ? ' ' : '') + '; type:X',
      );
      expect(createAccountTypeResolver(journal)('food:meal').type).toBeNull();
    },
  );
  it('resolves repeated declarations across an include as one journal', () => {
    const journal = parseJournal([
      { name: 'parent', text: 'account food  ; type:X\ninclude child' },
      { name: 'child', text: 'account food  ; type:R' },
    ]);
    expect(createAccountTypeResolver(journal)('food')).toMatchObject({
      type: 'X',
      source: { file: 'parent', line: 1 },
    });
  });
  it.each([
    'account expenses  ; type:Q, type:X',
    'account expenses  ; type:income',
    'account expenses  ; type:Gain',
    'account expenses  ; type:expenses',
    'account expenses  ; type:X trailing prose',
    'account expenses\n  # type:X',
    'account expenses\n  # :type:X',
    'account expenses\n  # note ; type:X',
  ])('disables all reports for unsupported %s', (declarations) => {
    const journal = parse(declarations);
    expect(journal.diagnostics.some((d) => d.code === 'account-type')).toBe(
      true,
    );
    expect(() => createAccountTypeResolver(journal)).toThrow(
      'reports are disabled',
    );
    expect(() => balances(journal)).toThrow('reports are disabled');
    expect(() => accountHierarchy(journal)).toThrow('reports are disabled');
  });
  it('rejects ambiguous declared names rather than applying a type to the wrong account', () => {
    expect(parse('account expenses  extra  ; type:X').diagnostics).toEqual([
      expect.objectContaining({ code: 'account', line: 1 }),
    ]);
  });
  it('does not consume account-like type tags in block comments or after a blank/top-level comment', () => {
    const journal = parse(
      'comment\naccount expenses  ; type:Q\nend comment\naccount expenses\n\n  ; type:Q\naccount assets\n; ordinary comment\n  ; type:Q\naccount dépenses\n  # ordinary comment\n  ; type:Q',
    );
    expect(journal.diagnostics).toEqual([]);
    expect(journal.accountDeclarations.every((a) => !a.type)).toBe(true);
  });
  it('supports two whitespace characters, notes and comma-delimited tags without confusing similar keys', () => {
    const journal = parse(
      'account dépenses\t ; note: synthetic, prototype: Q, type:x, other: hello',
    );
    expect(journal.diagnostics).toEqual([]);
    expect(createAccountTypeResolver(journal)('dépenses:food').type).toBe('X');
  });
  it('resolves types across includes and independent roots with original source provenance', () => {
    const journal = parseJournal([
      {
        name: 'root.journal',
        text: 'include postings.journal\ninclude declarations.journal',
      },
      {
        name: 'postings.journal',
        text: '2026-01-01 Synthetic\n  dépenses:repas  0.10 USD\n  assets:cash',
      },
      { name: 'declarations.journal', text: 'account dépenses\n  ; type:X' },
      { name: 'independent.journal', text: 'account revenus  ; type:R' },
    ]);
    expect(journal.diagnostics).toEqual([]);
    const classify = createAccountTypeResolver(journal);
    expect(classify('dépenses:repas').source).toEqual({
      file: 'declarations.journal',
      line: 2,
    });
    expect(classify('revenus:paie').source).toEqual({
      file: 'independent.journal',
      line: 1,
    });
  });
  it('reports both conflict locations across independent roots even without transactions', () => {
    const journal = parseJournal([
      { name: 'a.journal', text: 'account food  ; type:X' },
      { name: 'b.journal', text: 'account food\n  ; type:A' },
    ]);
    expect(journal.diagnostics).toEqual([
      expect.objectContaining({
        code: 'account-type',
        file: 'b.journal',
        line: 2,
        message: expect.stringContaining('a.journal:1'),
      }),
    ]);
  });
  it('keeps inferred/unknown results separate from explicit classifications and each resolver isolated', () => {
    const classify = createAccountTypeResolver(
      parse('account expenses  ; type:A'),
    );
    expect(classify('unknown')).toEqual({
      type: null,
      origin: 'unknown',
      account: 'unknown',
    });
    expect(classify('expenses:food')).toBe(classify('expenses:food'));
    expect(createAccountTypeResolver(parse(''))('expenses:food')).toMatchObject(
      { type: 'X', origin: 'inferred' },
    );
  });
  it.each([
    ['C', 'A'],
    ['V', 'E'],
    ['G', 'R'],
  ] as const)(
    'matches %s as subtype of %s without reverse matching',
    (child, parent) => {
      expect(matchesAccountType(child, parent)).toBe(true);
      expect(matchesAccountType(parent, child)).toBe(false);
      expect(matchesAccountType(null, child)).toBe(false);
      expect(matchesAccountType(child, child)).toBe(true);
    },
  );
  it.each([
    ['account other  ; type:C\naccount other  ; type:V', 'A'],
    ['account other  ; type:V\naccount other  ; type:C', 'A'],
    ['account other  ; type:V, type:C', 'C'],
    ['account other  ; note: type:C', 'C'],
  ])(
    'suppresses inferred cash only for a recognized C declaration: %s',
    (text, expected) => {
      const classify = createAccountTypeResolver(parse(text));
      expect(classify('assets:cash').type).toBe(expected);
    },
  );
  it('rejects conflicting independent roots even when one type matches a repeated declaration', () => {
    const journal = parseJournal([
      { name: 'one', text: 'account food  ; type:X\naccount food  ; type:A' },
      { name: 'two', text: 'account food  ; type:X' },
    ]);
    expect(journal.diagnostics).toEqual([
      expect.objectContaining({
        file: 'two',
        line: 1,
        code: 'account-type',
        message: expect.stringContaining('one:2'),
      }),
    ]);
  });
  it('uses inferred parent types when an explicit subtype elsewhere suppresses that name default', () => {
    const classify = createAccountTypeResolver(
      parse(
        'account caisse  ; type:C\naccount conversion  ; type:V\naccount gains  ; type:G',
      ),
    );
    for (const [account, type] of [
      ['assets:cash', 'A'],
      ['equity:conversion', 'E'],
      ['income:gains', 'R'],
    ] as [string, AccountType][])
      expect(classify(account).type).toBe(type);
  });
});

it('retains ordered notes and their source without reinterpreting note content as tags', () => {
  const journal = parse(
    'account expenses  ; type:A\n  note Weekly  budget ; type:X\n  note Second\n  ; type:R, project:work',
  );
  expect(journal.diagnostics).toEqual([]);
  expect(journal.accountDeclarations[0]).toMatchObject({
    type: 'A',
    notes: [
      {
        text: 'Weekly  budget ; type:X',
        source: { file: 'types.journal', line: 2 },
      },
      { text: 'Second', source: { file: 'types.journal', line: 3 } },
    ],
  });
  expect(
    journal.accountDeclarations[0]?.tags?.some((tag) => tag.name === 'project'),
  ).toBeFalsy();
});

it.each([
  'note',
  'alias meals',
  'assert amount < 0',
  'check amount > 0',
  'payee Market',
  'default',
  'bucket cash',
  'type X',
])('blocks unsupported account metadata %s on the actual line', (sub) => {
  const journal = parse('account expenses\n  note Weekly shopping\n  ' + sub);
  expect(journal.diagnostics[0]).toMatchObject({
    line: 3,
    code: 'account-subdirective',
  });
  expect(() => balances(journal)).toThrow('reports are disabled');
});
