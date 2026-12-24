import { describe, expect, it } from 'vitest';
import { balances, parseJournal } from './index.js';

const parse = (text: string) => parseJournal([{ name: 'test.journal', text }]);

describe('direct balance assignments', () => {
  it('retains the target and computes exact differences beyond floating-point precision', () => {
    const journal = parse(`2024-01-01 Opening
  assets:cash  9007199254740993.000000000000000001 USD
  equity

2024-01-02 Count
  assets:cash  = 9007199254740993 USD
  expenses
`);
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions[1]!.postings).toMatchObject([
      {
        inferred: true,
        amount: { quantity: '-0.000000000000000001', commodity: 'USD' },
        balanceAssertion: { quantity: '9007199254740993', commodity: 'USD' },
        source: { file: 'test.journal', line: 6 },
      },
      {
        inferred: true,
        amount: { quantity: '0.000000000000000001', commodity: 'USD' },
      },
    ]);
  });

  it('uses effective posting order across includes, preserving expanded source order', () => {
    const journal = parseJournal([
      {
        name: 'main',
        text: `2024-01-04 Count
  A  = 2 USD
  B
include child
`,
      },
      {
        name: 'child',
        text: `2024-01-05 Earlier
  A  1.25 USD  ; [2024-01-01]
  B

2024-01-04 Later
  A  = 4 USD
  B

2024-01-06 Settle
  B  = 0 USD
  C
`,
      },
    ]);
    expect(journal.diagnostics).toEqual([]);
    expect(
      journal.transactions.map((tx) => [
        tx.description,
        tx.postings[0]!.amount.quantity,
      ]),
    ).toEqual([
      ['Count', '0.75'],
      ['Earlier', '1.25'],
      ['Later', '2.00'],
      ['Settle', '4.00'],
    ]);
  });

  it('uses direct account balances in the assigned commodity and preserves default provenance', () => {
    const journal = parse(`D 1.00 USD
alias wallet = assets:cash
2024-01-01 Opening
  wallet  10 EUR
  wallet:child  5 USD
  equity  -10 EUR
  equity  -5 USD

2024-01-02 Count
  expenses  -3 USD
  wallet  = 3
`);
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions[1]!.postings[1]).toMatchObject({
      account: 'assets:cash',
      amount: {
        quantity: '3',
        commodity: 'USD',
        commoditySource: { file: 'test.journal', line: 1 },
      },
    });
  });

  it('replays splits and consecutive assignments, including no-change targets', () => {
    const journal = parse(`2024-01-01 Count
  A  1 USD
  A  = 4 USD
  A  = 2 USD
  B

2024-01-01 No change
  A  = 2 USD
  B
`);
    expect(journal.diagnostics).toEqual([]);
    expect(
      journal.transactions[0]!.postings.map((p) => p.amount.quantity),
    ).toEqual(['1', '3', '-2', '-2']);
    expect(journal.transactions[1]!.postings.map((p) => p.amount)).toEqual([
      { quantity: '0', commodity: '' },
      { quantity: '0', commodity: '' },
    ]);
  });

  it.each([
    'A  = 2 USD\n  B  1 USD',
    'A  = 2 USD\n  B\n  C',
    'A  = 2 USD\n  B  1 EUR\n  C',
    'A  = 2 USD  ; [2024-01-05]\n  B',
    'A  = 2 USD\n  B\n    ; [2024-01-05]',
    'A  = 2 USD\n  B  -1 EUR @ 2 USD',
    'A\n  A  = 2 USD',
  ])('disables reports for invalid or unsafe assignments: %s', (body) => {
    const journal = parse(`2024-01-01 Initial
  A  1 USD
  B
2024-01-02 Invalid
  ${body}
2024-01-03 Dependent
  A  = 8 USD
  B
`);
    expect(journal.diagnostics[0]).toMatchObject({
      code: 'balance-assignment',
      file: 'test.journal',
    });
    expect(journal.transactions.map((tx) => tx.description)).toEqual([
      'Initial',
    ]);
    expect(() => balances(journal)).toThrow('reports are disabled');
  });
});

describe('inclusive and total balance assignments', () => {
  it.each([
    ['==', '9.50'],
    ['=*', '5.25'],
    ['==*', '5.25'],
  ])(
    'uses chronological balances and exact account boundaries for %s',
    (operator, expected) => {
      const journal = parse(`2024-01-03 Target
  A  ${operator} 11 USD
  Equity

2024-01-04 Earlier postings
  A  1.50 USD  ; [2024-01-01]
  A:Bank  2 USD  ; [2024-01-02]
  A:Bank:Cash  2.25 USD  ; [2024-01-02]
  AB:Bank  15 USD  ; [2024-01-01]
  A:Later  1 USD
  Equity
`);
      expect(journal.diagnostics).toEqual([]);
      expect(journal.transactions[0]!.postings[0]).toMatchObject({
        amount: { quantity: expected, commodity: 'USD' },
        balanceAssertion: { quantity: '11', commodity: 'USD' },
        inferred: true,
      });
    },
  );

  it('updates direct and overlapping inclusive scopes exactly once for every assigned delta', () => {
    const journal = parse(`2024-01-01 Adjust
  A:B:C  2 USD
  A:B  =* 6 USD
  A  ==* 10 USD
  A  == 3 USD
  offset
`);
    expect(journal.diagnostics).toEqual([]);
    expect(
      journal.transactions[0]!.postings.map((p) => p.amount.quantity),
    ).toEqual(['2', '4', '4', '-1', '-9']);
  });

  it('ignores other commodities for partial assignments and excludes children for direct total assignments', () => {
    const journal = parse(`2024-01-01 Opening
  A:C  3 EUR
  offset

2024-01-02 Adjust
  A  =* 5 USD
  A  == 8 USD
  offset
`);
    expect(journal.diagnostics).toEqual([]);
    expect(
      journal.transactions[1]!.postings.map((p) => p.amount.quantity),
    ).toEqual(['5', '3', '-8']);
  });

  it('accepts canceled balances across children and represents no change with unitless zero', () => {
    const journal = parse(`2024-01-01 Opening
  A:C  3 EUR
  A:D  -3 EUR
  A:E  2 USD
  offset  -2 USD

2024-01-02 Adjust
  A  ==* 2 USD
  offset
`);
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions[1]!.postings[0]!.amount).toEqual({
      quantity: '0',
      commodity: '',
    });
  });

  it.each([
    ['A', '=='],
    ['A', '==*'],
    ['A:C', '==*'],
  ])('rejects an outstanding commodity in %s for %s', (account, operator) => {
    const journal = parse(`2024-01-01 Opening
  ${account}  0.000000000000000001 EUR
  offset

2024-01-02 Target
  A  ${operator} 2 USD
  offset
`);
    expect(journal.diagnostics[0]).toMatchObject({
      code: 'balance-assignment',
      line: 6,
    });
    expect(() => balances(journal)).toThrow('reports are disabled');
  });

  it.each(['=*', '==*'])(
    'refuses an earlier unresolved descendant amount for %s',
    (operator) => {
      const journal = parse(`2024-01-01 Adjust
  A:B:C
  A  ${operator} 2 USD
`);
      expect(journal.diagnostics[0]).toMatchObject({
        code: 'balance-assignment',
        line: 3,
      });
      expect(() => balances(journal)).toThrow('reports are disabled');
    },
  );
});
