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
