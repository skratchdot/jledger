import { Money } from './money';
import { useEffect, useId, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import type { Row } from '../journal-engine';
import { Button } from './ui/button';

export function VirtualRegister({
  count,
  busy,
  window,
  filterKey,
  onRange,
  onAccount,
  onInspect,
}: {
  count: number;
  busy: boolean;
  window: { start: number; rows: Row[] };
  filterKey: string;
  onRange: (range: { start: number; end: number }) => void;
  onAccount: (name: string) => void;
  onInspect: (id: number) => void;
}) {
  const registerId = useId();
  const scroll = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count,
    getScrollElement: () => scroll.current,
    estimateSize: () => 100,
    // Keep the end visible as estimated row sizes become measured sizes.
    anchorTo: 'end',
    overscan: 6,
  });
  const items = virtualizer.getVirtualItems();
  const start = items[0]?.index ?? 0,
    end = (items.at(-1)?.index ?? 39) + 1;
  useEffect(() => onRange({ start, end }), [start, end, onRange]);
  useEffect(() => {
    virtualizer.scrollToOffset(0);
  }, [filterKey]);
  return (
    <>
      <div
        className="register-navigation"
        role="group"
        aria-label="Register navigation"
      >
        <Button
          variant="outline"
          size="sm"
          disabled={busy || count === 0}
          focusableWhenDisabled
          aria-controls={registerId}
          onClick={() => virtualizer.scrollToOffset(0)}
        >
          First transaction
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={busy || count === 0}
          focusableWhenDisabled
          aria-controls={registerId}
          onClick={() => virtualizer.scrollToIndex(count - 1, { align: 'end' })}
        >
          Last transaction
        </Button>
      </div>
      <div
        id={registerId}
        ref={scroll}
        className="table-scroll virtual-register"
        aria-label="Scrollable transaction register"
        tabIndex={0}
      >
        <table
          role="table"
          aria-colcount={4}
          aria-label="Transaction register"
          aria-rowcount={count + 1}
        >
          <thead role="rowgroup">
            <tr role="row">
              <th role="columnheader">Transaction date</th>
              <th role="columnheader">Description</th>
              <th role="columnheader">Accounts</th>
              <th role="columnheader" className="align-right">
                Posting amounts
              </th>
            </tr>
          </thead>
          <tbody
            role="rowgroup"
            style={{ height: virtualizer.getTotalSize(), position: 'relative' }}
          >
            {items.map((item) => {
              const tx = window.rows[item.index - window.start];
              if (!tx)
                return (
                  <tr
                    role="row"
                    key={item.key}
                    aria-rowindex={item.index + 2}
                    data-index={item.index}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      transform: `translateY(${item.start}px)`,
                      height: item.size,
                    }}
                  >
                    <td
                      role="cell"
                      colSpan={4}
                      style={{ gridColumn: '1 / -1' }}
                      className="muted"
                    >
                      Loading…
                    </td>
                  </tr>
                );
              const { postings, matchingPostingCount } = tx;
              return (
                <tr
                  role="row"
                  key={item.key}
                  data-index={item.index}
                  ref={virtualizer.measureElement}
                  aria-rowindex={item.index + 2}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    transform: `translateY(${item.start}px)`,
                  }}
                >
                  <td role="cell" className="date-cell">
                    {tx.date}
                  </td>
                  <td role="cell">
                    <button
                      className="transaction-link"
                      disabled={busy}
                      onClick={() => onInspect(tx.id)}
                    >
                      <span
                        className={`status status-${tx.status === '*' ? 'cleared' : tx.status === '!' ? 'pending' : 'unmarked'}`}
                        title={
                          tx.status === '*'
                            ? 'Cleared transaction'
                            : tx.status === '!'
                              ? 'Pending transaction'
                              : 'Unmarked transaction'
                        }
                      >
                        {tx.status || '·'}
                      </span>
                      {tx.description || '(no description)'}
                    </button>
                    <small className="source-ref">
                      {tx.source.file}:{tx.source.line}
                    </small>
                  </td>
                  <td role="cell">
                    {postings.map((p, i) => (
                      <button
                        key={i}
                        className="account-chip"
                        disabled={busy}
                        onClick={() => onAccount(p.account)}
                      >
                        {p.account}
                      </button>
                    ))}
                    {matchingPostingCount > postings.length && (
                      <small className="muted">
                        +{matchingPostingCount - postings.length} more in
                        details
                      </small>
                    )}
                  </td>
                  <td role="cell" className="posting-amounts">
                    {postings.map((p, i) => (
                      <div key={i}>
                        <Money {...p.amount} />
                        {p.date && <small> posted {p.date}</small>}
                      </div>
                    ))}
                    {tx.runningTotal !== undefined && (
                      <div
                        className="running-total"
                        title="Sum of matching postings from zero, by transaction date then file order"
                      >
                        Running total
                        <br />
                        <Money
                          quantity={tx.runningTotal}
                          commodity={postings[0]!.amount.commodity}
                        />
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
