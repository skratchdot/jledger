import { createAccountTypeResolver } from './account-types.js';
import { effectivePostingDate } from './dates.js';
import { add, negate } from './decimal.js';
import type { Journal } from './index.js';
import { monthBounds } from './report-filters.js';
import type { QueryControl } from './reports.js';

export class UnsupportedBudgetPeriodError extends Error {}

interface BudgetTotals {
  planned: string;
  actual: string;
  remaining: string;
}

export interface BudgetRow extends BudgetTotals {
  account: string;
}

export interface MonthlyBudget extends BudgetTotals {
  rows: BudgetRow[];
}

/** A target covers its own account and descendants without closer targets.
 * Templates stay separate from recorded postings, even in forecast months. */
export async function monthlyBudget(
  journal: Journal,
  month: string,
  commodity: string,
  control: QueryControl = {},
): Promise<MonthlyBudget | null> {
  const { dateFrom, dateTo } = monthBounds(month);
  if (control.cancelled?.()) return null;
  const classify = createAccountTypeResolver(journal);
  const targets = new Map<string, BudgetRow>();
  let scanned = 0;
  for (const rule of journal.rules ?? []) {
    if (scanned++ % 8192 === 0) {
      if (control.yieldControl) await control.yieldControl();
      if (control.cancelled?.()) return null;
    }
    if (
      rule.kind !== 'periodic-rule' ||
      rule.from > dateTo ||
      rule.to <= dateFrom
    )
      continue;
    for (const p of rule.postings) {
      if (scanned++ % 8192 === 0) {
        if (control.yieldControl) await control.yieldControl();
        if (control.cancelled?.()) return null;
      }
      if (p.amount.commodity !== commodity || classify(p.account).type !== 'X')
        continue;
      if (!rule.from.endsWith('-01') || !rule.to.endsWith('-01'))
        throw new UnsupportedBudgetPeriodError(
          `${rule.source.file}:${rule.source.line}: Monthly budgets require templates that start and end on the first day of a month.`,
        );
      const row = targets.get(p.account) ?? {
        account: p.account,
        planned: '0',
        actual: '0',
        remaining: '0',
      };
      row.planned = add(row.planned, p.amount.quantity);
      targets.set(p.account, row);
    }
  }
  if (!targets.size)
    return { rows: [], planned: '0', actual: '0', remaining: '0' };
  for (const t of journal.transactions) {
    for (const p of t.postings) {
      if (scanned++ % 8192 === 0) {
        if (control.yieldControl) await control.yieldControl();
        if (control.cancelled?.()) return null;
      }
      if (p.virtual || p.amount.commodity !== commodity) continue;
      const date = effectivePostingDate(p, t.date);
      if (date < dateFrom || date > dateTo || classify(p.account).type !== 'X')
        continue;
      let account = p.account;
      while (account) {
        const target = targets.get(account);
        if (target) {
          target.actual = add(target.actual, p.amount.quantity);
          break;
        }
        const colon = account.lastIndexOf(':');
        if (colon < 0) break;
        account = account.slice(0, colon);
      }
    }
  }
  let planned = '0',
    actual = '0';
  for (const row of targets.values()) {
    if (scanned++ % 8192 === 0) {
      if (control.yieldControl) await control.yieldControl();
      if (control.cancelled?.()) return null;
    }
    row.remaining = add(row.planned, negate(row.actual));
    planned = add(planned, row.planned);
    actual = add(actual, row.actual);
  }
  return {
    rows: [...targets.values()],
    planned,
    actual,
    remaining: add(planned, negate(actual)),
  };
}
