import { monthBounds, type Filters } from './report-filters';

export type JournalPeriod = Pick<Filters, 'month' | 'dateFrom' | 'dateTo'>;

/** Dates are resolved at selection time so history and presets keep fixed bounds. */
export function journalPeriods(latest: string): Record<string, JournalPeriod> {
  const month = latest.slice(0, 7);
  const start = new Date(latest + 'T00:00:00Z');
  start.setUTCDate(start.getUTCDate() - 29);
  return {
    'All dates': { month: '', dateFrom: '', dateTo: '' },
    'Latest month': { month, ...monthBounds(month) },
    ...(start.getUTCFullYear() >= 1 && {
      'Last 30 days': {
        month: '',
        dateFrom: start.toISOString().slice(0, 10),
        dateTo: latest,
      },
    }),
    'Year to date': {
      month: '',
      dateFrom: latest.slice(0, 4) + '-01-01',
      dateTo: latest,
    },
  };
}
