import { describe, expect, it } from 'vitest';
import { MAX_ACCOUNT_DEPTH } from '@jledger/core';
import { JournalEngine, type Filters } from './journal-engine';
import type { AccountMode } from './account-view';
const accountRows = (engine: JournalEngine, mode: AccountMode) => {
  engine.configureAccounts(mode);
  return engine.accountRows(0, 200).rows;
};
const filters: Filters = {
  query: '',
  account: '',
  month: '',
  dateFrom: '',
  dateTo: '',
  status: 'all',
  commodity: 'USD',
};
const text =
  '2024-01-01 * Salary\n  assets:cash  100 USD\n  income:salary\n\n2024-02-01 ! Coffee\n  expenses:coffee  0.10 USD\n  assets:cash\n\n2024-02-02 Tea\n  expenses:tea  0.20 USD\n  assets:cash';
describe('worker report engine', () => {
  it('includes virtual accounts in reports and clears their disclosure on replacement', async () => {
    const engine = new JournalEngine();
    const virtual = `2024-01-01 Plan
  expenses:food  1.10 USD
  assets:cash
  (expenses:memo)  2.20 USD
  [expenses:budget]  3.30 USD
  [equity:budget]  -3.30 USD
`;
    expect(engine.load([{ name: 'plan', text: virtual }])).toMatchObject({
      diagnosticCount: 0,
      hasVirtualPostings: true,
    });
    expect(await engine.query(filters)).toMatchObject({
      count: 1,
      spending: '6.60',
    });
    expect(
      await engine.query({ ...filters, account: 'expenses:budget' }),
    ).toMatchObject({ count: 1, spending: '3.30' });
    expect(await engine.query({ ...filters, realOnly: true })).toMatchObject({
      count: 1,
      spending: '1.10',
      categories: [['expenses:food', '1.10']],
    });
    expect(engine.rows(0, 1)[0]!.description).toBe('Plan');
    expect(
      await engine.query({
        ...filters,
        realOnly: true,
        account: 'expenses:budget',
      }),
    ).toMatchObject({ count: 0, spending: '0' });
    expect(engine.rows(0, 1)).toEqual([]);
    // The inspector still presents all original postings.
    expect(engine.detail(0)?.postings.map((p) => p.virtual)).toEqual([
      undefined,
      undefined,
      'unbalanced',
      'balanced',
      'balanced',
    ]);
    expect(engine.load([{ name: 'regular', text }]).hasVirtualPostings).toBe(
      false,
    );
    expect(await engine.query(filters)).toMatchObject({
      count: 3,
      spending: '0.30',
    });
  });

  it('resolves partial overrides before exact date filtering and source detail lookup', async () => {
    const engine = new JournalEngine();
    engine.load([
      {
        name: 'partial',
        text: 'Y2020\n2024-03-01 Leap\n  expenses:food  0.10 USD ; [2/29]\n  expenses:food  -0.03 USD ; date:3/2\n  assets:cash',
      },
    ]);
    expect(await engine.query(filters)).toMatchObject({
      count: 1,
      spending: '0.07',
    });
    expect(
      await engine.query({
        ...filters,
        dateFrom: '2024-02-29',
        dateTo: '2024-02-29',
        account: 'expenses',
      }),
    ).toMatchObject({ count: 1, spending: '0.10' });
    const detail = engine.detail(engine.rows(0, 1)[0]!.id)!;
    expect(detail.date).toBe('2024-03-01');
    expect(detail.postings.map((p) => p.date)).toEqual([
      '2024-02-29',
      '2024-03-02',
      undefined,
    ]);
    expect(detail.excerpt).toContain('[2/29]');
    expect(
      await engine.query({ ...filters, month: '2024-03', account: 'expenses' }),
    ).toMatchObject({ count: 1, spending: '-0.03' });
    expect(await engine.query({ ...filters, month: '2020-02' })).toMatchObject({
      count: 0,
      spending: '0',
    });
  });

  it('returns exact filtered totals and bounded windows, with on-demand source details', async () => {
    const engine = new JournalEngine();
    expect(engine.load([{ name: 'a.journal', text }]).transactionCount).toBe(3);
    const report = await engine.query(filters);
    expect(report).toMatchObject({ count: 3, income: '100', spending: '0.30' });
    expect(engine.rows(0, 1).map((t) => t.description)).toEqual(['Tea']);
    expect(engine.detail(engine.rows(0, 1)[0]!.id)?.excerpt).toContain(
      'expenses:tea  0.20 USD',
    );
    expect(
      await engine.query({ ...filters, query: 'coffee', status: '!' }),
    ).toMatchObject({ count: 1, spending: '0.10' });
    expect(
      await engine.query({ ...filters, account: 'assets', month: '2024-02' }),
    ).toMatchObject({ count: 2, spending: '0' });
  });
  it('cancels stale searches without replacing the committed result set', async () => {
    const engine = new JournalEngine();
    engine.load([{ name: 'a', text }]);
    await engine.query(filters);
    expect(
      await engine.query({ ...filters, query: 'missing' }, () => true),
    ).toBeNull();
    expect(engine.rows(0, 10)).toHaveLength(3);
  });
  it('does not generate partial reports for unsupported files', async () => {
    const engine = new JournalEngine();
    expect(
      engine.load([{ name: 'a', text: 'include missing\n' + text }])
        .diagnosticCount,
    ).toBeGreaterThan(0);
    expect(await engine.query(filters)).toMatchObject({
      count: 0,
      spending: '0',
    });
  });
  it('filters and totals the same postings by effective date, account and commodity', async () => {
    const engine = new JournalEngine();
    const text =
      '2026-01-01 Split months\n  expenses:food  2 USD ; [2026-02-01]\n  assets:cash\n';
    const summary = engine.load([{ name: 'dated', text }]);
    expect(summary.months).toEqual(['2026-01', '2026-02']);
    expect(await engine.query(filters)).toMatchObject({
      count: 1,
      spending: '2',
      monthly: [
        { month: '2026-01', value: '0' },
        { month: '2026-02', value: '2' },
      ],
    });
    expect(await engine.query({ ...filters, month: '2026-01' })).toMatchObject({
      count: 1,
      spending: '0',
    });
    expect(
      await engine.query({ ...filters, month: '2026-01', account: 'expenses' }),
    ).toMatchObject({ count: 0, spending: '0' });
    expect(
      await engine.query({ ...filters, month: '2026-02', account: 'assets' }),
    ).toMatchObject({ count: 0, spending: '0' });
    expect(
      await engine.query({ ...filters, month: '2026-02', account: 'expenses' }),
    ).toMatchObject({ count: 1, spending: '2' });
    expect(engine.detail(engine.rows(0, 1)[0]!.id)!.postings[0]!.date).toBe(
      '2026-02-01',
    );
    // Direct account balances retain their full-journal scope regardless of month.
    expect(
      accountRows(engine, 'direct').find((b) => b.account === 'assets:cash')!
        .amounts[0]!.quantity,
    ).toBe('-2');
  });

  it('counts a transaction once when matching postings span multiple months', async () => {
    const engine = new JournalEngine();
    engine.load([
      {
        name: 'a',
        text: '2026-01-01 Split\n  expenses:food  2 USD ; [2026-02-01]\n  expenses:food  -0.25 USD ; [2026-03-01]\n  assets:cash\n',
      },
    ]);
    expect(await engine.query(filters)).toMatchObject({
      count: 1,
      spending: '1.75',
    });
    expect(await engine.query({ ...filters, month: '2026-03' })).toMatchObject({
      count: 1,
      spending: '-0.25',
    });
  });
  it('uses inclusive date boundaries and exact totals across leap day, months and overrides', async () => {
    const engine = new JournalEngine();
    engine.load([
      {
        name: 'dates',
        text:
          '2024-02-28 * Start\n  expenses:tea  0.10 USD\n  assets:cash\n\n' +
          '2024-02-29 ! Leap\n  expenses:food  0.20 USD\n  assets:cash\n\n' +
          '2024-03-01 Refund\n  expenses:food  -0.05 USD\n  assets:cash\n\n' +
          '2024-03-02 Outside\n  expenses:food  99 USD\n  assets:cash\n\n' +
          '2024-02-01 Shifted\n  expenses:food  1.23 USD ; [2024-02-29]\n  assets:cash\n',
      },
    ]);
    const range = { ...filters, dateFrom: '2024-02-28', dateTo: '2024-03-01' };
    expect(await engine.query(range)).toMatchObject({
      count: 4,
      spending: '1.48',
      monthly: [
        { month: '2024-02', value: '1.53' },
        { month: '2024-03', value: '-0.05' },
      ],
    });
    expect(engine.rows(0, 10).map((row) => row.description)).toContain(
      'Shifted',
    );
    expect(
      await engine.query({
        ...range,
        dateFrom: '2024-02-29',
        dateTo: '2024-02-29',
      }),
    ).toMatchObject({
      count: 2,
      spending: '1.43',
      monthly: [{ month: '2024-02', value: '1.43' }],
    });
    expect(await engine.query({ ...range, status: '!' })).toMatchObject({
      count: 1,
      spending: '0.20',
    });
    expect(await engine.query({ ...range, query: 'refund' })).toMatchObject({
      count: 1,
      spending: '-0.05',
    });
    expect(
      await engine.query({ ...range, dateFrom: '', dateTo: '2024-02-28' }),
    ).toMatchObject({ count: 2, spending: '0.10' });
    expect(
      await engine.query({ ...range, dateFrom: '2024-03-01', dateTo: '' }),
    ).toMatchObject({ count: 2, spending: '98.95' });
    expect(await engine.query({ ...range, month: '2024-03' })).toMatchObject({
      count: 1,
      spending: '-0.05',
    });
    expect(
      accountRows(engine, 'direct').find((b) => b.account === 'assets:cash')!
        .amounts[0]!.quantity,
    ).toBe('-100.48');
  });

  it('requires range, account and commodity to match the same posting', async () => {
    const engine = new JournalEngine();
    engine.load([
      {
        name: 'a',
        text: '2024-02-01 Mixed\n  expenses:food  1 USD ; [2024-02-29]\n  assets:usd  -1 USD ; [2024-03-02]\n  expenses:food  2 EUR ; [2024-03-01]\n  assets:eur  -2 EUR\n',
      },
    ]);
    const range = { ...filters, dateFrom: '2024-02-29', dateTo: '2024-02-29' };
    expect(await engine.query(range)).toMatchObject({
      count: 1,
      spending: '1',
    });
    expect(await engine.query({ ...range, account: 'assets' })).toMatchObject({
      count: 0,
      spending: '0',
    });
    expect(await engine.query({ ...range, commodity: 'EUR' })).toMatchObject({
      count: 0,
      spending: '0',
    });
  });

  it('clears rows for invalid ranges and recovers without reimporting the journal', async () => {
    const engine = new JournalEngine();
    engine.load([{ name: 'a', text }]);
    await engine.query(filters);
    for (const bounds of [
      { dateFrom: '2024-02-02', dateTo: '2024-02-01' },
      { dateFrom: '2024-02-30', dateTo: '' },
      { dateFrom: '', dateTo: '2024-1-1' },
    ]) {
      await expect(engine.query({ ...filters, ...bounds })).rejects.toThrow(
        /date/,
      );
      expect(engine.rows(0, 10)).toEqual([]);
      expect(engine.summary.diagnosticCount).toBe(0);
    }
    expect(
      await engine.query({
        ...filters,
        dateFrom: '2024-02-01',
        dateTo: '2024-02-02',
      }),
    ).toMatchObject({ count: 2, spending: '0.30' });
  });

  it('keeps committed results when a new date-range query is cancelled', async () => {
    const engine = new JournalEngine();
    engine.load([{ name: 'a', text }]);
    await engine.query(filters);
    expect(
      await engine.query({ ...filters, dateFrom: '2024-02-01' }, () => true),
    ).toBeNull();
    expect(engine.rows(0, 10)).toHaveLength(3);
  });

  it('cannot filter away a failed assertion outside the selected dates', async () => {
    const engine = new JournalEngine();
    expect(
      engine.load([
        {
          name: 'a',
          text: '2024-01-01 Wrong\n  assets:cash  1 USD = 2 USD\n  equity:opening\n',
        },
      ]).diagnosticCount,
    ).toBeGreaterThan(0);
    expect(
      await engine.query({ ...filters, dateFrom: '2024-02-01' }),
    ).toMatchObject({ count: 0, spending: '0' });
  });
  it('builds full-journal rollups in the worker without adding nested totals to filtered spending', async () => {
    const engine = new JournalEngine();
    const summary = engine.load([
      {
        name: 'a',
        text: '2024-01-01 Parent\n  expenses:food  1.00 USD\n  assets:cash\n\n2024-02-01 Child\n  expenses:food:coffee  2.00 USD\n  assets:cash\n',
      },
    ]);
    expect(summary.accountCount).toBe(3);
    expect(summary.accountRollupCount).toBe(5);
    expect(summary).not.toHaveProperty('accounts');
    expect(summary).not.toHaveProperty('accountRollups');
    expect(
      accountRows(engine, 'direct').find((b) => b.account === 'expenses:food')!
        .amounts[0]!.quantity,
    ).toBe('1.00');
    expect(
      accountRows(engine, 'inclusive').find(
        (b) => b.account === 'expenses:food',
      )!.amounts[0]!.quantity,
    ).toBe('3.00');
    expect(
      await engine.query({ ...filters, account: 'expenses:food' }),
    ).toMatchObject({ count: 2, spending: '3.00' });
    expect(
      await engine.query({
        ...filters,
        account: 'expenses:food',
        dateFrom: '2024-02-01',
      }),
    ).toMatchObject({ count: 1, spending: '2.00' });
    expect(
      accountRows(engine, 'inclusive').find((b) => b.account === 'expenses')!
        .amounts[0]!.quantity,
    ).toBe('3.00');
  });

  it('keeps a failed hierarchy import atomic, preserving the previous complete journal', async () => {
    const engine = new JournalEngine();
    engine.load([{ name: 'previous', text }]);
    await engine.query(filters);
    const rows = engine.rows(0, 10);
    const tooDeep = Array(MAX_ACCOUNT_DEPTH + 1)
      .fill('nested')
      .join(':');
    expect(() =>
      engine.load([
        {
          name: 'new',
          text: `2024-01-01 New\n  ${tooDeep}  999 USD\n  equity\n`,
        },
      ]),
    ).toThrow(/hierarchy/);
    expect(engine.summary.names).toEqual(['previous']);
    expect(engine.rows(0, 10)).toEqual(rows);
    expect(await engine.query(filters)).toMatchObject({
      count: 3,
      spending: '0.30',
    });
    expect(
      engine.load([{ name: 'invalid', text: 'include missing\n' }])
        .accountRollupCount,
    ).toBe(0);
  });
});

