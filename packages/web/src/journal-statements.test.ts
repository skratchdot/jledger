import { expect, it, vi } from 'vitest';
import { JournalEngine, STATEMENT_PAGE_SIZE } from './journal-engine';
import type { Request } from './journal.worker';

const options = {
  from: '2025-02-01',
  through: '2025-02-04',
  commodity: 'USD',
  offset: 0,
};
const source = {
  name: 'test.journal',
  text: `P 2025-02-04 ABC 2.50 USD
2025-01-01 Open
  assets:shares  10 ABC
  equity
2025-02-01 Deposit
  assets:cash  12.34 USD
  equity
`,
};

it('paginates selected positions without losing full-unit totals or sending full position arrays', async () => {
  const engine = new JournalEngine();
  engine.load([
    {
      ...source,
      text:
        source.text +
        Array.from(
          { length: 22 },
          (_, i) => `2025-02-02 Add
  assets:bank:${String(i).padStart(2, '0')}  1 USD
  equity
`,
        ).join(''),
    },
  ]);
  const first = await engine.statement(options);
  expect(first).toMatchObject({
    offset: 0,
    count: 23,
    total: '59.34',
    unpriced: 0,
    unit: { commodity: 'USD', net: '34.34' },
  });
  expect(first?.unit).not.toHaveProperty('positions');
  expect(first?.positions).toHaveLength(STATEMENT_PAGE_SIZE);
  const last = await engine.statement({ ...options, offset: 20 });
  expect(last?.positions.map((p) => p.account)).toEqual([
    'assets:bank:20',
    'assets:bank:21',
    'assets:cash',
  ]);
  expect(last?.total).toBe(first?.total);
  expect(await engine.statement({ ...options, offset: 40 })).toEqual(last);
  expect(
    await engine.statement({ ...options, through: '2025-02-03' }),
  ).toMatchObject({ total: null, unpriced: 1 });
  expect(
    await engine.statement({ ...options, commodity: 'ABC' }),
  ).toMatchObject({
    unit: { commodity: 'ABC', net: '10' },
    count: 1,
    total: null,
    unpriced: 1,
  });
});

it('offers quote-only currencies without adding them to the register and counts every unresolved unit', async () => {
  const engine = new JournalEngine();
  const summary = engine.load([
    { ...source, text: source.text.split('2025-02-01 Deposit')[0]! },
  ]);
  expect(summary.commodities).toEqual(['ABC']);
  expect(summary.statementCommodities).toEqual(['ABC', 'USD']);
  expect(await engine.statement(options)).toEqual({
    positions: [],
    count: 0,
    offset: 0,
    priceCount: 1,
    priceOffset: 0,
    olderPrices: 0,
    prices: [expect.objectContaining({ commodity: 'ABC', value: '25.00' })],
    total: '25.00',
    unpriced: 0,
  });
  engine.load([
    {
      ...source,
      text: source.text + '2025-02-01 Unclassified\n  unknown  1 EUR\n  equity',
    },
  ]);
  expect(
    await engine.statement({ ...options, through: '2025-02-03' }),
  ).toMatchObject({ total: null, unpriced: 2 });
});

it('discards cancelled work, clears cached results on replacement and refuses invalid reports', async () => {
  const engine = new JournalEngine();
  engine.load([source]);
  let cancelled = false;
  const pending = engine.statement(options, () => cancelled);
  cancelled = true;
  expect(await pending).toBeNull();
  const stale = engine.statement(options);
  engine.load([
    { ...source, text: '2025-02-03 Deposit\n  assets:bank  1 USD\n  equity' },
  ]);
  expect(await stale).toBeNull();
  expect(await engine.statement(options)).toMatchObject({ total: '1' });
  expect(await engine.statement(options, () => true)).toBeNull();
  await expect(
    engine.statement({ ...options, from: '2025-02-05' }),
  ).rejects.toThrow();
  engine.load([{ ...source, text: 'include missing' }]);
  await expect(engine.statement(options)).rejects.toThrow(
    'reports are disabled',
  );
});

