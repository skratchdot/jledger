import { compare } from './decimal.js';
import {
  effectivePostingDate,
  effectivePostingStatus,
  type Posting,
  type Status,
} from './index.js';

export interface Filters {
  query: string;
  account: string;
  month: string;
  dateFrom: string;
  dateTo: string;
  commodity: string;
  status: string;
  /** Exclude parenthesized and bracketed postings from report and register matches. */
  realOnly?: boolean;
  /** Attribute real expenses to account using this month's plan, even for comparison dates. */
  budgetMonth?: string | undefined;
  payee?: string | undefined;
  description?: string | undefined;
  source?: string | undefined;
  excludeAccount?: string | undefined;
  minimum?: string | undefined;
  maximum?: string | undefined;
  tag?: { name: string; value?: string } | undefined;
}
export type PostingFilters = Pick<
  Filters,
  | 'account'
  | 'commodity'
  | 'month'
  | 'dateFrom'
  | 'dateTo'
  | 'status'
  | 'realOnly'
  | 'excludeAccount'
  | 'minimum'
  | 'maximum'
>;

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value
  );
}

export class InvalidAmountRangeError extends RangeError {}

/** Signed, inclusive bounds in original units. A cleared input removes that bound. */
export function amountRangeError(minimum?: string, maximum?: string): string {
  const decimal = /^[+-]?\d+(?:\.\d+)?$/;
  if (minimum && !decimal.test(minimum))
    return 'Enter a decimal minimum amount, such as -12.50.';
  if (maximum && !decimal.test(maximum))
    return 'Enter a decimal maximum amount, such as 12.50.';
  if (minimum && maximum && compare(minimum, maximum) > 0)
    return 'Minimum amount must not exceed maximum amount.';
  return '';
}

export class InvalidDateRangeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidDateRangeError';
  }
}

/** Validate report configuration independently of the journal's accounting validity. */
export function dateRangeError(from: string, through: string): string {
  if (from && !isIsoDate(from)) return 'Choose a valid From date.';
  if (through && !isIsoDate(through)) return 'Choose a valid Through date.';
  if (from && through && from > through)
    return 'From date must be on or before Through date.';
  return '';
}

/** Month shortcuts use calendar bounds without local time or DST conversions. */
export function monthBounds(month: string): {
  dateFrom: string;
  dateTo: string;
} {
  if (!/^\d{4}-\d{2}$/.test(month) || !isIsoDate(`${month}-01`))
    throw new Error('Choose a valid month.');
  const last = new Date(`${month}-01T00:00:00Z`);
  last.setUTCMonth(last.getUTCMonth() + 1);
  last.setUTCDate(0);
  return { dateFrom: `${month}-01`, dateTo: last.toISOString().slice(0, 10) };
}

export const matchesAccount = (account: string, filter: string) =>
  !filter || account === filter || account.startsWith(`${filter}:`);

/** The same posting must match every posting-scoped filter. Bounds are inclusive. */
export function matchesPosting(
  posting: Posting,
  transactionDate: string,
  filters: PostingFilters,
  transactionStatus: Status,
): boolean {
  if (
    (filters.realOnly && posting.virtual) ||
    posting.amount.commodity !== filters.commodity ||
    !matchesAccount(posting.account, filters.account) ||
    (filters.excludeAccount &&
      matchesAccount(posting.account, filters.excludeAccount)) ||
    (filters.status !== 'all' &&
      effectivePostingStatus(posting, transactionStatus) !== filters.status)
  )
    return false;
  const date = effectivePostingDate(posting, transactionDate);
  return (
    (!filters.month || date.startsWith(filters.month)) &&
    (!filters.dateFrom || date >= filters.dateFrom) &&
    (!filters.dateTo || date <= filters.dateTo) &&
    (!filters.minimum ||
      compare(posting.amount.quantity, filters.minimum) >= 0) &&
    (!filters.maximum || compare(posting.amount.quantity, filters.maximum) <= 0)
  );
}

/** Compare whole calendar months only, keeping every non-date filter unchanged. */
export function previousMonthFilters(filters: Filters): Filters | null {
  if (
    !filters.month ||
    filters.month.startsWith('0000-') ||
    filters.month === '0001-01'
  )
    return null;
  let bounds: ReturnType<typeof monthBounds>;
  try {
    bounds = monthBounds(filters.month);
  } catch {
    return null;
  }
  if (
    (filters.dateFrom && filters.dateFrom > bounds.dateFrom) ||
    (filters.dateTo && filters.dateTo < bounds.dateTo)
  )
    return null;
  const previous = new Date(`${filters.month}-01T00:00:00Z`);
  previous.setUTCMonth(previous.getUTCMonth() - 1);
  const month = previous.toISOString().slice(0, 7);
  return { ...filters, month, ...monthBounds(month) };
}

/** Closed custom ranges compare equal UTC calendar-day counts, immediately before. */
export function previousPeriodFilters(filters: Filters): Filters | null {
  if (filters.month) return previousMonthFilters(filters);
  const { dateFrom, dateTo } = filters;
  if (!dateFrom || !dateTo || dateRangeError(dateFrom, dateTo)) return null;
  const day = 86400000;
  const start = Date.parse(`${dateFrom}T00:00:00Z`);
  const end = Date.parse(`${dateTo}T00:00:00Z`);
  const previousStart = start - (end - start + day);
  if (previousStart < Date.parse('0001-01-01T00:00:00Z')) return null;
  return {
    ...filters,
    dateFrom: new Date(previousStart).toISOString().slice(0, 10),
    dateTo: new Date(start - day).toISOString().slice(0, 10),
  };
}
