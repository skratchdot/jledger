import { useCallback, useMemo, useState } from 'react';
import { type Report, formatAmount } from '@jledger/core';
import { chartPercentages } from '../chart-scale';
import { Money } from './money';
import { Button } from './ui/button';

const PAGE_SIZE = 20;
type Year = { year: string; value: string };

export function AnnualSpending({
  rows,
  stacks,
  scope,
  onAccount,
  commodity,
  busy,
  onSelect,
}: {
  rows: Year[];
  stacks: Report['stacks'];
  scope: string;
  onAccount: (key: string) => void;
  commodity: string;
  busy: boolean;
  onSelect: (year: string, account?: string) => void;
}) {
  const [state, setState] = useState({ rows, page: 0 });
  if (rows !== state.rows) setState({ rows, page: 0 });
  const page = rows === state.rows ? state.page : 0;
  const [hovered, setHovered] = useState<Year>();
  const [focused, setFocused] = useState<Year>();
  const colors = [
    '#285bce',
    '#008579',
    '#9460cb',
    '#dc8a21',
    '#d04c72',
    '#469aca',
    '#8794a9',
  ];
  const { scale, baseline } = useMemo(() => {
    const width = stacks.keys.length + (stacks.other ? 2 : 0);
    const heights = chartPercentages(
      rows.flatMap(
        (row) => stacks.years[row.year] ?? Array<string>(width).fill('0'),
      ),
    );
    let above = 0,
      below = 0;
    const scale = rows.map((row, i) => {
      let up = 0,
        down = 0;
      const segments = (stacks.years[row.year] ?? []).map((value, j) => {
        const height = heights[i * width + j]!;
        const negative = value.startsWith('-');
        const offset = negative ? -(down += height) : up;
        if (!negative) up += height;
        return { height, offset, value };
      });
      above = Math.max(above, up);
      below = Math.max(below, down);
      return segments;
    });
    const factor = 100 / (above + below || 1);
    return {
      scale: scale.map((parts) =>
        parts.map((part) => ({
          ...part,
          height: part.height * factor,
          offset: part.offset * factor,
        })),
      ),
      baseline: below * factor,
    };
  }, [rows, stacks]);
  const showLatest = useCallback((element: HTMLDivElement | null) => {
    if (element) element.scrollLeft = element.scrollWidth;
  }, []);
  if (!rows.length || !stacks.keys.length) return null;
  const label = (index: number) => {
    const key = stacks.keys[index];
    return !key ? 'Other categories' : key === scope ? 'Direct postings' : key;
  };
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
        Select a segment for its account and year, or a year for all categories.
        Years may be partial.
      </p>
      <div
        className="annual-columns"
        key={visible.at(-1)!.year}
        ref={showLatest}
        onMouseLeave={() => setHovered(undefined)}
      >
        {visible.map((row, i) => (
          <div
            key={row.year}
            className="annual-column"
            onMouseEnter={() => setHovered(row)}
            onFocus={() => setFocused(row)}
            onBlur={() => setFocused(undefined)}
          >
            <div className="annual-track">
              <span
                className="annual-zero"
                style={{ bottom: baseline + '%' }}
              />
              {scale[start + i]!.map(({ value, height, offset }, j) => {
                if (!height) return null;
                const key = stacks.keys[j];
                const title =
                  label(j) +
                  ' in ' +
                  row.year +
                  ', ' +
                  formatAmount({ quantity: value, commodity });
                const style = {
                  height: height + '%',
                  bottom: baseline + offset + '%',
                  backgroundColor: colors[Math.min(j, 6)],
                };
                return key && key !== scope ? (
                  <button
                    type="button"
                    key={key}
                    className="annual-bar"
                    style={style}
                    title={title}
                    aria-label={'Explore ' + title}
                    disabled={busy}
                    onClick={() => onSelect(row.year, key)}
                  />
                ) : (
                  <span
                    key={j}
                    className="annual-bar"
                    style={style}
                    title={title}
                  />
                );
              })}
            </div>
            <Button
              variant="ghost"
              aria-label={`Explore ${row.year} spending, ${formatAmount({ quantity: row.value, commodity })}`}
              disabled={busy}
              focusableWhenDisabled
              onClick={() => onSelect(row.year)}
            >
              {row.year}
            </Button>
          </div>
        ))}
      </div>
      <div className="annual-legend">
        {[...stacks.keys, ...(stacks.other ? ['', ''] : [])].map((key, j) => {
          const name = label(j) + (j === 7 ? ' (refunds)' : '');
          const content = (
            <>
              <i style={{ backgroundColor: colors[Math.min(j, 6)] }} />
              <span>{name}</span>
              <Money
                quantity={stacks.years[active.year]?.[j] ?? '0'}
                commodity={commodity}
              />
            </>
          );
          return key && key !== scope ? (
            <button
              type="button"
              key={key}
              disabled={busy}
              onClick={() => onAccount(key)}
            >
              <span className="sr-only">Filter selected dates by {key}, </span>
              {content}
            </button>
          ) : (
            <div key={j}>{content}</div>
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
