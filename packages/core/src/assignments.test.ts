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
    'A  = 2 USD  ; [2024-01-05]\n  B',
    'A  = 2 USD\n  B  = 1 USD\n    ; [2024-01-05]\n  C',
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

  it('offsets descendant currencies in partial inclusive assignments before a direct total reset', () => {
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
    ).toEqual(['-3', '5', '3', '3', '-8']);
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
  ])(
    'clears an outstanding commodity exactly in %s for %s',
    (account, operator) => {
      const journal = parse(`2024-01-01 Opening
  ${account}  0.000000000000000001 EUR
  offset

2024-01-02 Target
  A  ${operator} 2 USD
  offset
`);
      expect(journal.diagnostics).toEqual([]);
      expect(
        journal.transactions[1]!.postings.map((p) => p.amount.quantity),
      ).toEqual(['-0.000000000000000001', '2', '0.000000000000000001', '-2']);
    },
  );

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

describe('mixed assignment deltas', () => {
  it.each([
    ['=', ['10 USD']],
    ['==', ['-5 EUR', '-4 GBP', '10 USD']],
    ['=*', ['-3 EUR', '8 USD']],
    ['==*', ['-8 EUR', '-4 GBP', '8 USD']],
  ] as const)(
    'separates direct and descendant currency balances for %s',
    (op, expected) => {
      const journal = parse(`2024-01-01 Opening
  A  5 EUR
  A:C  3 EUR
  A  8 USD
  A:C  2 USD
  A  4 GBP
  bank  -4 GBP
  bank  -8 EUR
  bank  -10 USD
2024-01-02 Target
  A  ${op} 18 USD
  offset
`);
      expect(journal.diagnostics).toEqual([]);
      const rows = journal.transactions[1]!.postings;
      expect(
        rows
          .filter((p) => p.account === 'A')
          .map((p) => p.amount.quantity + ' ' + p.amount.commodity),
      ).toEqual(expected);
      expect(
        rows
          .filter((p) => p.account === 'offset')
          .map((p) => p.amount.commodity),
      ).toEqual(
        rows.filter((p) => p.account === 'A').map((p) => p.amount.commodity),
      );
    },
  );

  it('retains metadata on all parts and checks the target only after the last component', () => {
    const journal = parse(`alias Wallet = A
2024-01-01 Opening
  A  3 USD
  bank
2024-01-02 Target
  ! offset
  * Wallet  == 2 EUR
2024-01-03 Check
  offset  == 3 USD
  bank
`);
    expect(journal.diagnostics).toEqual([]);
    const rows = journal.transactions[1]!.postings;
    expect(rows).toMatchObject([
      {
        account: 'offset',
        status: '!',
        inferred: true,
        source: { line: 6 },
        amount: { commodity: 'EUR', quantity: '-2' },
      },
      {
        account: 'offset',
        status: '!',
        inferred: true,
        source: { line: 6 },
        amount: { commodity: 'USD', quantity: '3' },
      },
      {
        account: 'A',
        status: '*',
        inferred: true,
        source: { line: 7 },
        accountAlias: { originalAccount: 'Wallet' },
        assignmentPart: true,
        amount: { commodity: 'EUR', quantity: '2' },
      },
      {
        account: 'A',
        status: '*',
        inferred: true,
        source: { line: 7 },
        accountAlias: { originalAccount: 'Wallet' },
        assignmentPart: true,
        amount: { commodity: 'USD', quantity: '-3' },
        balanceAssertion: { commodity: 'EUR', quantity: '2' },
        balanceAssertionTotal: true,
      },
    ]);
    expect(rows[0]).not.toHaveProperty('assignmentPart');
    expect(rows[2]).not.toHaveProperty('balanceAssertion');
    expect(rows[2]).not.toHaveProperty('balanceAssertionTotal');
    expect(journal.transactions[2]!.postings[0]!.amount).toEqual({
      quantity: '2',
      commodity: 'EUR',
    });
  });

  it('expands the omitted counterpart in code point order and drops canceled residuals', () => {
    const journal = parse(`2024-01-01 Mixed
  A  = 2 USD
  B  1 EUR
  B  1
  B  0 GBP
  B  3 "💬"
  B  4 "Ａ"
  C
`);
    expect(journal.diagnostics).toEqual([]);
    expect(
      journal.transactions[0]!.postings.filter((p) => p.account === 'C').map(
        (p) => p.amount,
      ),
    ).toEqual([
      { quantity: '-1', commodity: '' },
      { quantity: '-1', commodity: 'EUR' },
      { quantity: '-2', commodity: 'USD' },
      { quantity: '-4', commodity: 'Ａ' },
      { quantity: '-3', commodity: '💬' },
    ]);
  });

  it('keeps the first named zero when all currencies cancel', () => {
    const journal = parse(`2024-01-01 Mixed
  A  = 2 USD
  B  -2 USD
  B  0 EUR
  B  0
  C
`);
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions[0]!.postings.at(-1)!.amount).toEqual({
      quantity: '0',
      commodity: 'EUR',
    });
  });

  it('refuses an oversized reset before creating an unbounded number of postings', () => {
    const opening = Array.from(
      { length: 4096 },
      (_, i) => '  A  1 C' + i + '\n  bank  -1 C' + i + '\n',
    ).join('');
    const journal = parse(
      '2024-01-01 Opening\n' +
        opening +
        '2024-01-02 Target\n  A  == 1 USD\n  B\n',
    );
    expect(journal.diagnostics[0]).toMatchObject({
      code: 'balance-assignment',
      line: 8195,
      message: expect.stringContaining('4096'),
    });
    expect(journal.transactions.map((tx) => tx.description)).toEqual([
      'Opening',
    ]);
    expect(() => balances(journal)).toThrow('reports are disabled');
  });
});

