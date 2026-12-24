import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { SOURCE_LINE_LIMIT, SOURCE_PAGE_SIZE } from '../source-excerpt';
import type { useJournal } from '../use-journal';
import { Button } from './ui/button';
import './journal-browser.css';

interface JournalBrowserProps {
  engine: ReturnType<typeof useJournal>;
  onFilter: (source: string) => void;
  initialLocation?: { file: string; line: number } | undefined;
}

export function JournalBrowser({
  engine,
  onFilter,
  initialLocation,
}: JournalBrowserProps) {
  const { summary, requestSource, sourcePage, sourceError, importing } = engine;
  const { names, diagnostics, diagnosticCount } = summary;
  const [location, setLocation] = useState(() => {
    const index = initialLocation ? names.indexOf(initialLocation.file) : -1;
    return index >= 0 && initialLocation
      ? { fileIndex: index, line: initialLocation.line }
      : { fileIndex: 0, line: 1 };
  });
  const { fileIndex, line } = location;
  const [input, setInput] = useState(String(line));
  const [invalid, setInvalid] = useState(false);
  const errorId = useId();
  const list = useRef<HTMLOListElement>(null);
  const marker = useRef<HTMLLIElement>(null);
  const file = names[fileIndex];
  const page = sourcePage?.fileIndex === fileIndex ? sourcePage : undefined;
  const current = page ? Math.min(line, page.total) : line;
  const end = page ? page.start + page.lines.length - 1 : 0;

  useLayoutEffect(() => {
    if (file !== undefined) return requestSource(fileIndex, line);
  }, [requestSource, file, fileIndex, line]);
  useLayoutEffect(() => {
    if (page && marker.current && list.current) {
      // Keep jumps inside the source viewport without scrolling the whole app.
      list.current.scrollTop =
        marker.current.offsetTop - list.current.clientHeight / 3;
    }
  }, [page, location]);

  function jump(index: number, target: number) {
    setLocation({ fileIndex: index, line: target });
    setInput(String(target));
    setInvalid(false);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const target = Number(input);
    if (!/^\d+$/.test(input) || !Number.isSafeInteger(target) || target < 1) {
      setInvalid(true);
      return;
    }
    jump(fileIndex, target);
  }
  if (file === undefined) return null;

  return (
    <section className="journal-browser" aria-label="Journal source">
      {diagnosticCount > 0 && (
        <div className="journal-issues" role="alert">
          <h2>Reports paused to keep your totals honest.</h2>
          <p>
            Review {diagnosticCount}{' '}
            {diagnosticCount === 1 ? 'issue' : 'issues'} in your original files.
            This view is read-only.
          </p>
          {diagnosticCount > diagnostics.length && (
            <p>Showing the first {diagnostics.length} issues.</p>
          )}
          <ul>
            {diagnostics.map((d, i) => {
              const index = names.indexOf(d.file);
              const location = d.file + ':' + d.line;
              const ambiguous =
                index < 0 || names.lastIndexOf(d.file) !== index;
              return (
                <li key={i}>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={ambiguous || importing}
                    aria-label={'Go to ' + location}
                    onClick={() => jump(index, d.line)}
                  >
                    {location}
                  </Button>
                  <div>
                    <strong>{d.code}</strong> {d.message}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <div className="panel journal-reader">
        <div className="journal-actions">
          <label>
            Journal file
            <select
              disabled={importing}
              value={fileIndex}
              onChange={(e) => jump(Number(e.target.value), 1)}
            >
              {names.map((name, i) => (
                <option key={i} value={i}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <form onSubmit={submit}>
            <label>
              Line number
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                disabled={importing}
                value={input}
                aria-invalid={invalid}
                aria-describedby={invalid ? errorId : undefined}
                onChange={(e) => {
                  setInput(e.target.value);
                  setInvalid(false);
                }}
              />
            </label>
            <Button type="submit" variant="outline" disabled={importing}>
              Go
            </Button>
          </form>
          {diagnosticCount === 0 && (
            <Button
              className="primary"
              disabled={importing}
              onClick={() => onFilter(file)}
            >
              Filter transactions
            </Button>
          )}
        </div>
        {invalid && (
          <p className="journal-input-error" id={errorId} role="alert">
            Enter a whole line number starting at 1.
          </p>
        )}
        <div className="journal-page">
          <p role="status">
            {sourceError ||
              (page
                ? 'Lines ' + page.start + '–' + end + ' of ' + page.total
                : 'Reading lines…')}
          </p>
          <div>
            <Button
              variant="ghost"
              size="sm"
              disabled={!page || importing || page.start === 1}
              onClick={() =>
                page &&
                jump(fileIndex, Math.max(1, page.start - SOURCE_PAGE_SIZE))
              }
            >
              Previous page
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={!page || importing || end >= page.total}
              onClick={() => jump(fileIndex, end + 1)}
            >
              Next page
            </Button>
          </div>
        </div>
        {page && (
          <>
            {line > page.total && (
              <p className="journal-hint" role="status">
                Line {line} is past the end of this file. Showing the last line.
              </p>
            )}
            {page.truncated && (
              <p className="journal-hint">
                Long lines are truncated at {SOURCE_LINE_LIMIT} characters for
                display. The original text is unchanged.
              </p>
            )}
            <ol
              ref={list}
              aria-label="Journal lines"
              className="journal-lines"
              start={page.start}
              tabIndex={0}
            >
              {page.lines.map((text, i) => {
                const number = page.start + i;
                return (
                  <li
                    key={number}
                    data-line={number}
                    aria-current={current === number ? 'location' : undefined}
                    ref={current === number ? marker : undefined}
                  >
                    <span aria-hidden="true">{number}</span>
                    <code>{text}</code>
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </div>
    </section>
  );
}
