import { describe, expect, it } from 'vitest';
import { balances, parseJournal } from './index.js';

function parse(postings: string, prefix = '') {
  return parseJournal([
    {
      name: 'costs.journal',
      text:
        prefix +
        '2026-03-01 Trade\n  ' +
        postings.replaceAll('\n', '\n  ') +
        '\n',
    },
  ]);
}

describe('explicit transaction costs', () => {
  it('balances at exact cost but checks and reports original units', () => {
    const journal = parse(
      'Shares  0.000000000000000001 ABC @ 9007199254740993.50 USD = 0.000000000000000001 ABC\nCash  -0.00900719925474099350 USD',
    );
    expect(journal.diagnostics).toEqual([]);
    expect(balances(journal)).toEqual([
      {
        account: 'Cash',
        amounts: [{ commodity: 'USD', quantity: '-0.00900719925474099350' }],
      },
      {
        account: 'Shares',
        amounts: [{ commodity: 'ABC', quantity: '0.000000000000000001' }],
      },
    ]);
    expect(journal.transactions[0]?.postings[0]?.cost).toEqual({
      kind: 'unit',
      amount: { commodity: 'USD', quantity: '9007199254740993.50' },
    });
  });
  it.each([
    ['-2.5 EUR @ 1.14 USD', '2.850'],
    ['-2.5 EUR @@ 1.14 USD', '1.14'],
    ['-2.5 EUR @@ -1.14 USD', '-1.14'],
    ['-2.5 EUR @ -1.14 USD', '-2.850'],
    ['2 EUR@3 USD', '-6'],
    ['2 EUR@@3 USD', '-3'],
    ['0 EUR @@ 3 USD', '-3'],
    ['-0.00 EUR @@ 3 USD', '-3'],
    ['2 EUR @ 0 USD', '0'],
    ['2 USD @ 3 USD', '-6'],
    ['2 @ 3 USD', '-6'],
  ])('infers the counterpart of %s', (text, quantity) => {
    const journal = parse('Shares  ' + text + '\nCash');
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions[0]?.postings[1]).toMatchObject({
      amount: { commodity: 'USD', quantity },
      inferred: true,
    });
  });
  it('preserves quoted at signs, defaults and decimal formats independently', () => {
    const journal = parse(
      'Shares  2,0 "a @ b" @@ 3,25\nCash',
      'D 1,00 "US@@D"\n',
    );
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions[0]?.postings[0]).toMatchObject({
      amount: { commodity: 'a @ b', quantity: '2.0' },
      cost: {
        kind: 'total',
        amount: {
          commodity: 'US@@D',
          quantity: '3.25',
          commoditySource: { file: 'costs.journal', line: 1 },
        },
      },
    });
    expect(journal.transactions[0]?.postings[1]?.amount).toEqual({
      commodity: 'US@@D',
      quantity: '-3.25',
    });
  });
  it('allows multiple costs and fees in the same balancing commodity', () => {
    const journal = parse(
      'A  2 EUR @ 1.25 USD\nB  3 GBP @@ 4 USD\nFees  0.01 USD\nCash',
    );
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions[0]?.postings[3]?.amount).toEqual({
      commodity: 'USD',
      quantity: '-6.51',
    });
  });
  it.each([
    ['A  2 EUR @ 3 USD\nB  -2 EUR', 'unbalanced'],
    ['A  2 EUR @@ 3 USD\nB  -6 USD', 'unbalanced'],
    ['A  2 EUR @ 3 USD\nB  1 GBP\nC\nD', 'inference'],
    ['A  2 EUR @ 3 USD = 6 USD\nB', 'balance-assertion'],
    ['A  2 EUR @\nB', 'amount'],
    ['A  @@ 3 USD\nB', 'amount'],
    ['A  2 EUR @@@ 3 USD\nB', 'amount'],
    ['A  2 EUR @ 3 USD @@ 6 USD\nB', 'amount'],
    ['A  2 EUR {3 USD} @ 4 USD\nB', 'amount'],
    ['A  2 EUR @ 3 USD = 2 EUR @ 3 USD\nB', 'balance-assertion-syntax'],
  ])('refuses reports for %s', (postings, code) => {
    const journal = parse(postings);
    expect(journal.diagnostics[0]).toMatchObject({
      file: 'costs.journal',
      code,
    });
    expect(() => balances(journal)).toThrow('reports are disabled');
  });
});

it('balances a mixed counterpart in the price and remaining units', () => {
  const journal = parse('A  2 EUR @ 3 USD\nB  1 GBP\nC');
  expect(journal.diagnostics).toEqual([]);
  expect(
    journal.transactions[0]!.postings.slice(2).map((p) => p.amount),
  ).toEqual([
    { commodity: 'GBP', quantity: '-1' },
    { commodity: 'USD', quantity: '-6' },
  ]);
});

