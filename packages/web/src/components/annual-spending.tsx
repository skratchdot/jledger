import { useMemo, useState } from 'react';
import { formatAmount } from '@jledger/core';
import { chartPercentages } from '../chart-scale';
import { Money } from './money';
import { Button } from './ui/button';

const PAGE_SIZE = 20;
type Year = { year: string; value: string };

export function AnnualSpending({
  rows,
  commodity,
  busy,
  onSelect,
}: {
  rows: Year[];
  commodity: string;
  busy: boolean;
  onSelect: (year: string) => void;
}) {
  const [state, setState] = useState({ rows, page: 0 });
  if (rows !== state.rows) setState({ rows, page: 0 });
  const page = rows === state.rows ? state.page : 0;
  const [hovered, setHovered] = useState<Year>();
  const [focused, setFocused] = useState<Year>();
  const { scale, baseline } = useMemo(() => {
    const magnitudes = chartPercentages(rows.map((r) => r.value));
    let below = 0,
      above = 0;
    rows.forEach(({ value }, i) => {
      if (value.startsWith('-')) below = Math.max(below, magnitudes[i]!);
      else above = Math.max(above, magnitudes[i]!);
    });
    const span = above + below || 100;
    return {
      scale: magnitudes.map((n) => (100 * n) / span),
      baseline: (100 * below) / span,
    };
  }, [rows]);
  if (rows.length < 2) return null;
  const end = rows.length - page * PAGE_SIZE;
  const start = Math.max(0, end - PAGE_SIZE);
  const visible = rows.slice(start, end);
  const highlight = focused ?? hovered;
  const active =
    highlight && visible.includes(highlight) ? highlight : visible.at(-1)!;
  return (
    <section
      className="panel annual-spending"
      aria-label="Annual spending"
      aria-busy={busy}
    >
      <header>
        <h2>Spending by year</h2>
        <strong>
          {active.year} ·{' '}
          <Money quantity={active.value} commodity={commodity} />
        </strong>
      </header>
      <p>
        Net expenses under current filters. Years may be partial. Select a year
        to narrow the dates.
      </p>
      <div
        className="annual-columns"
        onMouseLeave={() => setHovered(undefined)}
      >
        {visible.map((row, i) => {
          const height = scale[start + i]!;
          const negative = row.value.startsWith('-');
          return (
            <Button
              key={row.year}
              variant="ghost"
              className="annual-column"
              aria-label={`Explore ${row.year} spending, ${formatAmount({ quantity: row.value, commodity })}`}
              disabled={busy}
              focusableWhenDisabled
              onMouseEnter={() => setHovered(row)}
              onFocus={() => setFocused(row)}
              onBlur={() => setFocused(undefined)}
              onClick={() => onSelect(row.year)}
            >
              <span className="annual-track">
                <span
                  className="annual-zero"
                  style={{ bottom: baseline + '%' }}
                />
                <span
                  className="annual-bar"
                  data-refund={negative}
                  style={{
                    bottom: (negative ? baseline - height : baseline) + '%',
                    height: height + '%',
                  }}
                />
              </span>
              {row.year}
            </Button>
          );
        })}
      </div>
      {rows.length > PAGE_SIZE && (
        <div className="report-data-pages">
          <Button
            variant="outline"
            disabled={busy || start === 0}
            onClick={() => setState({ rows, page: page + 1 })}
          >
            Earlier years
          </Button>
          <span>
            {start + 1}–{end} of {rows.length} years
          </span>
          <Button
            variant="outline"
            disabled={busy || page === 0}
            onClick={() => setState({ rows, page: page - 1 })}
          >
            Later years
          </Button>
        </div>
      )}
    </section>
  );
}
