import { useEffect, useSyncExternalStore } from 'react';
import { pages, destinations, isStandalone } from './workspace-pages';
import { readReportLink } from './workspace-links';

// The fragment stays local on Pages and on the CLI server. Navigation keeps
// the same React root, journal worker and session-only filter history alive.
function subscribe(listener: () => void) {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
}
export function navigate(path: string) {
  window.location.hash = path;
}
const statements = new Set([
  '/finances',
  '/finances/cash-flow',
  '/accounts/net-worth',
  '/accounts/assets',
  '/accounts/liabilities',
  '/investments',
  '/investments/performance',
  '/reports/budget',
  '/reports/balance-sheet',
  '/investments/holdings',
  '/investments/prices',
]);
export function useWorkspace() {
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => '',
  );
  const [route, ...parameters] = hash.slice(1).split('?');
  const search = parameters.join('?');
  const path = route || '/';
  const page = pages[path];
  const view = page?.section ?? 'overview';
  const statement = statements.has(path);

  const title = page?.label ?? 'Page not found';

  const section = destinations[view];
  const standalone = isStandalone(path);
  useEffect(() => {
    document.title = title + ' · jledger';
    if (hash)
      document
        .querySelector<HTMLElement>('main h1')
        ?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [path]);
  function linkedFilters(commodities: string[]) {
    if (standalone || statement || view === 'journal')
      return { error: 'This page does not support report filters.' };
    try {
      return { filters: readReportLink(search, commodities) };
    } catch {
      return {
        error:
          'These link filters are invalid or unavailable. Review the active filters before using the report.',
      };
    }
  }
  return {
    hash,
    path,
    view,
    statement,
    title,
    section,
    standalone,
    search,
    linkedFilters,
  };
}
