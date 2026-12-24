import { expect, it } from 'vitest';
import { JournalEngine, STATEMENT_PAGE_SIZE } from './journal-engine';

it('groups declared positions before pagination, keeps exact period totals and shares no filtered state across views', async () => {
  const engine = new JournalEngine();
  const assets = Array.from(
    { length: STATEMENT_PAGE_SIZE },
    (_, i) => '  deposits:' + String(i).padStart(2, '0') + '  0.01 USD',
  ).join('\n');
  engine.load([
    {
      name: 'accounts.journal',
      text: `account deposits  ; type:A
account wallet  ; type:C
account card  ; type:L
2024-01-02 Opening
  wallet  9007199254740993.001 USD
  card  -8.10 USD
  unknown  30 USD
  equity
2024-02-01 Interest
${assets}
  revenue
2024-02-10 Payment
  card  3.20 USD
  wallet
`,
    },
  ]);
  const options = {
    from: '2024-02-01',
    through: '2024-02-29',
    commodity: 'USD',
    offset: 0,
  };
  const first = await engine.statement({ ...options, positionGroup: 'assets' });
  expect(first?.count).toBe(STATEMENT_PAGE_SIZE + 1);
  expect(first?.positions).toHaveLength(STATEMENT_PAGE_SIZE);
  expect(first?.positionSummary).toEqual({
    opening: '9007199254740993.001',
    movement: '-3.00',
    closing: '9007199254740990.001',
    unclassified: 1,
  });
  const last = await engine.statement({
    ...options,
    positionGroup: 'assets',
    offset: STATEMENT_PAGE_SIZE,
  });
  expect(last?.positions.map((p) => p.account)).toEqual(['wallet']);
  expect(last?.positionSummary).toEqual(first?.positionSummary);
  const debt = await engine.statement({
    ...options,
    positionGroup: 'liabilities',
  });
  expect(debt?.positionSummary).toEqual({
    opening: '8.10',
    movement: '-3.20',
    closing: '4.90',
    unclassified: 1,
  });
  expect(debt?.positions.map((p) => p.account)).toEqual(['card']);
  const all = await engine.statement(options);
  expect(all?.count).toBe(STATEMENT_PAGE_SIZE + 3);
  expect(all?.positionSummary).toBeUndefined();
});
