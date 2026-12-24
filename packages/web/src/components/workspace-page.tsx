import { destinations, pages, planned } from '../workspace-pages';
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
        <p>
          Imported files stay in this tab. Reopen them after refreshing. The
          local server can reload its selected files.
        </p>
        <p>
          Navigation links include the page. Use “Link to filtered view” on a
          report to include filters. Names and searches in those links can
          appear in browser history, synced bookmarks and copied URLs.
        </p>
        <p>
          The offline cache stores the application shell. It excludes journals
          and local server responses.
        </p>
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
              {planned.has(target) && <span>Under construction</span>}
            </a>
          );
        },
      )}
    </div>
  );
}