describe('implicit two-commodity exchanges', () => {
  it.each([
    ['A  3 EUR\nB  -4 USD', 'total', '4', 'USD'],
    ['B  -4 USD\nA  3 EUR', 'total', '3', 'EUR'],
    ['A  3 EUR\nB  -4 USD\nC  1 USD', 'total', '3', 'USD'],
    ['A  -3 EUR\nB  -4 USD\nC  8 EUR', 'unit', '0.8', 'USD'],
    ['A  1 EUR\nB  -1 USD\nC  1023 EUR', 'unit', '0.0009765625', 'USD'],
    ['A  1.2 EUR\nB  -6.25 USD\nC  1.3 EUR', 'unit', '2.5', 'USD'],
    ['A  1.2 EUR\nB  -50 USD\nC  1.3 EUR', 'unit', '20', 'USD'],
  ])('infers an exact exchange for %s', (input, kind, quantity, commodity) => {
    const journal = parse(input);
    expect(journal.diagnostics).toEqual([]);
    for (const posting of journal.transactions[0]!.postings) {
      if (posting.amount.commodity === commodity)
        expect(posting.cost).toBeUndefined();
      else
        expect(posting.cost).toEqual({
          kind,
          amount: { quantity, commodity },
          inferred: true,
        });
    }
  });
  it.each([
    'A  3 EUR\nB  -4 USD\nC  3 EUR',
    'A  1 EUR\nB  -1 USD\nC  65535 EUR',
    'A  1 EUR\nB  -1 USD\nC  1 USD',
    'A  1 EUR @ 3 GBP\nB  -1 USD',
  ])('requires explicit pricing for %s', (input) => {
    const journal = parse(input);
    expect(journal.diagnostics[0]?.code).toBe('unbalanced');
    expect(() => balances(journal)).toThrow('reports are disabled');
  });
  it('uses each group independently and preserves assertions in original units', () => {
    const journal = parse(
      'A  3 EUR = 3 EUR\n[X]  -2 GBP\nB  -4 USD = -4 USD\n[Y]  4 CAD\n(M)  1 GBP',
    );
    expect(journal.diagnostics).toEqual([]);
    expect(
      journal.transactions[0]!.postings.map((p) => p.cost?.amount.commodity),
    ).toEqual(['USD', 'CAD', undefined, undefined, undefined]);
  });
});

describe('exchange residuals', () => {
  it('keeps neutral postings and their assertions out of price inference', () => {
    const journal = parse(
      'A  1 GBP = 1 GBP\nB  -1 GBP\nC  2 ABC\nD  -3 USD\nE  0 EUR',
    );
    expect(journal.diagnostics).toEqual([]);
    expect(journal.transactions[0]!.postings.map((p) => p.cost)).toEqual([
      undefined,
      undefined,
      {
        kind: 'total',
        inferred: true,
        amount: { quantity: '3', commodity: 'USD' },
      },
      undefined,
      undefined,
    ]);
  });
  it('preserves a zero posting in the priced commodity when sharing an exact rate', () => {
    const journal = parse('A  0 ABC\nB  -3 USD\nC  2 ABC');
    expect(journal.diagnostics).toEqual([]);
    expect(
      journal.transactions[0]!.postings.map((p) => p.cost?.amount.quantity),
    ).toEqual(['1.5', undefined, '1.5']);
  });
  it.each([
    'A  3 ABC @ 0.3333 USD\nB  -1.0000 USD',
    'A  1 ABC @ 1.00501 USD\nB  -1.00 USD',
    'A  1 ABC @@ 1.004 USD\nB  -1.00 USD',
    'A  1 ABC @ 1.004 USD\nB  -0.50 USD\nC  -0.50 USD',
    'A  1 ABC\nB  -1 USD\nC  2047 ABC',
    'A  2 ABC\nB  -1 USD\nC  -0.000000000000000001 GBP',
  ])('never drops a small residual or rounds a rate: %s', (input) => {
    const journal = parse(input);
    expect(journal.diagnostics[0]?.code).toBe('unbalanced');
    expect(() => balances(journal)).toThrow('reports are disabled');
  });
});

it.each([
  ['3', '0.3333', '-1.00'],
  ['1', '1.005', '-1.00'],
  ['-1', '1.005', '1.01'],
  ['1', '9007199254740993.004', '-9007199254740993.00'],
])(
  'checks a unit cost against written settlement precision without changing amounts %s at %s',
  (qty, rate, cash) => {
    const journal = parse(`A  ${qty} ABC @ ${rate} USD\nB  ${cash} USD`);
    expect(journal.diagnostics).toEqual([]);
    expect(journal.roundedCostCount).toBe(1);
    expect(journal.transactions[0]).toMatchObject({
      roundedCost: true,
      postings: [
        { amount: { quantity: qty }, cost: { amount: { quantity: rate } } },
        { amount: { quantity: cash } },
      ],
    });
  },
);
