import { amountRangeError } from '@jledger/core';
import { dateRangeError, monthBounds, type Filters } from './report-filters';
import { snapshotFilters } from './filter-history';

const optional = [
  'query',
  'account',
  'month',
  'dateFrom',
  'dateTo',
  'payee',
  'description',
  'excludeAccount',
  'minimum',
  'maximum',
] as const;
export function reportLink(path: string, filters: Filters) {
  const params = new URLSearchParams({ commodity: filters.commodity });
  for (const key of optional) if (filters[key]) params.set(key, filters[key]);
  if (filters.status !== 'all') params.set('status', filters.status);
  if (filters.realOnly) params.set('realOnly', '1');
  if (filters.tag) {
    params.set('tag', filters.tag.name);
    if (filters.tag.value !== undefined) params.set('value', filters.tag.value);
  }
  return '#' + path + '?' + params;
}

export function readReportLink(search: string, commodities: string[]): Filters {
  const params = new URLSearchParams(search);
  for (const key of params.keys()) {
    if (
      ![
        ...optional,
        'commodity',
        'status',
        'realOnly',
        'tag',
        'value',
      ].includes(key) ||
      params.getAll(key).length > 1
    )
      throw new Error('Unknown or repeated filter.');
  }
  const commodity = params.get('commodity') ?? commodities[0] ?? '';
  if (!commodities.includes(commodity))
    throw new Error('The linked commodity is unavailable in these journals.');
  const status = params.get('status') ?? 'all';
  const month = params.get('month') ?? '';
  const { dateFrom = '', dateTo = '' } = month ? monthBounds(month) : {};
  const filters = snapshotFilters({
    query: '',
    account: '',
    commodity,
    month,
    dateFrom,
    dateTo,
    status,
    realOnly: params.get('realOnly') === '1',
  });
  for (const key of optional)
    if (params.has(key)) filters[key] = params.get(key)!;
  const name = params.get('tag');
  if (name)
    filters.tag = params.has('value')
      ? { name, value: params.get('value')! }
      : { name };
  if (
    !['all', '*', '!', ''].includes(status) ||
    (params.has('realOnly') && !filters.realOnly) ||
    (!name && (params.has('tag') || params.has('value'))) ||
    dateRangeError(filters.dateFrom, filters.dateTo) ||
    amountRangeError(filters.minimum, filters.maximum)
  )
    throw new Error('Invalid report filter.');
  return filters;
}
