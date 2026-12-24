import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import capture from '../fixtures/compatibility/hledger-1.json';
import { add, financialStatements, parseJournal } from './index.js';

const options = {
  from: '2025-02-01',
  through: '2025-02-04',
  valuation: { commodity: 'USD' },
};
const file = 'statement-household.journal';
const parse = (text: string) => parseJournal([{ name: file, text }]);
const household = parse(
  readFileSync(
    new URL('../fixtures/compatibility/' + file, import.meta.url),
    'utf8',
  ),
);

it('reconciles direct holdings, liabilities, cash movements and valued net assets to hledger', async () => {
  const statement = (await financialStatements(household, options))!;
  const { balanceSheet, cashFlow, valuedBalanceSheet } =
    capture['statement-household'].statements;
  const [shares, usd] = statement.units;
  expect(shares?.commodity).toEqual('AAPL');
  expect(usd?.commodity).toEqual('USD');
  for (const unit of statement.units) {
    for (const p of unit.positions) {
      expect(add(p.opening, p.movement)).toBe(p.closing);
      expect(balanceSheet).toContain(
        `"${p.account}","${p.closing} ${unit.commodity}"`,
      );
      if (p.kind === 'cash')
        expect(cashFlow).toContain(
          `"${p.account}","${p.movement} ${unit.commodity}"`,
        );
    }
  }
  expect(usd?.cash).toEqual({
    opening: '1000',
    movement: '-10',
    closing: '990',
  });
  expect(usd?.liabilities).toBe('5');
  expect(cashFlow).toContain(`"Total:","${usd!.cash.movement} USD"`);
  expect(balanceSheet).toContain(
    `"Net:","${shares!.net} AAPL, ${usd!.net} USD"`,
  );
  expect(statement.valuation?.lines[0]).toMatchObject({
    value: '630',
    price: { date: '2025-02-04', source: { file, line: 1 } },
  });
  expect(statement.valuation?.total).toBe('1615');
  expect(valuedBalanceSheet).toContain(
    `"Net:","${statement.valuation!.total} USD"`,
  );
});

it('does not publish a partial net worth when quotes are missing or stale', async () => {
  const earlier = await financialStatements(household, {
    ...options,
    through: '2025-02-03',
  });
  expect(earlier?.valuation).toMatchObject({
    total: null,
    lines: [{ issue: 'missing', commodity: 'AAPL' }, { value: '985' }],
  });
  const later = await financialStatements(household, {
    ...options,
    through: '2025-02-06',
    valuation: { commodity: 'USD', earliestPriceDate: '2025-02-05' },
  });
  expect(later?.valuation?.total).toBeNull();
  expect(later?.valuation?.lines[0]).toMatchObject({
    issue: 'stale',
    price: { date: '2025-02-04' },
  });
});

it('respects explicit types, virtual scope and inclusive effective posting dates', async () => {
  const journal = parse(`account wallet  ; type:C
account card  ; type:L
2025-01-31 Open
  wallet  100 USD
  equity
2025-01-31 Purchase
  card  -8 USD  ; date:2/1
  wallet  8 USD  ; date:2/4
  (wallet)  3 USD
2025-02-04 Late
  wallet  -5 USD ; date:2/5
  expenses`);
  const real = await financialStatements(journal, {
    ...options,
    realOnly: true,
  });
  expect(real?.units[0]).toMatchObject({
    cash: { opening: '100', movement: '8', closing: '108' },
    liabilities: '8',
    net: '100',
  });
  expect((await financialStatements(journal, options))?.valuation?.total).toBe(
    '103',
  );
});

it('keeps unclassified balances visible and blocks valuation', async () => {
  const result = await financialStatements(
    parse('2025-02-02 Trade\n  unknown  1 USD\n  equity'),
    options,
  );
  expect(result?.units[0]?.positions[0]?.kind).toBe('unclassified');
  expect(result?.valuation).toMatchObject({
    total: null,
    lines: [{ issue: 'unclassified' }],
  });
});
it('retains exact quoted products at high precision', async () => {
  const result = await financialStatements(
    parse(
      'P 2025-02-04 ABC 9007199254740993.50 USD\n2025-02-02 Buy\n  assets:stock  0.000000000000000001 ABC\n  equity',
    ),
    options,
  );
  expect(result?.valuation?.total).toBe('0.00900719925474099350');
});
it('rejects invalid periods, incomplete journals and cancelled reports', async () => {
  await expect(
    financialStatements(household, { ...options, from: '2025-02-05' }),
  ).rejects.toThrow();
  await expect(
    financialStatements(parse('include missing'), options),
  ).rejects.toThrow('reports are disabled');
  expect(
    await financialStatements(household, options, { cancelled: () => true }),
  ).toBeNull();
});
