import { add } from './decimal.js';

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
