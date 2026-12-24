import { add, isZero, negate } from './decimal.js';
import { effectivePostingDate } from './dates.js';
import type {
  Amount,
  Diagnostic,
  Location,
  Posting,
  Transaction,
} from './index.js';

type PendingPosting = Omit<Posting, 'amount'> & { amount: Amount | null };
export type AssignmentTransaction = Omit<Transaction, 'postings'> & {
  postings: PendingPosting[];
};

/**
 * Run only for journals with assignments. An ordinary transaction can have
 * postings on different days, so replay its individual contributions. A
 * transaction with assignments is solved as a group on its header date.
 * Stable date sorting preserves expanded source order for ties.
 */
export function resolveAssignments(
  transactions: Transaction[],
  assignments: AssignmentTransaction[],
): Diagnostic[] {
  const pending = new Set(assignments);
  interface Scope {
    amounts: Map<string, string>;
    // Only total assignments need every commodity and a nonzero index.
    nonzero?: Set<string>;
  }
  const direct = new Map<string, Scope>();
  const inclusive = new Map<string, Scope>();
  const scopesFor = (posting: PendingPosting) =>
    posting.balanceAssertionInclusive ? inclusive : direct;
  for (const transaction of assignments) {
    for (const posting of transaction.postings) {
      if (posting.amount || !posting.balanceAssertion) continue;
      const scopes = scopesFor(posting);
      let scope = scopes.get(posting.account);
      if (!scope) {
        scope = { amounts: new Map() };
        scopes.set(posting.account, scope);
      }
      scope.amounts.set(posting.balanceAssertion.commodity, '0');
      if (posting.balanceAssertionTotal) scope.nonzero ??= new Set();
    }
  }

  // A child can contribute to several assigned ancestors. Index each account
  // once and apply each original posting directly to every matching scope.
  const targets = new Map<string, Scope[]>();
  function targetsFor(account: string): Scope[] {
    const cached = targets.get(account);
    if (cached) return cached;
    const result: Scope[] = [];
    const own = direct.get(account);
    if (own) result.push(own);
    if (inclusive.size) {
      let path = account;
      while (path) {
        const scope = inclusive.get(path);
        if (scope) result.push(scope);
        const separator = path.lastIndexOf(':');
        if (separator < 0) break;
        path = path.slice(0, separator);
      }
    }
    targets.set(account, result);
    return result;
  }
  const events: ({ date: string } & (
    | { posting: Posting }
    | { transaction: AssignmentTransaction }
  ))[] = [];
  for (const transaction of transactions) {
    if (pending.has(transaction)) {
      events.push({ date: transaction.date, transaction });
    } else {
      for (const posting of transaction.postings) {
        if (
          targetsFor(posting.account).some(
            (scope) =>
              scope.nonzero || scope.amounts.has(posting.amount.commodity),
          )
        ) {
          events.push({
            date: effectivePostingDate(posting, transaction.date),
            posting,
          });
        }
      }
    }
  }
  events.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  function apply(account: string, { commodity, quantity }: Amount) {
    for (const { amounts, nonzero } of targetsFor(account)) {
      if (!nonzero && !amounts.has(commodity)) continue;
      const next = add(amounts.get(commodity) ?? '0', quantity);
      amounts.set(commodity, next);
      if (nonzero) {
        if (isZero(next)) nonzero.delete(commodity);
        else nonzero.add(commodity);
      }
    }
  }

  function fail(source: Location, message: string): Diagnostic[] {
    // Subsequent assignments depend on this transaction. Drop the entire
    // deferred batch so no unresolved amounts escape through parseJournal.
    let count = 0;
    for (const tx of transactions)
      if (!pending.has(tx)) transactions[count++] = tx;
    transactions.length = count;
    return [{ ...source, code: 'balance-assignment', message }];
  }

  for (const event of events) {
    if ('posting' in event) {
      apply(event.posting.account, event.posting.amount);
      continue;
    }
    const tx = event.transaction;
    const totals = new Map<string, string>();
    let omitted: PendingPosting | undefined;
    for (const posting of tx.postings) {
      if (posting.date || posting.cost)
        return fail(
          posting.source,
          'Use explicit posting amounts when combining assignments with costs or posting dates.',
        );
      if (!posting.amount) {
        const target = posting.balanceAssertion;
        if (!target) {
          if (omitted)
            return fail(
              posting.source,
              'Only one balancing posting may omit its amount alongside assignments.',
            );
          omitted = posting;
          continue;
        }
        const scope = scopesFor(posting).get(posting.account)!;
        if (omitted && targetsFor(omitted.account).includes(scope))
          return fail(
            posting.source,
            'An earlier omitted amount in the assigned scope makes its prior balance ambiguous.',
          );
        if (
          posting.balanceAssertionTotal &&
          scope.nonzero &&
          scope.nonzero.size > (scope.nonzero.has(target.commodity) ? 1 : 0)
        )
          return fail(
            posting.source,
            'Clear other nonzero commodities explicitly before a total balance assignment.',
          );
        const prior = scope.amounts.get(target.commodity)!;
        const quantity = add(target.quantity, negate(prior));
        // hledger represents an unchanged assignment as a unitless zero.
        posting.amount = isZero(quantity)
          ? { quantity: '0', commodity: '' }
          : { ...target, quantity };
      }
      const { commodity, quantity } = posting.amount;
      apply(posting.account, posting.amount);
      totals.set(commodity, add(totals.get(commodity) ?? '0', quantity));
    }
    const residuals = [...totals].filter(([, value]) => !isZero(value));
    if (omitted) {
      if (residuals.length > 1 || (!residuals.length && totals.size > 1))
        return fail(
          omitted.source,
          'Supply an explicit counterpart for a mixed-commodity assignment.',
        );
      const [commodity, quantity] = residuals[0] ?? [...totals][0]!;
      omitted.amount = { commodity, quantity: negate(quantity) };
      apply(omitted.account, omitted.amount);
    } else if (residuals.length)
      return fail(
        tx.source,
        'Assigned and explicit posting amounts must balance exactly in each commodity.',
      );
  }
  return [];
}