describe('journal-defined income and spending', () => {
  const typedSources = [
    {
      name: 'main.journal',
      text: 'include types.journal\n\n2026-01-01 Salary\n  assets:cash  1000 USD\n  revenus:paie\n\n2026-02-01 Meal\n  dépenses:repas  0.10 USD ; [2026-01-31]\n  assets:cash\n\n2026-02-02 Refund\n  dépenses:repas  -0.03 USD\n  assets:cash\n\n2026-02-03 Transfer\n  expenses:clearing  20 USD\n  assets:cash\n\n2026-02-04 Gain\n  dépenses:gain  -5 USD\n  assets:cash',
    },
    {
      name: 'types.journal',
      text: 'account dépenses\n  ; type:X\naccount revenus  ; type:R\naccount expenses  ; type:A\naccount dépenses:gain  ; type:G',
    },
  ];
  it('uses declared and inherited types for exact totals, linked categories and effective months', async () => {
    const engine = new JournalEngine();
    expect(engine.load(typedSources).diagnostics).toEqual([]);
    expect(await engine.query(filters)).toMatchObject({
      count: 5,
      income: '1005',
      spending: '0.07',
      categories: [['dépenses:repas', '0.07']],
      monthly: [
        { month: '2026-01', value: '0.10' },
        { month: '2026-02', value: '-0.03' },
      ],
    });
    expect(await engine.query({ ...filters, month: '2026-01' })).toMatchObject({
      count: 2,
      income: '1000',
      spending: '0.10',
    });
    expect(
      await engine.query({ ...filters, account: 'dépenses:repas' }),
    ).toMatchObject({ count: 2, income: '0', spending: '0.07' });
    expect(
      await engine.query({
        ...filters,
        dateFrom: '2026-02-01',
        dateTo: '2026-02-28',
      }),
    ).toMatchObject({ count: 4, income: '5', spending: '-0.03' });
  });
  it('explains classification only in on-demand details and replaces the resolver with each import', async () => {
    const engine = new JournalEngine();
    engine.load(typedSources);
    await engine.query({ ...filters, query: 'meal' });
    const detail = engine.detail(engine.rows(0, 1)[0]!.id)!;
    expect(detail.postingTypes[0]).toEqual({
      type: 'X',
      origin: 'declared',
      account: 'dépenses',
      source: { file: 'types.journal', line: 2 },
    });
    expect(detail.excerpt).toContain('dépenses:repas');
    engine.load([{ name: 'fresh.journal', text }]);
    expect(await engine.query(filters)).toMatchObject({
      income: '100',
      spending: '0.30',
    });
    expect(
      engine.detail(engine.rows(0, 1)[0]!.id)!.postingTypes[0],
    ).toMatchObject({ type: 'X', origin: 'inferred' });
  });
  it('fails closed on a conflicting replacement and never returns classified partial details', async () => {
    const engine = new JournalEngine();
    engine.load(typedSources);
    await engine.query(filters);
    const summary = engine.load([
      ...typedSources,
      { name: 'conflict.journal', text: 'account dépenses  ; type:A' },
    ]);
    expect(summary.diagnostics).toEqual([
      expect.objectContaining({
        file: 'conflict.journal',
        code: 'account-type',
      }),
    ]);
    expect(summary.accountCount).toBe(0);
    expect(await engine.query(filters)).toMatchObject({
      count: 0,
      income: '0',
      spending: '0',
    });
    expect(engine.rows(0, 10)).toEqual([]);
    expect(engine.detail(0)).toBeNull();
  });
});

