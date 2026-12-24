import { spendingMix } from './overview.js';
import { annualSpending, annualStacks } from './annual.js';
import {
  budgetTargets,
  collectBudgetTargets,
  closestTarget,
  type BudgetRow,
} from './budget.js';
import { add, compare, isZero, negate, percentage } from './decimal.js';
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
  surplus: string;
  surplusChange: string;
  count: number;
  incomeChange: string;
  spendingChange: string;
  countChange: number;
}
interface ActivityDay {
  date: string;
  income: string;
  spending: string;
  count: number;
}

interface TagCount {
  name: string;
  value: string;
  count: number;
}

export interface Activity {
  tags?: { rows: TagCount[]; total: number; offset: number };
  calendar: { month: string; days: ActivityDay[] };
  payees: { name: string; spending: string; count: number }[];
  purchases: {
    id: number;
    description: string;
    date: string;
    spending: string;
  }[];
}

// Stable ties follow register order (newest header date, then source order).
// Keep at most ten candidates instead of sorting every transaction.
function rankSpending<T extends { spending: string }>(
  ranked: T[],
  candidate: T,
) {
  if (compare(candidate.spending, '0') <= 0) return;
  if (
    ranked.length === 10 &&
    compare(candidate.spending, ranked[9]!.spending) <= 0
  )
    return;
  let i = ranked.length;
  while (i > 0 && compare(candidate.spending, ranked[i - 1]!.spending) > 0) i--;
  ranked.splice(i, 0, candidate);
  if (ranked.length > 10) ranked.pop();
}

export interface Report {
  activity?: Activity;
  commodity: string;
  comparison?: PeriodComparison;
  count: number;
  income: string;
  spending: string;
  surplus: string;
  categories: [string, string][];
  incomeAccounts: [string, string][];
  savingsRate: string | null;
  mix: ReturnType<typeof spendingMix>;
  annualSurplus: { year: string; value: string }[];
  annualIncome: { year: string; value: string }[];
  stacks: ReturnType<typeof annualStacks>;
  annual: { year: string; value: string }[];
  monthly: { month: string; value: string }[];
  monthlyIncome: { month: string; value: string }[];
  monthlySurplus: { month: string; value: string }[];
}

/** Structured restrictions apply equally to the requested and previous periods. */
export type ReportQuery = Filters;

type TagFilter = NonNullable<Filters['tag']>;
function matchesTag(t: Tag, tag: TagFilter) {
  return (
    t.name === tag.name && (tag.value === undefined || tag.value === t.value)
  );
}

function hasTag(tags: readonly Tag[] | undefined, tag: TagFilter) {
  return tags?.some((t) => matchesTag(t, tag));
}

export const TAG_PAGE_SIZE = 10;
function tagCounts(
  options: { search: string; offset: number },
  filter: TagFilter | undefined,
) {
  const search = options.search.trim().toLowerCase();
  const requested = Number.isSafeInteger(options.offset)
    ? Math.max(0, options.offset)
    : 0;
  const groups = new Map<string, TagCount & { lastId: number }>();
  return {
    record(tags: readonly Tag[], id: number) {
      for (const t of tags) {
        if (filter && !matchesTag(t, filter)) continue;
        const { name, value } = t;
        if (
          search &&
          !name.toLowerCase().includes(search) &&
          !value.toLowerCase().includes(search)
        )
          continue;
        // Tag names cannot contain a colon. The entire remainder is the value.
        const key = name + ':' + value;
        const group = groups.get(key);
        if (!group) groups.set(key, { name, value, count: 1, lastId: id });
        else if (group.lastId !== id) {
          group.lastId = id;
          group.count++;
        }
      }
    },
    page() {
      const sorted = [...groups.values()].sort((a, b) => {
        if (a.count !== b.count) return b.count - a.count;
        if (a.name !== b.name) return a.name < b.name ? -1 : 1;
        return a.value === b.value ? 0 : a.value < b.value ? -1 : 1;
      });
      const total = sorted.length;
      const offset =
        Math.floor(
          Math.min(requested, Math.max(0, total - 1)) / TAG_PAGE_SIZE,
        ) * TAG_PAGE_SIZE;
      const rows = sorted
        .slice(offset, offset + TAG_PAGE_SIZE)
        .map(({ name, value, count }) => ({ name, value, count }));
      return { rows, total, offset };
    },
  };
}

