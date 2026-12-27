import { useMemo, useState } from 'react';
import { formatAmount } from '@jledger/core';
import { chartPercentages } from '../chart-scale';
import { Button } from './ui/button';
import { Money } from './money';
import './flow-chart.css';

type Flow = { period: string; income: string; spending: string };
const series = ['income', 'spending'] as const;
const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const compact = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumSignificantDigits: 3,
});

// Only geometry and tick labels are approximate. Keep a common scale across
// pages, normalizing before conversion even for extreme decimal exponents.
export function dimensions(values: string[]) {
  const heights = chartPercentages(values);
  const peak = values[heights.indexOf(100)]?.replace(/^[-+]/, '') ?? '1';
  const digits = peak.replace('.', '');
  const first = digits.search(/[1-9]/);
  const exponent = peak.split('.')[0]!.length - first - 1;
  const unit = Number(digits.slice(first, first + 6).padEnd(6, '0')) / 100000;
  let above = 0,
    below = 0;
  const offsets = heights.map((height, i) => {
    const size = (unit * height) / 100;
    if (values[i]!.startsWith('-')) {
      below = Math.max(below, size);
      return -size;
    }
    above = Math.max(above, size);
    return size;
  });
  const step =
    [0.25, 0.4, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4, 5].find(
      (n) => Math.ceil(above / n) + Math.ceil(below / n) <= 5,
    ) ?? 5;
  const negative = Math.ceil(below / step);
  const count = Math.ceil(above / step) + negative || 4;
  const ticks = Array.from({ length: count + 1 }, (_, i) => {
    const value = (i - negative) * step;
    if (!value) return '0';
    if (exponent > 12 || exponent < -3)
      return Number(value.toPrecision(3)) + 'e' + exponent;
    return compact.format(value * 10 ** exponent);
  });
  return {
    ticks,
    zero: (100 * negative) / count,
    heights: offsets.map((n) => (100 * n) / (count * step)),
  };
}

export function FlowChart({
  rows,
  commodity,
  busy,
  onSelect,
}: {
  rows: readonly Flow[];
  commodity: string;
  busy: boolean;
  onSelect: (period: string) => void;
}) {
  const size = rows[0]?.period.length === 4 ? 20 : 12;
  const [state, setState] = useState({ rows, page: 0 });
  if (state.rows !== rows) setState({ rows, page: 0 });
  const page = state.rows === rows ? state.page : 0;
  const end = rows.length - page * size;
  const start = Math.max(end - size, 0);
  const visible = rows.slice(start, end);
  const [hovered, setHovered] = useState<Flow>();
  const [focused, setFocused] = useState<Flow>();
  const highlight = focused ?? hovered;
  const active =
    highlight && visible.includes(highlight) ? highlight : undefined;
  const { zero, ticks, heights } = useMemo(
    () => dimensions(rows.flatMap((row) => [row.income, row.spending])),
    [rows],
  );
  return (
    <section
      className="panel flow-chart"
      aria-label="Income vs. spending"
      aria-busy={busy}
    >
      <header>
        <h2>Income vs. spending</h2>
        <div className="flow-key">
          <span>Income</span>
          <span>Spending</span>
        </div>
      </header>
      {!visible.length ? (
        <p className="empty">No periods in this range.</p>
      ) : (
        <>
          <div className="flow-range">
            {rows.length > size && (
              <Button
                variant="ghost"
                size="icon"
                aria-label="Earlier cash flow periods"
                disabled={busy || !start}
                focusableWhenDisabled
                onClick={() => setState({ rows, page: page + 1 })}
              >
                ‹
              </Button>
            )}
            <span>
              {visible[0]!.period}
              {visible.length > 1 && ' – ' + visible.at(-1)!.period} ·{' '}
              {commodity || 'Unitless'}
            </span>
            {rows.length > size && (
              <Button
                variant="ghost"
                size="icon"
                aria-label="Later cash flow periods"
                disabled={busy || page === 0}
                focusableWhenDisabled
                onClick={() => setState({ rows, page: page - 1 })}
              >
                ›
              </Button>
            )}
          </div>
          <div className="flow-plot" onMouseLeave={() => setHovered(undefined)}>
            <div className="flow-axis" aria-hidden="true">
              {ticks.map((label, i) => (
                <span key={i} className={label === '0' ? 'baseline' : ''}>
                  {label}
                </span>
              ))}
            </div>
            <div className="flow-bars" data-dense={visible.length > 12}>
              {visible.map((row, i) => (
                <Button
                  key={row.period}
                  className="flow-pair"
                  variant="ghost"
                  disabled={busy}
                  focusableWhenDisabled
                  aria-label={
                    'Explore ' +
                    row.period +
                    ' cash flow' +
                    (row.period.length === 7
                      ? ', ' + months[Number(row.period.slice(5)) - 1]
                      : '')
                  }
                  aria-description={`Income ${formatAmount({ quantity: row.income, commodity })}, spending ${formatAmount({ quantity: row.spending, commodity })}`}
                  onFocus={() => setFocused(row)}
                  onMouseEnter={() => setHovered(row)}
                  onBlur={() => setFocused(undefined)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setHovered(undefined);
                      setFocused(undefined);
                    }
                  }}
                  onClick={() => onSelect(row.period)}
                >
                  {series.map((key, j) => {
                    const height = heights[(start + i) * 2 + j]!;
                    return (
                      <span
                        key={key}
                        className={'flow-bar ' + key}
                        style={{
                          bottom: zero + Math.min(0, height) + '%',
                          height: Math.abs(height) + '%',
                        }}
                      />
                    );
                  })}
                  <span className="flow-label">
                    {size === 20
                      ? row.period
                      : months[Number(row.period.slice(5)) - 1]}
                  </span>
                </Button>
              ))}
            </div>
            {active && (
              <div
                className="flow-tip"
                aria-hidden="true"
                style={
                  visible.indexOf(active) < visible.length / 2
                    ? { right: 0 }
                    : { left: 0 }
                }
              >
                <strong>{active.period}</strong>
                <div>
                  Income{' '}
                  <Money quantity={active.income} commodity={commodity} />
                </div>
                <div>
                  Spending{' '}
                  <Money quantity={active.spending} commodity={commodity} />
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
