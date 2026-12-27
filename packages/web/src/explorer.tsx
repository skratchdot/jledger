import {
  SettingsPages,
  defaultPreferences,
  type Preferences,
} from './components/settings-pages';
import { Reports } from './components/reports';
import { JournalFiles, JournalChecks } from './components/journal-index';
import { PeriodTrend } from './components/period-trend';
import './page-design.css';
import { useWorkspace, navigate } from './use-workspace';
import { ReportLink } from './components/report-link';

import { descriptions, WorkspacePage } from './components/workspace-page';
import { Totals, OverviewCharts } from './components/overview';
import { AnnualSpending } from './components/annual-spending';
import { Money } from './components/money';
import { commodityLabel } from './commodity-label';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  amountRangeError,
  ACCOUNT_TYPE_LABELS,
  effectivePostingStatus,
  type Source,
  type Location,
} from '@jledger/core';
import demo from '@jledger/examples/demo.journal?raw';
import { chartPercentages } from './chart-scale';
import { journalPeriods } from './journal-periods';
import { JournalBrowser } from './components/journal-browser';
import { ActivityCalendar } from './components/activity-calendar';
import { TagDirectory } from './components/tag-directory';
import { Activity } from './components/activity';
import { WorkspaceNav } from './components/workspace-nav';
import { Finances } from './finances';
import { useJournal } from './use-journal';
import { AdvancedFilters } from './components/advanced-filters';
import {
  emptyAdvancedFilters,
  snapshotFilters,
  clearAdvancedFilter,
  useFilterHistory,
} from './filter-history';
import { dateRangeError, monthBounds, type Filters } from './report-filters';
import {
  filterChips,
  ActiveFilters,
  type FilterChip,
} from './components/active-filters';
import { SavedFilters } from './components/saved-filters';
import { MonthlySpendingChart } from './components/monthly-spending-chart';
import { MonthlySurplus } from './components/monthly-surplus';
import { MonthlyIncome } from './components/monthly-income';
import { IncomeAccounts } from './components/income-accounts';
import { ReportDataTable } from './components/report-data-table';
import { VirtualRegister } from './components/virtual-register';
import { VirtualAccounts } from './components/virtual-accounts';
import { Button } from './components/ui/button';

const SIDEBAR_FILE_COUNT = 5;
const BASE = import.meta.env.BASE_URL;
const palette = ['#2459db', '#6c54ce', '#008493', '#ba4d83', '#5185e8'];
function metric(value: string, commodity: string) {
  return <Money quantity={value} commodity={commodity} />;
}

