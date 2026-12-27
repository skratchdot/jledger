import { describe, expect, it } from 'vitest';
import {
  balances,
  createAccountTypeResolver,
  MAX_ACCOUNT_ALIASES,
  parseJournal,
} from './index.js';
const tx = (account = 'food', amount = '0.10 USD') =>
  `2024-01-01 Synthetic\n  ${account}  ${amount}\n  assets:cash\n\n`;
const parse = (text: string) => parseJournal([{ name: 'test.journal', text }]);
describe('account aliases', () => {
  it('matches exact segments case-sensitively and preserves original source provenance', () => {
    const journal = parse(
      'alias food = expenses:food\n' +
        tx() +
        tx('food:coffee') +
        tx('foodie') +
        tx('Food'),
    );
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions.map((t) => t.postings[0]!.account)).toEqual([
      'expenses:food',
      'expenses:food:coffee',
      'foodie',
      'Food',
    ]);
    expect(journal.transactions[0]!.postings[0]!.accountAlias).toEqual({
      originalAccount: 'food',
      sources: [{ file: 'test.journal', line: 1 }],
    });
    expect(journal.transactions[2]!.postings[0]).not.toHaveProperty(
      'accountAlias',
    );
  });
  it('applies each rule once in newest-first order without recursive expansion', () => {
    expect(
      parse('alias food = meals\nalias meals = expenses:food\n' + tx())
        .transactions[0]!.postings[0]!.account,
    ).toBe('meals');
    const journal = parse(
      'alias meals = expenses:food\nalias food = meals\n' + tx(),
    );
    expect(journal.transactions[0]!.postings[0]).toMatchObject({
      account: 'expenses:food',
      accountAlias: {
        sources: [
          { file: 'test.journal', line: 2 },
          { file: 'test.journal', line: 1 },
        ],
      },
    });
    expect(
      parse('alias food = food:child\n' + tx()).transactions[0]!.postings[0]!
        .account,
    ).toBe('food:child');
    expect(
      parse('alias food = meals\nalias meals = food\n' + tx()).transactions[0]!
        .postings[0]!.account,
    ).toBe('meals');
  });
  it('does not rewrite earlier postings and clears only the current file aliases', () => {
    const journal = parse(
      tx() + 'alias food = expenses:food\n' + tx() + 'end aliases\n' + tx(),
    );
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions.map((t) => t.postings[0]!.account)).toEqual([
      'food',
      'expenses:food',
      'food',
    ]);
  });
  it('inherits include aliases, restores parents and isolates independent roots', () => {
    const journal = parseJournal([
      {
        name: 'root',
        text: 'alias food = expenses:parent\ninclude child\n' + tx(),
      },
      {
        name: 'child',
        text:
          tx() +
          'alias food = expenses:child\n' +
          tx() +
          'end aliases\n' +
          tx(),
      },
      { name: 'other', text: tx() },
    ]);
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions.map((t) => t.postings[0]!.account)).toEqual([
      'expenses:parent',
      'expenses:child',
      'food',
      'expenses:parent',
      'food',
    ]);
  });
  it('resolves repeated declarations after aliases rewrite the names', () => {
    const journal = parse(
      'alias food = dépenses:repas\naccount food  ; type:X\n' + tx(),
    );
    expect(journal.accountDeclarations[0]!.account).toBe('dépenses:repas');
    expect(createAccountTypeResolver(journal)('dépenses:repas')).toMatchObject({
      type: 'X',
      origin: 'declared',
    });
    const repeated = parse(
      'account dépenses:repas  ; type:R\nalias food = dépenses:repas\naccount food  ; type:X\n' +
        tx(),
    );
    expect(createAccountTypeResolver(repeated)('dépenses:repas')).toMatchObject(
      { type: 'X', source: { line: 3 } },
    );
  });
  it('combines exact assertions across aliases and inferred postings', () => {
    const journal = parse(
      'alias food = expenses:food\n' +
        tx('food', '0.10 USD = 0.10 USD') +
        tx('expenses:food', '0.20 USD = 0.30 USD'),
    );
    expect(journal.diagnostics).toEqual([]);
    expect(
      balances(journal).find((b) => b.account === 'expenses:food')!.amounts,
    ).toEqual([{ commodity: 'USD', quantity: '0.30' }]);
    const inferred = parse('alias assets:cash = assets:bank\n' + tx());
    expect(inferred.transactions[0]!.postings[1]).toMatchObject({
      account: 'assets:bank',
      inferred: true,
      accountAlias: { originalAccount: 'assets:cash' },
    });
  });
  it('shares cached provenance and ignores aliases in block comments', () => {
    const journal = parse(
      'alias food = expenses:food\ncomment\nalias food = income:bad\nend comment\n' +
        tx() +
        tx(),
    );
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions[0]!.postings[0]!.accountAlias).toBe(
      journal.transactions[1]!.postings[0]!.accountAlias,
    );
  });
  it.each([';note', ' ; note', '  ; note'])(
    'retains a literal semicolon suffix %s',
    (suffix) => {
      const journal = parse(
        'alias food = expenses:meal' + suffix + '\n' + tx('food:coffee'),
      );
      expect(journal.diagnostics).toEqual([]);
      expect(journal.transactions[0]!.postings[0]!.account).toBe(
        'expenses:meal' + suffix + ':coffee',
      );
    },
  );
  it.each([
    ['/food/', 'foodie:Food:FOOD', 'mealie:meal:meal'],
    ['/:/', 'old:Name:Child', 'oldmealNamemealChild'],
    ['/^food/', 'Food:Food', 'meal:Food'],
    ['/food$/', 'Food:Food', 'Food:meal'],
    ['/^food$/', 'FOOD', 'meal'],
    ['/^food$/', 'FOOD:food', 'FOOD:food'],
    ['/oo/', 'ooo', 'mealo'],
    ['/oo$/', 'ooo', 'omeal'],
    ['/été/', '💳:ÉTÉ:été', '💳:meal:meal'],
    ['/i/', 'İ:i:I', 'İ:meal:meal'],
  ])('matches restricted pattern %s on %s', (pattern, name, expected) => {
    const journal = parse('alias ' + pattern + ' = meal\n' + tx(name));
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions[0]!.postings[0]!.account).toBe(expected);
  });
  it('allows separator fragments in rules while validating the rewritten path', () => {
    const journal = parse(
      'alias /^old:/ = expenses:\nalias /:old$/ = :new\n' +
        tx('OLD:old') +
        tx('older:OLD'),
    );
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions.map((t) => t.postings[0]!.account)).toEqual([
      'expenses:new',
      'older:new',
    ]);
    const invalid = parse('alias /food/ = expenses:\n' + tx('food:child'));
    expect(invalid.diagnostics[0]).toMatchObject({
      code: 'account-alias',
      line: 3,
    });
    expect(() => balances(invalid)).toThrow('reports are disabled');
  });
  it('combines pattern and literal rules once per rule for provenance and declarations', () => {
    const journal = parse(
      'alias meal = expenses:food\nalias /food/ = meal\naccount FOOD  ; type:X\n' +
        tx('Food:food'),
    );
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions[0]!.postings[0]).toMatchObject({
      account: 'expenses:food:meal',
      accountAlias: {
        originalAccount: 'Food:food',
        sources: [{ line: 2 }, { line: 1 }],
      },
    });
    expect(
      createAccountTypeResolver(journal)('expenses:food:meal'),
    ).toMatchObject({ origin: 'declared', type: 'X' });
  });
  it('does not rescan replacements or interpret replacement metacharacters', () => {
    const journal = parse('alias /food/ = $&food\n' + tx('foodfood'));
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions[0]!.postings[0]!.account).toBe('$&food$&food');
  });
  it('blocks a pattern expansion before constructing a large result', () => {
    const journal = parse(
      'alias /a/ = ' + 'b'.repeat(4096) + '\n' + tx('a'.repeat(4096)),
    );
    expect(journal.diagnostics[0]).toMatchObject({
      code: 'account-alias-limit',
      line: 3,
    });
    expect(() => balances(journal)).toThrow('reports are disabled');
  });
  it.each([
    'alias food =',
    'alias = expenses:food',
    'alias /food.*/ = expenses:food',
    'alias /food|dining/ = expenses:food',
    'alias /(a+)+$/ = expenses:food',
    'alias /[A-Z]/ = expenses:food',
    'alias /food/ = expenses:\\1',
    'alias /food/ = expenses:',
    'alias // = expenses:food',
    'alias /^$/ = expenses:food',
    'alias /İ/ = expenses:food',
    'alias food = ; note',
    'alias food = expenses::food',
    'alias "food" = expenses:food',
    'alias food = expenses/food',
    'alias food = expenses:food = other',
    'end aliases ; note',
    'apply alias food = expenses:food',
  ])(
    'fails closed for invalid or unsupported alias syntax: %s',
    (directive) => {
      const journal = parse(directive + '\n' + tx());
      expect(journal.diagnostics.length).toBeGreaterThan(0);
      expect(() => balances(journal)).toThrow('reports are disabled');
    },
  );
  it('bounds active rules and expanded account names without partial reports', () => {
    const directives = Array.from(
      { length: MAX_ACCOUNT_ALIASES + 1 },
      (_, i) => `alias name${i} = expenses:name${i}`,
    ).join('\n');
    const invalid = parse(directives + '\n' + tx());
    expect(invalid.diagnostics[0]!.code).toBe('account-alias-limit');
    expect(() => balances(invalid)).toThrow('reports are disabled');
    const expanded = parse(
      `alias food = ${'a'.repeat(4096)}\n` + tx('food:child'),
    );
    expect(expanded.diagnostics[0]!.code).toBe('account-alias-limit');
    expect(() => balances(expanded)).toThrow('reports are disabled');
  });
});
