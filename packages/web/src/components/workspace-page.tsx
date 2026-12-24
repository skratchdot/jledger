import { destinations, pages, planned } from '../workspace-pages';
export const descriptions: Record<string, string> = {
  '/activity/transactions':
    'Search postings and follow the running total for your selection.',
  '/activity/calendar': 'Explore daily activity by posting date.',
  '/activity/payees':
    'Find your largest purchases and see which payees account for the most spending.',
  '/activity/tags':
    'Browse journal tags and filter the register by name or value.',
  '/finances/income':
    'Compare earnings over time and explore each income source.',
  '/finances/spending':
    'Compare categories across years and drill into individual purchases.',
  '/finances/savings':
    'Follow the difference between income and spending over time.',
  '/finances/cash-flow':
    'Trace changes in cash from opening to closing balances.',
  '/accounts/net-worth':
    'Review assets and liabilities at the selected month end.',
  '/investments/holdings': 'Explore closing positions in their original units.',
  '/investments/prices':
    'Check the journal prices available at each month end.',
  '/journal/files': 'Choose a file to read its original entries.',
  '/journal/source': 'Inspect journal lines and find their transactions.',
  '/journal/diagnostics':
    'Check the open files for issues that prevent reliable reports.',

  '/reports/income-statement':
    'Compare revenue and expenses for a selected period.',
  '/reports/balance-sheet':
    'Review asset and liability balances at a point in time.',
  '/reports/budget': 'Track monthly spending against planned amounts.',
  '/reports/custom': 'Explore your own combinations of accounts and periods.',
  '/settings/general': 'Review your workspace and journal session.',
  '/settings/appearance': 'Adjust the reading experience.',
  '/settings/defaults': 'Choose how you want to start exploring.',
  '/settings/privacy':
    'Learn what stays in this tab and what a shared link reveals.',
};
export function WorkspacePage({ path }: { path: string }) {
  const page = pages[path];
  if (!page)
    return (
      <section className="panel workspace-page">
        <h2>Page not found</h2>
        <a href="#/">Return to Overview</a>
      </section>
    );
  if (path === '/settings/privacy')
    return (
      <section className="panel workspace-page">
        <h2>Journal privacy</h2>
        <dl className="privacy-list">
          <div>
            <dt>Imported files</dt>
            <dd>
              Imported files stay in this tab. Reopen them after refreshing. The
              local server can reload its selected files.
            </dd>
          </div>
          <div>
            <dt>Links and browser history</dt>
            <dd>
              Navigation links include the page. Use “Link to filtered view” on
              a report to include filters. Names and searches in those links can
              appear in browser history, synced bookmarks and copied URLs. Check
              the URL before sharing it.
            </dd>
          </div>
          <div>
            <dt>Offline storage</dt>
            <dd>
              The offline cache stores the application shell. It excludes
              journals and local server responses.
            </dd>
          </div>
        </dl>
      </section>
    );
  if (planned.has(path))
    return (
      <section className="panel workspace-page">
        <h2>Under construction</h2>
        <p>
          {page.label} is planned. You can still explore your data in the
          current reports.
        </p>
        <a href="#/finances">Open Finances →</a>
      </section>
    );
  return (
    <div className="workspace-directory">
      {Object.entries(destinations[page.section].children).map(
        ([slug, label]) => {
          const target = path + '/' + slug;
          return (
            <a className="panel workspace-page" key={slug} href={'#' + target}>
              <strong>{label} →</strong>
              <span>{descriptions[target]}</span>
              {planned.has(target) && <span>Under construction</span>}
            </a>
          );
        },
      )}
    </div>
  );
}
