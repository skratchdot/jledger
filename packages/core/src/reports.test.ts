import { expect, it } from 'vitest';
import {
  add,
  amountRangeError,
  InvalidAmountRangeError,
  createReportIndex,
  matchesPosting,
  parseJournal,
  type ReportQuery,
} from './index.js';
const defaults: ReportQuery = {
  commodity: 'USD',
  status: 'all',
  query: '',
  month: '',
  dateFrom: '',
  dateTo: '',
  account: '',
};
const journal = parseJournal([
  {
    name: 'household',
    text: `account expenses:food  ; team:home
2024-01-12 * Store | staples
  expenses:food  1.00 USD
  assets:cash
2024-01-31 * Store | dinner  ; trip:work
  expenses:food:cafe  2.00 USD  ; date:2/1
  ! expenses:tax  0.50 USD  ; date:2/1, receipt:
  assets:cash
  (expenses:food:budget)  3 USD  ; date:2/1
2024-02-15 Salary
  assets:cash  100 USD
  income:wages
2024-02-23 * Refund
  expenses:food  -0.10 USD
  assets:cash`,
  },
  {
    name: 'travel',
    text: `2024-02-29 Stores | dinner
  expenses:food  4.00 EUR @ 2 USD
  assets:cash
`,
  },
]);
const index = createReportIndex(journal);
const query = async (extra: Partial<ReportQuery>) =>
  (await index.query({ ...defaults, ...extra }))!;
it('reconciles exact category, period and month results with a single matching transaction list', async () => {
  const { report, matches } = await query({ month: '2024-02' });
  expect(matches).toEqual([4, 3, 2, 1]);
  expect(report).toMatchObject({
    count: 4,
    spending: '5.40',
    income: '100',
    surplus: '94.60',
    comparison: {
      surplus: '-1.00',
      surplusChange: '95.60',
      spending: '1.00',
      income: '0',
      count: 2,
      spendingChange: '4.40',
      incomeChange: '100',
      countChange: 2,
    },
    monthlySurplus: [{ month: '2024-02', value: '94.60' }],
  });
  expect(
    report.categories.reduce((total, [, amount]) => add(total, amount), '0'),
  ).toBe(report.spending);
  expect(report.monthly[0]!.value).toBe(report.spending);
  expect(report.monthlyIncome[0]!.value).toBe(report.income);
});
it('applies posting-scoped predicates to the same posting in both periods', async () => {
  const scope = {
    month: '2024-02',
    realOnly: true,
    payee: 'STORE',
    tag: { name: 'team', value: 'home' },
  };
  expect((await query(scope)).report).toMatchObject({
    count: 1,
    spending: '2.00',
    comparison: { count: 1, spending: '1.00' },
  });
  expect((await query({ ...scope, status: '!' })).matches).toEqual([]);
  expect(
    (await query({ ...scope, excludeAccount: 'expenses:food' })).matches,
  ).toEqual([]);
  expect(
    (await query({ ...scope, tag: { name: 'receipt', value: '' } })).report
      .spending,
  ).toBe('0.50');
  expect(
    (await query({ ...scope, tag: { name: 'trip' }, description: 'DINNER' }))
      .report.spending,
  ).toBe('2.50');
  expect((await query({ ...scope, source: 'travel' })).matches).toEqual([]);
  expect(
    (await query({ commodity: 'EUR', source: 'travel', description: 'dinner' }))
      .report.spending,
  ).toBe('4.00');
});
it('compares signed decimal strings without rounding and reports original units', async () => {
  expect(
    (
      await query({
        minimum: '1.999999999999999999',
        maximum: '2.000000000000000001',
      })
    ).matches,
  ).toEqual([1]);
  expect(
    (await query({ maximum: '-0.10', account: 'expenses' })).report.spending,
  ).toBe('-0.10');
  expect(
    (
      await query({
        minimum: '2.000000000000000001',
        account: 'expenses',
        realOnly: true,
      })
    ).matches,
  ).toEqual([]);
  for (const invalid of [
    { minimum: '1', maximum: '0' },
    { maximum: 'NaN' },
    { month: '2024-13' },
    { dateFrom: '2024-02-30' },
  ])
    await expect(query(invalid)).rejects.toThrow();
});
it('isolates overlapping queries, cancellation and the request snapshot', async () => {
  const filter = {
    ...defaults,
    tag: { name: 'team' },
    account: 'expenses:food',
  };
  const pending = index.query(filter, {
    yieldControl: async () => {
      filter.tag.name = 'missing';
      filter.account = 'other';
    },
  });
  expect((await pending)!.matches).toEqual([3, 1, 0]);
  let cancelled = false;
  expect(
    await index.query(defaults, {
      yieldControl: async () => {
        cancelled = true;
      },
      cancelled: () => cancelled,
    }),
  ).toBeNull();
  expect((await query({ query: 'salary' })).matches).toEqual([2]);
});
it('refuses to index an incomplete journal', () => {
  expect(() =>
    createReportIndex(parseJournal([{ name: 'bad', text: 'include missing' }])),
  ).toThrow('reports are disabled');
});

