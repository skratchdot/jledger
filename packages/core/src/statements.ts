import {
  createAccountTypeResolver,
  matchesAccountType,
} from './account-types.js';
import { effectivePostingDate, parseFullDate } from './dates.js';
import { add, isZero, multiply, negate } from './decimal.js';
import { compareNames } from './name-order.js';
import { createPriceLookup, type MarketPrice } from './prices.js';
import { dateRangeError, InvalidDateRangeError } from './report-filters.js';
import type { QueryControl } from './reports.js';
import { assertValid, type Journal } from './index.js';

export interface StatementOptions {
  /** Inclusive cash movement period. Holdings include earlier history. */
  from: string;
  through: string;
  realOnly?: boolean;
  valuation?: { commodity: string; earliestPriceDate?: string };
}
export interface Position {
  account: string;
  kind: 'cash' | 'asset' | 'liability' | 'unclassified';
  opening: string;
  movement: string;
  closing: string;
}
export interface StatementUnit {
  commodity: string;
  positions: Position[];
  assets: string;
  liabilities: string;
  net: string;
  cash: { opening: string; movement: string; closing: string };
}
export interface ValuationLine {
  commodity: string;
  net: string;
  price?: MarketPrice;
  value?: string;
  issue?: 'missing' | 'stale' | 'unclassified';
}
export interface Statements {
  units: StatementUnit[];
  valuation?: {
    commodity: string;
    lines: ValuationLine[];
    total: string | null;
  };
}

/** Per-commodity balance sheet and cash movement, by direct account.
 * Liability balances use the amount owed as the positive display sign. */
export async function financialStatements(
  journal: Journal,
  options: StatementOptions,
  control: QueryControl = {},
): Promise<Statements | null> {
  assertValid(journal);
  const { from, through, realOnly } = options;
  const valuation = options.valuation && { ...options.valuation };
  const error = dateRangeError(from, through);
  if (error || !from || !through)
    throw new InvalidDateRangeError(
      error || 'Choose both dates for the cash flow period.',
    );
  const minimum = valuation?.earliestPriceDate;
  if (
    minimum !== undefined &&
    (parseFullDate(minimum) !== minimum || minimum > through)
  )
    throw new InvalidDateRangeError(
      'Choose a valid earliest price date on or before the statement date.',
    );
  const classify = createAccountTypeResolver(journal);
  const groups = new Map<string, Map<string, Position>>();
  let scanned = 0;
  for (const transaction of journal.transactions)
    for (const p of transaction.postings) {
      if (scanned++ % 8192 === 0) {
        if (control.yieldControl) await control.yieldControl();
        if (control.cancelled?.()) return null;
      }
      if (realOnly && p.virtual) continue;
      const date = effectivePostingDate(p, transaction.date);
      if (date > through) continue;
      const type = classify(p.account).type;
      if (type !== null && type !== 'L' && !matchesAccountType(type, 'A'))
        continue;
      const { commodity, quantity } = p.amount;
      let accounts = groups.get(commodity);
      if (!accounts) {
        accounts = new Map();
        groups.set(commodity, accounts);
      }
      let position = accounts.get(p.account);
      if (!position) {
        position = {
          account: p.account,
          kind:
            type === 'C'
              ? 'cash'
              : type === 'L'
                ? 'liability'
                : type === 'A'
                  ? 'asset'
                  : 'unclassified',
          opening: '0',
          movement: '0',
          closing: '0',
        };
        accounts.set(p.account, position);
      }
      const key = date < from ? 'opening' : 'movement';
      position[key] = add(
        position[key],
        type === 'L' ? negate(quantity) : quantity,
      );
    }
  if (control.cancelled?.()) return null;
  const units: StatementUnit[] = [];
  for (const [commodity, accounts] of groups) {
    const positions = [...accounts.values()].sort((a, b) =>
      compareNames(a.account, b.account),
    );
    const cash = { opening: '0', movement: '0', closing: '0' };
    let assets = '0',
      liabilities = '0';
    for (const p of positions) {
      p.closing = add(p.opening, p.movement);
      if (p.kind === 'unclassified') continue;
      if (p.kind === 'liability') liabilities = add(liabilities, p.closing);
      else assets = add(assets, p.closing);
      if (p.kind === 'cash') {
        cash.opening = add(cash.opening, p.opening);
        cash.movement = add(cash.movement, p.movement);
        cash.closing = add(cash.closing, p.closing);
      }
    }
    units.push({
      commodity,
      positions,
      cash,
      assets,
      liabilities,
      net: add(assets, negate(liabilities)),
    });
  }
  units.sort((a, b) => compareNames(a.commodity, b.commodity));
  if (!valuation) return { units };
  const lookup = createPriceLookup(journal);
  const lines: ValuationLine[] = [];
  let total: string | null = '0';
  for (const { commodity, positions, net } of units) {
    const line: ValuationLine = { commodity, net };
    if (positions.some((p) => p.kind === 'unclassified' && !isZero(p.closing)))
      line.issue = 'unclassified';
    else if (commodity === valuation.commodity || isZero(net)) line.value = net;
    else {
      const price = lookup(commodity, valuation.commodity, through);
      if (!price) line.issue = 'missing';
      else {
        line.price = price;
        if (minimum && price.date < minimum) line.issue = 'stale';
        else line.value = multiply(net, price.amount.quantity);
      }
    }
    if (line.value === undefined) total = null;
    else if (total !== null) total = add(total, line.value);
    lines.push(line);
  }
  return { units, valuation: { commodity: valuation.commodity, lines, total } };
}
