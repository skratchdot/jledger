import { add, compare, percentage } from './decimal.js';

/** Group by the next account segment. Top-level expense postings make
 * the root a single drillable group so descendants are never counted twice. */
export function spendingGroup(
  categories: ReadonlyMap<string, string>,
  scope: string,
  account: string,
) {
  const root = account.split(':', 1)[0]!;
  const depth = scope
    ? scope.length + 1
    : categories.has(root)
      ? 0
      : root.length + 1;
  const end = account.indexOf(':', depth);
  return end < 0 ? account : account.slice(0, end);
}

export function spendingMix(
  categories: ReadonlyMap<string, string>,
  scope: string,
) {
  const groups = new Map<string, string>();
  for (const [account, value] of categories) {
    const key = spendingGroup(categories, scope, account);
    groups.set(key, add(groups.get(key) ?? '0', value));
  }
  const ranked = [...groups]
    .filter(([, amount]) => compare(amount, '0') > 0)
    .sort((a, b) => compare(b[1], a[1]));
  const top = ranked.slice(0, 5);
  if (ranked.length > 5)
    top.push([
      '',
      ranked.slice(5).reduce((sum, [, value]) => add(sum, value), '0'),
    ]);
  const total = top.reduce((sum, [, value]) => add(sum, value), '0');
  return {
    total,
    rows: top.map(([account, value]) => ({
      account,
      value,
      share: percentage(value, total)!,
    })),
  };
}