it.each([
  { month: '2024-02' },
  { dateFrom: '2024-02-01', dateTo: '2024-02-29' },
])(
  'matches real register rows and their comparison periods for %o',
  async (period) => {
    const journal = parseJournal([
      {
        name: 'virtual.journal',
        text: `2024-01-18 Prior
  expenses:food  1.10 USD
  assets:bank
  (expenses:budget)  3 USD
2024-01-20 Virtual income
  [income:bonus]  -20 USD
  [assets:bank]
2024-02-03 Current
  expenses:food  2.20 USD
  assets:bank
  [expenses:budget]  4 USD
  [equity]
2024-02-04 Memo
  (income:bonus)  -30 USD`,
      },
    ]);
    const index = createReportIndex(journal);
    const filters = { ...defaults, ...period, realOnly: true };
    const result = (await index.query(filters))!;
    expect(result.matches).toEqual([2]);
    expect(result.report).toMatchObject({
      count: 1,
      income: '0',
      spending: '2.20',
      categories: [['expenses:food', '2.20']],
      incomeAccounts: [],
      monthlySurplus: [{ month: '2024-02', value: '-2.20' }],
      comparison: {
        count: 1,
        income: '0',
        spending: '1.10',
        spendingChange: '1.10',
        countChange: 0,
      },
    });
    const row = journal.transactions[2]!;
    expect(
      row.postings
        .filter((p) => matchesPosting(p, row.date, filters, row.status))
        .map((p) => p.account),
    ).toEqual(['expenses:food', 'assets:bank']);
    expect(
      (await index.query({ ...filters, realOnly: false }))?.report,
    ).toMatchObject({
      count: 2,
      income: '30',
      spending: '6.20',
      comparison: { count: 2, income: '20', spending: '4.10' },
    });
  },
);

it('keeps the tag text while moving only the dated posting into February', async () => {
  const source = parseJournal([
    {
      name: 'tagged.journal',
      text: `2025-01-01=2025-01-05 Tea
  expenses:tea  1.25 USD ; project:tea [2025-02-02=2025-02-05]
  assets:cash`,
    },
  ]);
  expect(source.transactions[0]!.postings[0]).toMatchObject({
    date: '2025-02-02',
    date2: '2025-02-05',
    tags: [{ name: 'project', value: 'tea [2025-02-02=2025-02-05]' }],
  });
  const index = createReportIndex(source);
  const filters = {
    ...defaults,
    tag: { name: 'project', value: 'tea [2025-02-02=2025-02-05]' },
  };
  expect(
    (await index.query({ ...filters, month: '2025-01' }))!.matches,
  ).toEqual([]);
  expect(
    (await index.query({ ...filters, month: '2025-02' }))!.report.spending,
  ).toBe('1.25');
  expect(
    (await index.query({
      ...defaults,
      month: '2025-01',
      account: 'assets:cash',
    }))!.matches,
  ).toEqual([0]);
});

it('checks exact decimal ranges without normalizing invalid input or treating zero as empty', async () => {
  expect(amountRangeError('', undefined)).toBe('');
  expect(amountRangeError('+1.0', '1.00')).toBe('');
  expect(
    amountRangeError('9007199254740993.000000000000000001', '9007199254740993'),
  ).toMatch(/must not exceed/);
  for (const minimum of ['1e6', 'NaN', '-', '0.', '0,5']) {
    expect(amountRangeError(minimum)).not.toBe('');
    await expect(query({ minimum })).rejects.toBeInstanceOf(
      InvalidAmountRangeError,
    );
  }
  expect((await query({ maximum: '0', account: 'expenses' })).matches).toEqual([
    3,
  ]);
  expect((await query({ minimum: '', maximum: '' })).matches).toEqual(
    (await query({})).matches,
  );
});

it('ranks only current matching expense splits and retains header dates', async () => {
  expect((await query({})).report).not.toHaveProperty('activity');
  const result = await index.query(
    {
      ...defaults,
      month: '2024-02',
      realOnly: true,
      tag: { name: 'team', value: 'home' },
    },
    { activity: true },
  );
  expect(result?.report.activity).toEqual({
    calendar: {
      month: '2024-02',
      days: [
        { date: '2024-02-01', income: '0', spending: '2.00', count: 1 },
        { date: '2024-02-23', income: '0', spending: '-0.10', count: 1 },
      ],
    },
    payees: [{ name: 'Store', count: 1, spending: '2.00' }],
    purchases: [
      {
        id: 1,
        date: '2024-01-31',
        description: 'Store | dinner',
        spending: '2.00',
      },
    ],
  });
});

