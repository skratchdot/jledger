import { useState } from 'react';
import { monthBounds, type Filters, type Report } from '@jledger/core';
import { chartPercentages } from '../chart-scale';
import { commodityLabel } from '../commodity-label';
import { Money } from './money';
import { Button } from './ui/button';
import './reports.css';

type Props = {
  report: Report;
  filters: Filters;
  busy: boolean;
  onApply: (next: Filters) => void;
};
const measures = {
  income: 'Income',
  spending: 'Spending',
  surplus: 'Net surplus',
};
type Measure = keyof typeof measures;
type Group = 'Account' | 'Month' | 'Year';
type Series = Report['categories'] | Report['monthly'] | Report['annual'];

function dates(filters: Filters) {
  if (filters.month) return filters.month;
  if (filters.dateFrom && filters.dateTo)
    return filters.dateFrom + ' – ' + filters.dateTo;
  if (filters.dateFrom) return 'From ' + filters.dateFrom;
  if (filters.dateTo) return 'Through ' + filters.dateTo;
  return 'All dates';
}

// Intersect a selected period with the active dates, including partial months.
function narrow(filters: Filters, group: Group, key: string): Filters {
  if (group === 'Account') return { ...filters, account: key };
  const bounds =
    group === 'Year'
      ? { dateFrom: key + '-01-01', dateTo: key + '-12-31' }
      : monthBounds(key);
  const dateFrom =
    filters.dateFrom > bounds.dateFrom ? filters.dateFrom : bounds.dateFrom;
  const dateTo =
    filters.dateTo && filters.dateTo < bounds.dateTo
      ? filters.dateTo
      : bounds.dateTo;
  const wholeMonth =
    group === 'Month' &&
    dateFrom === bounds.dateFrom &&
    dateTo === bounds.dateTo;
  return { ...filters, dateFrom, dateTo, month: wholeMonth ? key : '' };
}