it('discards a yielded query when a new journal replaces the index', async () => {
  const engine = new JournalEngine();
  engine.load([{ name: 'old', text }]);
  const stale = engine.query(filters);
  engine.load([
    { name: 'new', text: '2024-01-01 New\n  expenses:new  2 USD\n  cash' },
  ]);
  expect(await stale).toBeNull();
  expect(engine.rows(0, 5)).toEqual([]);
  expect((await engine.query(filters))?.spending).toBe('2');
});

describe('structured report windows', () => {
  const source = {
    name: 'lunch.journal',
    text: `account expenses:food  ; team: home
2024-01-01 Store | lunch
  expenses:food  0.20 USD
  assets:cash
2024-02-01 Store | lunch
  expenses:tax  0.20 USD
  expenses:food:soup  0.10 USD
  expenses:food:drink  0.20 USD
  expenses:food:tip  0.20 USD
  expenses:food:rice  0.20 USD
  expenses:food:fruit  0.20 USD
  expenses:food:cake  0.20 USD
  assets:cash
2024-02-01 Store | receipt  ; team: home
  expenses:tax  0.20 USD
  assets:cash  ; flag:
`,
  };
  it('projects the first three matching postings from the completed query, without tag copies or losing detail', async () => {
    const engine = new JournalEngine();
    expect(engine.load([source]).diagnostics).toEqual([]);
    const request = {
      ...filters,
      source: source.name,
      month: '2024-02',
      payee: 'store',
      description: 'LUN',
      tag: { name: 'team', value: 'home' },
      excludeAccount: 'expenses:food:tip',
      minimum: '0.1000000000000000001',
      maximum: '0.20',
    };
    const pending = engine.query(request);
    request.tag.value = 'changed';
    request.minimum = '1';
    expect(await pending).toMatchObject({
      count: 1,
      spending: '0.80',
      comparison: { count: 1, spending: '0.20' },
    });
    const row = engine.rows(0, 1)[0]!;
    expect(row.matchingPostingIndices).toEqual([2, 4, 5]);
    expect(row.matchingPostingCount).toBe(4);
    expect(row.postings.map((p) => p.account)).toEqual([
      'expenses:food:drink',
      'expenses:food:rice',
      'expenses:food:fruit',
    ]);
    expect(row.postings.every((p) => !p.tags)).toBe(true);
    expect(engine.detail(row.id)?.postings).toHaveLength(8);
  });
  it('distinguishes posting-only, transaction-wide and inherited tag matches', async () => {
    const engine = new JournalEngine();
    engine.load([source]);
    await engine.query({
      ...filters,
      description: 'receipt',
      tag: { name: 'team' },
    });
    expect(engine.rows(0, 1)[0]?.matchingPostingIndices).toEqual([0, 1]);
    await engine.query({ ...filters, tag: { name: 'flag', value: '' } });
    expect(engine.rows(0, 1)[0]?.matchingPostingIndices).toEqual([1]);
    await engine.query({ ...filters, tag: { name: 'team', value: 'HOME' } });
    expect(engine.rows(0, 1)).toEqual([]);
  });
  it('clears invalid amount windows, rejects stale responses and recovers on the next valid range', async () => {
    const engine = new JournalEngine();
    engine.load([source]);
    await engine.query(filters);
    const stale = engine.query({ ...filters, minimum: '0' });
    await expect(engine.query({ ...filters, maximum: '1e3' })).rejects.toThrow(
      'maximum amount',
    );
    expect(await stale).toBeNull();
    expect(engine.rows(0, 10)).toEqual([]);
    expect(
      await engine.query({ ...filters, minimum: '-0.20', maximum: '-0.20' }),
    ).toMatchObject({ count: 2 });
    expect(engine.rows(0, 10).map((row) => row.matchingPostingIndices)).toEqual(
      [[1], [1]],
    );
  });
});

