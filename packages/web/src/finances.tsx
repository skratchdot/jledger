import { InvestmentReport } from './components/investment-report';
import { Money } from './components/money';
import { monthBounds } from '@jledger/core';
import { useLayoutEffect, useState } from 'react';
import { chartPercentages } from './chart-scale';
import { navigate } from './use-workspace';
import { commodityLabel } from './commodity-label';
import { Button } from './components/ui/button';
import {
  PRICE_PAGE_SIZE,
  STATEMENT_PAGE_SIZE,
  type StatementPage,
} from './journal-engine';
import type { useJournal } from './use-journal';
import { MonthlyBudgetPanel, EmptyBudget } from './monthly-budget';
import './finances.css';

interface FinancesProps {
  path: string;
  engine: ReturnType<typeof useJournal>;
  onAccount: (
    account: string,
    commodity: string,
    through: string,
    budgetMonth?: string,
  ) => void;
}

const monthName = new Intl.DateTimeFormat('en', {
  month: 'long',
  timeZone: 'UTC',
});
function labelMonth(month: string) {
  return (
    monthName.format(new Date(month + '-01T00:00:00Z')) +
    ' ' +
    month.slice(0, 4)
  );
}

export function Finances({ engine, onAccount, path }: FinancesProps) {
  const all = path === '/finances';
  const prices = path === '/investments/prices';
  const investmentView =
    path === '/investments'
      ? 'portfolio'
      : path === '/investments/performance'
        ? 'performance'
        : undefined;
  const positionGroup =
    path === '/accounts/assets'
      ? 'assets'
      : path === '/accounts/liabilities'
        ? 'liabilities'
        : undefined;
  const debt = positionGroup === 'liabilities';
  const holdingTitle = positionGroup
    ? debt
      ? 'Liability accounts'
      : 'Asset accounts'
    : 'Holdings';
  const valuation = all || prices || path === '/accounts/net-worth';
  const cash = all || path === '/finances/cash-flow';
  const balance =
    all ||
    path === '/reports/balance-sheet' ||
    path === '/accounts/net-worth' ||
    path === '/investments/holdings';
  const holdings = !!positionGroup || all || path === '/investments/holdings';
  const { summary, requestStatement, statement, statementError } = engine;
  const { statementCommodities: commodities = summary.commodities } = summary;
  const investments = path.startsWith('/investments');
  const months = investments
    ? (summary.investmentMonths ?? summary.months)
    : summary.months;
  const [commodity, setCommodity] = useState(() => {
    if (summary.everydayCommodity !== undefined)
      return summary.everydayCommodity;
    const currencies = new Set(Intl.supportedValuesOf('currency'));
    return (
      commodities.find(
        (name) => currencies.has(name) || /^[$€£]$/.test(name),
      ) ??
      commodities[0] ??
      ''
    );
  });
  const latestJournal = months.at(-1) ?? '';
  const latestUnit = summary.latestPostingDates?.get(commodity)?.slice(0, 7);
  // Keep a common closing date when comparing different reporting units.
  const [month, setMonth] = useState(
    investmentView ? latestJournal : (latestUnit ?? latestJournal),
  );
  const [currentPricesOnly, setCurrentPricesOnly] = useState(false);
  const [budgetOffset, setBudgetOffset] = useState(0);
  const [priceOffset, setPriceOffset] = useState(0);
  const [showPrices, setShowPrices] = useState(prices);
  useLayoutEffect(() => setShowPrices(prices), [prices]);
  const [offset, setOffset] = useState(0);
  const [previousPath, setPreviousPath] = useState(path);
  if (previousPath !== path) {
    setPreviousPath(path);
    if (!months.includes(month)) setMonth(latestUnit ?? latestJournal);
    setPriceOffset(0);
    setOffset(0);
    setBudgetOffset(0);
  }
  const { dateFrom: from, dateTo: through } = month
    ? monthBounds(month)
    : { dateFrom: '', dateTo: '' };

  useLayoutEffect(() => {
    if (from && through)
      return requestStatement({
        from,
        through,
        commodity,
        offset,
        currentPricesOnly: investmentView ? false : currentPricesOnly,
        ...(positionGroup && { positionGroup }),
        ...(investmentView && { investmentView }),
        priceOffset,
        budgetOffset,
      });
  }, [
    requestStatement,
    from,
    through,
    commodity,
    offset,
    currentPricesOnly,
    positionGroup,
    investmentView,
    priceOffset,
    budgetOffset,
  ]);

  if (!month)
    return (
      <p className="muted">
        Add dated postings to your journal to see a statement.
      </p>
    );

  const monthIndex = months.indexOf(month);
  const previous = months[monthIndex - 1];
  const next = months[monthIndex + 1];
  function selectMonth(value: string) {
    setMonth(value);
    setOffset(0);
    setBudgetOffset(0);
    setPriceOffset(0);
  }
  function selectCommodity(value: string) {
    setCommodity(value);
    setOffset(0);
    setBudgetOffset(0);
    setPriceOffset(0);
  }
  const amount = (quantity: string) => (
    <Money quantity={quantity} commodity={commodity} />
  );
  const unit = statement?.unit;
  const group = statement?.positionSummary;
  const pageEnd = statement ? statement.offset + statement.positions.length : 0;
  return (
    <div className="finances">
      <div className="statement-toolbar panel">
        <div className="finances-controls">
          <label>
            Statement month
            <select value={month} onChange={(e) => selectMonth(e.target.value)}>
              {months.map((m) => (
                <option key={m} value={m}>
                  {labelMonth(m)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Reporting commodity
            <select
              value={commodity}
              onChange={(e) => selectCommodity(e.target.value)}
            >
              {commodities.map((c) => (
                <option key={c} value={c}>
                  {commodityLabel(c)}
                </option>
              ))}
            </select>
          </label>
          <p>
            {investments && 'Includes price dates · '}Full journal through{' '}
            <time dateTime={through}>{through}</time>
          </p>
        </div>

        <nav className="statement-periods" aria-label="Statement periods">
          <p>
            {latestUnit ? (
              <>
                Latest posting in <strong>{commodityLabel(commodity)}</strong> ·{' '}
                {labelMonth(latestUnit)}
              </>
            ) : (
              'This commodity appears only in prices.'
            )}
            {latestUnit !== latestJournal && (
              <> · Latest journal month is {labelMonth(latestJournal)}</>
            )}
          </p>
          {months.length > 1 && (
            <div>
              <Button
                variant="outline"
                size="sm"
                aria-label={
                  (investments
                    ? 'Previous valuation month'
                    : 'Previous posting month') +
                  (previous ? ', ' + labelMonth(previous) : ', Earlier')
                }
                disabled={!previous}
                onClick={() => previous && selectMonth(previous)}
              >
                ← {previous ? labelMonth(previous) : 'Earlier'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                aria-label={
                  (investments
                    ? 'Next valuation month'
                    : 'Next posting month') +
                  (next ? ', ' + labelMonth(next) : ', Later')
                }
                disabled={!next}
                onClick={() => next && selectMonth(next)}
              >
                {next ? labelMonth(next) : 'Later'} →
              </Button>
              {latestUnit && latestUnit !== latestJournal && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={month === latestUnit}
                  onClick={() => selectMonth(latestUnit)}
                >
                  Latest for commodity
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                disabled={month === latestJournal}
                onClick={() => selectMonth(latestJournal)}
              >
                Latest in journal
              </Button>
            </div>
          )}
        </nav>

        {valuation && (
          <label className="price-policy">
            <input
              type="checkbox"
              checked={currentPricesOnly}
              onChange={(e) => {
                setCurrentPricesOnly(e.target.checked);
                setPriceOffset(0);
              }}
            />
            Require prices from this month
          </label>
        )}
      </div>
      {statementError ? (
        <p role="alert">{statementError}</p>
      ) : !statement ? (
        <p role="status">Preparing statement…</p>
      ) : (
        <>
          {investmentView && (
            <InvestmentReport
              path={path}
              month={month}
              commodity={commodity}
              statement={statement}
              onCommodity={selectCommodity}
              onPage={setPriceOffset}
            />
          )}
          {valuation && (
            <section
              className="finances-valuation"
              aria-label="Priced net assets"
              aria-live="polite"
            >
              <div>
                <h2>Priced net assets</h2>
                <strong>
                  {statement.total === null
                    ? 'Valuation unavailable'
                    : amount(statement.total)}
                </strong>
              </div>
              <div>
                {statement.total === null && (
                  <p className="finances-alert">
                    {statement.unpriced}{' '}
                    {statement.unpriced === 1
                      ? 'commodity has'
                      : 'commodities have'}{' '}
                    {currentPricesOnly
                      ? 'missing prices, older prices or unclassified accounts'
                      : 'missing prices or unclassified accounts'}
                    . No combined total is shown.
                  </p>
                )}
                {statement.olderPrices > 0 && (
                  <p className="finances-alert">
                    {statement.olderPrices}{' '}
                    {statement.olderPrices === 1
                      ? 'price predates'
                      : 'prices predate'}{' '}
                    {from}.{' '}
                    {currentPricesOnly
                      ? 'Excluded from valuation.'
                      : 'Used at the last recorded rate.'}
                  </p>
                )}
                <p>
                  Direct journal prices through {through}. No external quotes.
                </p>
              </div>
            </section>
          )}
          {prices && !statement.priceCount && (
            <section>
              <h2>Price details</h2>
              <p>No price details available for this period.</p>
              <p>
                Direct prices are needed when a nonzero balance is held in
                another commodity. Choose another month or reporting commodity
                to compare.
              </p>
            </section>
          )}
          {valuation && statement.priceCount > 0 && (
            <PriceDetails
              statement={statement}
              from={from}
              amount={amount}
              showPrices={showPrices}
              setShowPrices={setShowPrices}
              setPriceOffset={setPriceOffset}
              onHoldings={(value) => {
                selectCommodity(value);
                navigate('/investments/holdings');
              }}
            />
          )}
          {path === '/reports/budget' && !statement.budget && <EmptyBudget />}
          {(all || path === '/reports/budget') && statement.budget && (
            <MonthlyBudgetPanel
              budget={statement.budget}
              commodity={commodity}
              onPage={setBudgetOffset}
              onAccount={(account) =>
                onAccount(account, commodity, through, month)
              }
            />
          )}
          {(cash || balance || holdings) &&
            (unit ? (
              <>
                {positionGroup && group && (
                  <div className="finances-summary">
                    <StatementChart
                      title={
                        debt ? 'Liabilities owed' : 'Assets including cash'
                      }
                      caption={labelMonth(month)}
                      commodity={commodity}
                      rows={[
                        [
                          debt ? 'Opening debt' : 'Opening assets',
                          group.opening,
                        ],
                        ['Net movement', group.movement],
                        [
                          debt ? 'Closing debt' : 'Closing assets',
                          group.closing,
                        ],
                      ]}
                    />
                  </div>
                )}
                {(balance || cash) && (
                  <div className="finances-summary">
                    {cash && (
                      <StatementChart
                        title="Cash movement"
                        caption={labelMonth(month)}
                        commodity={commodity}
                        rows={[
                          ['Opening cash', unit.cash.opening],
                          ['Net movement', unit.cash.movement],
                          ['Closing cash', unit.cash.closing],
                        ]}
                      />
                    )}
                    {balance && (
                      <StatementChart
                        title="Balance sheet"
                        caption={'As of ' + through}
                        commodity={commodity}
                        rows={[
                          ['Assets including cash', unit.assets],
                          ['Liabilities owed', unit.liabilities],
                          ['Net assets', unit.net],
                        ]}
                      />
                    )}
                  </div>
                )}
                {!holdings && (
                  <a className="statement-link" href="#/investments/holdings">
                    Explore account balances in {commodityLabel(commodity)} →
                  </a>
                )}
                {holdings && (
                  <section
                    aria-label={holdingTitle}
                    className="finances-holdings"
                  >
                    <div className="statement-heading">
                      <h2>{holdingTitle}</h2>
                      <span>
                        {statement.count.toLocaleString()}{' '}
                        {statement.count === 1 ? 'account' : 'accounts'}
                      </span>
                    </div>
                    {group && group.unclassified > 0 && (
                      <p className="statement-exclusions">
                        {group.unclassified.toLocaleString()} unclassified{' '}
                        {group.unclassified === 1
                          ? 'account is'
                          : 'accounts are'}{' '}
                        excluded.{' '}
                        <a
                          className="statement-link"
                          href="#/investments/holdings"
                        >
                          Review all holdings →
                        </a>
                      </p>
                    )}
                    {statement.count ? (
                      <p>
                        {debt &&
                          'Debt is positive when you owe money. Payments reduce the balance. '}
                        Direct balances in {commodityLabel(commodity)}. Open an
                        account to see its transactions and subaccounts through{' '}
                        {through}.
                      </p>
                    ) : (
                      <p role="status">
                        No {positionGroup} in {commodityLabel(commodity)}{' '}
                        through {through}. Choose another commodity or month.
                      </p>
                    )}
                    <ul>
                      {statement.positions.map((position) => (
                        <li key={position.account}>
                          <div>
                            <Button
                              variant="ghost"
                              aria-label={'View ' + position.account}
                              onClick={() =>
                                onAccount(position.account, commodity, through)
                              }
                            >
                              {position.account} <span aria-hidden="true" />
                            </Button>
                            <small data-kind={position.kind}>
                              {position.kind === 'unclassified'
                                ? 'Unclassified · excluded from totals'
                                : position.kind}
                            </small>
                          </div>
                          <dl>
                            <div>
                              <dt>Opening</dt>
                              <dd>{amount(position.opening)}</dd>
                            </div>
                            <div>
                              <dt>Movement</dt>
                              <dd>{amount(position.movement)}</dd>
                            </div>
                            <div>
                              <dt>Closing</dt>
                              <dd>{amount(position.closing)}</dd>
                            </div>
                          </dl>
                        </li>
                      ))}
                    </ul>
                    {statement.count > STATEMENT_PAGE_SIZE && (
                      <nav aria-label={holdingTitle + ' pages'}>
                        <Button
                          variant="outline"
                          aria-label={'Previous ' + holdingTitle.toLowerCase()}
                          disabled={!statement.offset}
                          onClick={() =>
                            setOffset(
                              Math.max(
                                0,
                                statement.offset - STATEMENT_PAGE_SIZE,
                              ),
                            )
                          }
                        >
                          Previous
                        </Button>
                        <span>
                          {statement.offset + 1}–{pageEnd} of {statement.count}
                        </span>
                        <Button
                          variant="outline"
                          aria-label={'Next ' + holdingTitle.toLowerCase()}
                          disabled={pageEnd >= statement.count}
                          onClick={() => setOffset(pageEnd)}
                        >
                          Next
                        </Button>
                      </nav>
                    )}
                  </section>
                )}
              </>
            ) : (
              <p role="status">
                No {positionGroup ?? 'holdings'} in {commodityLabel(commodity)}{' '}
                through {through}. Choose another commodity or month to see
                account balances.
              </p>
            ))}
        </>
      )}
    </div>
  );
}

const priceIssues = {
  missing: 'Missing direct price',
  unclassified: 'Unclassified account',
  stale: 'Older price excluded',
};
function PriceDetails({
  statement,
  from,
  amount,
  showPrices,
  setShowPrices,
  setPriceOffset,
  onHoldings,
}: {
  statement: StatementPage;
  from: string;
  amount: (value: string) => React.ReactNode;
  showPrices: boolean;
  setShowPrices: (value: boolean) => void;
  setPriceOffset: (offset: number) => void;
  onHoldings: (commodity: string) => void;
}) {
  return (
    <section className="price-coverage" aria-label="Price details">
      <div className="statement-heading">
        <h2>Price coverage</h2>
        <span data-warning={statement.unpriced > 0}>
          {statement.unpriced > 0
            ? statement.unpriced + ' unresolved'
            : 'All required prices available'}
        </span>
      </div>
      <Button
        variant="outline"
        aria-expanded={showPrices}
        onClick={() => setShowPrices(!showPrices)}
      >
        {showPrices ? 'Hide' : 'Show'} price details ({statement.priceCount})
      </Button>
      {showPrices && (
        <>
          <ul>
            {statement.prices.map((line) => (
              <li key={line.commodity}>
                <div>
                  <Button
                    variant="ghost"
                    className="statement-link"
                    onClick={() => onHoldings(line.commodity)}
                    aria-label={
                      'Explore holdings in ' + commodityLabel(line.commodity)
                    }
                  >
                    {commodityLabel(line.commodity)} →
                  </Button>
                  {line.issue !== 'unclassified' && (
                    <p>
                      Net balance ·{' '}
                      <Money quantity={line.net} commodity={line.commodity} />
                    </p>
                  )}
                  {line.price && (
                    <p>
                      1 unit = <Money {...line.price.amount} /> ·{' '}
                      {line.price.date} {line.price.time}
                    </p>
                  )}
                  {line.price && (
                    <p>
                      {line.price.source.file} · line {line.price.source.line}
                    </p>
                  )}
                </div>
                <div className="price-result" data-warning={!!line.issue}>
                  {line.issue
                    ? priceIssues[line.issue]
                    : line.value !== undefined && amount(line.value)}
                  {line.price && !line.issue && line.price.date < from && (
                    <p>Older price used</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {statement.priceCount > PRICE_PAGE_SIZE && (
            <nav aria-label="Price pages">
              <Button
                variant="outline"
                disabled={!statement.priceOffset}
                onClick={() =>
                  setPriceOffset(statement.priceOffset - PRICE_PAGE_SIZE)
                }
              >
                Previous prices
              </Button>
              <span>
                {statement.priceOffset + 1}–
                {statement.priceOffset + statement.prices.length} of{' '}
                {statement.priceCount}
              </span>
              <Button
                variant="outline"
                disabled={
                  statement.priceOffset + PRICE_PAGE_SIZE >=
                  statement.priceCount
                }
                onClick={() =>
                  setPriceOffset(statement.priceOffset + PRICE_PAGE_SIZE)
                }
              >
                Next prices
              </Button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}

// Only the geometry uses approximate values. Keep a common zero across the
// three measurements, including when balances cross zero during the month.
function StatementChart({
  title,
  caption,
  commodity,
  rows,
}: {
  title: string;
  caption: string;
  commodity: string;
  rows: [string, string][];
}) {
  const widths = chartPercentages(rows.map(([, quantity]) => quantity));
  let left = 0,
    right = 0;
  rows.forEach(([, quantity], i) => {
    if (quantity.startsWith('-')) left = Math.max(left, widths[i]!);
    else right = Math.max(right, widths[i]!);
  });
  const scale = 100 / (left + right || 100);
  const origin = left * scale;
  return (
    <section aria-label={title}>
      <div className="statement-heading">
        <h2>{title}</h2>
        <span>{commodityLabel(commodity)}</span>
      </div>
      <p>{caption}</p>
      <dl>
        {rows.map(([label, quantity], i) => {
          const width = widths[i]! * scale;
          const negative = quantity.startsWith('-');
          return (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <Money commodity={commodity} quantity={quantity} />
              </dd>
              <dd className="statement-track" aria-hidden="true">
                <span
                  data-negative={negative}
                  style={{
                    left: (negative ? origin - width : origin) + '%',
                    width: width + '%',
                  }}
                />
                <i style={{ left: origin + '%' }} />
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
