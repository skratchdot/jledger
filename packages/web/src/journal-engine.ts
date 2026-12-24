import { SourceExcerptIndex } from './source-excerpt';
export type { SourcePage } from './source-excerpt';
import {
  AccountExplorer,
  type AccountAction,
  type AccountMode,
} from './account-view';
import {
  accountHierarchy,
  add,
  amountRangeError,
  InvalidAmountRangeError,
  financialStatements,
  investmentSnapshot,
  monthlyBudget,
  monthBounds,
  UnsupportedBudgetPeriodError,
  type BudgetRow,
  type StatementUnit,
  type ValuationLine,
  type Position,
  createReportIndex,
  type Report,
  type QueryControl,
  createPostingTagResolver,
  type Tag,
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
  type Filters,
} from './report-filters';
export type ActivityRequest = NonNullable<QueryControl['activity']>;
export type { Filters } from './report-filters';
export const STATEMENT_PAGE_SIZE = 20;
export const PRICE_PAGE_SIZE = 10;
export const BUDGET_PAGE_SIZE = 10;
export interface BudgetPage {
  rows: BudgetRow[];
  planned: string;
  actual: string;
  remaining: string;
  count: number;
  offset: number;
  error?: string;
}

type PositionGroup = 'assets' | 'liabilities';
type PositionSummary = Pick<Position, 'opening' | 'movement' | 'closing'> & {
  unclassified: number;
};
type Snapshot = ReturnType<typeof investmentSnapshot>;
export interface StatementRequest {
  investmentView?: Snapshot['mode'];
  positionGroup?: PositionGroup;
  budgetOffset?: number;
  currentPricesOnly?: boolean;
  priceOffset?: number;
  from: string;
  through: string;
  commodity: string;
  offset: number;
}
export interface StatementPage {
  investment?: Snapshot & { offset: number; count: number };
  positionSummary?: PositionSummary;
  budget?: BudgetPage;
  prices: ValuationLine[];
  priceOffset: number;
  priceCount: number;
  olderPrices: number;
  unit?: Omit<StatementUnit, 'positions'>;
  positions: Position[];
  count: number;
  offset: number;
  total: string | null;
  unpriced: number;
}
export interface Summary {
  fallbackYear?: string;
  names: string[];
  diagnostics: Diagnostic[];
  diagnosticCount: number;
  transactionCount: number;
  automaticRuleCount?: number;
  templateCount?: number;
  roundedCostCount?: number;
  priceCount?: number;
  hasWildcardIncludes?: boolean;
  hasVirtualPostings: boolean;
  accountCount: number;
  accountRollupCount: number;
  commodities: string[];
  everydayCommodity?: string;
  /** Valuation can also target currencies which only appear in P directives. */
  statementCommodities?: string[];
  investmentMonths?: string[];
  months: string[];
  latestPostingDates?: ReadonlyMap<string, string>;
}
export type { Report, PeriodComparison } from '@jledger/core';
interface IdentifiedTransaction extends Transaction {
  id: number;
}
export interface Row extends IdentifiedTransaction {
  runningTotal?: string | undefined;
  /** Original source indices of the three matching postings shown in the register. */
  matchingPostingIndices: number[];
  matchingPostingCount: number;
}
interface DetailTag extends Tag {
  postingIndex?: number;
  inherited?: boolean;
}
export interface Detail extends IdentifiedTransaction {
  detailTags: DetailTag[];
  tagsTruncated: boolean;
  descriptionParts?: ReturnType<typeof splitDescription>;
  excerpt: string;
  postingTypes: AccountClassification[];
}
const MAX_DETAIL_TAGS = 50;