it('cancels superseded activity and only returns rankings on request', async () => {
  const engine = new JournalEngine();
  engine.load([{ name: 'test', text }]);
  const stale = engine.query(filters, undefined, true);
  const fresh = engine.query(filters);
  expect(await stale).toBeNull();
  expect(await fresh).not.toHaveProperty('activity');
  const report = await engine.query(filters, undefined, true);
  expect(report?.activity?.purchases.map((p) => p.description)).toEqual([
    'Tea',
    'Coffee',
  ]);
});

it('drops superseded tag searches and resets the directory on replacement', async () => {
  const engine = new JournalEngine();
  engine.load([
    {
      name: 'demo',
      text: '2025-01-01 Meal  ; team:home, project:lunch\n  food  1 USD\n  cash',
    },
  ]);
  const stale = engine.query(filters, undefined, { search: 'team', offset: 0 });
  const fresh = engine.query(filters, undefined, {
    search: 'LUNCH',
    offset: 0,
  });
  expect(await stale).toBeNull();
  expect((await fresh)?.activity?.tags?.rows).toEqual([
    { name: 'project', value: 'lunch', count: 1 },
  ]);
  engine.load([{ name: 'demo', text }]);
  expect(
    (await engine.query(filters, undefined, { search: '', offset: 0 }))
      ?.activity?.tags?.total,
  ).toBe(0);
});

