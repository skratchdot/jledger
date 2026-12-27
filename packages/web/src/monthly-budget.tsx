import { Money } from './components/money';
import { chartPercentages } from './chart-scale';
import { compare } from '@jledger/core';
import { Button } from './components/ui/button';
import { BUDGET_PAGE_SIZE, type BudgetPage } from './journal-engine';
import './monthly-budget.css';
import './budget-progress.css';

interface MonthlyBudgetProps {
  budget: BudgetPage;
  commodity: string;
  onPage: (offset: number) => void;
  onAccount: (account: string) => void;
}

const columns = [
  ['planned', 'Planned'],
  ['actual', 'Actual'],
  ['remaining', 'Remaining'],
] as const;

export function EmptyBudget() {
  return (
    <section aria-label="Monthly budget" className="panel monthly-budget">
      <h2>Set a monthly budget</h2>
      <p>
        This journal has no monthly expense templates. Add a template to your
        journal file, then reopen it to compare planned and actual spending.
      </p>
      <details className="budget-example">
        <summary>Example journal entry</summary>
        <pre>{`~ Monthly from 2025-01-01 to 2026-01-01
  expenses:groceries  300 USD
  assets:cash`}</pre>
        <p>
          This sets a grocery target for each month of 2025. Use the first day
          of the month after the final budget month as the end date.
        </p>
      </details>
    </section>
  );
}

function BudgetProgress({
  planned,
  actual,
  remaining,
}: Pick<BudgetPage, 'planned' | 'actual' | 'remaining'>) {
  if (compare(planned, '0') <= 0) return null;
  if (compare(actual, '0') < 0)
    return <div className="budget-refund">Net refund</div>;
  const [target, spent] = chartPercentages([planned, actual]);
  return (
    <div
      className="budget-track"
      data-over={compare(remaining, '0') < 0}
      aria-hidden="true"
    >
      <span style={{ width: spent + '%' }} />
      <i style={{ left: target + '%' }} />
    </div>
  );
}

export function MonthlyBudgetPanel({
  budget,
  commodity,
  onPage,
  onAccount,
}: MonthlyBudgetProps) {
  const { rows, count, offset, error } = budget;
  const end = offset + rows.length;
  const amount = (quantity: string) => (
    <Money quantity={quantity} commodity={commodity} />
  );
  const balanceClass = (remaining: string) =>
    compare(remaining, '0') < 0 ? 'budget-over' : 'budget-remaining';
  return (
    <section className="panel monthly-budget" aria-label="Monthly budget">
      <h2>Monthly budget</h2>
      {error ? (
        <p role="alert">{error}</p>
      ) : !rows.length ? (
        <p role="status">No expense budget for this month and commodity.</p>
      ) : (
        <>
          <p>
            {count.toLocaleString()}{' '}
            {count === 1 ? 'budgeted account' : 'budgeted accounts'} · Actual
            spending includes real expense postings less refunds. Unbudgeted
            expenses are excluded.
          </p>
          <dl>
            {columns.map(([key, label]) => (
              <div
                key={key}
                className={
                  key === 'remaining'
                    ? balanceClass(budget.remaining)
                    : undefined
                }
              >
                <dt>{label}</dt>
                <dd>{amount(budget[key])}</dd>
              </div>
            ))}
          </dl>
          <BudgetProgress {...budget} />
          <p className="budget-key">
            Each bar compares spending with its own target. The marker shows the
            plan. Red bars exceed the target.
          </p>
          <table aria-label="Budget by account">
            <thead>
              <tr>
                <th scope="col">Account</th>
                {columns.map(([key, label]) => (
                  <th key={key} scope="col">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.account}>
                  <th scope="row">
                    <Button
                      variant="ghost"
                      aria-label={'View ' + row.account}
                      onClick={() => onAccount(row.account)}
                    >
                      {row.account} <span aria-hidden="true">→</span>
                    </Button>
                    <BudgetProgress {...row} />
                  </th>
                  {columns.map(([key, label]) => (
                    <td
                      key={key}
                      className={
                        key === 'remaining'
                          ? balanceClass(row.remaining)
                          : undefined
                      }
                    >
                      <span aria-hidden="true">{label}</span>
                      {amount(row[key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            Each posting counts toward its own budget or the nearest parent with
            a budget. Select an account to see the matching transactions.
          </p>
          {count > BUDGET_PAGE_SIZE && (
            <div className="budget-pages">
              <p role="status">
                Accounts {offset + 1}–{end} of {count.toLocaleString()}
              </p>
              <Button
                size="sm"
                variant="outline"
                aria-label="Previous budget accounts"
                disabled={offset === 0}
                onClick={() => onPage(Math.max(0, offset - BUDGET_PAGE_SIZE))}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                aria-label="Next budget accounts"
                disabled={end >= count}
                onClick={() => onPage(offset + BUDGET_PAGE_SIZE)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