it('rejects stale statement messages and supersedes only the requested computation', async () => {
  const port: {
    onmessage?: (event: { data: Request }) => Promise<void>;
    postMessage: ReturnType<typeof vi.fn>;
  } = { postMessage: vi.fn() };
  vi.stubGlobal('self', port);
  try {
    await import('./journal.worker');
    const send = (data: Request) => port.onmessage!({ data });
    await send({ type: 'load', id: 1, sources: [source] });
    port.postMessage.mockClear();
    const request = { type: 'statement', id: 2, loadId: 1, options } as const;
    await send({ ...request, loadId: 0 });
    const cancelled = send(request);
    await send({ type: 'cancel-statement', id: 2, loadId: 1 });
    await cancelled;
    expect(port.postMessage).not.toHaveBeenCalled();
    const older = send({ ...request, id: 3 });
    const latest = send({
      ...request,
      id: 4,
      options: { ...options, commodity: 'ABC' },
    });
    await send({ type: 'cancel-statement', id: 3, loadId: 1 });
    await Promise.all([older, latest]);
    expect(port.postMessage).toHaveBeenCalledTimes(1);
    expect(port.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ id: 4, type: 'statement', loadId: 1 }),
    );
    await send({
      ...request,
      id: 5,
      options: { ...options, from: '2025-03-01' },
    });
    expect(port.postMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 5, type: 'statement-error', loadId: 1 }),
    );
  } finally {
    vi.unstubAllGlobals();
  }
});

it('paginates quote evidence and keys the cached valuation by freshness policy', async () => {
  const engine = new JournalEngine();
  const symbols = Array.from('ABCDEFGHIJK');
  engine.load([
    {
      ...source,
      text: symbols
        .map(
          (
            symbol,
            i,
          ) => `P ${i === 0 ? '2025-02-01' : '2025-01-31'} ${symbol} 1.01 USD
2025-01-01 Purchase
  assets:fund  2 ${symbol}
  equity
`,
        )
        .join(''),
    },
  ]);
  const first = await engine.statement(options);
  expect(first).toMatchObject({
    priceCount: 11,
    priceOffset: 0,
    olderPrices: 10,
    total: '22.22',
    unpriced: 0,
  });
  expect(first?.prices).toHaveLength(10);
  const last = await engine.statement({
    ...options,
    priceOffset: 10,
    currentPricesOnly: true,
  });
  expect(last).toMatchObject({
    total: null,
    olderPrices: 10,
    unpriced: 10,
    priceOffset: 10,
    prices: [{ issue: 'stale', price: { date: '2025-01-31' } }],
  });
  expect(await engine.statement(options)).toEqual(first);
  await expect(
    engine.statement({ ...options, priceOffset: -1 }),
  ).rejects.toThrow('price offset');
});

it('keeps full budget totals across pages and masks parent drill-downs across pages', async () => {
  const engine = new JournalEngine();
  const plan = { ...options, through: '2025-02-28' };
  const text = `~ monthly from 2025-02-01 to 2025-03-01
  expenses:food  7 USD
${Array.from({ length: 9 }, (_, i) => '  expenses:item' + i + '  1 USD').join('\n')}
  expenses:food:cafe  4 USD
  assets:cash
2025-02-01 Coffee
  expenses:food:cafe  1.25 USD
  assets:cash`;
  engine.load([{ name: 'plan', text }]);
  const first = await engine.statement(plan);
  expect(first?.budget).toMatchObject({
    planned: '20',
    actual: '1.25',
    remaining: '18.75',
    count: 11,
  });
  expect(first?.budget?.rows).toHaveLength(10);
  expect(first?.budget?.rows[0]).toMatchObject({
    account: 'expenses:food',
    canDrill: false,
  });
  expect(
    (await engine.statement({ ...plan, budgetOffset: 10 }))?.budget,
  ).toMatchObject({
    offset: 10,
    planned: '20',
    rows: [{ account: 'expenses:food:cafe', actual: '1.25', canDrill: true }],
  });
  expect((await engine.statement(options))?.budget).toBeUndefined();
  await expect(engine.statement({ ...plan, budgetOffset: -1 })).rejects.toThrow(
    'budget offset',
  );
  engine.load([
    { name: 'plan', text: text.replace('from 2025-02-01', 'from 2025-02-02') },
  ]);
  const partial = await engine.statement(plan);
  expect(partial?.budget?.error).toContain('first day');
  expect(partial?.unit?.cash.movement).toBe('-1.25');
  engine.load([source]);
  expect((await engine.statement(plan))?.budget).toBeUndefined();
});
