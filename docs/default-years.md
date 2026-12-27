# Default years and yearless headers

For reproducible dates, declare a year before month/day transaction headers.
Without a directive the CLI and explorer use the local calendar year when
reading the journal. A file reopened in January can therefore acquire different
dates. Leap days remain subject to calendar validation.

```journal
Y2024

2/29 ! Leap-day coffee
  expenses:coffee  0.20 USD
  assets:cash

year 2025

1/2 Salary
  assets:cash  1000 USD
  income:salary
```

The headers resolve to `2024-02-29` and `2025-01-02`. The explorer uses those full
ISO dates for transaction order, month/date filters, monthly charts and assertions.
Original source text stays unchanged. Transaction details show the directive's
file and line when it supplied a year, including directives in an including file.

## Supported subset

- Column-zero `Y2024`, `Y 2024`, and `year 2024`. Whitespace before the numeric
  value is allowed for Y and required for the `year` keyword. Keywords are
  case-sensitive. Use a four-digit year from `0000` through `9999`.
- Month/day headers with `/`, `-`, or `.`, such as `2/29`, `02-29` or `2.29`.
  Existing status, code, description and inline-comment handling still applies.
- A `Y` or `year` directive takes precedence over the fallback year. A full
  transaction header does not establish a default.
- Full calendar validation applies after year resolution: leap days, month lengths
  and zero/out-of-range components are checked before reports are enabled.

A full header always uses its own year without changing the active directive.
Months moving backwards do **not** advance the year. For example:

```journal
Y2024
12/31 December
  expenses:food  1 USD
  assets:cash

1/1 January
  expenses:food  1 USD
  assets:cash
```

Both transactions are in 2024. Use another explicit directive for 2025. Source
order remains intact in core; reports/registers use their existing date ordering.

Month/day [posting overrides](posting-dates.md), such as `[3/1]`, inherit the
resolved transaction year rather than the active directive. A full posting date
still uses its own year. Single-day headers, short years,
`apply year` blocks, joined `year2024`, and wider year forms remain outside this subset. Invalid or
unsupported syntax disables all reports rather than omitting its data.

## Includes and independent files

Default years are file-scoped and follow source order. A selected include inherits
its parent's current year. A directive in that child changes the child and its
nested includes, then the parent's original year resumes after returning. A child
cannot establish a missing year in its parent. Independent selected roots start
with the same fallback and no active directive. A directive later in a file
does not retroactively resolve earlier headers.

Year state follows the same copied file context as decimal marks. Commodity formats
continue to use their separately documented shared include state. Includes still
resolve only among the explicitly selected source allowlist; dates add no discovery.

## Accounting and source provenance

Core callers can pin the fallback year explicitly.

```ts
const journal = parseJournal(sources, { defaultYear: '2025' });
```

Calling `parseJournal(sources)` without options keeps deterministic behavior.
A month/day header without an active directive or valid four-digit fallback
emits `default-year-required` and disables reports. Core never reads the clock.
The CLI supplies one local year per `check` or `balance` command. The explorer
resolves dates while importing in its worker.

`Transaction.date` is always a full ISO date. If a directive supplies the
year, `inferredYear` records the directive year and source location. If the
caller supplies it, `fallbackYear` records the four-digit year. Full-date
headers have neither property. Primary dates determine assertion order,
including effective posting dates. Paired secondary dates can inherit the
resolved primary year.

Year `0000` uses the ISO calendar and includes February 29. Dates compare
in chronological order across `0000` and `0001`. Browser date inputs and
previous-period comparisons have narrower calendar bounds. Original journal
text and source locations remain unchanged.

## Pinned reference evidence and Ledger interoperability

The [compatibility corpus](conformance.md) includes default-year cases. Supported
fixtures compare resolved posting dates, exact quantities and direct balances with hledger 1.52,
and Ledger 3.3.2 where it accepts the fixture. Includes, independent roots, year
changes, mixed full/partial headers, boundary years and full posting overrides are
covered separately from unsupported-form acceptance.

Both tools agree on sampled explicit directive forms, lack of automatic rollover,
unchanged defaults after full headers, and include inheritance/restoration. The
following restrictions/differences remain explicit:

- Both reference tools can infer a current year without a directive. The
  compatibility suite pins 2025 for unanchored examples to keep snapshots
  reproducible.
- hledger accepts an inline semicolon comment on the sampled Y directive; Ledger
  rejects that fixture. Omit the inline comment for that interoperability case.
- Ledger rejects the sampled `0000` and `0001` years. hledger and jledger
  accept both. hledger also accepts `Y10000`, beyond jledger's four-digit range.
- The out-of-source-date assertion case follows hledger's effective-date ordering;
  Ledger rejects the source-ordered assertion sample. This is not assertion parity.

These samples establish a narrow contract, not general date syntax or report parity.
