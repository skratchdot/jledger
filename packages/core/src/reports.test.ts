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
    comparison: {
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
