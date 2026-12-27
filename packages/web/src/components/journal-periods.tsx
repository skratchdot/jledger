import { commodityLabel } from '../commodity-label';
import { journalPeriods, type JournalPeriod } from '../journal-periods';
import { Button } from './ui/button';

export function JournalPeriods({
  latestDate,
  commodity,
  filters,
  onSelect,
}: {
  latestDate: string;
  commodity: string;
  filters: JournalPeriod;
  onSelect: (period: JournalPeriod) => void;
}) {
  return (
    <div role="group" aria-label="Journal periods" className="journal-periods">
      {Object.entries(journalPeriods(latestDate)).map(([label, period]) => (
        <Button
          key={label}
          variant="ghost"
          size="sm"
          aria-pressed={
            filters.month === period.month &&
            filters.dateFrom === period.dateFrom &&
            filters.dateTo === period.dateTo
          }
          onClick={() => onSelect(period)}
        >
          {label}
        </Button>
      ))}
      <span>
        Latest {commodityLabel(commodity)} posting ·{' '}
        <time dateTime={latestDate}>{latestDate}</time>
      </span>
    </div>
  );
}
