import { useMemo, useState } from 'react';
import { formatAmount, type Report } from '@jledger/core';
import { dimensions } from './flow-chart';
import { Money } from './money';
import { Button } from './ui/button';

export function PeriodTrend({
  report,
  savings,
  busy,
  onSelect,
}: {
  report: Report;
  savings: boolean;
  busy: boolean;
  onSelect: (period: string) => void;
}) {
  const [interval, setIntervalMode] = useState<'year' | 'month'>();
  const annual = savings ? report.annualSurplus : report.annualIncome;
  const monthly = savings ? report.monthlySurplus : report.monthlyIncome;
  const yearly =
    annual.length > 1 && (interval ? interval === 'year' : monthly.length > 12);
  const rows = yearly ? annual : monthly;
  const [state, setState] = useState({ rows, page: 0 });
  if (state.rows !== rows) setState({ rows, page: 0 });
  const size = yearly ? 20 : 12;
  const end = rows.length - (rows === state.rows ? state.page : 0) * size;
  const start = Math.max(0, end - size);
  const visible = rows.slice(start, end);
  const [highlight, setHighlight] = useState<(typeof rows)[number]>();
  const active =
    highlight && visible.some((row) => row === highlight)
      ? highlight
      : visible.at(-1);
  const { zero, ticks, heights } = useMemo(
    () => dimensions(rows.map((r) => r.value)),
    [rows],
  );
  const title = savings ? 'Net savings' : 'Net income';
  const period = (row: (typeof rows)[number]) =>
    'year' in row ? row.year : row.month;
  if (!active) return null;
  return (
    <section
      className="panel flow-chart period-trend"
      aria-label={title + ' trend'}
    >
      <header className="insight-heading">
        <h2>
          {title} by {yearly ? 'year' : 'month'}
        </h2>
        {annual.length > 1 && (
          <div role="group" aria-label="Trend interval">
            {(['month', 'year'] as const).map((unit) => (
              <Button
                key={unit}
                variant="ghost"
                aria-pressed={yearly === (unit === 'year')}
                onClick={() => setIntervalMode(unit)}
              >
                {unit === 'year' ? 'Yearly' : 'Monthly'}
              </Button>
            ))}
          </div>
        )}
      </header>
      <div className="flow-range">
        {rows.length > size && (
          <Button
            variant="outline"
            aria-label="Earlier periods"
            disabled={!start}
            onClick={() => setState({ rows, page: state.page + 1 })}
          >
            ‹
          </Button>
        )}
        {period(visible[0]!)} – {period(visible.at(-1)!)}
        {rows.length > size && (
          <Button
            variant="outline"
            aria-label="Later periods"
            disabled={!state.page}
            onClick={() => setState({ rows, page: state.page - 1 })}
          >
            ›
          </Button>
        )}
        <strong>
          {period(active)} ·{' '}
          <Money quantity={active.value} commodity={report.commodity} />
        </strong>
      </div>
      {heights.every((height) => height === 0) ? (
        <p className="empty">
          {title} is zero for every {yearly ? 'year' : 'month'} in this view.
        </p>
      ) : (
        <>
          <div
            className="flow-plot"
            onMouseLeave={() => setHighlight(undefined)}
          >
            <div className="flow-axis" aria-hidden="true">
              {ticks.map((tick, i) => (
                <span key={i} className={tick === '0' ? 'baseline' : ''}>
                  {tick}
                </span>
              ))}
            </div>
            <div className="flow-bars" data-dense={visible.length > 12}>
              {visible.map((row, i) => {
                const height = heights[start + i]!;
                const key = period(row);
                return (
                  <Button
                    key={key}
                    variant="ghost"
                    className="flow-pair"
                    disabled={busy}
                    aria-label={
                      'Explore ' +
                      key +
                      ' ' +
                      title.toLowerCase() +
                      ', ' +
                      formatAmount({
                        quantity: row.value,
                        commodity: report.commodity,
                      })
                    }
                    onMouseEnter={() => setHighlight(row)}
                    onFocus={() => setHighlight(row)}
                    onBlur={() => setHighlight(undefined)}
                    onClick={() => onSelect(key)}
                  >
                    <span
                      className="flow-bar"
                      data-negative={height < 0}
                      style={{
                        height: Math.abs(height) + '%',
                        bottom: zero + Math.min(0, height) + '%',
                      }}
                    />
                    <span className="flow-label">
                      {yearly
                        ? key
                        : 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(
                            ' ',
                          )[Number(key.slice(5)) - 1]}
                    </span>
                  </Button>
                );
              })}
            </div>
          </div>
          <p className="muted">
            {savings
              ? 'Income less spending. Negative bars show a deficit.'
              : 'Credits increase income. Reversals reduce it.'}{' '}
            Select a period to explore transactions. Boundary periods may be
            partial.
          </p>
        </>
      )}
    </section>
  );
}
