import { SourceExcerptIndex } from './source-excerpt';
import {
  AccountExplorer,
  type AccountAction,
  type AccountMode,
} from './account-view';
import {
  add,
  compare,
  negate,
  effectivePostingDate,
  accountHierarchy,
  createAccountTypeResolver,
  createPostingTagResolver,
  type Tag,
  matchesAccountType,
  type AccountClassification,
  parseJournal,
  splitDescription,
  type Diagnostic,
  type Journal,
  type Source,
  type Transaction,
} from '@jledger/core';

import {
  dateRangeError,
  InvalidDateRangeError,
  matchesPosting,
  previousPeriodFilters,
  type Filters,
} from './report-filters';
export type { Filters } from './report-filters';
export interface Summary {
  fallbackYear?: string;
  names: string[];
  diagnostics: Diagnostic[];
  diagnosticCount: number;
  transactionCount: number;
  priceCount?: number;
  hasWildcardIncludes?: boolean;
  hasVirtualPostings: boolean;
  accountCount: number;
  accountRollupCount: number;
  commodities: string[];
  months: string[];
}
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
export interface Row extends Transaction {
  id: number;
}
interface DetailTag extends Tag {
  postingIndex?: number;
  inherited?: boolean;
}
export interface Detail extends Row {
  detailTags: DetailTag[];
  tagsTruncated: boolean;
  descriptionParts?: ReturnType<typeof splitDescription>;
  excerpt: string;
  postingTypes: AccountClassification[];
}
const MAX_DETAIL_TAGS = 50;

// Keep both explicit and inherited tags out of register windows. Never strip
// tags from the worker's underlying journal when preparing a message.
function registerRow(transaction: Transaction, id: number): Row {
  const row = { ...transaction, id };
  delete row.tags;
  if (row.postings.some((p) => p.tags)) {
    row.postings = row.postings.map((p) => {
      if (!p.tags) return p;
      const copy = { ...p };
      delete copy.tags;
      return copy;
    });
  }
  return row;
}

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Lives exclusively in the worker in production; the UI receives summaries and visible rows. */
export class JournalEngine {
  private journal: Journal = {
    transactions: [],
    sources: [],
    diagnostics: [],
    accountDeclarations: [],
    prices: [],
    metadataDeclarations: [],
  };
  private accounts = new AccountExplorer({ direct: [], inclusive: [] });
  private classify: ((account: string) => AccountClassification) | undefined;
  private resolveTags: ReturnType<typeof createPostingTagResolver> | undefined;
  private index: { id: number; text: string }[] = [];
  private matches: number[] = [];
  private excerpts = new Map<string, SourceExcerptIndex>();
  summary: Summary = {
    names: [],
    diagnostics: [],
    diagnosticCount: 0,
    transactionCount: 0,
    hasVirtualPostings: false,
    accountCount: 0,
    accountRollupCount: 0,
    commodities: [],
    months: [],
  };

  load(sources: Source[]): Summary {
    // Compute before committing: a hierarchy limit must not mix new transactions
    // with the previous journal's summary or result IDs after a failed import.
    const defaultYear = String(new Date().getFullYear()).padStart(4, '0');
    const journal = parseJournal(sources, { defaultYear });
    const valid = !journal.diagnostics.length;
    const hierarchy = valid
      ? accountHierarchy(journal)
      : { direct: [], inclusive: [] };
    const accounts = new AccountExplorer(hierarchy);
    const classify = valid ? createAccountTypeResolver(journal) : undefined;
    const index = valid
      ? journal.transactions
          .map((t, id) => ({
            id,
            text: `${t.description} ${t.code} ${t.postings.map((p) => (p.accountAlias ? `${p.account} ${p.accountAlias.originalAccount}` : p.account)).join(' ')}`.toLowerCase(),
          }))
          .sort((a, b) =>
            journal.transactions[b.id]!.date.localeCompare(
              journal.transactions[a.id]!.date,
            ),
          )
      : [];
    const commodities = new Set<string>(),
      months = new Set<string>();
    let hasVirtualPostings = false;
    for (const transaction of journal.transactions)
      for (const posting of transaction.postings) {
        if (posting.virtual) hasVirtualPostings = true;
        commodities.add(posting.amount.commodity);
        months.add(effectivePostingDate(posting, transaction.date).slice(0, 7));
      }
    const summary: Summary = {
      ...(journal.transactions.some((t) => t.fallbackYear) ||
      journal.prices.some((p) => p.fallbackYear)
        ? { fallbackYear: defaultYear }
        : {}),
      names: sources.map((s) => s.name),
      diagnostics: journal.diagnostics.slice(0, 200),
      diagnosticCount: journal.diagnostics.length,
      transactionCount: journal.transactions.length,
      priceCount: journal.prices.length,
      hasWildcardIncludes: !!journal.hasWildcardIncludes,
      hasVirtualPostings,
      accountCount: hierarchy.direct.length,
      accountRollupCount: hierarchy.inclusive.length,
      commodities: [...commodities].sort(),
      months: [...months].sort(),
    };
    this.journal = journal;
    this.excerpts.clear();
    this.accounts = accounts;
    this.classify = classify;
    this.resolveTags = undefined;
    this.index = index;
    this.matches = [];
    this.summary = summary;
    return summary;
  }

