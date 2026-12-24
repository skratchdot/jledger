import { add, compare, negate } from './decimal.js';
import { effectivePostingDate } from './dates.js';
import {
  createAccountTypeResolver,
  matchesAccountType,
} from './account-types.js';
import { createPostingTagResolver } from './tags.js';
import {
  assertValid,
  splitDescription,
  type Journal,
  type Posting,
  type Transaction,
  type Tag,
} from './index.js';
import {
  dateRangeError,
  InvalidDateRangeError,
  matchesPosting,
  amountRangeError,
  InvalidAmountRangeError,
  monthBounds,
  previousPeriodFilters,
  type Filters,
} from './report-filters.js';

export interface PeriodComparison {
  month: string;
  previousMonth: string;
  dateFrom: string;
  dateTo: string;
  previousDateFrom: string;
  previousDateTo: string;
  income: string;
  spending: string;
  count: number;
  incomeChange: string;
  spendingChange: string;
  countChange: number;
}
export interface Report {
  commodity: string;
  comparison?: PeriodComparison;
  count: number;
  income: string;
  spending: string;
  categories: [string, string][];
  incomeAccounts: [string, string][];
  monthly: { month: string; value: string }[];
  monthlyIncome: { month: string; value: string }[];
  monthlySurplus: { month: string; value: string }[];
}

/** Structured restrictions apply equally to the requested and previous periods. */
export type ReportQuery = Filters;

type TagFilter = NonNullable<Filters['tag']>;
function hasTag(tags: readonly Tag[] | undefined, tag: TagFilter) {
  return tags?.some(
    (t) =>
      t.name === tag.name && (tag.value === undefined || tag.value === t.value),
  );
}

export interface QueryControl {
  cancelled?: () => boolean;
  yieldControl?: () => Promise<void>;
}

/** Build once for an immutable journal. Result IDs refer to the original
 * transaction array and stay with the worker for register pagination. */