it('nets refunds by payee, counts a split once, and keeps unnamed purchases', async () => {
  const ledger = parseJournal([
    {
      name: 'activity',
      text: `2024-01-01 Store | sale
  expenses:food  3.00 USD
  expenses:tax  2.00 USD
  assets:cash
2024-01-02 sToRe | refund
  expenses:food  -1.00 USD
  assets:cash
2024-01-03 | dinner
  expenses:food  2 USD
  assets:cash
2024-01-04 Other
  expenses:food  -3 USD
  assets:cash`,
    },
  ]);
  const result = await createReportIndex(ledger).query(defaults, {
    activity: true,
  });
  expect(result?.report.activity).toEqual({
    calendar: {
      month: '2024-01',
      days: ['5.00', '-1.00', '2', '-3'].map((spending, i) => ({
        date: '2024-01-0' + (i + 1),
        income: '0',
        spending,
        count: 1,
      })),
    },
    payees: [{ name: 'sToRe', count: 2, spending: '4.00' }],
    purchases: [
      {
        id: 0,
        date: '2024-01-01',
        description: 'Store | sale',
        spending: '5.00',
      },
      { id: 2, date: '2024-01-03', description: '| dinner', spending: '2' },
    ],
  });
});

it('bounds both rankings to ten, ordering exactly and resolving ties by register order', async () => {
  const text = Array.from(
    { length: 13 },
    (_, i) => `2024-01-01 P${i}
  expenses:food  ${i === 12 ? '1.0000000000000000001' : '1'} USD
  assets:cash`,
  ).join('\n');
  const result = await createReportIndex(
    parseJournal([{ name: 'ties', text }]),
  ).query(defaults, { activity: true });
  const ids = [12, 0, 1, 2, 3, 4, 5, 6, 7, 8];
  expect(result?.report.activity?.purchases.map((p) => p.id)).toEqual(ids);
  expect(result?.report.activity?.payees.map((p) => p.name)).toEqual(
    ids.map((i) => 'P' + i),
  );
});

it('resets to the latest matching effective month and counts each transaction once per day', async () => {
  const ledger = createReportIndex(
    parseJournal([
      {
        name: 'dates',
        text: `2024-01-31 Late
  expenses:food  10 USD
  assets:cash
2024-01-01 Split
  expenses:food  3.00 USD  ; date:2/1
  expenses:tax  1 USD  ; date:2/2
  income:wages  -5.01 USD  ; date:2/1
  assets:cash
  (expenses:travel)  1 USD  ; date:3/1
2024-01-01 Refund
  expenses:food  -0.01 USD  ; date:2/1
  assets:cash`,
      },
    ]),
  );
  const calendar = async (filters: Partial<ReportQuery>) =>
    (await ledger.query({ ...defaults, ...filters }, { activity: true }))
      ?.report.activity?.calendar;
  expect(await calendar({ realOnly: true })).toEqual({
    month: '2024-02',
    days: [
      { date: '2024-02-01', income: '5.01', spending: '2.99', count: 2 },
      { date: '2024-02-02', income: '0', spending: '1', count: 1 },
    ],
  });
  expect(await calendar({})).toEqual({
    month: '2024-03',
    days: [{ date: '2024-03-01', income: '0', spending: '1', count: 1 }],
  });
  expect(await calendar({ month: '2024-04' })).toEqual({
    month: '2024-04',
    days: [],
  });
  expect(await calendar({ query: 'unknown' })).toEqual({ month: '', days: [] });
});

it('reconciles the full surplus with monthly figures across refunds, transfers and sub-cent amounts', async () => {
  const ledger = createReportIndex(
    parseJournal([
      {
        name: 'totals',
        text: `2025-01-01 Salary
  income:salary  -9007199254740993.0101 USD
  assets:cash
2025-01-02 Purchase
  expenses:home  9007199254740993.0102 USD
  assets:cash
2025-02-03 Refund
  expenses:home  -0.0003 USD
  assets:cash
2025-02-04 Transfer
  assets:cash  -10 USD
  assets:bank`,
      },
    ]),
  );
  const all = (await ledger.query(defaults))!.report;
  expect(all.surplus).toBe('0.0002');
  expect(
    all.monthlySurplus.reduce((sum, row) => add(sum, row.value), '0'),
  ).toBe(all.surplus);
  const feb = (await ledger.query({ ...defaults, month: '2025-02' }))!.report;
  expect(feb.surplus).toBe('0.0003');
  expect(feb.comparison).toMatchObject({
    surplus: '-0.0001',
    surplusChange: '0.0004',
  });
  expect(
    (await ledger.query({ ...defaults, account: 'assets' }))!.report.surplus,
  ).toBe('0');
});

