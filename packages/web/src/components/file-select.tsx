import { useState } from 'react';

const PAGE_SIZE = 100;

// Keep the active file selected while the user browses another range.
// Source inspection uses indices because even duplicate paths need diagnostics.
export function FileSelect({
  names,
  index,
  onSelect,
  disabled,
  filter = false,
}: {
  names: string[];
  index: number;
  onSelect: (index: number) => void;
  disabled?: boolean;
  filter?: boolean;
}) {
  const [page, setPage] = useState(() =>
    Math.floor(Math.max(0, index) / PAGE_SIZE),
  );
  const start = page * PAGE_SIZE;
  const end = Math.min(start + PAGE_SIZE, names.length);
  const value = (i: number) => (filter ? (names[i] ?? '') : i);
  function option(i: number) {
    return (
      <option key={i} value={value(i)}>
        {names[i]}
      </option>
    );
  }
  return (
    <>
      {names.length > PAGE_SIZE && (
        <label>
          File range
          <select
            disabled={disabled}
            value={page}
            onChange={(e) => setPage(Number(e.target.value))}
          >
            {Array.from(
              { length: Math.ceil(names.length / PAGE_SIZE) },
              (_, i) => (
                <option key={i} value={i}>
                  {i * PAGE_SIZE + 1}–
                  {Math.min((i + 1) * PAGE_SIZE, names.length)}
                </option>
              ),
            )}
          </select>
        </label>
      )}
      <label>
        {filter ? 'Source file' : 'Journal file'}
        <select
          disabled={disabled}
          value={value(index)}
          onChange={(e) =>
            onSelect(
              filter ? names.indexOf(e.target.value) : Number(e.target.value),
            )
          }
        >
          {filter && <option value="">All files</option>}
          {index >= 0 && (index < start || index >= end) && option(index)}
          {names.slice(start, end).map((_, i) => option(start + i))}
        </select>
      </label>
    </>
  );
}
