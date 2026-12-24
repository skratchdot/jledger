import { useState } from 'react';
import type { Summary } from '../journal-engine';
import { Button } from './ui/button';
import './journal-index.css';

const PAGE_SIZE = 20;

function CheckStatus({ count }: { count: number }) {
  return (
    <span className="journal-check-status" data-paused={count > 0}>
      {count === 0
        ? 'No diagnostics'
        : count === 1
          ? '1 issue'
          : count + ' issues'}
    </span>
  );
}

export function JournalFiles({
  summary,
  importing,
  onOpen,
}: {
  summary: Summary;
  importing: boolean;
  onOpen: (name: string, fileIndex: number) => void;
}) {
  const [page, setPage] = useState(0);
  const { names, diagnosticCount, diagnostics } = summary;
  const start = page * PAGE_SIZE;
  const end = Math.min(start + PAGE_SIZE, names.length);
  return (
    <section
      aria-labelledby="journal-files-title"
      className="panel journal-index"
    >
      <header>
        <div>
          <h2 id="journal-files-title">Open files</h2>
          <p>Select a file to read its original text.</p>
        </div>
        <a href="#/journal/diagnostics">
          <CheckStatus count={diagnosticCount} />
        </a>
      </header>
      <ol start={start + 1}>
        {names.slice(start, end).map((name, i) => {
          const split =
            Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\')) + 1;
          const flagged = diagnostics.some((issue) => issue.file === name);
          return (
            <li key={start + i}>
              <Button
                variant="ghost"
                aria-label={name}
                aria-description={flagged ? 'Review diagnostics' : undefined}
                disabled={importing}
                onClick={() => onOpen(name, start + i)}
              >
                <span className="journal-file-number" aria-hidden="true">
                  {start + i + 1}
                </span>
                <span className="journal-file-path">
                  <strong>{name.slice(split) || name}</strong>
                  {split > 0 && split < name.length && (
                    <small>{name.slice(0, split)}</small>
                  )}
                </span>
                {flagged && <span className="journal-file-issue">Review</span>}
                <span aria-hidden="true" className="journal-file-arrow">
                  →
                </span>
              </Button>
            </li>
          );
        })}
      </ol>
      {names.length > PAGE_SIZE && (
        <nav aria-label="File pages">
          <Button
            variant="outline"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            Previous files
          </Button>
          <span role="status">
            {start + 1}–{end} of {names.length}
          </span>
          <Button
            variant="outline"
            disabled={end === names.length}
            onClick={() => setPage(page + 1)}
          >
            Next files
          </Button>
        </nav>
      )}
    </section>
  );
}

export function JournalChecks({ summary }: { summary: Summary }) {
  const { names, transactionCount, accountCount, commodities } = summary;
  return (
    <section
      className="panel journal-index"
      aria-labelledby="journal-check-title"
    >
      <header>
        <div>
          <h2 id="journal-check-title">
            <CheckStatus count={0} />
          </h2>
          <p>All open files parsed successfully.</p>
        </div>
        <a href="#/journal/files">Review files →</a>
      </header>
      <dl>
        {(
          [
            ['Files', names.length],
            ['Transactions', transactionCount],
            ['Accounts', accountCount],
            ['Commodities', commodities.length],
          ] as const
        ).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value.toLocaleString()}</dd>
          </div>
        ))}
      </dl>
      <footer>
        <p>
          These checks cover the files in this session. To check changes, reopen
          the updated journals.
        </p>
        <a href="#/activity/transactions">Browse transactions →</a>
      </footer>
    </section>
  );
}
