import { commodityLabel } from '../commodity-label';
import type { AdvancedFilterChip } from '../filter-history';
import type { Filters } from '../report-filters';
import { Button } from './ui/button';

export type FilterChip =
  | 'query'
  | 'account'
  | 'dates'
  | 'status'
  | 'realOnly'
  | 'budgetMonth'
  | AdvancedFilterChip;
const statusNames: Record<string, string> = {
  '*': 'Cleared',
  '!': 'Pending',
  '': 'Unmarked',
};

/** A small scope description; financial matching and totals remain in the worker. */
export function ActiveFilters({
  filters,
  onClear,
}: {
  filters: Filters;
  onClear: (filter: FilterChip) => void;
}) {
  const chips: { key: FilterChip; label: string; action: string }[] = [];
  if (filters.query)
    chips.push({
      key: 'query',
      label: `Search: ${filters.query}`,
      action: 'Clear search filter',
    });
  if (filters.account)
    chips.push({
      key: 'account',
      label: `Account: ${filters.account} (and subaccounts)`,
      action: 'Clear account filter',
    });
  if (filters.budgetMonth)
    chips.push({
      key: 'budgetMonth',
      label: 'Budgeted expenses · ' + filters.budgetMonth,
      action: 'Clear budget filter',
    });
  if (filters.month || filters.dateFrom || filters.dateTo)
    chips.push({
      key: 'dates',
      label: filters.month
        ? `Month: ${filters.month}`
        : `Dates: ${filters.dateFrom || 'beginning'} through ${filters.dateTo || 'end'}`,
      action: 'Clear date filter',
    });
  if (filters.status !== 'all')
    chips.push({
      key: 'status',
      label: `Status: ${statusNames[filters.status] ?? filters.status}`,
      action: 'Clear status filter',
    });
  if (filters.realOnly)
    chips.push({
      key: 'realOnly',
      label: 'Real postings only',
      action: 'Clear real-only filter',
    });
  for (const [key, title] of [
    ['payee', 'Payee'],
    ['description', 'Description'],
    ['source', 'Source file'],
    ['excludeAccount', 'Exclude account'],
  ] as const) {
    if (filters[key])
      chips.push({
        key,
        label: title + ': ' + filters[key],
        action: 'Clear ' + title.toLowerCase() + ' filter',
      });
  }
  if (filters.minimum || filters.maximum) {
    const label =
      filters.minimum && filters.maximum
        ? filters.minimum + ' to ' + filters.maximum
        : filters.minimum
          ? '≥ ' + filters.minimum
          : '≤ ' + filters.maximum;
    chips.push({
      key: 'amount',
      label: 'Amount: ' + label,
      action: 'Clear amount filter',
    });
  }
  if (filters.tag) {
    const value = filters.tag.value;
    chips.push({
      key: 'tag',
      label:
        'Tag: ' +
        filters.tag.name +
        (value === undefined ? '' : ' = ' + (value || '(empty)')),
      action: 'Clear tag filter',
    });
  }
  return (
    <ul className="filter-chips" aria-label="Active filters">
      <li>
        <span
          className="commodity-chip"
          title={`Commodity: ${commodityLabel(filters.commodity)}`}
        >
          <span className="chip-label">
            Commodity: {commodityLabel(filters.commodity)}
          </span>
        </span>
      </li>
      {chips.map((chip) => (
        <li key={chip.key}>
          <Button
            variant="ghost"
            className="filter-chip"
            aria-label={chip.action}
            title={chip.label}
            onClick={() => onClear(chip.key)}
          >
            <span className="chip-label">{chip.label}</span>
            <span aria-hidden="true">×</span>
          </Button>
        </li>
      ))}
    </ul>
  );
}