it('bounds cumulative assignment growth from repeated inclusive targets', () => {
  const opening = Array.from(
    { length: 1024 },
    (_, i) => '  A:child  1 C' + i + '\n  bank  -1 C' + i + '\n',
  ).join('');
  // Each =* offsets the same 1024 child currencies again and adds a counterpart.
  const repeat = '2024-01-02 Target\n  A  =* 1 USD\n  B\n'.repeat(50);
  const journal = parse('2024-01-01 Opening\n' + opening + repeat);
  expect(journal.diagnostics[0]).toMatchObject({
    code: 'balance-assignment',
    message: expect.stringContaining('100000'),
  });
  expect(journal.transactions.map((tx) => tx.description)).toEqual(['Opening']);
  expect(() => balances(journal)).toThrow('reports are disabled');
});

describe('priced counterparts in assignment transactions', () => {
  it.each(['3 EUR @ 1.25 USD', '3 EUR @@ 3.75 USD'])(
    'preserves original balances and infers only the fee for %s',
    (price) => {
      const journal = parse(`2026-01-01 Opening
  cash  100 USD
  equity
2026-01-02 Lunch
  cash  = 96 USD
  food  ${price} = 3 EUR
  fees
2026-01-03 Confirm
  food  = 4 EUR
  offset`);
      expect(journal.diagnostics).toEqual([]);
      expect(journal.transactions[1]!.postings.map((p) => p.amount)).toEqual([
        { commodity: 'USD', quantity: '-4' },
        { commodity: 'EUR', quantity: '3' },
        { commodity: 'USD', quantity: '0.25' },
      ]);
      expect(journal.transactions[2]!.postings[0]!.amount).toEqual({
        commodity: 'EUR',
        quantity: '1',
      });
    },
  );
  it('uses signed prices within each balancing group and leaves memos out', () => {
    const journal = parse(`2026-01-01 Trade
  cash  = 5 USD
  food  -2 EUR @@ 6 USD
  fees
  [A]  2 GBP @ 3 USD
  [B]
  (Other)  9 CAD @ 4 USD`);
    expect(journal.diagnostics).toEqual([]);
    expect(
      journal.transactions[0]!.postings.map((p) => p.amount.quantity),
    ).toEqual(['5', '-2', '1', '2', '-6', '9']);
  });
  it('multiplies exact prices before inferring an assigned transaction residual', () => {
    const journal = parse(`2026-01-01 Fine
  cash  = -0.01 USD
  fund  0.000000000000000001 ABC @ 9007199254740993.50 USD
  fees`);
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions[0]!.postings[2]!.amount.quantity).toBe(
      '0.00099280074525900650',
    );
  });
});