// Keep both explicit and inherited tags out of register windows. Never strip
// tags from the worker's underlying journal when preparing a message.
function registerRow(
  transaction: Transaction,
  id: number,
  postings = transaction.postings,
): IdentifiedTransaction {
  const row = { ...transaction, id, postings };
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
  private index: ReturnType<typeof createReportIndex> | undefined;
  private matches: number[] = [];
  private runningTotals: string[] = [];
  private matchFilters: Filters | undefined;
  private queryRevision = 0;
  // Retain one selected unit and its price coverage in the worker so paging does not rescan the journal.
  private statementCache:
    | {
        key: string;
        investment?: Snapshot;
        budget?: BudgetPage;
        prices: ValuationLine[];
        olderPrices: number;
        unit: StatementUnit | undefined;
        group?: {
          name: PositionGroup;
          positions: Position[];
          totals: PositionSummary;
        };
        total: string | null;
        unpriced: number;
      }
    | undefined;
  private excerpts = new Map<number, SourceExcerptIndex>();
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
    const index = valid ? createReportIndex(journal) : undefined;
    const statementCommodities = new Set(index?.commodities);
    const investmentMonths = new Set(index?.months);
    const rules = journal.rules ?? [];
    const automaticRuleCount = rules.filter(
      (rule) => rule.kind === 'automatic-rule',
    ).length;
    if (valid)
      for (const price of journal.prices) {
        statementCommodities.add(price.amount.commodity);
        investmentMonths.add(price.date.slice(0, 7));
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
      automaticRuleCount,
      templateCount: rules.length - automaticRuleCount,
      roundedCostCount: journal.roundedCostCount ?? 0,
      priceCount: journal.prices.length,
      hasWildcardIncludes: !!journal.hasWildcardIncludes,
      hasVirtualPostings: index?.hasVirtualPostings ?? false,
      accountCount: hierarchy.direct.length,
      accountRollupCount: hierarchy.inclusive.length,
      commodities: index?.commodities ?? [],
      ...(index?.everydayCommodity !== undefined && {
        everydayCommodity: index.everydayCommodity,
      }),
      statementCommodities: [...statementCommodities],
      investmentMonths: [...investmentMonths].sort(),
      months: index?.months ?? [],
      ...(index && { latestPostingDates: index.latestPostingDates }),
    };
    this.journal = journal;
    this.statementCache = undefined;
    this.excerpts.clear();
    this.accounts = accounts;
    this.classify = index?.classify;
    this.resolveTags = undefined;
    this.index = index;
    this.matches = [];
    this.runningTotals = [];
    this.matchFilters = undefined;
    this.summary = summary;
    return summary;
  }

  private sourceIndex(fileIndex: number) {
    const source = this.journal.sources[fileIndex];
    if (!Number.isSafeInteger(fileIndex) || !source)
      throw new Error('Choose a source file.');
    let index = this.excerpts.get(fileIndex);
    if (!index) {
      index = new SourceExcerptIndex(source.text);
      this.excerpts.set(fileIndex, index);
    }
    return index;
  }

  async sourcePage(fileIndex: number, line: number, cancelled = () => false) {
    if (!Number.isSafeInteger(line) || line < 1)
      throw new Error('Enter a positive line number.');
    const journal = this.journal;
    const stale = () => journal !== this.journal || cancelled();
    const page = await this.sourceIndex(fileIndex).page(fileIndex, line, stale);
    return stale() ? null : page;
  }

  async statement(
    {
      from,
      through,
      commodity,
      offset,
      positionGroup,
      investmentView,
      currentPricesOnly = false,
      priceOffset = 0,
      budgetOffset = 0,
    }: StatementRequest,
    cancelled = () => false,
  ): Promise<StatementPage | null> {
    if (!Number.isSafeInteger(offset) || offset < 0)
      throw new RangeError('Choose a valid position offset.');
    if (cancelled()) return null;
    if (!Number.isSafeInteger(priceOffset) || priceOffset < 0)
      throw new RangeError('Choose a valid price offset.');
    if (!Number.isSafeInteger(budgetOffset) || budgetOffset < 0)
      throw new RangeError('Choose a valid budget offset.');
    const key = JSON.stringify([
      from,
      through,
      commodity,
      currentPricesOnly,
      investmentView,
    ]);
    let cached = this.statementCache;
    if (cached?.key !== key) {
      const journal = this.journal;
      const stale = () => journal !== this.journal || cancelled();
      const result = await financialStatements(
        journal,
        {
          from,
          through,
          valuation: {
            commodity,
            ...(currentPricesOnly && { earliestPriceDate: from }),
          },
        },
        {
          cancelled: stale,
          yieldControl: pause,
        },
      );
      if (!result || stale()) return null;
      let budget: BudgetPage | undefined;
      const month = from.slice(0, 7);
      if (
        this.summary.templateCount &&
        from.endsWith('-01') &&
        monthBounds(month).dateTo === through
      ) {
        try {
          const plan = await monthlyBudget(journal, month, commodity, {
            cancelled: stale,
            yieldControl: pause,
          });
          if (!plan || stale()) return null;
          budget = { ...plan, count: plan.rows.length, offset: 0 };
        } catch (cause) {
          if (!(cause instanceof UnsupportedBudgetPeriodError)) throw cause;
          budget = {
            rows: [],
            count: 0,
            offset: 0,
            planned: '0',
            actual: '0',
            remaining: '0',
            error: cause.message,
          };
        }
      }
      if (stale()) return null;
      const valuation = result.valuation!;
      const prices = valuation.lines.filter((line) => line.price || line.issue);
      cached = {
        key,
        ...(investmentView && {
          investment: investmentSnapshot(
            journal,
            result.units,
            from,
            through,
            commodity,
            investmentView,
          ),
        }),
        ...(budget && { budget }),
        prices,
        olderPrices: prices.reduce(
          (count, line) =>
            count + (line.price && line.price.date < from ? 1 : 0),
          0,
        ),
        unit: result.units.find((unit) => unit.commodity === commodity),
        total: valuation.total,
        unpriced: valuation.lines.reduce(
          (count, line) => count + (line.issue ? 1 : 0),
          0,
        ),
      };
      this.statementCache = cached;
    }
    const priceCount = cached.prices.length;
    const startPrice = Math.min(
      priceOffset,
      Math.floor(Math.max(0, priceCount - 1) / PRICE_PAGE_SIZE) *
        PRICE_PAGE_SIZE,
    );
    const plan = cached.budget;
    const startBudget = Math.min(
      budgetOffset,
      Math.floor(Math.max(0, (plan?.count ?? 0) - 1) / BUDGET_PAGE_SIZE) *
        BUDGET_PAGE_SIZE,
    );
    const investment = cached.investment;
    const first = Math.min(
      priceOffset,
      Math.floor(
        Math.max(0, (investment?.rows.length ?? 0) - 1) / PRICE_PAGE_SIZE,
      ) * PRICE_PAGE_SIZE,
    );
    const coverage = {
      ...(investment && {
        investment: {
          ...investment,
          offset: first,
          count: investment.rows.length,
          rows: investment.rows.slice(first, first + PRICE_PAGE_SIZE),
        },
      }),
      ...(plan && {
        budget: {
          ...plan,
          offset: startBudget,
          rows: plan.rows.slice(startBudget, startBudget + BUDGET_PAGE_SIZE),
        },
      }),
      total: cached.total,
      unpriced: cached.unpriced,
      olderPrices: cached.olderPrices,
      priceCount,
      priceOffset: startPrice,
      prices: cached.prices.slice(startPrice, startPrice + PRICE_PAGE_SIZE),
    };
    if (!cached.unit)
      return { positions: [], count: 0, offset: 0, ...coverage };
    const { positions: allPositions, ...unit } = cached.unit;
    // Group before slicing so every page shares the same period totals.
    // Keep the direct positions in the worker and reuse them while paging.
    if (positionGroup && cached.group?.name !== positionGroup) {
      const positions: Position[] = [];
      const totals: PositionSummary = {
        opening: '0',
        movement: '0',
        closing: unit[positionGroup],
        unclassified: 0,
      };
      let scanned = 0;
      for (const position of allPositions) {
        if (++scanned % 8192 === 0) {
          await pause();
          if (cancelled() || this.statementCache !== cached) return null;
        }
        if (position.kind === 'unclassified') {
          totals.unclassified++;
          continue;
        }
        if (
          (position.kind === 'liability') !==
          (positionGroup === 'liabilities')
        )
          continue;
        totals.opening = add(totals.opening, position.opening);
        totals.movement = add(totals.movement, position.movement);
        positions.push(position);
      }
      cached.group = { name: positionGroup, positions, totals };
    }
    const group = positionGroup ? cached.group : undefined;
    const positions = group?.positions ?? allPositions;
    const count = positions.length;
    const lastPage =
      Math.floor(Math.max(0, count - 1) / STATEMENT_PAGE_SIZE) *
      STATEMENT_PAGE_SIZE;
    const start = offset >= count ? lastPage : offset;
    return {
      unit,
      ...(group && { positionSummary: group.totals }),
      positions: positions.slice(start, start + STATEMENT_PAGE_SIZE),
      count,
      offset: start,
      ...coverage,
    };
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
    activity: ActivityRequest = false,
    spendingStacks = false,
  ): Promise<Report | null> {
    const revision = ++this.queryRevision;
    const invalidRange = dateRangeError(filters.dateFrom, filters.dateTo);
    const invalidAmount = amountRangeError(filters.minimum, filters.maximum);
    if (invalidRange || invalidAmount) {
      this.matches = [];
      this.runningTotals = [];
      this.matchFilters = undefined;
      if (invalidRange) throw new InvalidDateRangeError(invalidRange);
      throw new InvalidAmountRangeError(invalidAmount);
    }
    const index = this.index;
    if (!index)
      return {
        commodity: filters.commodity,
        count: 0,
        income: '0',
        spending: '0',
        surplus: '0',
        categories: [],
        incomeAccounts: [],
        monthly: [],
        annual: [],
        stacks: { keys: [], years: {}, other: false },
        annualIncome: [],
        annualSurplus: [],
        savingsRate: null,
        mix: { rows: [], total: '0' },
        monthlyIncome: [],
        monthlySurplus: [],
      };
    const snapshot = { ...filters, tag: filters.tag && { ...filters.tag } };
    const stale = () =>
      cancelled() || revision !== this.queryRevision || index !== this.index;
    const result = await index.query(snapshot, {
      activity,
      spendingStacks,
      cancelled: stale,
      yieldControl: pause,
    });
    if (!result || stale()) return null;
    this.matchFilters = snapshot;
    this.matches = result.matches;
    this.runningTotals = result.runningTotals;
    return result.report;
  }

  rows(start: number, end: number): Row[] {
    const filters = this.matchFilters;
    const index = this.index;
    if (!filters || !index) return [];
    return this.matches
      .slice(Math.max(0, start), Math.max(0, end))
      .map((id, offset) => {
        const tx = this.journal.transactions[id]!;
        const { indices, count } = index.postingPreview(id, filters, 3);
        return {
          ...registerRow(
            tx,
            id,
            indices.map((i) => tx.postings[i]!),
          ),
          runningTotal: this.runningTotals[Math.max(0, start) + offset],
          matchingPostingIndices: indices,
          matchingPostingCount: count,
        };
      });
  }
  detail(id: number): Detail | null {
    const t = this.journal.transactions[id];
    if (!t || !this.classify) return null;
    const fileIndex = this.journal.sources.findIndex(
      (s) => s.name === t.source.file,
    );
    const excerptIndex =
      fileIndex < 0 ? undefined : this.sourceIndex(fileIndex);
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
