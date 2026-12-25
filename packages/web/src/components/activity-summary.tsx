import type { ReactNode } from 'react';
import './activity-summary.css';

/** Present worker totals without recomputing financial measures in the UI. */
export function ActivitySummary({
  label,
  items,
}: {
  label: string;
  items: { name: string; value: ReactNode }[];
}) {
  return (
    <dl className="activity-summary" aria-label={label}>
      {items.map(({ name, value }) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
