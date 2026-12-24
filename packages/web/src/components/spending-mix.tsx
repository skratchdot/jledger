import { useId, useState } from 'react';
import { formatAmount } from '@jledger/core';
import { Money } from './money';
import { Button } from './ui/button';
import './spending-mix.css';

type Slice = { account: string; value: string; share: string };

const colors = ['#2459db', '#008493', '#7850ce', '#e89c2c', '#d4507a'];
const color = (row: Slice, i: number) => (row.account ? colors[i] : '#8996aa');
const leaf = (account: string) => account.slice(account.lastIndexOf(':') + 1);

// Round-off in the displayed percentages must not leave a seam in the ring.
// Only chart geometry uses floating point. All displayed amounts come from core.
function arcs(rows: Slice[]) {
  const sum = rows.reduce((n, row) => n + Number(row.share), 0);
  let start = 0;
  return rows.map((row) => {
    const span = sum ? (Number(row.share) / sum) * 100 : 0;
    const gap = rows.length === 1 ? 0 : Math.min(0.55, span / 4);
    const offset = start + gap / 2;
    start += span;
    return { row, length: span - gap, offset };
  });
}

export function SpendingMix({
  rows,
  commodity,
  busy,
  onSelect,
  currentAccount,
  total,
}: {
  rows: Slice[];
  commodity: string;
  busy: boolean;
  onSelect: (account: string) => void;
  currentAccount?: string;
  total: string;
}) {
  const id = useId();
  const canSelect = ({ account }: Slice) =>
    !!account && account !== currentAccount;
  const [hovered, setHovered] = useState<Slice>();
  const [focused, setFocused] = useState<Slice>();
  const highlight = hovered ?? focused;
  const active = highlight && rows.includes(highlight) ? highlight : undefined;
  const quantity = active?.value ?? total;
  const label = active ? active.account || 'Other' : 'Total';
  const amount = formatAmount({ quantity, commodity });
  const long = amount.length > 15;
  return (
    <section
      className="panel spending-mix"
      aria-label="Spending mix"
      aria-busy={busy}
    >
      <h2>Spending mix</h2>
      {rows.length === 0 ? (
        <p className="mix-empty">
          No accounts with positive net spending match these filters. Refunds
          can bring an account to zero or below.
        </p>
      ) : (
        <>
          <div className="mix-body">
            <div className="mix-ring">
              <svg viewBox="0 0 100 100" aria-hidden="true">
                {arcs(rows).map(
                  ({ row, length, offset }, i) =>
                    length > 0 && (
                      <circle
                        key={row.account}
                        cx="50"
                        cy="50"
                        r="41"
                        fill="none"
                        pathLength="100"
                        transform="rotate(-90 50 50)"
                        stroke={color(row, i)}
                        strokeWidth={active === row ? 15 : 12}
                        strokeDasharray={`${length} 100`}
                        strokeDashoffset={-offset}
                        opacity={active && active !== row ? 0.42 : 1}
                        onMouseEnter={() => setHovered(row)}
                        onMouseLeave={() => setHovered(undefined)}
                        data-selectable={canSelect(row) && !busy}
                        onClick={
                          canSelect(row) && !busy
                            ? () => onSelect(row.account)
                            : undefined
                        }
                      />
                    ),
                )}
              </svg>
              <div className="mix-center" title={amount}>
                <span>{active ? leaf(label) : label}</span>
                <strong>
                  {long ? (
                    (active?.share ?? '100') + '%'
                  ) : (
                    <Money quantity={quantity} commodity={commodity} />
                  )}
                </strong>
              </div>
            </div>
            <ul>
              {rows.map((row, i) => {
                const { account, value, share } = row;
                const name = account ? leaf(account) : 'Other';
                const duplicate = rows.some(
                  (other) =>
                    other !== row && (leaf(other.account) || 'Other') === name,
                );
                const content = (
                  <>
                    <i
                      aria-hidden="true"
                      style={{ backgroundColor: color(row, i) }}
                    />
                    <span className="mix-name">
                      {account && account === currentAccount
                        ? 'Direct only'
                        : duplicate && account
                          ? account
                          : name}
                    </span>
                    <span id={id + i}>
                      {share}%
                      <span className="sr-only">
                        {' '}
                        · {formatAmount({ quantity: value, commodity })}
                      </span>
                    </span>
                  </>
                );
                return (
                  <li
                    key={account}
                    data-active={active === row}
                    onMouseEnter={() => setHovered(row)}
                    onMouseLeave={() => setHovered(undefined)}
                  >
                    {canSelect(row) ? (
                      <Button
                        className="mix-row"
                        variant="ghost"
                        disabled={busy}
                        aria-label={'Explore spending in ' + account}
                        aria-describedby={id + i}
                        title={account}
                        onFocus={() => {
                          setHovered(undefined);
                          setFocused(row);
                        }}
                        onBlur={() => setFocused(undefined)}
                        onClick={() => onSelect(account)}
                      >
                        {content}
                      </Button>
                    ) : (
                      <div className="mix-row">{content}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
          <p>
            {active || long ? (
              <>
                {label} · <Money quantity={quantity} commodity={commodity} />
              </>
            ) : rows.some(canSelect) ? (
              'Share of positive net spending. Select an account to explore its transactions.'
            ) : (
              'Positive net spending directly in this account.'
            )}
          </p>
        </>
      )}
    </section>
  );
}
