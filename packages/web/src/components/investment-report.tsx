import { PRICE_PAGE_SIZE, type StatementPage } from '../journal-engine';
import { navigate } from '../use-workspace';
import { chartPercentages } from '../chart-scale';
import { commodityLabel } from '../commodity-label';
import { Money } from './money';
import { Button } from './ui/button';
import './investment-report.css';

export function InvestmentReport({
  statement,
  commodity,
  onCommodity,
  onPage,
  month,
  path,
}: {
  statement: StatementPage;
  commodity: string;
  month: string;
  path: string;
  onCommodity: (unit: string) => void;
  onPage: (offset: number) => void;
}) {
  const report = statement.investment;
  const performance = path === '/investments/performance';
  if (!report || performance !== (report.mode === 'performance'))
    return <p role="status">Preparing holdings…</p>;
  const amount = (quantity: string | null) =>
    quantity === null ? (
      'Unavailable'
    ) : (
      <Money quantity={quantity} commodity={commodity} />
    );
  const heights = chartPercentages(report.rows.map((row) => row.amount ?? '0'));
  const end = report.offset + report.rows.length;
  const missing = performance
    ? report.change === null
    : report.closing === null;
  return (
    <section
      className="investment-report panel"
      aria-label={performance ? 'Price performance' : 'Portfolio by commodity'}
    >
      <header>
        <div>
          <h2>
            {performance
              ? 'Price impact on opening assets'
              : 'Asset allocation'}
          </h2>
          <p>
            {performance
              ? 'Opening quantities held constant since ' + report.previous
              : 'Closing balances for ' + month}{' '}
            · {commodityLabel(commodity)}
          </p>
        </div>
        <a href={performance ? '#/investments' : '#/investments/performance'}>
          {performance ? 'View portfolio' : 'Compare performance'} →
        </a>
      </header>
      <dl>
        {performance ? (
          <>
            <div>
              <dt>Opening value</dt>
              <dd>{amount(report.opening)}</dd>
            </div>
            <div>
              <dt>At closing prices</dt>
              <dd>{amount(report.repriced)}</dd>
            </div>
            <div>
              <dt>Price change</dt>
              <dd>
                {amount(report.change)}{' '}
                {report.rate !== null && <small>({report.rate}%)</small>}
              </dd>
            </div>
          </>
        ) : (
          <>
            <div>
              <dt>Gross asset value</dt>
              <dd>{amount(report.closing)}</dd>
            </div>
            <div>
              <dt>Commodities held</dt>
              <dd>{report.count}</dd>
            </div>
          </>
        )}
      </dl>
      {missing && (
        <p className="notice">
          Missing direct journal prices. Totals that depend on those prices are
          unavailable. <a href="#/investments/prices">Review prices</a>
        </p>
      )}
      {!!report.excluded && (
        <p className="notice">
          Excluded {report.excluded} unclassified account and commodity
          balances. Check your account declarations.
        </p>
      )}
      <p>
        {performance
          ? 'Price changes only. Purchases, sales, dividends and other cash flows are excluded. This measures the opening basket, not your actual investment return.'
          : 'Includes cash and other classified assets. Liabilities are excluded.'}{' '}
        Uses the last direct journal price on or before each close.
      </p>
      {!report.count ? (
        <p className="empty">
          {performance
            ? 'No opening assets. Choose a later month to compare prices.'
            : 'No classified asset balances at this close.'}
        </p>
      ) : (
        <>
          <h3>
            {performance ? 'Contribution by commodity' : 'Value by commodity'}
          </h3>
          <p>
            Bars compare magnitudes on this page. Choose a commodity to inspect
            its holdings.
          </p>
          {report.rows.map((row, i) => (
            <button
              type="button"
              className="investment-row"
              key={row.commodity}
              onClick={() => {
                onCommodity(row.commodity);
                navigate('/investments/holdings');
              }}
            >
              <strong>{commodityLabel(row.commodity)} →</strong>
              <span className="investment-meter">
                <i
                  data-negative={row.amount?.startsWith('-')}
                  style={{ width: heights[i] + '%' }}
                />
              </span>
              <strong>{amount(row.amount)}</strong>
              <small>
                {performance ? 'Opening' : 'Closing'} units ·{' '}
                <Money commodity={row.commodity} quantity={row.quantity} />{' '}
                {performance && (
                  <>
                    {' '}
                    · {amount(row.base)} → {amount(row.mark)}
                  </>
                )}
              </small>
              <small>
                {row.commodity === commodity
                  ? 'Reporting unit'
                  : performance
                    ? 'Prices · ' +
                      (row.startDate ?? 'Missing') +
                      ' → ' +
                      (row.endDate ?? 'Missing')
                    : row.endDate
                      ? 'Price · ' + row.endDate
                      : 'Missing price'}
              </small>
            </button>
          ))}
          {report.count > PRICE_PAGE_SIZE && (
            <div className="report-data-pages">
              <Button
                variant="outline"
                disabled={!report.offset}
                onClick={() => onPage(report.offset - PRICE_PAGE_SIZE)}
              >
                Previous commodities
              </Button>
              {report.offset + 1}–{end} of {report.count}
              <Button
                variant="outline"
                disabled={end >= report.count}
                onClick={() => onPage(end)}
              >
                Next commodities
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