it('ranks real income and expense transactions once per unit, including inherited types', () => {
  const engine = new JournalEngine();
  const summary = engine.load([
    {
      name: 'mixed',
      text: `account repas  ; type:X
2025-01-01 Split
  expenses:a  100 EUR
  expenses:b  200 EUR
  expenses:c  300 EUR
  cash
2025-01-02 Pay
  assets:cash  50 USD
  income
2025-01-03 Lunch
  repas:cafe  0.00000000000001 USD
  cash
2025-01-04 Transfer
  assets:fund  1 EUR
  cash
2025-01-05 Plan
  (expenses:trip)  3 EUR
2025-01-06 Zero
  expenses  0 EUR
  cash  0 EUR
2025-01-07 Gain
  income:gains  -2 EUR
  cash`,
    },
  ]);
  expect(summary.diagnostics).toEqual([]);
  expect(summary.commodities).toEqual(['EUR', 'USD']);
  expect(summary.everydayCommodity).toBe('USD');
  expect(engine.load([]).everydayCommodity).toBeUndefined();
  expect(
    engine.load([{ name: 'bad', text: 'include missing' }]).everydayCommodity,
  ).toBeUndefined();
});

it('resolves ties by commodity order and distinguishes unitless activity from no activity', () => {
  const engine = new JournalEngine();
  const load = (text: string) =>
    engine.load([{ name: 'test', text }]).everydayCommodity;
  expect(
    load('2025-01-01 Fund\n  assets:fund  2 ABC\n  equity'),
  ).toBeUndefined();
  const spending =
    '2025-01-01 Shop\n  expenses  2 USD\n  expenses  1 EUR\n  cash';
  expect(load(spending)).toBe('EUR');
  expect(load(spending + '\n2025-01-02 Lunch\n  expenses  1\n  cash')).toBe('');
});