describe('dated assignment counterparts', () => {
  it('retains a continuation date on each inferred commodity', () => {
    const journal = parse(
      '2025-01-31 Count\n  cash  = -5 USD\n  card  = -2 EUR\n  food\n    ; [2025-02-02]\n',
    );
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions[0]?.postings.slice(2)).toMatchObject([
      {
        account: 'food',
        date: '2025-02-02',
        amount: { commodity: 'EUR', quantity: '2' },
      },
      {
        account: 'food',
        date: '2025-02-02',
        amount: { commodity: 'USD', quantity: '5' },
      },
    ]);
  });
  it.each(['food  = 10 USD', 'food  =* 10 USD'])(
    'rejects a shifted counterpart inside %s',
    (target) => {
      const journal = parse(
        '2025-01-31 Count\n  cash  = -5 USD\n  food  ; [2025-02-02]\n2025-02-01 Other\n  ' +
          target +
          '\n  equity\n',
      );
      expect(journal.diagnostics[0]).toMatchObject({
        line: 3,
        code: 'balance-assignment',
      });
      expect(() => balances(journal)).toThrow('reports are disabled');
    },
  );
  it('checks inclusive ancestors while allowing same-date counterparts', () => {
    const text =
      '2025-01-31 Count\n  cash  = -5 USD\n  food:cafe  ; [2025-02-02]\n2025-02-01 Other\n  food  =* 10 USD\n  equity\n';
    expect(parse(text).diagnostics[0]?.line).toBe(3);
    expect(parse(text.replace('2025-02-02', '2025-01-31')).diagnostics).toEqual(
      [],
    );
  });
});

describe('exchange inference after assignment resolution', () => {
  it('uses only the change in balance and preserves units for subsequent assignments', () => {
    const journal = parse(`2025-01-01 Open
  cash  9007199254740993.01 USD
  equity
2025-01-02 Trade
  shares  3 ABC
  cash  = 9007199254740991.00 USD
2025-01-03 Check
  shares  = 4 ABC
  offset`);
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions[1]?.postings[0]?.cost).toEqual({
      kind: 'total',
      inferred: true,
      amount: { commodity: 'USD', quantity: '2.01' },
    });
    expect(journal.transactions[2]?.postings[0]?.amount.quantity).toBe('1');
  });
  it('isolates bracketed exchanges from real postings and memos', () => {
    const journal = parse(
      '2025-01-01 Trade\n  shares  2 ABC\n  [points]  3 XYZ\n  (memo)  10 GBP\n  [offset]  -5 EUR\n  cash  = -6 USD',
    );
    expect(journal.diagnostics).toEqual([]);
    expect(
      journal.transactions[0]?.postings.map((p) => p.cost?.amount.quantity),
    ).toEqual(['6', '5', undefined, undefined, undefined]);
  });
  it('infers the omitted amounts before considering an exchange', () => {
    const journal = parse(
      '2025-01-01 Trade\n  shares  2 ABC\n  cash  = -6 USD\n  offset',
    );
    expect(journal.diagnostics).toEqual([]);
    expect(
      journal.transactions[0]?.postings.map((p) => p.amount.quantity),
    ).toEqual(['2', '-6', '-2', '6']);
    expect(journal.transactions[0]?.postings.some((p) => p.cost)).toBe(false);
  });
});

it('does not invent an exchange across commodities expanded from one reset', () => {
  const journal = parse(`2025-01-01 Opening
  wallet  2 EUR
  equity
2025-01-02 Reset
  wallet  == 4 USD
  fees  -1 USD`);
  expect(journal.diagnostics[0]?.code).toBe('balance-assignment');
  expect(() => balances(journal)).toThrow('reports are disabled');
});
