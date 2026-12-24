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
  const running = new Map<string, Map<string, string>>();
  for (const transaction of assignments) {
    for (const { account, amount, balanceAssertion } of transaction.postings) {
      if (!amount && balanceAssertion) {
        if (!running.has(account)) running.set(account, new Map());
        running.get(account)!.set(balanceAssertion.commodity, '0');
      }
    }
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
        if (running.get(posting.account)?.has(posting.amount.commodity)) {
          events.push({
            date: effectivePostingDate(posting, transaction.date),
            posting,
          });
        }
      }
    }
  }
  events.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  function apply(account: string, amount: Amount) {
    const tracked = running.get(account);
    const prior = tracked?.get(amount.commodity);
    if (prior !== undefined)
      tracked!.set(amount.commodity, add(prior, amount.quantity));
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
        if (omitted?.account === posting.account)
          return fail(
            posting.source,
            'An earlier omitted amount on the assigned account makes its prior balance ambiguous.',
          );
        const prior = running.get(posting.account)!.get(target.commodity)!;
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