it('keeps exact filtered totals across pages and same-day splits under renamed accounts', async () => {
  const engine = new JournalEngine();
  const journal = `account Outgoings  ; type:X
2025-02-02 Refund
  Outgoings:Books  -0.11 USD
  Wallet
2025-02-01 Split
  Outgoings:Books  0.10 USD
  Outgoings:Music  0.20 USD
  Outgoings:Games  0.30 USD
  Outgoings:Travel  0.40 USD
  Wallet
2025-02-01 Later
  Outgoings:Books  0.01 USD
  Wallet
2025-01-01 Earlier
  Outgoings  9007199254740993.10 USD
  Wallet
2025-01-01 Pay
  Wallet  400 USD
  revenue:salary
`;
  expect(engine.load([{ name: 'custom', text: journal }]).diagnosticCount).toBe(
    0,
  );
  expect(await engine.query(filters)).toMatchObject({
    income: '400',
    spending: '9007199254740994.00',
  });
  expect(engine.rows(0, 1)[0]?.runningTotal).toBeUndefined();
  const account = 'Outgoings';
  await engine.query({ ...filters, account });
  expect(engine.rows(1, 3).map((row) => row.runningTotal)).toEqual([
    '9007199254740994.10',
    '9007199254740994.11',
  ]);
  await engine.query({ ...filters, account, month: '2025-02' });
  expect(engine.rows(0, 3).map((row) => row.runningTotal)).toEqual([
    '0.90',
    '1.00',
    '1.01',
  ]);
  await engine.query({ ...filters, account: 'Outgoings:Books' });
  expect(engine.rows(0, 1)[0]?.runningTotal).toBe('0.00');
});
