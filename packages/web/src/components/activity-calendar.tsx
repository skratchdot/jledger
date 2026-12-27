import { ActivitySummary } from './activity-summary';
import { Money } from './money';
import { useId } from 'react';
import { formatAmount, monthBounds } from '@jledger/core';
import type { Report } from '../journal-engine';
import type { Filters } from '../report-filters';
import { Button } from './ui/button';
import './activity-calendar.css';

interface ActivityCalendarProps {
  report: Report;
  busy: boolean;
  months: string[];
  onMonth: (month: string) => void;
  onDay: (date: string) => void;
  filters: Filters;
}

const monthName = new Intl.DateTimeFormat('en', {
  month: 'long',
  timeZone: 'UTC',
});
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function ActivityCalendar({
  report,
  busy,
  months,
  onMonth,
  onDay,
  filters,
}: ActivityCalendarProps) {
  const prefix = useId();
  const calendar = report.activity?.calendar;
  const month =
    calendar?.month ||
    filters.dateTo.slice(0, 7) ||
    filters.dateFrom.slice(0, 7) ||
    months.at(-1);
  if (!calendar || !month) return null;

  // ISO dates and UTC avoid local midnight and daylight-saving transitions.
  const { dateFrom, dateTo } = monthBounds(month);
  const start = new Date(dateFrom + 'T00:00:00Z');
  const firstColumn = ((start.getUTCDay() + 6) % 7) + 1;
  // Navigate only months present in the journal, regardless of other filters.
  // A prior-period drill-down may select a month with no journal entries.
  const after = months.findIndex((candidate) => candidate >= month);
  const index = after < 0 ? months.length : after;
  const previous = months[index - 1];
  const next = months[index + (months[index] === month ? 1 : 0)];
  const selected = filters.dateFrom === filters.dateTo ? filters.dateFrom : '';
  const partial =
    filters.dateFrom > dateFrom || (filters.dateTo && filters.dateTo < dateTo);
  const days = new Map(calendar.days.map((day) => [day.date, day]));
  const format = (quantity: string) =>
    formatAmount({ quantity, commodity: report.commodity });
  const selectedDay = days.get(selected);
  const busiest = Math.max(1, ...calendar.days.map((day) => day.count));
  const monthlyAmount = (series: Report['monthly']) => (
    <Money
      quantity={series.find((row) => row.month === month)?.value ?? '0'}
      commodity={report.commodity}
    />
  );

  return (
    <section
      className="panel activity-calendar"
      aria-label="Activity calendar"
      aria-busy={busy}
    >
      <div className="calendar-heading">
        <h2 aria-live="polite">
          {monthName.format(start)} {month.slice(0, 4)}
        </h2>
        <div>
          {partial && (
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => onMonth(month)}
            >
              Show full month
            </Button>
          )}
          <Button
            variant="outline"
            size="icon"
            disabled={busy || !previous}
            aria-label="Previous activity month"
            title={previous}
            onClick={() => previous && onMonth(previous)}
          >
            ←
          </Button>
          <Button
            variant="outline"
            size="icon"
            disabled={busy || !next}
            aria-label="Next activity month"
            title={next}
            onClick={() => next && onMonth(next)}
          >
            →
          </Button>
        </div>
      </div>
      <p>
        {busy
          ? 'Updating calendar… '
          : !calendar.days.length
            ? 'No matching postings in this month. '
            : !filters.month && !partial
              ? 'Showing the latest matching month. '
              : ''}
        Select a day to filter by posting date. Arrows switch to a full journal
        month.
      </p>
      <ActivitySummary
        label="Matching activity this month"
        items={[
          { name: 'Active days', value: calendar.days.length },
          { name: 'Income', value: monthlyAmount(report.monthlyIncome) },
          { name: 'Spending', value: monthlyAmount(report.monthly) },
        ]}
      />
      <div className="calendar-week" aria-hidden="true">
        {weekdays.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>
      <ol className="calendar-grid">
        {Array.from({ length: Number(dateTo.slice(-2)) }, (_, index) => {
          const day = index + 1;
          const date = month + '-' + String(day).padStart(2, '0');
          const row = days.get(date);
          const count = row ? row.count.toLocaleString() : '';
          const income = row ? format(row.income) : '';
          const spending = row ? format(row.spending) : '';
          const detail = prefix + '-' + day;
          const summary = row
            ? count +
              (row.count === 1 ? ' transaction. ' : ' transactions. ') +
              'Income ' +
              income +
              '. Spending ' +
              spending +
              '.'
            : '';
          return (
            <li
              key={date}
              style={index === 0 ? { gridColumnStart: firstColumn } : undefined}
            >
              {row ? (
                <Button
                  variant="ghost"
                  className="calendar-active"
                  disabled={busy}

                  aria-describedby={detail}
                  aria-pressed={date === selected}
                  title={summary}
                  onClick={() => onDay(date)}
                >
                  <span className="sr-only">View {date}, </span>
                  <time dateTime={date}>{day}</time>
                  <span className="calendar-count">{count}</span>
                  <span className="calendar-amounts" aria-hidden="true">
                    <span>
                      <Money
                        quantity={row.income}
                        commodity={report.commodity}
                      />
                    </span>
                    <span>
                      <Money
                        quantity={row.spending}
                        commodity={report.commodity}
                      />
                    </span>
                  </span>
                  <span className="calendar-volume" aria-hidden="true">
                    <span
                      style={{ width: (100 * row.count) / busiest + '%' }}
                    />
                  </span>
                  <span aria-hidden="true" className="sr-only" id={detail}>
                    {summary}
                  </span>
                </Button>
              ) : (
                <time dateTime={date} className="calendar-inactive">
                  {day}
                </time>
              )}
            </li>
          );
        })}
      </ol>
      <div className="calendar-key">
        <span>
          Daily transactions · bars compare counts with the busiest day
        </span>
        <span className="calendar-in">Income</span>
        <span className="calendar-out">Spending</span>
      </div>
      {selectedDay && (
        <p className="calendar-selection">
          <time dateTime={selected}>{selected}</time> · Income{' '}
          <Money quantity={selectedDay.income} commodity={report.commodity} /> ·
          Spending{' '}
          <Money quantity={selectedDay.spending} commodity={report.commodity} />
        </p>
      )}
    </section>
  );
}
