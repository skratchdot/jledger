import { expect, it } from 'vitest';
import { JournalEngine, PRICE_PAGE_SIZE } from './journal-engine';

const request = {
  from: '2025-02-01',
  through: '2025-02-28',
  commodity: 'USD',
  offset: 0,
};
const entries = `account shares  ; type:A
2025-01-04 Opening
  shares  2.5 ABC
  equity
2025-02-02 Transfer
  shares  1.5 ABC
  equity
2025-02-10 Purchase
  expenses  10 USD
  liabilities:card
`;
it('reprices only opening assets and excludes liabilities and future quotes', async () => {
  const engine = new JournalEngine();
  engine.load([
    {
      name: 'prices.journal',
      text:
        `P 2025-01-31 ABC 9007199254740993.1 USD
P 2025-02-28 ABC 9007199254740993.11 USD
P 2025-03-01 ABC 500 USD
` + entries,
    },
  ]);
  const report = await engine.statement({
    ...request,
    investmentView: 'performance',
  });
  expect(report?.investment).toMatchObject({
    change: '0.025',
    count: 1,
    previous: '2025-01-31',
    rows: [{ quantity: '2.5', endDate: '2025-02-28' }],
  });
  expect(
    (await engine.statement({ ...request, investmentView: 'portfolio' }))
      ?.investment?.closing,
  ).toBe('36028797018963972.440');
  expect((await engine.statement(request))?.investment).toBeUndefined();
});
it('withholds missing valuations and keeps the commodity page bounded', async () => {
  const engine = new JournalEngine();
  engine.load([
    {
      name: 'unpriced.journal',
      text:
        entries +
        Array.from(
          { length: PRICE_PAGE_SIZE },
          (_, i) => `2025-02-02 Other
  shares  2 Z${String.fromCharCode(65 + i)}
  equity
`,
        ).join(''),
    },
  ]);
  const options = { ...request, investmentView: 'portfolio' as const };
  const report = await engine.statement(options);
  expect(report?.investment?.closing).toBeNull();
  expect(report?.investment?.rows).toHaveLength(PRICE_PAGE_SIZE);
  expect(
    (await engine.statement({ ...options, priceOffset: PRICE_PAGE_SIZE }))
      ?.investment?.rows,
  ).toHaveLength(1);
  expect(
    (await engine.statement({ ...request, investmentView: 'performance' }))
      ?.investment?.change,
  ).toBeNull();
});