  configureAccounts(mode: AccountMode, action?: AccountAction) {
    return this.accounts.configure(mode, action);
  }
  accountRows(start: number, end: number) {
    return this.accounts.rows(start, end);
  }

  async query(
    filters: Filters,
    cancelled = () => false,
  ): Promise<Report | null> {
    const invalidRange = dateRangeError(filters.dateFrom, filters.dateTo);
    if (invalidRange) {
      this.matches = [];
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
    const query = filters.query.toLowerCase();
    for (let i = 0; i < this.index.length; i++) {
      if (i % 8192 === 0) {
        await pause();
        if (cancelled()) return null;
      }
      const entry = this.index[i]!,
        t = this.journal.transactions[entry.id]!;
      if (!entry.text.includes(query)) continue;
      const currentMatches = t.postings.some((p) =>
        matchesPosting(p, t.date, filters, t.status),
      );
      const previousMatches =
        previous &&
        t.postings.some((p) => matchesPosting(p, t.date, previous, t.status));
      if (!currentMatches && !previousMatches) continue;
      if (currentMatches) matches.push(entry.id);
      if (previousMatches) previousCount++;
      for (const p of t.postings) {
        const inCurrent =
          currentMatches && matchesPosting(p, t.date, filters, t.status);
        const inPrevious =
          previousMatches && matchesPosting(p, t.date, previous!, t.status);
        if (!inCurrent && !inPrevious) continue;
        const type = this.classify!(p.account).type;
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
    }
    if (cancelled()) return null;
    this.matches = matches;
    const shownIncome = negate(income);
    const shownPreviousIncome = negate(previousIncome);
    const scopedMonths = this.summary.months.filter(
      (month) =>
        (!filters.month || month === filters.month) &&
        (!filters.dateFrom || month >= filters.dateFrom.slice(0, 7)) &&
        (!filters.dateTo || month <= filters.dateTo.slice(0, 7)),
    );
    return {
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
  }

  rows(start: number, end: number): Row[] {
    return this.matches
      .slice(Math.max(0, start), Math.max(0, end))
      .map((id) => registerRow(this.journal.transactions[id]!, id));
  }
  detail(id: number): Detail | null {
    const t = this.journal.transactions[id];
    if (!t || !this.classify) return null;
    let excerptIndex = this.excerpts.get(t.source.file);
    if (!excerptIndex) {
      const source = this.journal.sources.find((s) => s.name === t.source.file);
      if (source) {
        excerptIndex = new SourceExcerptIndex(source.text);
        this.excerpts.set(t.source.file, excerptIndex);
      }
    }
    // A single declaration may contribute many tags to many postings. Keep a
    // single budget across transaction, explicit posting and account tags.
    const detailTags: DetailTag[] = t.tags?.slice(0, MAX_DETAIL_TAGS) ?? [];
    let tagsTruncated = (t.tags?.length ?? 0) > MAX_DETAIL_TAGS;
    this.resolveTags ??= createPostingTagResolver(this.journal);
    for (let i = 0; !tagsTruncated && i < t.postings.length; i++) {
      const posting = t.postings[i]!;
      const tags = this.resolveTags(
        posting,
        MAX_DETAIL_TAGS - detailTags.length + 1,
      );
      for (const tag of tags) {
        if (detailTags.length === MAX_DETAIL_TAGS) {
          tagsTruncated = true;
          break;
        }
        detailTags.push({
          ...tag,
          postingIndex: i,
          inherited: !posting.tags?.includes(tag),
        });
      }
    }
    return {
      ...registerRow(t, id),
      detailTags,
      tagsTruncated,
      ...(t.description.includes('|')
        ? { descriptionParts: splitDescription(t.description) }
        : {}),
      postingTypes: t.postings.map((posting) =>
        this.classify!(posting.account),
      ),
      excerpt: excerptIndex
        ? excerptIndex.excerpt(
            t.source.line,
            t.postings.reduce(
              (end, posting) =>
                Math.max(
                  end,
                  posting.source.line,
                  posting.dateSource?.line ?? 0,
                  posting.date2Source?.line ?? 0,
                  posting.tags?.at(-1)?.source.line ?? 0,
                ),
              t.source.line,
            ),
          )
        : '',
    };
  }
}
