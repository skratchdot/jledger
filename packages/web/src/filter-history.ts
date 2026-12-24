import { useCallback, useReducer } from 'react';
import type { Filters } from './report-filters';

export const FILTER_HISTORY_LIMIT = 50;
export const FILTER_EDIT_GROUP_MS = 750;
export const emptyAdvancedFilters = {
  payee: '',
  description: '',
  source: '',
  excludeAccount: '',
  minimum: '',
  maximum: '',
  tag: undefined,
} satisfies Partial<Filters>;

export type AdvancedFilterChip =
  | 'payee'
  | 'description'
  | 'source'
  | 'excludeAccount'
  | 'amount'
  | 'tag';

export function clearAdvancedFilter(key: AdvancedFilterChip): Partial<Filters> {
  if (key === 'tag') return { tag: undefined };
  if (key === 'amount') return { minimum: '', maximum: '' };
  return { [key]: '' };
}

const advancedFields = [
  'payee',
  'description',
  'source',
  'excludeAccount',
  'minimum',
  'maximum',
] as const;
export function hasAdvancedFilters(filters: Filters) {
  return (
    Boolean(filters.tag) || advancedFields.some((key) => Boolean(filters[key]))
  );
}

const textFields = [
  'query',
  'account',
  'month',
  'dateFrom',
  'dateTo',
  'commodity',
  'budgetMonth',
  'status',
  ...advancedFields,
] as const;

/** A preset is applied as a patch, so it must explicitly reset absent fields. */
export function snapshotFilters(filters: Filters): Filters {
  return {
    ...emptyAdvancedFilters,
    budgetMonth: undefined,
    ...filters,
    realOnly: filters.realOnly ?? false,
    tag: filters.tag ? { ...filters.tag } : undefined,
  };
}

/** Compare values rather than object identity. Omitted fields use their defaults. */
export function sameFilters(left: Filters, right: Filters) {
  return (
    (left.realOnly ?? false) === (right.realOnly ?? false) &&
    left.tag?.name === right.tag?.name &&
    left.tag?.value === right.tag?.value &&
    textFields.every((key) => (left[key] ?? '') === (right[key] ?? ''))
  );
}

export interface FilterHistory {
  present: Filters;
  past: Filters[];
  future: Filters[];
  last: { group: string; at: number } | null;
}
type Action =
  | { type: 'edit'; patch: Partial<Filters>; at: number; group?: string }
  | { type: 'undo' | 'redo' }
  | { type: 'reset'; filters: Filters };
export function createFilterHistory(filters: Filters): FilterHistory {
  return { present: { ...filters }, past: [], future: [], last: null };
}
export function filterHistoryReducer(
  state: FilterHistory,
  action: Action,
): FilterHistory {
  if (action.type === 'reset') return createFilterHistory(action.filters);
  if (action.type === 'undo') {
    const previous = state.past.at(-1);
    return previous
      ? {
          present: previous,
          past: state.past.slice(0, -1),
          future: [state.present, ...state.future],
          last: null,
        }
      : state;
  }
  if (action.type === 'redo') {
    const next = state.future[0];
    return next
      ? {
          present: next,
          past: [...state.past, state.present].slice(-FILTER_HISTORY_LIMIT),
          future: state.future.slice(1),
          last: null,
        }
      : state;
  }
  if (action.type !== 'edit') return state;
  const next = { ...state.present, ...action.patch };
  // A new target starts a new scope. Date and search edits can still
  // compare the same plan against another period.
  if (
    !('budgetMonth' in action.patch) &&
    state.present.budgetMonth &&
    (next.account !== state.present.account ||
      next.commodity !== state.present.commodity ||
      !next.realOnly)
  )
    next.budgetMonth = undefined;
  if (sameFilters(next, state.present)) return state;
  const grouped = Boolean(
    action.group &&
    state.last?.group === action.group &&
    action.at >= state.last.at &&
    action.at - state.last.at <= FILTER_EDIT_GROUP_MS &&
    state.past.length &&
    !state.future.length,
  );
  if (grouped && sameFilters(next, state.past.at(-1)!)) {
    return {
      present: next,
      past: state.past.slice(0, -1),
      future: [],
      last: null,
    };
  }
  return {
    present: next,
    past: grouped
      ? state.past
      : [...state.past, state.present].slice(-FILTER_HISTORY_LIMIT),
    future: [],
    last: action.group ? { group: action.group, at: action.at } : null,
  };
}

/** History contains only report filters. Reports run in the worker. */
export function useFilterHistory() {
  const [state, dispatch] = useReducer(
    filterHistoryReducer,
    {
      query: '',
      account: '',
      month: '',
      dateFrom: '',
      dateTo: '',
      commodity: '',
      status: 'all',
      realOnly: false,
    },
    createFilterHistory,
  );
  const change = useCallback((patch: Partial<Filters>, group?: string) => {
    dispatch({
      type: 'edit',
      patch,
      at: performance.now(),
      ...(group ? { group } : {}),
    });
  }, []);
  const undo = useCallback(() => dispatch({ type: 'undo' }), []);
  const redo = useCallback(() => dispatch({ type: 'redo' }), []);
  const reset = useCallback(
    (filters: Filters) => dispatch({ type: 'reset', filters }),
    [],
  );
  return {
    filters: state.present,
    canUndo: Boolean(state.past.length),
    canRedo: Boolean(state.future.length),
    change,
    undo,
    redo,
    reset,
  };
}
