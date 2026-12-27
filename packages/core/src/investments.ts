import {
  add,
  compare,
  isZero,
  multiply,
  negate,
  percentage,
} from './decimal.js';
import { createPriceLookup } from './prices.js';
import type { Journal } from './index.js';
import type { StatementUnit } from './statements.js';

type Metric = string | null;
function sum(a: Metric, b: Metric): Metric {
  return a === null || b === null ? null : add(a, b);
}
function value(units: string, price: string | undefined): Metric {
  return isZero(units)
    ? '0'
    : price === undefined
      ? null
      : multiply(units, price);
}

// Reprice the same opening basket at the two closes. Changes in quantity
// belong to the closing portfolio, never to this price-only comparison.
export function investmentSnapshot(
  journal: Journal,
  units: StatementUnit[],
  from: string,
  through: string,
  target: string,
  mode: 'portfolio' | 'performance',
) {
  const lookup = createPriceLookup(journal);
  const before = new Date(from + 'T00:00:00Z');
  before.setUTCDate(before.getUTCDate() - 1);
  const previous = before.toISOString().slice(0, 10);
  let opening: Metric = '0',
    closing: Metric = '0',
    repriced: Metric = '0',
    excluded = 0;
  const rows = [];
  for (const unit of units) {
    const commodity = unit.commodity;
    let initial = '0';
    for (const p of unit.positions) {
      if (p.kind === 'asset' || p.kind === 'cash')
        initial = add(initial, p.opening);
      if (
        p.kind === 'unclassified' &&
        (!isZero(p.opening) || !isZero(p.closing))
      )
        excluded++;
    }
    const quantity = mode === 'portfolio' ? unit.assets : initial;
    if (isZero(quantity)) continue;
    const start =
      commodity === target ? undefined : lookup(commodity, target, previous);
    const end =
      commodity === target ? undefined : lookup(commodity, target, through);
    const base = value(
      initial,
      commodity === target ? '1' : start?.amount.quantity,
    );
    const mark = value(
      quantity,
      commodity === target ? '1' : end?.amount.quantity,
    );
    const impact =
      mark === null || base === null ? null : add(mark, negate(base));
    if (mode === 'performance') {
      opening = sum(opening, base);
      repriced = sum(repriced, mark);
    } else closing = sum(closing, mark);
    rows.push({
      commodity,
      quantity,
      mark,
      startDate: start?.date,
      endDate: end?.date,
      base: mode === 'performance' ? base : null,
      amount: mode === 'performance' ? impact : mark,
    });
  }
  rows.sort((a, b) =>
    a.amount === null
      ? b.amount === null
        ? 0
        : 1
      : b.amount === null
        ? -1
        : compare(b.amount, a.amount),
  );
  const change =
    repriced === null || opening === null
      ? null
      : add(repriced, negate(opening));
  return {
    mode,
    previous,
    opening,
    repriced,
    closing,
    change,
    rate:
      change === null || opening === null ? null : percentage(change, opening),
    excluded,
    rows,
  };
}
