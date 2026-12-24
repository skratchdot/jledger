# Transaction and posting dates

A posting can have its own primary date instead of inheriting the transaction date.
This is useful when money leaves one account in one month and reaches another later:

```journal
2026-01-31 Transfer
  assets:savings  100 USD ; [2026-02-01]
  assets:checking
```

A transaction can also record a secondary date immediately after its primary
date. Each posting can specify its own primary date, secondary date or both.

```journal
2024-01-30=2024-02-03 * Transfer
  assets:savings  100 USD ; [2/1=2/2]
  assets:checking         ; [=2/3]
```

Here the savings posting contributes to February and checking to January.
Secondary dates are retained as `date2` on transactions and postings. Reports
and assertions continue to use primary dates. An absent secondary date remains
absent in the parsed model.

- Use `[DATE]`, `[=DATE2]` or `[DATE=DATE2]` in a posting's semicolon comment.
- Lowercase `date:` and `date2:` tags can follow ordinary prose or begin a
  comment. Separate tags with a comma, as in `project:tea, date: 2/1, date2:2/2`.
  Without the comma a date token could be part of another tag's value, so
  jledger reports a diagnostic.
- Leading colons are allowed before a tag. For example, `:date:2/1, ::date2:3/1`
  sets both dates. Only a comma ends a preceding tag value, so
  `project:tea :date:2/1` still disables reports as ambiguous.
- A bracket can immediately follow a date tag. For example, `date:2/1[=3/1]`
  sets February 1 as primary and March 1 as secondary. The reverse form
  `date2:3/1[2/1]` gives the same dates. Use a space before a tag that
  follows a bracket.
- The first primary and first secondary date win independently, in source order.
  Later markers must still be valid. For example, `[2/1] [2/3=2/4]` supplies
  February 1 as primary and February 4 as secondary.

Full `YYYY-M-D`, `YYYY/M/D`, and `YYYY.M.D` dates are calendar-validated and stored
as ISO dates. Bracket contents must contain only the date, without inner whitespace.
Month/day overrides (`[2/1]`, `[02-01]`, `[2.1]` or `date:2/1`) use the
containing transaction's year. No year directive is needed for a full-date header;
a yearless header first resolves using the [default year](default-years.md).
The transaction year wins even when the active year directive differs. January
following December does not advance a posting to the next year: use a full date
for a cross-year override. Leap days are validated against the transaction year.

A month/day secondary date following `=` in a header or paired bracket uses
the year of the primary date in that same pair. A standalone `[=2/29]` or
`date2:2/29` uses the transaction's primary year, even when a separate marker
specifies another year. The year of the first paired date does not carry into
later pairs.

An inferred posting amount can still have an explicit date. Original comments,
transaction dates, source names and line numbers remain available unchanged.

## Continuation comments

An indented semicolon comment directly after a posting can supply its date:

```journal
2024-03-01 Transfer
  assets:savings  100 USD
    ; ordinary note
    ; [2/29]
  assets:checking
    ; date:3/2
```

Both full and month/day forms use the same rules as inline dates, including the
transaction year and restricted lowercase tag placement. Other indented semicolon
notes may precede or follow the marker. The date attaches to the immediately
preceding posting, including a final posting with an inferred amount. The first marker
of each kind wins across inline and continuation comments together.

The continuation chain ends at a blank line, another posting, an unindented or hash
comment, a directive, a block comment or a source boundary. Semicolon comments
before the first posting and standalone comments after a blank line are ordinary
comments. A marker separated from its posting by an unrelated unindented or hash
comment within a transaction yields a diagnostic.
A child include or another selected root can never change a previous file's posting.

The posting's `source` still names its original amount line. Optional
`dateSource` and `date2Source` name the respective continuation markers' files
and lines. Inline dates need no extra location. Details show that provenance and include the marker in the source excerpt,
even when it follows the final posting. Malformed date diagnostics point at the
comment; failed balance assertions still point at the assertion posting.

## Explorer and accounting scope

Monthly expense charts and [inclusive date ranges](explorer-filters.md) use each
posting's primary date, falling
back to the transaction date. The account, commodity, and month must match the same
posting. Only matching postings contribute to filtered amounts. A transaction with
matching postings in different months can appear in each month, once per result set;
it does not duplicate its spending when all months are selected.

