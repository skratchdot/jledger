import { TAG_PAGE_SIZE as PAGE_SIZE, type Activity } from '@jledger/core';
import { useId } from 'react';
import { Button } from './ui/button';
import './tag-directory.css';

interface TagDirectoryProps {
  directory: Activity['tags'];
  busy: boolean;
  search: string;
  onSearch: (search: string) => void;
  onPage: (offset: number) => void;
  onFilter: (tag: { name: string; value: string }) => void;
}

export function TagDirectory({
  directory,
  busy,
  search,
  onSearch,
  onPage,
  onFilter,
}: TagDirectoryProps) {
  const id = useId();
  const { rows = [], total = 0, offset = 0 } = directory ?? {};
  const end = offset + rows.length;
  return (
    <section className="panel tag-directory" aria-label="Tag directory">
      <div className="tag-directory-head">
        <div>
          <h2>
            Tag directory{' '}
            <span className="tag-directory-total">
              {total.toLocaleString()}
              <span className="sr-only"> matching tag pairs</span>
            </span>
          </h2>
          <p>Choose a tag and value to open a filtered Overview.</p>
        </div>
        <label>
          Search tags
          <input
            type="search"
            aria-label="Search tags"
            placeholder="Name or value"
            autoComplete="off"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
          />
        </label>
      </div>
      {rows.length > 0 && (
        <p className="tag-directory-hint">
          Ranked by transaction count. Bars compare tags on this page.
        </p>
      )}
      <ul aria-busy={busy}>
        {rows.map(({ name, value, count }, index) => {
          const detail = id + '-count-' + index;
          return (
            <li key={JSON.stringify([name, value])}>
              <Button
                variant="ghost"
                className="tag-directory-row"
                disabled={busy}
                aria-label={'Filter tag ' + name + ': ' + (value || 'empty')}
                aria-describedby={detail}
                onClick={() => onFilter({ name, value })}
              >
                <span className="tag-directory-pair">
                  <strong>{name}:</strong> {value || <em>empty</em>}
                </span>
                <span className="tag-directory-volume" aria-hidden="true">
                  <span
                    style={{ width: (count / rows[0]!.count) * 100 + '%' }}
                  />
                </span>
                <span className="tag-directory-count" id={detail}>
                  {count.toLocaleString()}{' '}
                  {count === 1 ? 'transaction' : 'transactions'}
                </span>
              </Button>
            </li>
          );
        })}
      </ul>
      <div className="tag-directory-footer">
        <p role="status">
          {busy
            ? 'Updating tags…'
            : rows.length
              ? (offset + 1).toLocaleString() +
                '–' +
                end.toLocaleString() +
                ' of ' +
                total.toLocaleString()
              : search
                ? 'No tags match this search.'
                : 'No tags to show.'}
        </p>
        <div>
          <Button
            variant="outline"
            size="sm"
            disabled={busy || offset === 0}
            onClick={() => onPage(Math.max(0, offset - PAGE_SIZE))}
          >
            Previous tags
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={busy || end >= total}
            onClick={() => onPage(offset + PAGE_SIZE)}
          >
            Next tags
          </Button>
        </div>
      </div>
    </section>
  );
}
