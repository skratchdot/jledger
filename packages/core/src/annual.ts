import { add, compare, isZero, negate } from './decimal.js';
import { spendingGroup } from './overview.js';

/** Chronological monthly totals already incorporate posting dates and every active filter. */
export function annualSpending(
  months: readonly { month: string; value: string }[],
) {
  const years: { year: string; value: string }[] = [];
  for (const { month, value } of months) {
    const year = month.slice(0, 4);
    const last = years.at(-1);
    if (last?.year === year) last.value = add(last.value, value);
    else years.push({ year, value });
  }
  return years;
}

// Rank once across the whole date range so colors survive paging and a
// refund in a later year cannot erase an earlier year's category.
export function annualStacks(
  byYear: Map<string, Map<string, string>>,
  categories: ReadonlyMap<string, string>,
  scope: string,
) {
  const volume = new Map<string, string>();
  for (const [year, accounts] of byYear) {
    const grouped = new Map<string, string>();
    for (const [account, value] of accounts) {
      const key = spendingGroup(categories, scope, account);
      grouped.set(key, add(grouped.get(key) ?? '0', value));
    }
    byYear.set(year, grouped);
    for (const [key, value] of grouped) {
      if (!isZero(value))
        volume.set(
          key,
          add(
            volume.get(key) ?? '0',
            value.startsWith('-') ? negate(value) : value,
          ),
        );
    }
  }
  const keys = [...volume.keys()]
    .sort((a, b) => compare(volume.get(b)!, volume.get(a)!))
    .slice(0, 6);
  const years: Record<string, string[]> = {};
  for (const [year, accounts] of byYear) {
    const values = keys.map((key) => accounts.get(key) ?? '0');
    if (volume.size > keys.length) {
      let positive = '0',
        negative = '0';
      for (const [key, value] of accounts) {
        if (keys.includes(key)) continue;
        if (value.startsWith('-')) negative = add(negative, value);
        else positive = add(positive, value);
      }
      values.push(positive, negative);
    }
    years[year] = values;
  }
  return { keys, years, other: volume.size > keys.length };
}
