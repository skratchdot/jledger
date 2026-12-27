import { useMemo, useState } from 'react';
import type { Report } from '../journal-engine';
import { chartPercentages } from '../chart-scale';
import { Money } from './money';
import { FlowChart } from './flow-chart';
import { SpendingMix } from './spending-mix';
import { Button } from './ui/button';
import './overview.css';

function Trend({ rows }: { rows: { value: string }[] }) {
  const sample = rows.slice(-12);
  if (sample.length < 2) return null;
  const heights = chartPercentages(sample.map((row) => row.value)).map(
    (height, i) => (sample[i]!.value.startsWith('-') ? -height : height),
  );
  const max = Math.max(...heights),
    span = max - Math.min(...heights);
  const points = heights
    .map((h, i) =>
      [
        (i * 100) / (heights.length - 1),
        span ? 3 + (24 * (max - h)) / span : 15,
      ].join(','),
    )
    .join(' ');
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 32"
      className="total-trend"
      preserveAspectRatio="none"
    >
      <polygon
        points={'0,32 ' + points + ' 100,32'}
        fill="currentColor"
        opacity=".09"
      />
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

type Props = { report: Report; busy: boolean };
export function Totals({ report, busy }: Props) {
  const cards = [
    {
      label: 'Income',
      key: 'income',
      rows: report.monthlyIncome,
      detail: 'Credits less reversals',
      delta: report.comparison?.incomeChange,
    },
    {
      label: 'Spending',
      key: 'spending',
      rows: report.monthly,
      detail: 'After refunds',
      delta: report.comparison?.spendingChange,
    },
    {
      label: 'Net surplus',
      key: 'surplus',
      rows: report.monthlySurplus,
      detail:
        report.savingsRate === null
          ? 'Income less spending'
          : report.savingsRate + '% savings rate',
    },
  ] as const;
  return (
    <section className="metrics" aria-label="Filtered totals" aria-busy={busy}>
      {cards.map((card) => (
        <div
          key={card.key}
          className={'metric panel ' + card.key + '-total'}
          role="group"
          aria-label={card.label}
        >
          <span>{card.label}</span>
          <strong>
            <Money quantity={report[card.key]} commodity={report.commodity} />
          </strong>
          <small>
            {!busy && 'delta' in card && card.delta !== undefined ? (
              <>
                <Money
                  quantity={card.delta}
                  commodity={report.commodity}
                  showPlus
                />{' '}
                vs prior {report.comparison?.previousMonth ? 'month' : 'period'}
              </>
            ) : (
              card.detail
            )}
          </small>
          <Trend rows={card.rows} />
        </div>
      ))}
      <div className="metric panel transaction-total">
        <span>Transactions</span>
        <strong>{report.count.toLocaleString()}</strong>
        {busy ? (
          <small>Report updating</small>
        ) : (
          <a href="#/activity/transactions">View register →</a>
        )}
      </div>
    </section>
  );
}

export function OverviewCharts({
  report,
  busy,
  account,
  onPeriod,
  onAccount,
}: {
  account: string;
  onPeriod: (period: string) => void;
  onAccount: (name: string) => void;
} & Props) {
  const [mode, setMode] = useState<'years' | 'months' | null>(null);
  const yearly =
    report.annual.length > 1 &&
    (mode === 'years' ||
      (mode === null &&
        (report.monthly.length > 12 || report.annual.length > 2)));
  const rows = useMemo(
    () =>
      yearly
        ? report.annual.map(({ year, value }, i) => ({
            period: year,
            spending: value,
            income: report.annualIncome[i]!.value,
          }))
        : report.monthly.map(({ month, value }, i) => ({
            period: month,
            spending: value,
            income: report.monthlyIncome[i]!.value,
          })),
    [report, yearly],
  );
  return (
    <>
      <div className="insight-heading">
        <h2>Financial trends</h2>
        {report.annual.length > 1 && (
          <div role="group" aria-label="Trend interval">
            <Button
              variant="ghost"
              aria-pressed={!yearly}
              onClick={() => setMode('months')}
            >
              Monthly
            </Button>
            <Button
              variant="ghost"
              aria-pressed={yearly}
              onClick={() => setMode('years')}
            >
              Yearly
            </Button>
          </div>
        )}
      </div>
      <div className="overview-visuals">
        <FlowChart
          rows={rows}
          busy={busy}
          commodity={report.commodity}
          onSelect={onPeriod}
        />
        <SpendingMix
          {...report.mix}
          currentAccount={account}
          commodity={report.commodity}
          busy={busy}
          onSelect={onAccount}
        />
      </div>
      <div className="overview-caption">
        <span>
          Choose a period or category to narrow the report. Boundary periods can
          be partial.
        </span>
        <a href="#/activity/transactions">View matching transactions →</a>
      </div>
    </>
  );
}