export function createReportIndex(journal: Journal) {
  assertValid(journal);
  const classify = createAccountTypeResolver(journal);
  const index = journal.transactions
    .map((t, id) => ({
      id,
      text: `${t.description} ${t.code} ${t.postings.map((p) => (p.accountAlias ? `${p.account} ${p.accountAlias.originalAccount}` : p.account)).join(' ')}`.toLowerCase(),
    }))
    .sort((a, b) =>
      journal.transactions[b.id]!.date.localeCompare(
        journal.transactions[a.id]!.date,
      ),
    );
  const commodities = new Set<string>(),
    months = new Set<string>();
  let hasVirtualPostings = false;
  for (const transaction of journal.transactions)
    for (const posting of transaction.postings) {
      if (posting.virtual) hasVirtualPostings = true;
      commodities.add(posting.amount.commodity);
      months.add(effectivePostingDate(posting, transaction.date).slice(0, 7));
    }

  const availableMonths = [...months].sort();
  let resolveTags: ReturnType<typeof createPostingTagResolver> | undefined;
  // Both report accumulation and on-demand previews resolve the same posting
  // predicates, including tags inherited from declarations in this journal.
  function matchesScope(
    p: Posting,
    t: Transaction,
    filters: Filters,
    requiredTag: TagFilter | undefined,
  ) {
    if (!matchesPosting(p, t.date, filters, t.status)) return false;
    if (!requiredTag) return true;
    resolveTags ??= createPostingTagResolver(journal);
    return !!hasTag(resolveTags(p), requiredTag);
  }

  function postingPreview(id: number, filters: Filters, limit: number) {
    const t = journal.transactions[id]!;
    const requiredTag =
      filters.tag && !hasTag(t.tags, filters.tag) ? filters.tag : undefined;
    const indices: number[] = [];
    let count = 0;
    for (let i = 0; i < t.postings.length; i++) {
      if (!matchesScope(t.postings[i]!, t, filters, requiredTag)) continue;
      if (count++ < limit) indices.push(i);
    }
    return { indices, count };
  }

  async function query(
    request: ReportQuery,
    control: QueryControl = {},
  ): Promise<{ report: Report; matches: number[] } | null> {
    // A caller may reuse and edit a query object while a worker yields.
    const filters = { ...request };
    const tag = request.tag ? { ...request.tag } : undefined;
    if (filters.month) monthBounds(filters.month);
    const invalidAmount = amountRangeError(filters.minimum, filters.maximum);
    if (invalidAmount) throw new InvalidAmountRangeError(invalidAmount);
    const description = filters.description?.toLowerCase();
    const payee = filters.payee?.toLowerCase();
    const invalidRange = dateRangeError(filters.dateFrom, filters.dateTo);
    if (invalidRange) {
      throw new InvalidDateRangeError(invalidRange);
    }
    const matches: number[] = [],
      categories = new Map<string, string>(),
      incomeAccounts = new Map<string, string>(),
      monthly = new Map<string, string>(),
      monthlyIncome = new Map<string, string>();
    let income = '0',
      spending = '0';
    const previous = previousPeriodFilters(filters);
    let previousIncome = '0',
      previousSpending = '0',
      previousCount = 0;
    const search = filters.query.toLowerCase();
    for (let i = 0; i < index.length; i++) {
      if (i % 8192 === 0) {
        if (control.yieldControl) await control.yieldControl();
        if (control.cancelled?.()) return null;
      }
      const entry = index[i]!,
        t = journal.transactions[entry.id]!;
      if (!entry.text.includes(search)) continue;
      if (filters.source && t.source.file !== filters.source) continue;
      if (description && !t.description.toLowerCase().includes(description))
        continue;
      if (
        payee &&
        splitDescription(t.description).payee.toLowerCase() !== payee
      )
        continue;
      const requiredTag = tag && !hasTag(t.tags, tag) ? tag : undefined;
      let currentMatches = false;
      let previousMatches = false;
      for (const p of t.postings) {
        const inCurrent = matchesScope(p, t, filters, requiredTag);
        const inPrevious =
          previous && matchesScope(p, t, previous, requiredTag);
        if (!inCurrent && !inPrevious) continue;
        if (inCurrent) currentMatches = true;
        if (inPrevious) previousMatches = true;
        const type = classify(p.account).type;
        if (inPrevious) {
          if (type === 'X')
            previousSpending = add(previousSpending, p.amount.quantity);
          if (matchesAccountType(type, 'R'))
            previousIncome = add(previousIncome, p.amount.quantity);
        }
        if (!inCurrent) continue;
        if (type === 'X') {
          spending = add(spending, p.amount.quantity);
          categories.set(
            p.account,
            add(categories.get(p.account) ?? '0', p.amount.quantity),
          );
          const month = effectivePostingDate(p, t.date).slice(0, 7);
          monthly.set(month, add(monthly.get(month) ?? '0', p.amount.quantity));
        }
        if (matchesAccountType(type, 'R')) {
          income = add(income, p.amount.quantity);
          const month = effectivePostingDate(p, t.date).slice(0, 7);
          monthlyIncome.set(
            month,
            add(monthlyIncome.get(month) ?? '0', p.amount.quantity),
          );
          incomeAccounts.set(
            p.account,
            add(incomeAccounts.get(p.account) ?? '0', p.amount.quantity),
          );
        }
      }
      if (currentMatches) matches.push(entry.id);
      if (previousMatches) previousCount++;
    }
    if (control.cancelled?.()) return null;

    const shownIncome = negate(income);
    const shownPreviousIncome = negate(previousIncome);
    const scopedMonths = availableMonths.filter(
      (month) =>
        (!filters.month || month === filters.month) &&
        (!filters.dateFrom || month >= filters.dateFrom.slice(0, 7)) &&
        (!filters.dateTo || month <= filters.dateTo.slice(0, 7)),
    );
    const report: Report = {
      commodity: filters.commodity,
      ...(previous
        ? {
            comparison: {
              month: filters.month,
              previousMonth: previous.month,
              dateFrom: filters.dateFrom,
              dateTo: filters.dateTo,
              previousDateFrom: previous.dateFrom,
              previousDateTo: previous.dateTo,
              income: shownPreviousIncome,
              spending: previousSpending,
              count: previousCount,
              incomeChange: add(shownIncome, negate(shownPreviousIncome)),
              spendingChange: add(spending, negate(previousSpending)),
              countChange: matches.length - previousCount,
            },
          }
        : {}),
      count: matches.length,
      income: shownIncome,
      spending,
      categories: [...categories].sort((a, b) => compare(b[1], a[1])),
      incomeAccounts: [...incomeAccounts]
        .map(([account, quantity]): [string, string] => [
          account,
          negate(quantity),
        ])
        .sort((a, b) => compare(b[1], a[1])),
      monthly: scopedMonths.map((month) => ({
        month,
        value: monthly.get(month) ?? '0',
      })),
      monthlySurplus: scopedMonths.map((month) => ({
        month,
        value: negate(
          add(monthlyIncome.get(month) ?? '0', monthly.get(month) ?? '0'),
        ),
      })),
      monthlyIncome: scopedMonths.map((month) => ({
        month,
        value: negate(monthlyIncome.get(month) ?? '0'),
      })),
    };
    return { report, matches };
  }
  return {
    query,
    postingPreview,
    classify,
    months: availableMonths,
    commodities: [...commodities].sort(),
    hasVirtualPostings,
  };
}
