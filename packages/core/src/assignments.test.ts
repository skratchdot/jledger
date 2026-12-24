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