export interface QueryControl {
  spendingStacks?: boolean;
  /** Enable Activity. Supply page options to also compute the tag directory. */
  activity?: boolean | { search: string; offset: number };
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
  const latestPostingDates = new Map<string, string>(),
    months = new Set<string>();
  // Count transactions, not individual splits or quantities across units.
  const everyday = new Map<string, { count: number; last: Transaction }>();
  let hasVirtualPostings = false;
  for (const transaction of journal.transactions)
    for (const posting of transaction.postings) {
      if (posting.virtual) hasVirtualPostings = true;
      const { commodity } = posting.amount;
      if (!posting.virtual) {
        const entry = everyday.get(commodity);
        if (entry?.last !== transaction) {
          const type = classify(posting.account).type;
          if (
            (type === 'X' || type === 'R') &&
            !isZero(posting.amount.quantity)
          )
            everyday.set(commodity, {
              count: (entry?.count ?? 0) + 1,
              last: transaction,
            });
        }
      }
      const date = effectivePostingDate(posting, transaction.date);
      if (date > (latestPostingDates.get(commodity) ?? ''))
        latestPostingDates.set(commodity, date);
      months.add(date.slice(0, 7));
    }

  const commodities = [...latestPostingDates.keys()].sort();
  let everydayCommodity: string | undefined;
  let mostTransactions = 0;
  for (const commodity of commodities) {
    const count = everyday.get(commodity)?.count ?? 0;
    if (count > mostTransactions) {
      everydayCommodity = commodity;
      mostTransactions = count;
    }
  }
  const availableMonths = [...months].sort();
  let resolveTags: ReturnType<typeof createPostingTagResolver> | undefined;
  let plan:
    | { month: string; commodity: string; targets: Map<string, BudgetRow> }
    | undefined;
  function cachedPlan(filters: Filters) {
    return plan &&
      plan.month === filters.budgetMonth &&
      plan.commodity === filters.commodity
      ? plan.targets
      : undefined;
  }
  // Both report accumulation and on-demand previews resolve the same posting
  // predicates, including tags inherited from declarations in this journal.
  function matchesScope(
    p: Posting,
    t: Transaction,
    filters: Filters,
    requiredTag: TagFilter | undefined,
    targets?: ReadonlyMap<string, BudgetRow>,
  ) {
    if (!matchesPosting(p, t.date, filters, t.status)) return false;
    if (
      targets &&
      (p.virtual ||
        classify(p.account).type !== 'X' ||
        closestTarget(targets, p.account)?.account !== filters.account)
    )
      return false;
    if (!requiredTag) return true;
    resolveTags ??= createPostingTagResolver(journal);
    return !!hasTag(resolveTags(p), requiredTag);
  }

  function postingPreview(id: number, filters: Filters, limit: number) {
    const t = journal.transactions[id]!;
    const requiredTag =
      filters.tag && !hasTag(t.tags, filters.tag) ? filters.tag : undefined;
    let targets = cachedPlan(filters);
    if (filters.budgetMonth && !targets) {
      const iterator = budgetTargets(
        journal,
        filters.budgetMonth,
        filters.commodity,
        classify,
      );
      let step = iterator.next();
      while (!step.done) step = iterator.next();
      targets = step.value;
      plan = {
        month: filters.budgetMonth,
        commodity: filters.commodity,
        targets,
      };
    }
    const indices: number[] = [];
    let count = 0;
    for (let i = 0; i < t.postings.length; i++) {
      if (!matchesScope(t.postings[i]!, t, filters, requiredTag, targets))
        continue;
      if (count++ < limit) indices.push(i);
    }
    return { indices, count };
  }

