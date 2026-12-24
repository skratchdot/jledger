import { reportLink } from '../workspace-links';
import type { Filters } from '../report-filters';

export function ReportLink({
  path,
  filters,
}: {
  path: string;
  filters: Filters;
}) {
  return (
    <details className="report-link">
      <summary>Link to filtered view</summary>
      {filters.source || filters.budgetMonth ? (
        <p>Clear the source or budget filter before creating a link.</p>
      ) : (
        <>
          <p>
            Anyone with the link can read the filters, including names and
            search terms. Browser history may sync across devices. Journal files
            stay on this device.
          </p>
          <a href={reportLink(path, filters)}>Open bookmarkable view</a>
          <input
            aria-label="Filtered view URL"
            readOnly
            onFocus={(e) => e.target.select()}
            value={new URL(reportLink(path, filters), location.href).href}
          />
        </>
      )}
    </details>
  );
}