export function Explorer() {
  const history = useFilterHistory();
  const filters = history.filters;
  const { query, account, month, dateFrom, dateTo, commodity, status } =
    filters;
  const realOnly = filters.realOnly ?? false;
  const setQuery = (value: string) => history.change({ query: value }, 'query');
  const setAccount = (value: string) => history.change({ account: value });
  const setCommodity = (value: string) => history.change({ commodity: value });
  const setStatus = (value: string) => history.change({ status: value });
  const [sourceTarget, setSourceTarget] = useState<{
    revision: number;
    location: Location & { fileIndex?: number };
  }>();
  const {
    hash,
    path,
    view,
    statement,
    title,
    section,
    standalone,
    search,
    linkedFilters,
  } = useWorkspace();
  const [linkError, setLinkError] = useState('');
  const [tagPage, setTagPage] = useState({ search: '', offset: 0 });
  useEffect(() => {
    setTagPage((previous) =>
      previous.offset ? { ...previous, offset: 0 } : previous,
    );
  }, [filters]);
  const [preferences, setPreferences] =
    useState<Preferences>(defaultPreferences);
  const { includeSubaccounts, spendingDisplay } = preferences;
  const manualImport = useRef(false);
  const [offline, setOffline] = useState(false),
    [local, setLocal] = useState(false);
  const [accountRange, updateAccountRange] = useState({ start: 0, end: 40 });
  const setAccountRange = useCallback(
    (next: { start: number; end: number }) =>
      updateAccountRange((previous) =>
        previous.start === next.start && previous.end === next.end
          ? previous
          : next,
      ),
    [],
  );
  const [range, updateRange] = useState({ start: 0, end: 40 });
  const setRange = useCallback(
    (next: { start: number; end: number }) =>
      updateRange((previous) =>
        previous.start === next.start && previous.end === next.end
          ? previous
          : next,
      ),
    [],
  );
  const invalidDateRange = dateRangeError(dateFrom, dateTo);
  const amountError = amountRangeError(filters.minimum, filters.maximum);
  const invalidRange = invalidDateRange || amountError;
  const engine = useJournal(
    filters,
    range,
    accountRange,
    includeSubaccounts,
    view === 'activity' ? tagPage : false,
    path === '/finances/spending',
  );
  const {
    summary,
    journalRevision,
    report,
    busy,
    message,
    load,
    detail: selected,
    setDetail: setSelected,
  } = engine;
  const sources = summary.names;
  const valid = !summary.diagnosticCount;
  const accountCount = includeSubaccounts
    ? summary.accountRollupCount
    : summary.accountCount;
  const commodities = summary.commodities,
    months = summary.months;
  const currency = commodities.includes(commodity)
    ? commodity
    : (summary.everydayCommodity ?? commodities[0] ?? '');
  const latestDate = summary.latestPostingDates?.get(currency);
  const reportCurrency = report.commodity;
  const accountMatches = engine.accountView.matchCount;
  const accountAncestors = engine.accountView.count - accountMatches;
  const categories = report.categories.slice(0, 30);
  const comparison =
    !busy &&
    report.comparison?.month === month &&
    report.comparison.dateFrom === dateFrom &&
    report.comparison.dateTo === dateTo
      ? report.comparison
      : undefined;
  const previousLabel =
    comparison?.previousMonth ||
    (comparison
      ? `${comparison.previousDateFrom} through ${comparison.previousDateTo}`
      : '');
  const signedAmount = (value: string) => (
    <Money quantity={value} commodity={reportCurrency} showPlus />
  );
  const categoryWidths = chartPercentages(
    categories.map(([, value]) => value),
    1,
  );
  const accountSearchInput = useRef<HTMLInputElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [editingDates, setEditingDates] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const filterToggle = useRef<HTMLButtonElement>(null);
  function closeFilters() {
    setExpanded(false);
    filterToggle.current?.focus();
  }
  const fromDateInput = useRef<HTMLInputElement>(null);
  const realOnlyInput = useRef<HTMLInputElement>(null);
  const statusInput = useRef<HTMLSelectElement>(null);
  const periodInput = useRef<HTMLSelectElement>(null);
  const nextLocal = useRef(false);
  const importFilters = useRef(filters);
  const importTrigger = useRef<HTMLButtonElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  function resetFilters() {
    setEditingDates(false);
    history.change({
      ...emptyAdvancedFilters,
      budgetMonth: undefined,
      query: '',
      account: '',
      month: '',
      dateFrom: '',
      dateTo: '',
      status: 'all',
      realOnly: false,
    });
    setSelected(null);
  }
  function applyFilters(next: Filters) {
    setEditingDates(false);
    history.change(snapshotFilters(next));
    setSelected(null);
  }
  function clearFilter(filter: FilterChip) {
    if (filter === 'query' || filter === 'account') {
      if (filter === 'query') history.change({ query: '' });
      else setAccount('');
      searchInput.current?.focus();
    } else if (filter === 'budgetMonth') {
      history.change({ budgetMonth: undefined });
      searchInput.current?.focus();
    } else if (filter === 'realOnly') {
      history.change({ realOnly: false });
      if (expanded) realOnlyInput.current?.focus();
      else searchInput.current?.focus();
    } else if (filter === 'status') {
      setStatus('all');
      if (expanded) statusInput.current?.focus();
      else searchInput.current?.focus();
    } else if (filter === 'dates') {
      selectMonth('');
      periodInput.current?.focus();
    } else {
      history.change(clearAdvancedFilter(filter));
      filterToggle.current?.focus();
    }
    setSelected(null);
  }
  function selectYear(year: string, nextAccount = account) {
    history.change({
      account: nextAccount,
      month: '',
      dateFrom: dateFrom.startsWith(year) ? dateFrom : year + '-01-01',
      dateTo: dateTo.startsWith(year) ? dateTo : year + '-12-31',
    });
    setSelected(null);
    periodInput.current?.focus({ preventScroll: true });
  }
  function selectMonth(next: string) {
    setEditingDates(false);
    const bounds = next ? monthBounds(next) : { dateFrom: '', dateTo: '' };
    history.change({ month: next, ...bounds });
    setSelected(null);
  }
  function changeDate(which: 'from' | 'through', value: string) {
    history.change(
      {
        month: '',
        ...(which === 'from' ? { dateFrom: value } : { dateTo: value }),
      },
      which,
    );
    setSelected(null);
  }
  function replaceSources(next: Source[]) {
    nextLocal.current = false;
    importFilters.current = filters;
    manualImport.current = false;
    load({ sources: next });
  }
  function importFiles(files: File[]) {
    if (!files.length) return;
    nextLocal.current = false;
    importFilters.current = filters;
    manualImport.current = path === '/' && !search;
    load({ files });
  }
  function loadLocal() {
    manualImport.current = false;
    nextLocal.current = true;
    importFilters.current = filters;
    load({ localUrl: `${BASE}api/journals` });
  }
  useEffect(() => {
    setSelected(null);
    if (view !== 'journal') setSourceTarget(undefined);
  }, [path]);
  useEffect(() => {
    setLinkError('');
    if (!search || !valid || !sources.length) return;
    const link = linkedFilters(commodities);
    if (link.filters) history.change(link.filters);
    if (link.error) setLinkError(link.error);
  }, [hash]);
  useEffect(() => {
    if (journalRevision) {
      // Clear the previous scope without erasing input entered during parsing.
      const before = importFilters.current;
      const nextFilters = {
        ...filters,
        ...emptyAdvancedFilters,
        budgetMonth: undefined,
        commodity:
          commodity !== before.commodity ||
          (journalRevision > 1 && local && nextLocal.current)
            ? currency
            : (summary.everydayCommodity ?? commodities[0] ?? ''),
        query: query === before.query ? '' : query,
        account: account === before.account ? '' : account,
        month: month === before.month ? '' : month,
        dateFrom: dateFrom === before.dateFrom ? '' : dateFrom,
        dateTo: dateTo === before.dateTo ? '' : dateTo,
        realOnly: false,
        status: status === before.status ? 'all' : status,
      };
      setLinkError('');
      if (search && journalRevision === 1 && valid && sources.length) {
        const link = linkedFilters(commodities);
        if (link.filters) Object.assign(nextFilters, link.filters);
        if (link.error) setLinkError(link.error);
      } else if (search) navigate(path);
      if (
        manualImport.current &&
        path === '/' &&
        !search &&
        valid &&
        sources.length &&
        preferences.startPage !== '/'
      )
        navigate(preferences.startPage);
      manualImport.current = false;
      setEditingDates(false);
      history.reset(nextFilters);
      setTagPage({ search: '', offset: 0 });
      importFilters.current = nextFilters;
      setSelected(null);
      setSourceTarget(undefined);
      setLocal(nextLocal.current);
    }
  }, [journalRevision]);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('local') === '1') {
      setLocal(true);
      void loadLocal();
    }
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      void navigator.serviceWorker
        .register(`${BASE}sw.js`, { scope: BASE })
        .then(async (registration) => {
          if (registration.active) setOffline(true);
          else {
            const worker = registration.installing || registration.waiting;
            worker?.addEventListener('statechange', () => {
              if (worker.state === 'activated') setOffline(true);
            });
          }
        })
        .catch(() => setOffline(false));
    }
  }, []);

  const overview = view === 'overview' && !standalone;
  const chips = filterChips(filters);

  const periods = latestDate ? journalPeriods(latestDate) : {};
  const preset = Object.entries(periods).find(
    ([, p]) =>
      p.dateFrom === dateFrom && p.dateTo === dateTo && p.month === month,
  )?.[0];
  const periodValue = editingDates
    ? 'custom'
    : month || (dateFrom || dateTo ? (preset ?? 'custom') : '');
  const selectors = (
    <>
      <label>
        <span className="sr-only">Reporting period</span>
        <select
          ref={periodInput}
          aria-label="Reporting period"
          value={periodValue}
          title="Reporting period"
          onChange={(e) => {
            const value = e.target.value;
            setEditingDates(value === 'custom');
            if (value === 'custom') return;
            const period = periods[value];
            if (period) {
              history.change(period);
              setSelected(null);
            } else selectMonth(value);
          }}
        >
          <option value="">All dates</option>
          {latestDate && (
            <optgroup
              label={
                'Latest ' +
                commodityLabel(currency) +
                ' posting · ' +
                latestDate
              }
            >
              {Object.keys(periods)
                .filter((label) => label !== 'All dates')
                .map((label) => (
                  <option key={label}>{label}</option>
                ))}
            </optgroup>
          )}
          <option value="custom">Custom range</option>
          <optgroup label="Posting months">
            {month && !months.includes(month) && (
              <option value={month}>{month} (no journal postings)</option>
            )}
            {months.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </optgroup>
        </select>
      </label>
      <label>
        <span className="sr-only">Commodity</span>
        <select
          aria-label="Commodity"
          title={
            currency === summary.everydayCommodity && commodities.length > 1
              ? 'Most transactions with income or spending'
              : undefined
          }
          value={currency}
          onChange={(e) => setCommodity(e.target.value)}
        >
          {commodities.map((c) => (
            <option key={c} value={c}>
              {commodityLabel(c)}
            </option>
          ))}
        </select>
      </label>
    </>
  );
  const undoControls = (history.canUndo || history.canRedo) && (
    <div className="filter-history" role="group" aria-label="Filter history">
      <Button
        variant="outline"
        disabled={!history.canUndo}
        focusableWhenDisabled
        aria-label="Undo filter change"
        onClick={() => {
          setEditingDates(false);
          history.undo();
          setSelected(null);
        }}
      >
        Undo
      </Button>
      <Button
        variant="outline"
        disabled={!history.canRedo}
        focusableWhenDisabled
        aria-label="Redo filter change"
        onClick={() => {
          setEditingDates(false);
          history.redo();
          setSelected(null);
        }}
      >
        Redo
      </Button>
    </div>
  );
  return (
    <div
      className="app"
      data-contrast={preferences.highContrast}
      data-large={preferences.largeText}
      onDragOver={(e) => {
        e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        if (preferences.allowDrop)
          void importFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <a
        className="skip-content"
        href="#content"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('content')?.focus();
        }}
      >
        Skip to content
      </a>
      <aside className="sidebar">
        <a className="brand" href="#/">
          <img
            className="brand-mark"
            src={import.meta.env.BASE_URL + 'favicon.svg'}
            width="32"
            height="32"
            alt=""
          />{' '}
          jledger <span className="alpha">alpha</span>
        </a>
        <p className="nav-label">YOUR WORKSPACE</p>
        {local && (
          <span className="mobile-local">
            <span className="privacy-dot" />
            Local server
          </span>
        )}
        <WorkspaceNav
          actions={
            <>
              <Button
                className="sidebar-import"
                disabled={busy}
                onClick={() => fileInput.current?.click()}
              >
                Import journals
              </Button>
              <Button
                className="sidebar-import"
                disabled={busy}
                onClick={() => folderInput.current?.click()}
              >
                Import journal folder
              </Button>
              {local && (
                <Button
                  className="sidebar-import"
                  disabled={busy}
                  onClick={() => void loadLocal()}
                >
                  Reload files
                </Button>
              )}
              <a
                href="https://github.com/skratchdot/jledger"
                target="_blank"
                rel="noopener noreferrer"
              >
                View jledger on GitHub
              </a>
            </>
          }
          view={view}
          path={path}
          accountCount={accountCount}
        />
        <div className="sidebar-divider" />
        <p className="nav-label">
          OPEN JOURNALS <span>{sources.length}</span>
        </p>
        {preferences.showFileNames && (
          <div className="source-list">
            {sources.length ? (
              sources.slice(0, SIDEBAR_FILE_COUNT).map((name, i) => (
                <div key={`${name}-${i}`} className="source">
                  <span>▤</span>
                  <span title={name}>{name}</span>
                </div>
              ))
            ) : (
              <p className="muted">No journals open yet</p>
            )}
            {sources.length > SIDEBAR_FILE_COUNT && (
              <a href="#/journal/files">View all {sources.length} files</a>
            )}
          </div>
        )}
        <Button
          ref={importTrigger}
          className="sidebar-import"
          onClick={() => fileInput.current?.click()}
        >
          ＋ Import journals
        </Button>
        <Button
          className="sidebar-import"
          disabled={busy}
          onClick={() => folderInput.current?.click()}
        >
          ＋ Import journal folder
        </Button>
        {local && (
          <Button
            className="sidebar-import"
            disabled={busy}
            onClick={() => void loadLocal()}
          >
            ↻ Reload files
          </Button>
        )}
        <div className="privacy-card">
          <span className="privacy-dot" /> Private by design
          <p>Files are read in memory. No uploads, accounts, or analytics.</p>
          <small>
            {offline
              ? '✓ App available offline'
              : 'Local-first journal explorer'}
          </small>
        </div>
        <div className="sidebar-bottom">Plain text. Clear perspective.</div>
      </aside>
      <main
        className={
          view === 'overview' && valid && sources.length
            ? 'overview'
            : undefined
        }
      >
        <header className="topbar">
          <span>
            Workspace <span className="crumb">/</span> {section.label}
            {title !== section.label && (
              <>
                {' '}
                <span className="crumb">/</span> {title}
              </>
            )}
          </span>
          <div className="header-actions">
            {local && (
              <span className="private-badge">
                <span className="privacy-dot" /> Local server
              </span>
            )}
            <a
              className="github-link"
              href="https://github.com/skratchdot/jledger"
              aria-label="View jledger on GitHub (opens in a new tab)"
              title="View jledger on GitHub"
              target="_blank"
              rel="noopener noreferrer"
            >
              {/* Primer Octicons mark-github-16. See octicons-LICENSE.txt. */}
              <svg
                aria-hidden="true"
                fill="currentColor"
                width="20"
                height="20"
                viewBox="0 0 16 16"
              >
                <path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656" />
              </svg>
            </a>
          </div>
        </header>
        <div className="content">
          <div className="page-heading">
            <div>
              <h1 id="content" tabIndex={-1}>
                {title}
              </h1>
              <p className="muted">
                {descriptions[path] ?? section.description}
              </p>
            </div>
            {(sources.length ? !valid : standalone) && (
              <Button
                className="primary"
                disabled={busy}
                onClick={() => fileInput.current?.click()}
              >
                ＋ {busy ? 'Reading…' : 'Import journals'}
              </Button>
            )}
          </div>
          <input
            ref={fileInput}
            aria-label="Import journal files"
            className="file-input"
            type="file"
            multiple
            accept=".journal,.ledger,.hledger,.j,.txt"
            onChange={(e) => {
              void importFiles(Array.from(e.target.files ?? []));
              e.target.value = '';
            }}
          />
          <input
            ref={folderInput}
            aria-label="Import journal folder"
            className="file-input"
            type="file"
            multiple
            {...{ webkitdirectory: '' }}
            onChange={(e) => {
              void importFiles(Array.from(e.target.files ?? []));
              e.target.value = '';
            }}
          />
          {engine.importing ? (
            <div className="work-status import-status">
              <span role="status" aria-label="Import progress">
                {engine.importProgress?.phase === 'reading'
                  ? `Reading journal files: ${engine.importProgress.completed} of ${engine.importProgress.total}.`
                  : engine.importProgress?.phase === 'fetching'
                    ? 'Reading selected local journals…'
                    : 'Parsing journals and building indexes…'}{' '}
                The open journal is replaced only when this import finishes.
              </span>
              <Button
                variant="outline"
                onClick={() => {
                  engine.cancelImport();
                  importTrigger.current?.focus();
                }}
              >
                Cancel import
              </Button>
            </div>
          ) : (
            busy && (
              <div className="work-status" role="status">
                Updating reports in the background…
              </div>
            )
          )}
          {message && !invalidRange && (
            <div className="notice" role="alert">
              {message}
            </div>
          )}
          {linkError && (
            <p className="notice" role="alert">
              {linkError}
            </p>
          )}
          {[
            '/settings/general',
            '/settings/defaults',
            '/settings/appearance',
          ].includes(path) ? (
            <SettingsPages
              preferences={preferences}
              onChange={setPreferences}
              summary={summary}
              path={path}
              local={local}
              offline={offline}
            />
          ) : standalone ? (
            <WorkspacePage path={path} />
          ) : !sources.length ? (
            <section className="welcome panel">
              <svg
                className="welcome-symbol"
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              >
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <path d="M3 8h18M15 8v13M7 12h4M7 16h4M18 12h.25M18 16h.25" />
              </svg>
              <h2>Open a journal</h2>
              <p>
                Drop one or more Ledger-style files here. jledger reads them
                locally without changing them.
              </p>
              <div className="welcome-actions">
                <Button
                  className="primary"
                  onClick={() => fileInput.current?.click()}
                >
                  Choose journal files
                </Button>
                <Button
                  className="secondary"
                  onClick={() => {
                    replaceSources([{ name: 'demo.journal', text: demo }]);
                  }}
                >
                  Explore sample journal
                </Button>
              </div>
              <p className="compat-note">
                Unsupported syntax pauses reports. jledger points you to the
                problem.
              </p>
            </section>
          ) : (
            <>
              <div className="journal-strip">
                <span>
                  <span className="privacy-dot" /> {sources.length}{' '}
                  {sources.length === 1 ? 'journal' : 'journals'} open ·{' '}
                  {valid
                    ? `${summary.transactionCount} transactions`
                    : 'Import needs attention'}
                </span>
                <Button
                  className="text-button"
                  onClick={() => {
                    if (
                      sources.length > 1 &&
                      !window.confirm(
                        'Close all open journals? You’ll need to reopen them to continue. Your files stay unchanged.',
                      )
                    )
                      return;
                    replaceSources([]);
                  }}
                >
                  Close journals
                </Button>
              </div>
              {valid && !statement && !!summary.priceCount && (
                <p className="muted">
                  Journal prices loaded ({summary.priceCount}). Reports show
                  original units without market conversion.
                </p>
              )}
              {valid && !!summary.automaticRuleCount && (
                <p className="muted">
                  Automatic rules ({summary.automaticRuleCount}) are stored as
                  metadata only. Their tags are not applied to transactions.
                </p>
              )}
              {valid && !!summary.templateCount && (
                <p className="muted">
                  Scheduled templates ({summary.templateCount}) are excluded
                  from recorded totals. Compare monthly spending in Finances.
                </p>
              )}
              {valid && !!summary.roundedCostCount && (
                <p className="muted">
                  Balance checks rounded the total cost at the cash amount’s
                  precision in {summary.roundedCostCount}{' '}
                  {summary.roundedCostCount === 1
                    ? 'transaction'
                    : 'transactions'}
                  . Unit prices and posting amounts are unchanged.
                </p>
              )}
              {valid && summary.hasWildcardIncludes && (
                <p className="muted">
                  Wildcard includes match only selected files. Check that you
                  selected every expected file. Unreferenced files also
                  contribute to totals.
                </p>
              )}
              {valid && summary.hasVirtualPostings && (
                <p className="muted">
                  {realOnly && !statement
                    ? 'Filtered reports and register amounts exclude virtual postings. Account balances and Finances still include them.'
                    : 'Reports include virtual postings.'}{' '}
                  Parentheses mark postings that need no counterpart. Brackets
                  mark postings that balance separately.
                </p>
              )}
              {valid && summary.fallbackYear && (
                <p className="muted">
                  Dates without a year use {summary.fallbackYear}, the local
                  year at import. Set a Y directive to pin the year.
                </p>
              )}
              {path === '/journal/diagnostics' && valid ? (
                <JournalChecks summary={summary} />
              ) : path === '/journal/files' ? (
                <JournalFiles
                  key={journalRevision}
                  summary={summary}
                  importing={engine.importing}
                  onOpen={(name, fileIndex) => {
                    setSourceTarget({
                      revision: journalRevision,
                      location: { file: name, fileIndex, line: 1 },
                    });
                    navigate('/journal/source');
                  }}
                />
              ) : view === 'journal' ? (
                <JournalBrowser
                  key={journalRevision}
                  engine={engine}
                  initialLocation={
                    sourceTarget?.revision === journalRevision
                      ? sourceTarget.location
                      : undefined
                  }
                  onFilter={(source) => {
                    history.change({ source });
                    setSourceTarget(undefined);
                    navigate('/');
                  }}
                />
              ) : !valid ? (
                <section className="panel diagnostics" role="alert">
                  <div className="eyebrow">LET’S CHECK A FEW THINGS</div>
                  <h2>Reports paused to keep your totals honest.</h2>
                  <p>
                    These files contain invalid or unsupported syntax. No
                    partial balances are shown. Your original files have not
                    been changed.
                  </p>
                  <ul>
                    {summary.diagnostics.map((d, i) => (
                      <li key={i}>
                        <code>
                          {d.file}:{d.line}
                        </code>
                        <strong>{d.code}</strong>
                        <span>{d.message}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : statement ? (
                <Finances
                  path={path}
                  key={journalRevision}
                  engine={engine}
                  onAccount={(account, commodity, through, budgetMonth) => {
                    applyFilters({
                      account,
                      commodity,
                      dateFrom: budgetMonth
                        ? monthBounds(budgetMonth).dateFrom
                        : '',
                      dateTo: through,
                      month: budgetMonth ?? '',
                      status: 'all',
                      realOnly: !!budgetMonth,
                      budgetMonth,
                      query: '',
                    });
                    navigate('/');
                  }}
                />
              ) : (
                <>
                  <section
                    className="filters filter-bar"
                    aria-label="Report filters"
                  >
                    <label className="search">
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <circle cx="10" cy="10" r="7" />
                        <path d="m15 15 6 6" />
                      </svg>
                      <input
                        ref={searchInput}
                        type="search"
                        name="search"
                        autoComplete="off"
                        spellCheck={false}
                        aria-label="Search transactions"
                        placeholder="Search payees, notes, accounts…"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </label>

                    {selectors}
                    <Button
                      variant="outline"
                      ref={filterToggle}
                      className="filter-toggle"
                      aria-expanded={expanded}
                      aria-controls="filter-panel"
                      onClick={() => setExpanded(!expanded)}
                    >
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <path d="M2 7h5m4 0h11M2 17h11m4 0h5" />
                        <circle cx="9" cy="7" r="2" />
                        <circle cx="15" cy="17" r="2" />
                      </svg>
                      Filters{chips.length > 0 && ' (' + chips.length + ')'}
                    </Button>
                  </section>
                  <div
                    className="custom-dates"
                    hidden={periodValue !== 'custom' && !invalidDateRange}
                  >
                    <fieldset className="date-range">
                      <legend className="sr-only">Posting date range</legend>
                      <label>
                        <span>From</span>
                        <input
                          type="date"
                          autoComplete="off"
                          ref={fromDateInput}
                          aria-label="From date"
                          value={dateFrom}
                          min="0001-01-01"
                          max="9999-12-31"
                          aria-invalid={Boolean(invalidDateRange)}
                          aria-describedby={
                            invalidDateRange
                              ? 'date-range-help date-range-error'
                              : 'date-range-help'
                          }
                          onChange={(e) => changeDate('from', e.target.value)}
                        />
                      </label>
                      <label>
                        <span>Through</span>
                        <input
                          type="date"
                          autoComplete="off"
                          aria-label="Through date"
                          value={dateTo}
                          min="0001-01-01"
                          max="9999-12-31"
                          aria-invalid={Boolean(invalidDateRange)}
                          aria-describedby={
                            invalidDateRange
                              ? 'date-range-help date-range-error'
                              : 'date-range-help'
                          }
                          onChange={(e) =>
                            changeDate('through', e.target.value)
                          }
                        />
                      </label>
                    </fieldset>
                    {(dateFrom || dateTo) && (
                      <Button
                        className="text-button"
                        onClick={() => selectMonth('')}
                      >
                        Clear dates
                      </Button>
                    )}
                  </div>
                  <div className="filter-context">
                    <ActiveFilters chips={chips} onClear={clearFilter} />
                    {chips.length > 0 && (
                      <Button className="text-button" onClick={resetFilters}>
                        Clear filters
                      </Button>
                    )}
                    {undoControls}
                  </div>
                  <div
                    id="filter-panel"
                    hidden={!expanded}
                    className="filter-panel"
                    onKeyDown={(event) => {
                      if (event.key === 'Escape' && !event.defaultPrevented)
                        closeFilters();
                    }}
                  >
                    <div className="posting-options">
                      <label>
                        <span>Status</span>
                        <select
                          ref={statusInput}
                          aria-label="Status"
                          aria-describedby="date-range-help"
                          value={status}
                          onChange={(e) => setStatus(e.target.value)}
                        >
                          <option value="all">All statuses</option>
                          <option value="*">Cleared</option>
                          <option value="!">Pending</option>
                          <option value="">Unmarked</option>
                        </select>
                      </label>
                      {summary.hasVirtualPostings && (
                        <label className="real-only">
                          <input
                            ref={realOnlyInput}
                            type="checkbox"
                            checked={realOnly}
                            onChange={(e) =>
                              history.change({ realOnly: e.target.checked })
                            }
                          />
                          Real postings only
                        </label>
                      )}
                    </div>
                    <div className="report-tools">
                      <AdvancedFilters
                        key={`advanced-${journalRevision}`}
                        amountError={amountError}
                        filters={filters}
                        sources={summary.names}
                        onChange={history.change}
                      />
                    </div>
                    <div className="report-tools">
                      <SavedFilters
                        key={journalRevision}
                        filters={{ ...filters, commodity: currency }}
                        busy={busy}
                        invalidRange={Boolean(invalidRange)}
                        onApply={applyFilters}
                      />
                      <ReportLink
                        path={path}
                        filters={{ ...filters, commodity: currency }}
                      />
                      <details>
                        <summary>Filter help</summary>{' '}
                        <p id="date-range-help" className="date-range-help">
                          From and Through include both boundary dates. Filters
                          use posting dates. Choose a month shortcut to compare
                          with the previous calendar month. Status uses posting
                          markers, then transaction status. Register icons show
                          transaction status.
                        </p>
                      </details>
                      <Button className="filter-done" onClick={closeFilters}>
                        Done
                      </Button>
                    </div>
                  </div>
                  {overview && !invalidRange && (
                    <>
                      <Totals report={report} busy={busy} />
                      <OverviewCharts
                        key={journalRevision}
                        report={report}
                        busy={busy}
                        account={account}
                        onAccount={setAccount}
                        onPeriod={(period) => {
                          if (period.length === 4) selectYear(period);
                          else {
                            setEditingDates(false);
                            const bounds = monthBounds(period);
                            history.change({
                              month: period,
                              dateFrom: dateFrom.startsWith(period)
                                ? dateFrom
                                : bounds.dateFrom,
                              dateTo: dateTo.startsWith(period)
                                ? dateTo
                                : bounds.dateTo,
                            });
                            setSelected(null);
                          }
                        }}
                      />
                      <h2 className="detail-heading">Spending details</h2>
                    </>
                  )}
                  {invalidRange ? (
                    <section className="panel date-range-error" role="alert">
                      {invalidDateRange && (
                        <p id="date-range-error">{invalidDateRange}</p>
                      )}
                      {amountError && (
                        <p id="amount-range-error">{amountError}</p>
                      )}
                    </section>
                  ) : (
                    <>
                      {view === 'overview' || view === 'finances' ? (
                        <>
                          {view === 'finances' && (
                            <Totals report={report} busy={busy} />
                          )}
                          {(path === '/finances/income' ||
                            path === '/finances/savings') && (
                            <PeriodTrend
                              key={path}
                              report={report}
                              savings={path === '/finances/savings'}
                              busy={busy}
                              onSelect={(period) =>
                                period.length === 4
                                  ? selectYear(period)
                                  : selectMonth(month === period ? '' : period)
                              }
                            />
                          )}
                          {path === '/finances/spending' && (
                            <AnnualSpending
                              rows={report.annual}
                              stacks={report.stacks}
                              scope={account}
                              onAccount={setAccount}
                              commodity={reportCurrency}
                              busy={busy}
                              onSelect={selectYear}
                            />
                          )}
                          {(view === 'overview' ||
                            path === '/finances/spending') && (
                            <>
                              <div
                                className="spending-display"
                                role="group"
                                aria-label="Spending display"
                              >
                                <Button
                                  variant="outline"
                                  aria-pressed={spendingDisplay === 'charts'}
                                  aria-controls="spending-panels"
                                  onClick={() =>
                                    setPreferences({
                                      ...preferences,
                                      spendingDisplay: 'charts',
                                    })
                                  }
                                >
                                  Charts
                                </Button>
                                <Button
                                  variant="outline"
                                  aria-pressed={spendingDisplay === 'tables'}
                                  aria-controls="spending-panels"
                                  onClick={() =>
                                    setPreferences({
                                      ...preferences,
                                      spendingDisplay: 'tables',
                                    })
                                  }
                                >
                                  Tables
                                </Button>
                              </div>
                              <section
                                className="chart-grid"
                                id="spending-panels"
                                aria-busy={busy}
                              >
                                <div className="panel chart-panel">
                                  <div className="section-title">
                                    <h2>Where it goes</h2>
                                    <span>By expense account</span>
                                  </div>
                                  {spendingDisplay === 'tables' ? (
                                    <ReportDataTable
                                      rows={report.categories}
                                      caption="Expense categories"
                                      column="Account"
                                      commodity={reportCurrency}
                                      label={(row) => row[0]}
                                      value={(row) => row[1]}
                                      selected={account}
                                      onSelect={setAccount}
                                      busy={busy}
                                    />
                                  ) : categories.length ? (
                                    <div className="bars">
                                      {categories.map(([name, value], i) => (
                                        <Button
                                          className="bar-row"
                                          key={name}
                                          onClick={() => setAccount(name)}

                                          aria-current={
                                            account === name
                                              ? 'true'
                                              : undefined
                                          }
                                        >
                                          <span className="sr-only">
                                            Filter {name},{' '}
                                          </span>
                                          <div className="bar-label">
                                            <span>
                                              <i
                                                style={{
                                                  background:
                                                    palette[i % palette.length],
                                                }}
                                              />
                                              {name
                                                .replace(/^expenses?:/i, '')
                                                .replaceAll(':', ' / ')}
                                            </span>
                                            <strong>
                                              {metric(value, reportCurrency)}
                                            </strong>
                                          </div>
                                          <div className="bar-track">
                                            <div
                                              style={{
                                                width: `${categoryWidths[i]}%`,
                                                background:
                                                  palette[i % palette.length],
                                              }}
                                            />
                                          </div>
                                        </Button>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="empty">
                                      No expense postings match these filters.
                                    </p>
                                  )}
                                  <p className="chart-hint">
                                    {spendingDisplay === 'tables'
                                      ? 'All matching expense accounts, 25 per page. Select an account to explore it and its descendants.'
                                      : 'Top 30 categories. Select one to explore its transactions. Bar lengths use absolute values.'}{' '}
                                    Net values include refunds.
                                  </p>
                                </div>
                                <div className="panel chart-panel">
                                  <div className="section-title">
                                    <h2>Spending over time</h2>
                                    <span>Monthly</span>
                                  </div>
                                  {spendingDisplay === 'tables' ? (
                                    <ReportDataTable
                                      rows={report.monthly}
                                      caption="Monthly spending"
                                      column="Month"
                                      commodity={reportCurrency}
                                      label={(row) => row.month}
                                      value={(row) => row.value}
                                      selected={month}
                                      toggleSelection
                                      onSelect={(next) =>
                                        selectMonth(month === next ? '' : next)
                                      }
                                      busy={busy}
                                    />
                                  ) : (
                                    <MonthlySpendingChart
                                      key={journalRevision}
                                      rows={report.monthly}
                                      commodity={reportCurrency}
                                      selected={month}
                                      busy={busy}
                                      onSelect={(next) =>
                                        selectMonth(month === next ? '' : next)
                                      }
                                    />
                                  )}
                                  <p className="chart-hint">
                                    Charts show up to 12 months per page; bar
                                    heights share the full report scale. Select
                                    a month to focus the explorer. No currency
                                    conversion is applied. Values follow the
                                    current filters; boundary months may be
                                    partial.
                                  </p>
                                </div>
                              </section>
                            </>
                          )}
                          {(view === 'overview' ||
                            path === '/finances/income') && (
                            <>
                              <IncomeAccounts
                                initiallyOpen={view === 'finances'}
                                key={path + journalRevision}
                                rows={report.incomeAccounts}
                                commodity={reportCurrency}
                                account={account}
                                busy={busy}
                                onSelect={(next) => {
                                  setAccount(next);
                                  setSelected(null);
                                }}
                              />
                              <MonthlyIncome
                                initiallyOpen={view === 'finances'}
                                key={`monthly-income-${path}-${journalRevision}`}
                                rows={report.monthlyIncome}
                                commodity={reportCurrency}
                                month={month}
                                busy={busy}
                                onSelect={(next) =>
                                  selectMonth(month === next ? '' : next)
                                }
                              />
                            </>
                          )}
                          {(view === 'overview' ||
                            path === '/finances/savings') && (
                            <MonthlySurplus
                              initiallyOpen={view === 'finances'}
                              key={`monthly-surplus-${path}-${journalRevision}`}
                              rows={report.monthlySurplus}
                              commodity={reportCurrency}
                              month={month}
                              busy={busy}
                              onSelect={(next) =>
                                selectMonth(month === next ? '' : next)
                              }
                            />
                          )}
                          {comparison && (
                            <section
                              className="panel comparison-panel"
                              aria-label={
                                comparison.previousMonth
                                  ? 'Previous month comparison'
                                  : 'Previous period comparison'
                              }
                            >
                              <h2>Compared with {previousLabel}</h2>
                              <p className="muted">
                                {comparison.previousMonth
                                  ? 'Full calendar months'
                                  : 'Equal-length inclusive date ranges'}{' '}
                                with the same search, account, commodity and
                                status filters. Totals reflect the imported
                                journals.
                              </p>
                              <dl className="comparison-summary">
                                <div>
                                  <dt>Previous income</dt>
                                  <dd>
                                    {metric(comparison.income, reportCurrency)}
                                    <span>
                                      Change:{' '}
                                      {signedAmount(comparison.incomeChange)}
                                    </span>
                                  </dd>
                                </div>
                                <div>
                                  <dt>Previous spending</dt>
                                  <dd>
                                    {metric(
                                      comparison.spending,
                                      reportCurrency,
                                    )}
                                    <span>
                                      Change:{' '}
                                      {signedAmount(comparison.spendingChange)}
                                    </span>
                                  </dd>
                                </div>
                                <div>
                                  <dt>Previous net surplus</dt>
                                  <dd>
                                    {metric(comparison.surplus, reportCurrency)}
                                    <span>
                                      Change:{' '}
                                      {signedAmount(comparison.surplusChange)}
                                    </span>
                                  </dd>
                                </div>
                                <div>
                                  <dt>Previous transactions</dt>
                                  <dd>
                                    {comparison.count.toLocaleString()}
                                    <span>
                                      Change:{' '}
                                      {comparison.countChange >= 0 ? '+' : ''}
                                      {comparison.countChange.toLocaleString()}
                                    </span>
                                  </dd>
                                </div>
                              </dl>
                              {comparison.count === 0 && (
                                <p className="muted">
                                  No transactions match in the previous{' '}
                                  {comparison.previousMonth
                                    ? 'month'
                                    : 'period'}
                                  . This does not establish whether the imported
                                  journals cover that period.
                                </p>
                              )}
                              <Button
                                variant="outline"
                                className="max-w-full whitespace-normal"
                                onClick={() => {
                                  if (comparison.previousMonth) {
                                    selectMonth(comparison.previousMonth);
                                    periodInput.current?.focus();
                                  } else {
                                    applyFilters({
                                      ...filters,
                                      month: '',
                                      dateFrom: comparison.previousDateFrom,
                                      dateTo: comparison.previousDateTo,
                                    });
                                    fromDateInput.current?.focus();
                                  }
                                }}
                              >
                                Explore {previousLabel}
                              </Button>
                            </section>
                          )}
                        </>
                      ) : view === 'reports' ? (
                        <Reports
                          custom={path === '/reports/custom'}
                          report={report}
                          filters={filters}
                          busy={busy}
                          onApply={applyFilters}
                        />
                      ) : view === 'activity' ? (
                        <>
                          {(path === '/activity' ||
                            path === '/activity/calendar') && (
                            <ActivityCalendar
                              report={report}
                              busy={busy}
                              months={months}
                              filters={filters}
                              onMonth={selectMonth}
                              onDay={(date) => {
                                history.change({
                                  month: '',
                                  dateFrom: date,
                                  dateTo: date,
                                });
                                setSelected(null);
                              }}
                            />
                          )}
                          {(path === '/activity' ||
                            path === '/activity/payees') && (
                            <Activity
                              report={report}
                              busy={busy}
                              onPayee={(payee) => history.change({ payee })}
                              onInspect={engine.inspect}
                            />
                          )}
                          {(path === '/activity' ||
                            path === '/activity/tags') && (
                            <TagDirectory
                              directory={report.activity?.tags}
                              busy={busy}
                              search={tagPage.search}
                              onSearch={(search) =>
                                setTagPage({ search, offset: 0 })
                              }
                              onPage={(offset) =>
                                setTagPage({ ...tagPage, offset })
                              }
                              onFilter={(tag) => {
                                history.change({ tag });
                                setSelected(null);
                                navigate('/');
                              }}
                            />
                          )}
                        </>
                      ) : (
                        <>
                          <div
                            className="account-overview"
                            aria-label="Journal account summary"
                          >
                            {[
                              ['Posted accounts', summary.accountCount],
                              [
                                'With parent accounts',
                                summary.accountRollupCount,
                              ],
                              ['Commodities', commodities.length],
                              ['Transactions', summary.transactionCount],
                            ].map(([label, value]) => (
                              <div className="panel" key={label}>
                                <span>{label}</span>
                                <strong>
                                  {value?.toLocaleString('en-US')}
                                </strong>
                              </div>
                            ))}
                          </div>
                          <section className="panel accounts-panel">
                            <div className="section-title">
                              <h2>Account balances</h2>
                              <span>
                                All dates ·{' '}
                                {includeSubaccounts
                                  ? 'includes subaccounts'
                                  : 'direct postings only'}{' '}
                                · click to filter the register
                              </span>
                            </div>
                            <p className="muted">
                              Balances use the entire journal, independent of
                              register filters. Account clicks filter the
                              account and all descendants.
                              {includeSubaccounts &&
                                ' Parent totals include their descendants and overlap child rows; do not add the rows together.'}
                            </p>
                            <label className="account-rollup-toggle">
                              <input
                                type="checkbox"
                                checked={includeSubaccounts}
                                onChange={(e) =>
                                  setPreferences({
                                    ...preferences,
                                    includeSubaccounts: e.target.checked,
                                  })
                                }
                              />{' '}
                              Include subaccounts
                            </label>
                            <div className="account-search-controls">
                              <label>
                                <span>Find an account</span>
                                <input
                                  ref={accountSearchInput}
                                  type="search"
                                  autoComplete="off"
                                  aria-label="Search accounts"
                                  aria-describedby="account-search-help"
                                  placeholder="Account name…"
                                  value={engine.accountSearch}
                                  onChange={(event) =>
                                    engine.setAccountSearch(event.target.value)
                                  }
                                />
                              </label>
                              {engine.accountSearch && (
                                <Button
                                  variant="ghost"
                                  onClick={() => {
                                    engine.setAccountSearch('');
                                    accountSearchInput.current?.focus();
                                  }}
                                >
                                  Clear account search
                                </Button>
                              )}
                            </div>
                            <p id="account-search-help" className="muted">
                              Search account names without changing balances or
                              register filters.
                              {includeSubaccounts
                                ? ' Matches reveal their ancestors; clear search to restore and change folds.'
                                : ' Only directly posted accounts are searched in this mode.'}
                            </p>
                            {includeSubaccounts && (
                              <div className="account-tree-controls">
                                <Button
                                  variant="outline"
                                  disabled={
                                    busy ||
                                    engine.accountBusy ||
                                    !engine.accountView.canExpand
                                  }
                                  onClick={() =>
                                    engine.changeAccounts({
                                      type: 'expand-all',
                                    })
                                  }
                                >
                                  Expand all accounts
                                </Button>
                                <Button
                                  variant="outline"
                                  disabled={
                                    busy ||
                                    engine.accountBusy ||
                                    !engine.accountView.canCollapse
                                  }
                                  onClick={() =>
                                    engine.changeAccounts({
                                      type: 'collapse-all',
                                    })
                                  }
                                >
                                  Collapse all accounts
                                </Button>
                              </div>
                            )}
                            <p
                              className="account-view-count"
                              role="status"
                              aria-label="Account search results"
                            >
                              {engine.accountBusy
                                ? 'Searching accounts…'
                                : engine.accountView.query
                                  ? `${accountMatches} matching ${accountMatches === 1 ? 'account' : 'accounts'} · ${accountAncestors} ancestor ${accountAncestors === 1 ? 'row' : 'rows'}`
                                  : `${engine.accountView.count} of ${accountCount} account rows shown`}
                            </p>
                            {!engine.accountBusy &&
                              engine.accountView.query &&
                              !engine.accountView.count && (
                                <p className="muted">
                                  No accounts match this search.
                                </p>
                              )}
                            <VirtualAccounts
                              key={`${journalRevision}-${includeSubaccounts ? 'inclusive' : 'direct'}`}
                              view={
                                engine.accountView.mode ===
                                (includeSubaccounts ? 'inclusive' : 'direct')
                                  ? engine.accountView
                                  : { ...engine.accountView, count: 0 }
                              }
                              window={engine.accountWindow}
                              busy={engine.accountBusy}
                              onRangeChange={setAccountRange}
                              onToggle={(account) =>
                                engine.changeAccounts({
                                  type: 'toggle',
                                  account,
                                })
                              }
                              onSelect={setAccount}
                            />
                          </section>
                        </>
                      )}
                      <section className="panel register" aria-busy={busy}>
                        <div className="section-title">
                          <h2>
                            Transaction register{' '}
                            <span className="count">{report.count}</span>
                          </h2>
                          <span>Newest first · select to inspect</span>
                        </div>
                        <VirtualRegister
                          activityReport={
                            path === '/activity/transactions'
                              ? report
                              : undefined
                          }
                          busy={busy}
                          count={report.count}
                          window={engine.window}
                          filterKey={JSON.stringify(filters)}
                          onRange={setRange}
                          onAccount={setAccount}
                          onInspect={engine.inspect}
                        />
                        {!report.count && !busy && (
                          <p className="empty">
                            No transactions match your filters.
                          </p>
                        )}
                        <p className="chart-hint">
                          Grouped by transaction · date filters use posting
                          dates · all {report.count.toLocaleString()} matches
                          are browsable. Totals include every match. Income and
                          spending use journal account types or English-name
                          defaults.
                        </p>
                      </section>
                    </>
                  )}
                </>
              )}
            </>
          )}
          <footer>
            <span>Read-only · Local journal explorer</span>
            <span>jledger / early preview</span>
          </footer>
        </div>
      </main>
      {selected && !invalidRange && (
        <dialog
          className="detail panel"
          aria-label="Transaction details"
          ref={(node) => {
            if (node && !node.open) node.showModal();
          }}
          onCancel={() => setSelected(null)}
        >
          <Button
            className="close-dialog secondary"
            autoFocus
            onClick={() => setSelected(null)}
          >
            Close
          </Button>
          <div className="eyebrow">TRANSACTION DETAILS</div>
          {selected.descriptionParts ? (
            <>
              <h2>{selected.descriptionParts.payee || '(no payee)'}</h2>
              {selected.descriptionParts.note && (
                <p>{selected.descriptionParts.note}</p>
              )}
            </>
          ) : (
            <h2>{selected.description || '(no description)'}</h2>
          )}
          <p>
            Transaction date {selected.date} · {selected.source.file}:
            {selected.source.line}
          </p>
          {selected.date2 && <p>Secondary transaction date {selected.date2}</p>}
          {(selected.date2 || selected.postings.some((p) => p.date2)) && (
            <p className="muted">
              Reports and balance checks use primary dates.
            </p>
          )}
          {selected.fallbackYear && (
            <p className="muted">
              Year {selected.fallbackYear} supplied by the local calendar at
              import.
            </p>
          )}
          {selected.inferredYear && (
            <p className="muted">
              Year {selected.inferredYear.year} supplied by{' '}
              {selected.inferredYear.source.file}:
              {selected.inferredYear.source.line}.
            </p>
          )}
          {selected.postings.some((p) => p.date) && (
            <p className="muted">
              Postings without their own date use the transaction date.
            </p>
          )}
          <dl>
            {selected.postings.map((p, i) => {
              const classification = selected.postingTypes[i]!;
              const postingStatus = effectivePostingStatus(p, selected.status);
              return (
                <div key={i}>
                  <dt>{p.account}</dt>
                  <dd>
                    <Money {...p.amount} />
                    {p.virtual && (
                      <small>
                        {p.virtual === 'balanced'
                          ? ' · Balanced virtual posting'
                          : ' · Unbalanced virtual posting'}
                      </small>
                    )}
                    {p.cost && (
                      <small>
                        {' '}
                        · {p.cost.inferred && 'inferred '}
                        {p.cost.kind === 'unit'
                          ? 'unit cost'
                          : 'total cost'}{' '}
                        <Money {...p.cost.amount} />
                      </small>
                    )}
                    {p.inferred && (
                      <small>
                        {p.assignmentPart || p.balanceAssertion
                          ? ' assigned'
                          : ' inferred'}
                      </small>
                    )}
                    <small>
                      {' '}
                      ·{' '}
                      {postingStatus === '*'
                        ? 'Cleared'
                        : postingStatus === '!'
                          ? 'Pending'
                          : 'Unmarked'}
                      {p.status ? ' (posting status)' : ' (transaction status)'}
                    </small>
                    {p.accountAlias && (
                      <small>
                        {' '}
                        · original account {p.accountAlias.originalAccount};
                        aliases from{' '}
                        {p.accountAlias.sources
                          .map((source) => `${source.file}:${source.line}`)
                          .join(', ')}
                      </small>
                    )}
                    <small>
                      {' '}
                      ·{' '}
                      {classification.type
                        ? ACCOUNT_TYPE_LABELS[classification.type]
                        : 'Unclassified'}
                      {classification.origin === 'declared'
                        ? ` · declared on ${classification.account} at ${classification.source!.file}:${classification.source!.line}`
                        : classification.origin === 'inferred'
                          ? ' · English-name default'
                          : ''}
                    </small>
                    {p.amount.commoditySource && (
                      <small>
                        {' '}
                        · commodity from D at {p.amount.commoditySource.file}:
                        {p.amount.commoditySource.line}
                      </small>
                    )}
                    {p.date && <small> · posted {p.date}</small>}
                    {p.dateSource && (
                      <small>
                        {' '}
                        · date from continuation at {p.dateSource.file}:
                        {p.dateSource.line}
                      </small>
                    )}
                    {p.date2 && (
                      <small> · secondary posting date {p.date2}</small>
                    )}
                    {p.date2Source && (
                      <small>
                        {' '}
                        · secondary date from continuation at{' '}
                        {p.date2Source.file}:{p.date2Source.line}
                      </small>
                    )}
                    {p.balanceAssertion?.commoditySource && (
                      <small>
                        {' '}
                        · assertion commodity from D at{' '}
                        {p.balanceAssertion.commoditySource.file}:
                        {p.balanceAssertion.commoditySource.line}
                      </small>
                    )}
                    {p.balanceAssertion && (
                      <small>
                        {' '}
                        · balance checked
                        {p.balanceAssertionInclusive
                          ? p.balanceAssertionTotal
                            ? ' (including subaccounts, all commodities)'
                            : ' (including subaccounts, one commodity)'
                          : p.balanceAssertionTotal
                            ? ' (direct account, all commodities)'
                            : ''}
                        : <Money {...p.balanceAssertion} />
                      </small>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
          {selected.detailTags.length > 0 && (
            <section aria-label="Journal tags">
              <h3>Tags</h3>
              <ul className="detail-tags">
                {selected.detailTags.map((tag, i) => (
                  <li key={i}>
                    <span>
                      <strong>{tag.name}</strong>
                      {tag.value && `: ${tag.value}`}
                    </span>
                    <small>
                      {tag.postingIndex === undefined ? (
                        'Transaction'
                      ) : (
                        <>
                          Posting {tag.postingIndex + 1} ·{' '}
                          {selected.postings[tag.postingIndex]!.account}
                          {tag.inherited && ' (inherited)'}
                        </>
                      )}{' '}
                      · {tag.source.file}:{tag.source.line}
                    </small>
                  </li>
                ))}
              </ul>
              {selected.tagsTruncated && (
                <p>
                  Showing the first {selected.detailTags.length} tags. More tags
                  are present in the journal.
                </p>
              )}
            </section>
          )}
          <h3>Original source</h3>
          <pre>{selected.excerpt}</pre>
          <Button
            variant="outline"
            onClick={() => {
              setSourceTarget({
                revision: journalRevision,
                location: selected.source,
              });
              setSelected(null);
              navigate('/journal');
              window.scrollTo(0, 0);
            }}
          >
            Open in Journal
          </Button>
        </dialog>
      )}
    </div>
  );
}