  async function query(
    request: ReportQuery,
    control: QueryControl = {},
  ): Promise<{
    report: Report;
    matches: number[];
    runningTotals: string[];
  } | null> {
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
    let targets = cachedPlan(filters);
    if (filters.budgetMonth && !targets) {
      const loaded = await collectBudgetTargets(
        journal,
        filters.budgetMonth,
        filters.commodity,
        classify,
        control,
      );
      if (!loaded) return null;
      targets = loaded;
      plan = {
        month: filters.budgetMonth,
        commodity: filters.commodity,
        targets,
      };
    }
    const runningTotals: string[] = [];
    const matches: number[] = [],
      byYear = new Map<string, Map<string, string>>(),
      categories = new Map<string, string>(),
      incomeAccounts = new Map<string, string>(),
      monthly = new Map<string, string>(),
      monthlyIncome = new Map<string, string>();
    const activity: Activity | undefined = control.activity
      ? {
          payees: [],
          purchases: [],
          calendar: { month: filters.month, days: [] },
        }
      : undefined;
    const counts =
      typeof control.activity === 'object'
        ? tagCounts(control.activity, tag)
        : undefined;
    const payees = activity && new Map<string, Activity['payees'][number]>();
    const days =
      activity && new Map<string, ActivityDay & { lastId: number }>();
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
      let transactionSpend: string | undefined;
      let change = '0';
      let currentMatches = false;
      let previousMatches = false;
      for (const p of t.postings) {
        const inCurrent = matchesScope(p, t, filters, requiredTag, targets);
        const inPrevious =
          previous && matchesScope(p, t, previous, requiredTag, targets);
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
        if (filters.account) change = add(change, p.amount.quantity);
        if (counts) {
          resolveTags ??= createPostingTagResolver(journal);
          counts.record(resolveTags(p), entry.id);
        }
        if (activity && days) {
          const date = effectivePostingDate(p, t.date);
          const month = date.slice(0, 7);
          const calendar = activity.calendar;
          // Posting dates can move forward even in descending header order.
          if (month > calendar.month) {
            days.clear();
            calendar.month = month;
          }
          if (month === calendar.month) {
            let day = days.get(date);
            if (!day) {
              day = { date, income: '0', spending: '0', count: 0, lastId: -1 };
              days.set(date, day);
            }
            if (day.lastId !== entry.id) {
              day.lastId = entry.id;
              day.count++;
            }
            if (type === 'X')
              day.spending = add(day.spending, p.amount.quantity);
            if (matchesAccountType(type, 'R'))
              day.income = add(day.income, negate(p.amount.quantity));
          }
        }
        if (type === 'X') {
          if (activity)
            transactionSpend = add(transactionSpend ?? '0', p.amount.quantity);
          spending = add(spending, p.amount.quantity);
          categories.set(
            p.account,
            add(categories.get(p.account) ?? '0', p.amount.quantity),
          );
          const month = effectivePostingDate(p, t.date).slice(0, 7);
          if (control.spendingStacks) {
            const year = month.slice(0, 4);
            let accounts = byYear.get(year);
            if (!accounts) byYear.set(year, (accounts = new Map()));
            accounts.set(
              p.account,
              add(accounts.get(p.account) ?? '0', p.amount.quantity),
            );
          }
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
      if (activity && payees && transactionSpend !== undefined) {
        rankSpending(activity.purchases, {
          id: entry.id,
          description: t.description,
          date: t.date,
          spending: transactionSpend,
        });
        // Group after summing the matching split so refunds reduce the net
        // and a single transaction contributes at most one visit.
        const name = splitDescription(t.description).payee;
        if (name) {
          const key = name.toLowerCase();
          const group = payees.get(key);
          if (group) {
            group.spending = add(group.spending, transactionSpend);
            group.count++;
          } else
            payees.set(key, { name, count: 1, spending: transactionSpend });
        }
      }
      if (currentMatches) {
        matches.push(entry.id);
        if (filters.account) runningTotals.push(change);
        if (t.tags) counts?.record(t.tags, entry.id);
      }
      if (previousMatches) previousCount++;
    }
    if (control.cancelled?.()) return null;

    // The register is newest first, but keeps source order within each date.
    // Reuse the per-transaction deltas for the final cumulative values.
    let cumulative = '0';
    for (let end = runningTotals.length; end > 0;) {
      let start = end - 1;
      const date = journal.transactions[matches[start]!]!.date;
      while (
        start > 0 &&
        journal.transactions[matches[start - 1]!]!.date === date
      )
        start--;
      for (let i = start; i < end; i++) {
        if (i % 8192 === 0) {
          if (control.yieldControl) await control.yieldControl();
          if (control.cancelled?.()) return null;
        }
        cumulative = add(cumulative, runningTotals[i]!);
        runningTotals[i] = cumulative;
      }
      end = start;
    }

    if (activity && payees && days) {
      if (counts) {
        if (control.yieldControl) await control.yieldControl();
        if (control.cancelled?.()) return null;
        activity.tags = counts.page();
      }
      activity.calendar.days = Array.from(
        days.values(),
        ({ date, income, spending, count }) => ({
          date,
          income,
          spending,
          count,
        }),
      ).sort((a, b) => a.date.localeCompare(b.date));
      let scanned = 0;
      for (const group of payees.values()) {
        if (++scanned % 8192 === 0) {
          if (control.yieldControl) await control.yieldControl();
          if (control.cancelled?.()) return null;
        }
        rankSpending(activity.payees, group);
      }
    }
    const shownIncome = negate(income);
    const shownPreviousIncome = negate(previousIncome);
    const surplus = add(shownIncome, negate(spending));
    const previousSurplus = add(shownPreviousIncome, negate(previousSpending));
    const scopedMonths = availableMonths.filter(
      (month) =>
        (!filters.month || month === filters.month) &&
        (!filters.dateFrom || month >= filters.dateFrom.slice(0, 7)) &&
        (!filters.dateTo || month <= filters.dateTo.slice(0, 7)),
    );
    const monthlyRows = scopedMonths.map((month) => ({
      month,
      value: monthly.get(month) ?? '0',
    }));
    const incomeRows = scopedMonths.map((month) => ({
      month,
      value: negate(monthlyIncome.get(month) ?? '0'),
    }));
    const monthlySurplus = scopedMonths.map((month) => ({
      month,
      value: negate(
        add(monthlyIncome.get(month) ?? '0', monthly.get(month) ?? '0'),
      ),
    }));
    const report: Report = {
      savingsRate: percentage(surplus, shownIncome),
      mix: spendingMix(categories, filters.account),
      annualIncome: annualSpending(incomeRows),
      ...(activity ? { activity } : {}),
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
              surplus: previousSurplus,
              surplusChange: add(surplus, negate(previousSurplus)),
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
      surplus,
      categories: [...categories].sort((a, b) => compare(b[1], a[1])),
      incomeAccounts: [...incomeAccounts]
        .map(([account, quantity]): [string, string] => [
          account,
          negate(quantity),
        ])
        .sort((a, b) => compare(b[1], a[1])),
      monthly: monthlyRows,
      stacks: annualStacks(byYear, categories, filters.account),
      annual: annualSpending(monthlyRows),
      monthlySurplus,
      annualSurplus: annualSpending(monthlySurplus),
      monthlyIncome: incomeRows,
    };
    return { report, matches, runningTotals };
  }
  return {
    query,
    postingPreview,
    classify,
    months: availableMonths,
    commodities,
    everydayCommodity,
    latestPostingDates,
    hasVirtualPostings,
  };
}
