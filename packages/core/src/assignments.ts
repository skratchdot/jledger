import { compareNames } from './name-order.js';
import { balancingAmount, inferExchange } from './amounts.js';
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

const MAX_PARTS_PER_POSTING = 4096;
const MAX_EXTRA_POSTINGS = 100_000;

function compareAmounts(a: Amount, b: Amount) {
  return compareNames(a.commodity, b.commodity);
}

/** Infer each independent residual. If everything cancels hledger retains
 * a single zero, preferring the lowest named commodity to a unitless zero. */
export function inferAmounts(totals: Map<string, string>): Amount[] {
  const result: Amount[] = [];
  let zero = '';
  for (const [commodity, quantity] of totals) {
    if (!isZero(quantity))
      result.push({ commodity, quantity: negate(quantity) });
    else if (commodity && (!zero || compareNames(commodity, zero) < 0))
      zero = commodity;
  }
  if (!result.length)
    result.push({ commodity: zero, quantity: negate(totals.get(zero) ?? '0') });
  return result.sort(compareAmounts);
}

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
    account: string;
    amounts: Map<string, string>;
    // Track live balances separately so repeated resets never scan historical zeros.
    nonzero?: Map<string, string>;
    descendants?: Map<string, string>;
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
        scope = { account: posting.account, amounts: new Map() };
        scopes.set(posting.account, scope);
      }
      scope.amounts.set(posting.balanceAssertion.commodity, '0');
      if (posting.balanceAssertionTotal) scope.nonzero ??= new Map();
      else if (posting.balanceAssertionInclusive)
        scope.descendants ??= new Map();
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
              scope.nonzero ||
              scope.descendants ||
              scope.amounts.has(posting.amount.commodity),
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
    for (const scope of targetsFor(account)) {
      const { amounts, nonzero, descendants } = scope;
      if (descendants && scope.account !== account) {
        const next = add(descendants.get(commodity) ?? '0', quantity);
        if (isZero(next)) descendants.delete(commodity);
        else descendants.set(commodity, next);
      }
      if (!nonzero && !amounts.has(commodity)) continue;
      const next = add(amounts.get(commodity) ?? '0', quantity);
      amounts.set(commodity, next);
      if (nonzero) {
        if (isZero(next)) nonzero.delete(commodity);
        else nonzero.set(commodity, next);
      }
    }
  }

  let extraPostings = 0;
  function exceedsLimit(count: number) {
    extraPostings += count - 1;
    return count > MAX_PARTS_PER_POSTING || extraPostings > MAX_EXTRA_POSTINGS;
  }
  const limitMessage = `Assignment expansion is limited to ${MAX_PARTS_PER_POSTING} amounts per posting and ${MAX_EXTRA_POSTINGS} extra postings per journal.`;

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
    // Running balances are shared. Only transaction balancing is partitioned.
    const real = new Map<string, string>();
    const bracketed = new Map<string, string>();
    const expanded: Posting[] = [];
    const omissions: {
      posting: PendingPosting;
      at: number;
      totals: Map<string, string>;
    }[] = [];
    for (const posting of tx.postings) {
      // The assignment group is solved on its header date. Moving an
      // independent counterpart changes reports but no assignment input.
      if (posting.date && !posting.amount && posting.balanceAssertion)
        return fail(
          posting.source,
          'Remove the posting date on the assignment target or write its amount explicitly.',
        );
      if (
        posting.date &&
        posting.date !== tx.date &&
        targetsFor(posting.account).length
      )
        return fail(
          posting.source,
          'A dated counterpart overlaps a balance assignment. Write explicit amounts or use the transaction date.',
        );
      const totals = posting.virtual === 'balanced' ? bracketed : real;
      if (
        posting.virtual === 'unbalanced' &&
        !posting.amount &&
        !posting.balanceAssertion
      )
        posting.amount = { commodity: '', quantity: '0' };
      let parts: Amount[];
      if (!posting.amount) {
        const target = posting.balanceAssertion;
        if (!target) {
          if (omissions.some((o) => o.totals === totals))
            return fail(
              posting.source,
              'Only one balancing posting per group may omit its amount alongside assignments.',
            );
          omissions.push({ posting, at: expanded.length, totals });
          continue;
        }
        const scope = scopesFor(posting).get(posting.account)!;
        if (
          omissions.some((o) => targetsFor(o.posting.account).includes(scope))
        )
          return fail(
            posting.source,
            'An earlier omitted amount in the assigned scope makes its prior balance ambiguous.',
          );
        const prior = scope.amounts.get(target.commodity)!;
        const quantity = add(target.quantity, negate(prior));
        // == and ==* clear all other balances in scope. For =* hledger
        // instead deducts other commodities held by strict descendants.
        const offsets = posting.balanceAssertionTotal
          ? scope.nonzero
          : posting.balanceAssertionInclusive
            ? scope.descendants
            : undefined;
        const count =
          (offsets?.size ?? 0) -
          (offsets?.has(target.commodity) ? 1 : 0) +
          (isZero(quantity) ? 0 : 1);
        if (exceedsLimit(Math.max(count, 1)))
          return fail(posting.source, limitMessage);
        parts = [];
        if (!isZero(quantity)) parts.push({ ...target, quantity });
        if (offsets) {
          for (const [commodity, balance] of offsets)
            if (commodity !== target.commodity)
              parts.push({ commodity, quantity: negate(balance) });
        }
        if (!parts.length) parts.push({ quantity: '0', commodity: '' });
        parts.sort(compareAmounts);
      } else parts = [posting.amount];

      for (const amount of parts) {
        const part: Posting = { ...posting, amount };
        if (parts.length > 1) {
          part.assignmentPart = true;
          // An assertion is evaluated only after all deltas have posted.
          if (amount !== parts[parts.length - 1]) {
            delete part.balanceAssertion;
            delete part.balanceAssertionInclusive;
            delete part.balanceAssertionTotal;
          }
        }
        expanded.push(part);
        apply(posting.account, amount);
        if (posting.virtual === 'unbalanced') continue;
        // Apply original units to account balances above. Only the transaction
        // residual uses the explicit price, exactly as in an ordinary trade.
        const contribution = balancingAmount(amount, posting.cost);
        totals.set(
          contribution.commodity,
          add(totals.get(contribution.commodity) ?? '0', contribution.quantity),
        );
      }
    }
    for (const totals of [real, bracketed]) {
      if (
        !omissions.some((o) => o.totals === totals) &&
        [...totals.values()].some((quantity) => !isZero(quantity)) &&
        !inferExchange(
          expanded.filter((p) =>
            totals === real ? !p.virtual : p.virtual === 'balanced',
          ),
          totals,
        )
      )
        return fail(
          tx.source,
          'Assigned and explicit posting amounts must balance exactly in each commodity and group.',
        );
    }
    // Insert from the end so earlier positions stay valid, including adjacent omissions.
    for (const { posting: omitted, at, totals } of omissions.reverse()) {
      if (!totals.size)
        return fail(
          omitted.source,
          'An omitted amount needs a counterpart in its balancing group.',
        );
      const amounts = inferAmounts(totals);
      if (exceedsLimit(amounts.length))
        return fail(omitted.source, limitMessage);
      const counterpart: Posting[] = [];
      for (const amount of amounts) {
        apply(omitted.account, amount);
        counterpart.push({ ...omitted, amount });
      }
      expanded.splice(at, 0, ...counterpart);
    }
    tx.postings = expanded;
  }
  return [];
}