The register remains grouped and ordered by transaction date. Its date column is
labelled accordingly; explicit posting dates appear beside the amounts. Date filters
can show only part of a transaction, while details show every original posting and
both date contexts. Full-journal direct and inclusive account balances are independent of date filters.

Balance assertions also follow effective posting dates. The checker sorts
individual postings by effective date, retaining expanded source/posting order for
equal-date ties. Overrides can therefore reorder postings within one transaction.
Transaction balancing still uses the entire transaction regardless of posting dates.
An invalid or unsupported date anywhere disables all reports, as do failed assertions.

Parsing, date matching, assertion validation, and chart totals remain in the worker.
Only visible rows and on-demand details cross to the UI. Ordinary postings omit the
optional date field; core's `effectivePostingDate` helper provides the shared fallback.

## Dated assignment counterparts

```journal
2025-01-31 Meal
  assets:cash  = -5 USD
  expenses:food  ; [2025-02-02]
```

With no opening balance, the assignment reduces cash by 5 USD on January 31.
The inferred expense belongs to February 2. An explicit 5 USD counterpart
has the same effect. If one omitted posting expands into several commodities,
each inherits the date.

The assignment target itself cannot carry a primary posting date, even if
it repeats the header date. A counterpart with a different date must stay
outside every assigned account in the loaded journal, including descendants
of inclusive targets. This conservative check applies across commodities and
files. Ordinary assertions still follow effective posting dates.

In the [dependent example](../packages/core/fixtures/compatibility/dated-dependent-assignment.journal)
both reference readers use the February 2 expense when computing a February 1
assignment. They infer a 5 USD increase to reach 10 USD. The effective balance
on February 1 would only be 5 USD. jledger reports the shifted counterpart
and disables reports. Write explicit amounts to specify the intended activity.

## Boundaries

A digit-only note such as `[28]` is ordinary text, matching hledger. It does
not move a posting to the 28th. Incomplete brackets, invalid calendar dates,
malformed secondary operators and ambiguous tags disable reports. Uppercase
or spaced tag names such as `DATE:` and `date :` are outside the supported
subset. No current-year or automatic rollover rule is applied.

## Reference evidence

The pinned corpus checks acceptance, exact posting quantities with effective dates,
and full direct balances against hledger 1.52 and Ledger 3.3.2.

- Both tools agree on standalone full primary brackets in the sampled journals.
- Inside a tag value, brackets can change the reporting month. In the
  [tagged dates fixture](../packages/core/fixtures/compatibility/posting-tag-brackets.journal),
  `project:tea [2025-02-02=2025-02-05]` sets both posting dates in hledger
  and jledger. The cash counterpart stays in January. jledger keeps the
  entire tag value for searching. Ledger 3.3.2 keeps the January transaction
  dates on every posting. Put the bracket first when sharing journals.
- hledger uses the transaction year for month/day posting dates. Ledger 3.3.2 uses
  its active default year for partial brackets, which can produce a different year
  or leap-day acceptance. The corpus explicitly captures this difference while
  retaining exact posting-quantity and direct-balance comparisons. Prefer full
  bracket dates when sharing journals with Ledger.
- hledger applies `date:` tags; Ledger 3.3.2 accepts them as comments but leaves
  posting dates at their transaction dates. The tag fixture records this difference
  explicitly and compares both expected date projections; it does not claim parity.
- hledger validates assertions in effective posting-date order. Ledger's parsing
  order causes the sampled date-shifted assertion cases to fail. Acceptance
  differences are declared and verified, not skipped silently.
- The first date of each kind follows hledger. Ledger can select another
  date for repeated markers or apply a header comment to postings.
  The compatibility suite records these primary-date differences separately.

hledger's JSON print output is returned in transaction-date order, so the capture
runner first restores expanded source order using transaction indices and then
normalizes postings by effective date with a stable sort. Core tests separately
check original parse order and equal-date tie behavior. Ledger's CSV already exposes
its effective primary posting dates. Reports remain direct full-journal balances;
no reference query-language or general filtered-report parity is implied.
