import { compare, formatAmount } from '@jledger/core';
import { Button } from './components/ui/button';
import { BUDGET_PAGE_SIZE, type BudgetPage } from './journal-engine';
import './monthly-budget.css';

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

export function MonthlyBudgetPanel({
  budget,
  commodity,
  onPage,
  onAccount,
}: MonthlyBudgetProps) {
  const { rows, count, offset, error } = budget;
  const end = offset + rows.length;
  const amount = (quantity: string) => formatAmount({ quantity, commodity });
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
            Actual spending includes real expense postings less refunds for the
            selected month. Each posting counts toward its own budget or the
            nearest parent with a budget. Unbudgeted expenses are excluded.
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
                    {row.canDrill ? (
                      <Button
                        variant="ghost"
                        aria-label={'View ' + row.account}
                        onClick={() => onAccount(row.account)}
                      >
                        {row.account} <span aria-hidden="true">→</span>
                      </Button>
                    ) : (
                      row.account
                    )}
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
          {rows.some((row) => !row.canDrill) && (
            <p>
              Accounts with separately budgeted subaccounts cannot open a
              matching register.
            </p>
          )}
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
