import { ActivitySummary } from './activity-summary';
import { Money } from './money';
import { useId } from 'react';
import { chartPercentages } from '../chart-scale';
import type { Report } from '../journal-engine';
import { Button } from './ui/button';
import './activity.css';

interface ActivityProps {
  report: Report;
  busy: boolean;
  onPayee: (name: string) => void;
  onInspect: (id: number) => void;
}

/** Only the worker's top ten rows in each category cross into this view. */
export function Activity({ report, busy, onPayee, onInspect }: ActivityProps) {
  const prefix = useId();
  const { activity, commodity } = report;
  if (!activity)
    return (
      <p className="muted" role="status">
        {busy ? 'Preparing activity…' : 'No spending activity to show.'}
      </p>
    );
  const { payees, purchases } = activity;
  const widths = chartPercentages(payees.map((row) => row.spending));
  const purchaseWidths = chartPercentages(purchases.map((row) => row.spending));
  return (
    <div className="activity" aria-busy={busy}>
      <ActivitySummary
        label="Payee activity"
        items={[
          {
            name: 'Net spending',
            value: <Money quantity={report.spending} commodity={commodity} />,
          },
          { name: 'Top payee by spending', value: payees[0]?.name || '—' },
          {
            name: 'Largest purchase',
            value: purchases[0] ? (
              <Money quantity={purchases[0].spending} commodity={commodity} />
            ) : (
              '—'
            ),
          },
        ]}
      />
      <p className="activity-scope" role="status">
        {busy
          ? 'Updating activity…'
          : 'Each list shows up to 10 positive totals after refunds. Bars compare amounts with the largest in each list.'}
      </p>
      <div className="activity-grid">
        <section className="panel" aria-label="Top payees">
          <h2>Top payees</h2>
          <p>Select a payee to filter the register. Counts include refunds.</p>
          {payees.length ? (
            <ol>
              {payees.map(({ name, count, spending }, index) => {
                const detail = prefix + '-payee-' + index;
                return (
                  <li key={name}>
                    <Button
                      variant="ghost"
                      className="activity-row"
                      disabled={busy}
                      aria-label={'Filter payee ' + name}
                      aria-describedby={detail}
                      onClick={() => onPayee(name)}
                    >
                      <span className="activity-rank" aria-hidden="true">
                        {index + 1}
                      </span>
                      <span className="activity-name">{name}</span>
                      <span className="activity-details" id={detail}>
                        <span>
                          {count.toLocaleString()}{' '}
                          {count === 1 ? 'transaction' : 'transactions'}
                        </span>
                        <strong>
                          <Money quantity={spending} commodity={commodity} />
                        </strong>
                      </span>
                      <span className="activity-track" aria-hidden="true">
                        <span style={{ width: widths[index] + '%' }} />
                      </span>
                    </Button>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="activity-empty">
              No named payees have positive net spending.
            </p>
          )}
        </section>
        <section className="panel" aria-label="Largest purchases">
          <h2>Largest purchases</h2>
          <p>
            Open a purchase to see its postings. Dates are transaction dates.
          </p>
          {purchases.length ? (
            <ol>
              {purchases.map(({ id, description, date, spending }, index) => {
                const detail = prefix + '-purchase-' + index;
                const name = description || '(no description)';
                return (
                  <li key={id}>
                    <Button
                      variant="ghost"
                      className="activity-row activity-purchase"
                      disabled={busy}
                      aria-label={'Inspect purchase ' + name}
                      aria-describedby={detail}
                      onClick={() => onInspect(id)}
                    >
                      <span className="activity-rank" aria-hidden="true">
                        {index + 1}
                      </span>
                      <span className="activity-name">{name}</span>
                      <span className="activity-details" id={detail}>
                        <time dateTime={date}>{date}</time>
                        <strong>
                          <Money quantity={spending} commodity={commodity} />
                        </strong>
                      </span>
                      <span className="activity-track" aria-hidden="true">
                        <span style={{ width: purchaseWidths[index] + '%' }} />
                      </span>
                    </Button>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="activity-empty">
              No purchases have positive net spending.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