it('counts each tag pair once per transaction on current matching postings', async () => {
  const tagged = createReportIndex(
    parseJournal([
      {
        name: 'tags',
        text: `account expenses  ; team:home
2024-01-31 Shop  ; trip:River, team:home
  expenses:food  1 USD  ; team:home, receipt:
  expenses:tax  1 USD  ; team:other
  assets:cash  ; unrelated:yes
2024-01-12 Shop
  expenses:food  1 USD  ; trip:River
  assets:cash
2023-12-31 Old  ; old:value
  expenses:food  1 USD
  assets:cash`,
      },
    ]),
  );
  const tags = async (extra: Partial<ReportQuery> = {}, search = '') =>
    (
      await tagged.query(
        { ...defaults, month: '2024-01', account: 'expenses', ...extra },
        { activity: { search, offset: 0 } },
      )
    )?.report.activity?.tags;
  const home = { name: 'team', value: 'home', count: 2 };
  const other = { name: 'team', value: 'other', count: 1 };
  const trip = { name: 'trip', value: 'River', count: 2 };
  expect(await tags()).toEqual({
    rows: [home, trip, { name: 'receipt', value: '', count: 1 }, other],
    offset: 0,
    total: 4,
  });
  expect((await tags({}, 'IVE'))?.rows).toEqual([trip]);
  expect((await tags({}, 'TeA'))?.rows).toEqual([home, other]);
  expect((await tags({ tag: { name: 'team' } }))?.rows).toEqual([home, other]);
  expect((await tags({ tag: { name: 'team', value: 'other' } }))?.rows).toEqual(
    [other],
  );
  expect(await tags({ tag: { name: 'team' } }, 'trip')).toEqual({
    rows: [],
    total: 0,
    offset: 0,
  });
});

it('aligns and clamps tag pages, snapshots options and cancels before ranking', async () => {
  const pairs = Array.from(
    { length: 23 },
    (_, i) => 'tag:' + String(i).padStart(2, '0'),
  );
  const ledger = createReportIndex(
    parseJournal([
      {
        name: 'tags',
        text: `2024-01-01 Stock  ; ${pairs.reverse().join(', ')}
  expenses  1 USD
  assets`,
      },
    ]),
  );
  const activity = { search: 'tag', offset: 15 };
  const pending = ledger.query(defaults, {
    activity,
    yieldControl: async () => {},
  });
  activity.search = '';
  activity.offset = 99;
  const page = (await pending)?.report.activity?.tags;
  expect(page).toMatchObject({ offset: 10, total: 23 });
  expect(page?.rows.map((t) => t.value)).toEqual(
    Array.from({ length: 10 }, (_, i) => String(i + 10)),
  );
  const last = (await ledger.query(defaults, { activity }))?.report.activity
    ?.tags;
  expect(last?.offset).toBe(20);
  expect(last?.rows.map((t) => t.value)).toEqual(['20', '21', '22']);
  let yields = 0;
  expect(
    await ledger.query(defaults, {
      activity,
      yieldControl: async () => {
        yields++;
      },
      cancelled: () => yields >= 2,
    }),
  ).toBeNull();
});

it('uses the selected plan for previews, totals and the comparison month', async () => {
  const ledger = createReportIndex(
    parseJournal([
      {
        name: 'plan',
        text: `~ Monthly from 2024-02-01 to 2024-03-01
  expenses:food  50 USD
  expenses:food:cafe  10 USD
  assets:cash

2024-02-01 Split
  expenses:food:cafe  9 USD
  expenses:food:market  3 USD
  assets:cash
  (expenses:food)  99 USD
2024-02-02 Child
  expenses:food:cafe:coffee  6 USD
  assets:cash
2024-02-03 Parent
  expenses:food  2 USD
  assets:cash
2024-01-05 Previous
  expenses:food:cafeteria  4 USD
  expenses:food:cafe  8 USD
  assets:cash
`,
      },
    ]),
  );
  const filters = {
    ...defaults,
    month: '2024-02',
    budgetMonth: '2024-02',
    account: 'expenses:food',
  };
  expect(ledger.postingPreview(0, filters, 3)).toEqual({
    indices: [1],
    count: 1,
  });
  expect((await ledger.query(filters))?.report).toMatchObject({
    count: 2,
    spending: '5',
    comparison: { count: 1, spending: '4' },
  });
  expect(
    (await ledger.query({ ...filters, account: 'expenses:food:cafe' }))?.report
      .spending,
  ).toBe('15');
});
