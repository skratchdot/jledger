import type { Filters } from '../report-filters';
import { emptyAdvancedFilters, hasAdvancedFilters } from '../filter-history';
import { Button } from './ui/button';
import './advanced-filters.css';

interface AdvancedFiltersProps {
  filters: Filters;
  sources: string[];
  amountError: string;
  onChange: (patch: Partial<Filters>, group?: string) => void;
}

export function AdvancedFilters({
  filters,
  sources,
  amountError,
  onChange,
}: AdvancedFiltersProps) {
  const tag = filters.tag;
  return (
    <details className="advanced-filters">
      <summary>More filters</summary>
      <div className="advanced-fields">
        <fieldset>
          <legend>Transaction</legend>
          <label>
            Payee
            <input
              type="text"
              autoComplete="off"
              placeholder="Full payee name"
              value={filters.payee ?? ''}
              onChange={(e) => onChange({ payee: e.target.value }, 'payee')}
            />
          </label>
          <label>
            Description
            <input
              type="text"
              autoComplete="off"
              placeholder="Contains…"
              value={filters.description ?? ''}
              onChange={(e) =>
                onChange({ description: e.target.value }, 'description')
              }
            />
          </label>
          <p>Payee and description ignore case.</p>
        </fieldset>
        <fieldset>
          <legend>Scope</legend>
          <label>
            Source file
            <select
              value={filters.source ?? ''}
              onChange={(e) => onChange({ source: e.target.value })}
            >
              <option value="">All files</option>
              {sources.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Exclude account
            <input
              type="text"
              autoComplete="off"
              placeholder="expenses:travel"
              value={filters.excludeAccount ?? ''}
              onChange={(e) =>
                onChange({ excludeAccount: e.target.value }, 'excludeAccount')
              }
            />
          </label>
          <p>Exclude the exact account and its subaccounts.</p>
        </fieldset>
        <fieldset>
          <legend>Posting amount</legend>
          {(['minimum', 'maximum'] as const).map((key) => (
            <label key={key}>
              {key === 'minimum' ? 'Minimum amount' : 'Maximum amount'}
              <input
                type="text"
                autoComplete="off"
                placeholder={key === 'minimum' ? 'No minimum' : 'No maximum'}
                aria-invalid={!!amountError}
                aria-describedby={
                  amountError ? 'amount-range-error' : undefined
                }
                value={filters[key] ?? ''}
                onChange={(e) => onChange({ [key]: e.target.value }, key)}
              />
            </label>
          ))}
          <p>Both limits are inclusive. Use signed decimals like -12.50.</p>
        </fieldset>
        <fieldset>
          <legend>Tags</legend>
          <label>
            Tag name
            <input
              type="text"
              autoComplete="off"
              placeholder="project"
              value={tag?.name ?? ''}
              onChange={(e) =>
                onChange(
                  {
                    tag: e.target.value
                      ? { ...tag, name: e.target.value }
                      : undefined,
                  },
                  'tag-name',
                )
              }
            />
          </label>
          <label>
            Tag value
            <input
              type="text"
              autoComplete="off"
              placeholder="Any value"
              value={tag?.value ?? ''}
              disabled={!tag?.name}
              onChange={(e) => {
                if (tag?.name)
                  onChange(
                    {
                      tag: e.target.value
                        ? { name: tag.name, value: e.target.value }
                        : { name: tag.name },
                    },
                    'tag-value',
                  );
              }}
            />
          </label>
          <p>Match case exactly. Leave the value blank to match any value.</p>
        </fieldset>
      </div>
      {hasAdvancedFilters(filters) && (
        <Button
          size="sm"
          variant="outline"
          onClick={() => onChange(emptyAdvancedFilters)}
        >
          Clear advanced filters
        </Button>
      )}
    </details>
  );
}