const PAGE_SIZE = 12;
function Breakdown({
  rows,
  group,
  title,
  reverse = false,
  bars = true,
  report,
  filters,
  busy,
  onApply,
}: Props & {
  rows: Series;
  group: Group;
  title: string;
  reverse?: boolean;
  bars?: boolean;
}) {
  const [state, setState] = useState({ rows, page: 0 });
  if (state.rows !== rows) setState({ rows, page: 0 });
  const page = state.rows === rows ? state.page : 0;
  const start = page * PAGE_SIZE;
  // Account totals arrive ranked by exact amount, periods in ascending order.
  // Slice before reversing so work stays bounded even for large account trees.
  const slice = reverse
    ? rows
        .slice(
          Math.max(0, rows.length - start - PAGE_SIZE),
          rows.length - start,
        )
        .reverse()
    : rows.slice(start, start + PAGE_SIZE);
  const visible = slice.map((row) =>
    Array.isArray(row)
      ? { key: row[0], value: row[1] }
      : { key: 'month' in row ? row.month : row.year, value: row.value },
  );
  const widths = chartPercentages(visible.map((row) => row.value));
  const signed = visible.some((row) => row.value.startsWith('-'));
  return (
    <section className="panel report-lines" aria-label={title} aria-busy={busy}>
      <header>
        <h2>{title}</h2>
        <span>
          {rows.length.toLocaleString()} {group.toLowerCase()}
          {rows.length === 1 ? '' : 's'}
        </span>
      </header>
      {visible.length ? (
        <>
          <table aria-label={title}>
            <thead>
              <tr>
                <th scope="col">{group}</th>
                <th scope="col">Amount</th>
              </tr>
            </thead>
            <tbody>
              {visible.map(({ key, value }, index) => {
                const width = widths[index]! / (signed ? 2 : 1);
                const left = signed
                  ? value.startsWith('-')
                    ? 50 - width
                    : 50
                  : 0;
                return (
                  <tr key={key}>
                    <th scope="row">
                      <Button
                        variant="ghost"
                        aria-label={'Filter ' + group.toLowerCase() + ' ' + key}
                        disabled={busy}
                        focusableWhenDisabled
                        onClick={() => onApply(narrow(filters, group, key))}
                      >
                        {key}
                      </Button>
                      {bars && (
                        <span
                          className="report-line-track"
                          data-signed={signed}
                          aria-hidden="true"
                        >
                          <span
                            style={{ width: width + '%', left: left + '%' }}
                            data-negative={value.startsWith('-')}
                          />
                        </span>
                      )}
                    </th>
                    <td>
                      <Money quantity={value} commodity={report.commodity} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length > PAGE_SIZE && (
            <div className="report-data-pages">
              <Button
                variant="outline"
                disabled={busy || page === 0}
                focusableWhenDisabled
                onClick={() => setState({ rows, page: page - 1 })}
              >
                Previous
              </Button>
              <span role="status">
                {start + 1}–{start + visible.length} of{' '}
                {rows.length.toLocaleString()}
              </span>
              <Button
                variant="outline"
                disabled={busy || start + visible.length >= rows.length}
                focusableWhenDisabled
                onClick={() => setState({ rows, page: page + 1 })}
              >
                Next
              </Button>
            </div>
          )}
        </>
      ) : (
        <p>No matching {group.toLowerCase()}s for this measure.</p>
      )}
    </section>
  );
}

function Statement({ report, filters, busy, onApply }: Props) {
  const prior = report.comparison;
  const previous =
    prior &&
    (prior.previousMonth ||
      prior.previousDateFrom + ' – ' + prior.previousDateTo);
  return (
    <section
      className="panel result-statement"
      aria-label="Income statement"
      aria-busy={busy}
    >
      <header>
        <h2>{busy ? 'Updating statement…' : dates(filters)}</h2>
        <span>
          {commodityLabel(report.commodity)} · {report.count.toLocaleString()}{' '}
          matching {report.count === 1 ? 'transaction' : 'transactions'}
        </span>
      </header>
      <table aria-label="Income statement">
        <thead>
          <tr>
            <th scope="col">Measure</th>
            <th scope="col">Selected</th>
            {prior && (
              <>
                <th scope="col">Previous</th>
                <th scope="col">Change</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {(['income', 'spending', 'surplus'] as const).map((measure) => (
            <tr key={measure}>
              <th scope="row">{measures[measure]}</th>
              <td data-label="Selected">
                <Money
                  quantity={report[measure]}
                  commodity={report.commodity}
                />
              </td>
              {prior && (
                <>
                  <td data-label="Previous">
                    <Money
                      quantity={prior[measure]}
                      commodity={report.commodity}
                    />
                  </td>
                  <td data-label="Change">
                    <Money
                      quantity={prior[`${measure}Change`]}
                      commodity={report.commodity}
                      showPlus
                    />
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Net surplus is income less spending. Reversals reduce income and refunds
        reduce spending.
      </p>
      {prior ? (
        <div className="report-prior">
          <span>
            Previous period · {previous}
            {!prior.count ? ' · No matching transactions' : ''}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() =>
              onApply({
                ...filters,
                month: prior.previousMonth,
                dateFrom: prior.previousDateFrom,
                dateTo: prior.previousDateTo,
              })
            }
          >
            Explore previous period
          </Button>
        </div>
      ) : (
        <p>Choose a month or both dates to compare with the previous period.</p>
      )}
    </section>
  );
}

function CustomReport(props: Props) {
  const { report, filters } = props;
  const [measure, setMeasure] = useState<Measure>('spending');
  const [chosenGroup, setGroup] = useState<Group>();
  const group =
    chosenGroup ?? (report.monthly.length > PAGE_SIZE ? 'Year' : 'Month');
  const [ascending, setAscending] = useState(false);
  const [bars, setBars] = useState(true);
  const accounts = group === 'Account';
  const rows = {
    Account: measure === 'income' ? report.incomeAccounts : report.categories,
    Year: {
      income: report.annualIncome,
      spending: report.annual,
      surplus: report.annualSurplus,
    }[measure],
    Month: {
      income: report.monthlyIncome,
      spending: report.monthly,
      surplus: report.monthlySurplus,
    }[measure],
  }[group];
  return (
    <>
      <section
        className="panel report-builder"
        aria-label="Custom report controls"
      >
        <header>
          <h2>{props.busy ? 'Updating report…' : dates(filters)}</h2>
          <span>
            {measures[measure]} ·{' '}
            <Money quantity={report[measure]} commodity={report.commodity} />
          </span>
        </header>
        <div className="report-options">
          <label>
            Measure
            <select
              value={measure}
              onChange={(event) => {
                const next = event.target.value as Measure;
                if (next === 'surplus' && accounts) setGroup('Month');
                setMeasure(next);
              }}
            >
              <option value="spending">Spending</option>
              <option value="income">Income</option>
              <option value="surplus">Net surplus</option>
            </select>
          </label>
          <label>
            Group by
            <select
              value={group}
              onChange={(event) => setGroup(event.target.value as Group)}
            >
              <option>Month</option>
              <option>Year</option>
              <option disabled={measure === 'surplus'}>Account</option>
            </select>
          </label>
          <label>
            Order
            <select
              value={ascending ? 'asc' : 'desc'}
              onChange={(event) => setAscending(event.target.value === 'asc')}
            >
              <option value="desc">
                {accounts ? 'Highest first' : 'Newest first'}
              </option>
              <option value="asc">
                {accounts ? 'Lowest first' : 'Oldest first'}
              </option>
            </select>
          </label>
          <label className="report-show-bars">
            <input
              type="checkbox"
              checked={bars}
              onChange={(event) => setBars(event.target.checked)}
            />
            Show bars
          </label>
        </div>
        <p>
          {accounts
            ? 'Rows show direct postings. Select an account to include its subaccounts.'
            : 'Select a period to narrow the dates. Boundary periods may be partial.'}{' '}
          {bars && 'Bars compare amounts on this page.'}
        </p>
      </section>
      <Breakdown
        {...props}
        key={group + measure + ascending}
        rows={rows}
        group={group}
        title={measures[measure] + ' by ' + group.toLowerCase()}
        reverse={accounts ? ascending : !ascending}
        bars={bars}
      />
    </>
  );
}

export function Reports({ custom, ...props }: Props & { custom: boolean }) {
  return (
    <div className="filtered-reports">
      {custom ? (
        <CustomReport {...props} />
      ) : (
        <>
          <Statement {...props} />
          <p>
            Rows show direct postings. Select an account to explore it and its
            subaccounts. Bars compare amounts within each page.
          </p>
          <div className="report-pair">
            <Breakdown
              {...props}
              rows={props.report.incomeAccounts}
              group="Account"
              title="Income by account"
            />
            <Breakdown
              {...props}
              rows={props.report.categories}
              group="Account"
              title="Spending by account"
            />
          </div>
        </>
      )}
    </div>
  );
}
