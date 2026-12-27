# Journal compatibility contract

[Compatibility chart and blocked examples](compatibility-chart.md) · [Language inventory](parser.md)

The target is [hledger 1.52 journal format](https://hledger.org/1.52/hledger.html#journal),
with explicitly documented [Ledger](https://ledger-cli.org/docs.html) interoperability.
Those formats overlap but are not identical. **This prototype is not fully compatible
with either tool**. A small [versioned corpus](conformance.md) is differentially
tested against hledger 1.52 and Ledger 3.3.2; only its sampled posting semantics
and explicitly captured direct/inclusive balance arithmetic have parity evidence.
[Zero report rows](conformance.md#closed-accounts-and-zero-report-rows) may be omitted
or lose commodity labels in reference output. Only exact zero rows are excluded
from arithmetic comparison; jledger retains them in its complete product reports.
Reference quantity-output precision and presentation are documented separately;
marked high-precision fixtures use exact CSV evidence beyond the JSON limit.

| Feature                                                  | Current behavior                                                                                                                                                           |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UTF-8, BOM, LF/CRLF                                      | Supported; CLI rejects invalid UTF-8                                                                                                                                       |
| Full dates                                               | `YYYY-M-D`, `YYYY/M/D`, `YYYY.M.D`; calendar-validated; [yearless headers](default-years.md) use a directive or caller default                                             |
| Transaction description, status, code                    | [Payee and note](#payees-and-tags) with the full description retained                                                                                                      |
| Indented postings, colon-separated account names         | Single spaces, slashes and [parenthesized labels](#virtual-postings)                                                                                                       |
| Account/amount separator                                 | Two or more spaces or a tab                                                                                                                                                |
| Posting status                                           | Explicit markers with transaction inheritance in explorer filters; see [posting status](posting-status.md)                                                                 |
| Decimal quantities                                       | [Compact or spaced amounts](amount-formats.md#compact-amounts-and-signs) with exact signed decimals                                                                        |
| Commodities                                              | Unquoted identifiers/symbols, no commodity, and a strict [quoted-name subset](quoted-commodities.md)                                                                       |
| One omitted amount                                       | One exact residual per nonzero commodity after costs                                                                                                                       |
| Explicit multi-commodity postings                        | Balance by commodity after explicit costs or a supported [implicit exchange](#implicit-exchanges)                                                                          |
| Payee and tag declarations                               | Names and file locations retained in source order. [Optional declaration checks](#optional-metadata-checks).                                                               |
| Line comments, inline semicolon comments, block comments | Accepted; original source retained; exact tag filters supported                                                                                                            |
| Simple `account NAME` declarations                       | Account type tags with inheritance and child overrides; see [supported subset](account-types.md); declarations optional by default                                         |
| Multiple independently selected files                    | Supported; no inference across file boundaries                                                                                                                             |
| Includes                                                 | Selected relative paths, optional `journal:` prefix, spaces and component wildcards `*` and `?`. See [include policy](includes.md)                                         |
| Primary posting date override comments                   | Full/month-day bracket dates and lowercase `date:` tags, inline or in attached continuation comments; see [posting dates](posting-dates.md)                                |
| Grouping separators and decimal commas                   | Variable-width groups and inferred or declared punctuation. See [amount formats](amount-formats.md)                                                                        |
| Quoted commodities                                       | Literal spaces, backslashes, = and @. Empty quotes specify no commodity. Embedded quotes and semicolons remain unsupported                                                 |
| Commodity and decimal-mark directives                    | Supported unquoted/quoted declarations, numeric examples and matching format blocks; file/include scope is documented in [amount formats](amount-formats.md)               |
| Default commodity (`D`)                                  | Explicit formatted defaults for bare quantities/assertions, with file-local scope; see [default commodities](default-commodities.md)                                       |
| Default-year directives                                  | `Y2024`, `Y 2024`, `year 2024`; file/include scope and [explicit subset](default-years.md)                                                                                 |
| Costs (`@`, `@@`)                                        | [Explicit unit and total costs](#costs-and-assignments) for balancing. Reports retain original units.                                                                      |
| Market prices and lots                                   | [Dated journal prices](#market-prices) with direct lookup. Lot annotations remain errors.                                                                                  |
| Direct balance assertions (`=`, `==`)                    | Explicit posting amounts; exact direct-account checks; `==` also requires all other commodities to be zero in effective posting-date order; see [semantics](assertions.md) |
| Total inclusive assertions (`==*`)                       | Strict explicit-amount checks across all descendant commodities; see [hledger acceptance difference](assertions.md#strict-total-inclusive-assertions)                      |
| Single-commodity inclusive assertions (`=*`)             | Explicit posting amounts; exact running account-plus-descendant checks at colon boundaries; other commodities are unchecked; see [semantics](assertions.md)                |
| Balance assignments                                      | [Direct and inclusive assignments](#costs-and-assignments) with priced or independently dated counterparts                                                                 |
| [Virtual postings](#virtual-postings)                    | Parentheses exempt an amount from balancing. Brackets create a separate balancing group.                                                                                   |
| Secondary dates                                          | [Transaction and posting metadata](posting-dates.md) visible in the inspector. Reports use primary dates.                                                                  |
| Automatic/periodic transactions                          | [Metadata rules and dated monthly plans](#automatic-and-periodic-rules) retained separately. Other rules pause reports.                                                    |
| Account aliases                                          | Segment prefixes and restricted slash-delimited patterns with optional anchors. See [account aliases](account-aliases.md)                                                  |
| [Notes](account-types.md#account-notes-and-rules)        | Indented note text and source lines preserved. Other account subdirectives disable reports.                                                                                |
| [Strict checks](account-types.md#strict-account-checks)  | Optional exact declarations for all posted accounts, including virtual postings                                                                                            |
| [Account scopes](account-types.md#account-scopes)        | Nested apply account prefixes for postings and declarations, before aliases                                                                                                |
| General regex aliases, other apply blocks, expressions   | Error                                                                                                                                                                      |

Include graph roots are inferred from selected files without incoming includes;
other selected sources are expanded at each directive location. This differs
from passing both parent and child as independent `-f` entry points to a reference
tool. Repeated includes contribute once per reference, within the
[expansion limits](includes.md#limits-and-evidence). Missing targets, invalid paths, cycles,
normalized source collisions, and graph limits disable all reports. Include support
does not enable unsupported directives or financial syntax in any child.

[Default-year directives](default-years.md) resolve month/day transaction headers
before reporting. Includes inherit and locally override the parent year; independent
roots start fresh. Full headers and decreasing months do not change the directive.
The browser and CLI supply the local calendar year at import. Core callers can
pass `defaultYear` or leave unanchored headers invalid. Month/day posting overrides use the
resolved transaction year, independently of the active year directive.

Primary posting dates drive monthly reports and plain assertion ordering, while
the register stays grouped by transaction date. A secondary date is retained
separately and never shifts the default reporting period. Ledger ignores hledger `date:` tags;
see [date interoperability](posting-dates.md).

A single real posting with an explicit zero and no cost can check a running
balance without a counterpart. For example, this entry verifies the existing
cash balance and leaves it unchanged.

```journal
2025-01-02 Reconcile
  assets:cash  0 USD = 20 USD
```

A mismatch disables reports. Empty transactions and solitary real postings
with omitted amounts, nonzero quantities or costs remain unsupported.

Plain assertions follow hledger effective posting-date ordering and commodity-specific semantics.
Ledger 3.3.2 differs on the sampled out-of-order and mixed-commodity cases; see the
[assertion interoperability notes](assertions.md). No broad assertion parity is implied.

Amount formats are applied in source order. Decimal marks are file-local and
inherited by includes; commodity format changes flow through the expanded include
stream. Independent roots start fresh. Ledger can accept some directives but
produce different values; the corpus declares those differences explicitly. The
explorer displays canonical exact quantities rather than localized report styles.

Unknown syntax yields source-located diagnostics. Core report functions refuse any
journal containing diagnostics, and the web hides all reports for that import.
Partial valid transactions may exist in the parse result for inspection, but they
are not a usable financial report. Empty input is valid and has zero transactions.

Reports expose direct balances, [inclusive account rollups](account-hierarchy.md)
by commodity, and a transaction register. Hierarchy values are full-journal totals;
parent and child rows overlap. Folding branches changes only which rows are shown;
parent amounts continue to include hidden descendants. CLI balance remains direct. The [core statements API](reporting.md#balance-sheet-cash-movement-and-net-assets)
supports cash movement, balance sheets and direct journal-price valuation.
The explorer displays original units. Lot accounting and investment returns remain outside this subset. No hledger query-language
compatibility is implied by the explorer's substring search.

Income/spending reports use [journal-defined account types](account-types.md),
including parent inheritance and child overrides. Otherwise common English account
names supply defaults. Unrecognized names remain in balances/registers without
being counted as income/spending. The first lowercase `type:` in a declaration determines its explicit type.
Repeated declarations within one expanded root follow hledger type precedence.
Invalid type values and conflicting types across independent roots disable reports. The corpus compares sampled hledger type
queries separately from postings and balances; Ledger tag acceptance does not imply
classification parity. General financial statements remain unsupported.

Implementation choices, such as stricter date validation or omitted-amount handling,
are tested as jledger behavior today. The corpus documents which cases have been compared with pinned reference tools.
Uncovered behavior remains jledger-specific; never infer parity from superficial syntax.

The explorer [Status filter](posting-status.md) uses explicit posting markers with
transaction-status inheritance. The same posting must match status, account,
commodity and date scope. Register icons retain transaction status; details explain
effective posting status. Marked hledger status queries have separate corpus
evidence, without a general query-language or Ledger status-query parity claim.

Strict total inclusive `==*` assertions validate every inclusive commodity. Pinned
hledger 1.52 can accept a sampled nonzero extra commodity held only in a child;
jledger diagnoses that extra and disables all reports. This intentional stricter
acceptance policy is documented with reference evidence in [assertions](assertions.md#strict-total-inclusive-assertions).

## Costs and assignments

```journal
2024-01-01 Opening
  assets:cash  = 100 USD
  equity:opening
2024-01-02 Lunch
  expenses:food  3 EUR @ 1.25 USD
  assets:cash
2024-01-03 Refund
  expenses:food  -1 EUR @@ 1.40 USD
  assets:cash
```

Cash ends at 97.65 USD and food spending at 2 EUR. The unit cost multiplies
3 by 1.25 for the cash leg. The total cost uses the sign of the units, so the
refund returns 1.40 USD. Cost annotations affect balancing and inference only.
Reports and assertions use original units. No price lookup or market valuation
occurs. The omitted counterpart offsets each remaining commodity separately.

Omit a posting amount to set the balance with an assignment. The operator
determines which prior balances contribute to the calculation.

| Operator | Scope                   | Other commodities           |
| -------- | ----------------------- | --------------------------- |
| `=`      | Direct                  | Unchanged                   |
| `=*`     | Account and descendants | Offset descendant balances  |
| `==`     | Direct                  | Clear each balance in scope |
| `==*`    | Account and descendants | Clear each balance in scope |

If checking holds 20 USD and its parent holds 12 USD, assigning the parent
`=* 30 USD` posts −2 USD to the parent. A direct `= 30 USD` posts +18 USD.
If checking also holds 3 EUR and the parent holds 5 EUR, the same `=*` assignment
posts −3 EUR alongside the USD adjustment. Using `==*` posts −8 EUR instead.
Each amount appears separately in the inspector with the same source line.
The assertion runs once after the last part. Each inferred posting can have
up to 4,096 amounts. Assignment transactions can add at most 100,000 extra
postings per journal. Exceeding either limit disables reports.

The posting is the exact difference from its previous balance.
A zero change produces a unitless zero. Processing follows effective date and
then expanded source order, while inspection preserves the original file order.
The assigned posting uses its header date. A separate counterpart may use
a [posting date](posting-dates.md#dated-assignment-counterparts) or explicit cost. For example, with cash
at 100 USD, assigning cash to 96 USD and buying 3 EUR at 1.25 USD leaves
0.25 USD for an omitted fee. The purchase still adds 3 EUR to its account.
Writing a cost on the assignment target itself is unsupported.
An earlier omitted counterpart within the assigned scope is ambiguous.
Ambiguous or unbalanced assignments disable reports.

## Implicit exchanges

```journal
2026-01-02 Lunch
  expenses:food  3 EUR
  assets:cash   -4 USD
```

If exactly two commodities have nonzero net amounts of opposite signs,
the first of those two in source order carries the inferred cost. This
requires no omitted amounts or written prices in the balancing group.
[Transfers that cancel](../packages/core/fixtures/compatibility/implicit-neutral-cost.journal)
in other commodities retain their original postings and assertions. Here the total cost is exactly 4 USD. The explorer labels
the inference and preserves the original journal. Balances and assertions
still use 3 EUR and −4 USD.

When the first commodity occurs more than once, all of its postings use
the same unit price. The quotient must be exact within ten decimal places.
For repeating or finer rates, supply explicit costs that balance exactly.
A balance assignment can supply either side of the exchange. The parser
uses the change in balance, never the closing balance as the trade amount.
For example, moving cash from 100 USD to 98 USD for four shares implies
a 2 USD total cost. If the shares are split across two postings before
and after the cash assignment, each share costs 0.50 USD.
[Examples](../packages/core/fixtures/compatibility/exchange-split-assignment.journal)
preserve the original units in balances and later assignments.

Use explicit prices for groups with more than two nonzero commodity balances
or a single assignment that expands into multiple commodities. If a counterpart is omitted, the parser infers its
amounts in each commodity before considering any implicit exchange.

### Exact costs and rounding

An explicit rate may use more than ten places. For instance, 2,048 units at
0.00048828125 USD cost exactly 1 USD. Write that rate explicitly when
splitting the units across postings. An inferred rate rounded to ten places
would leave a residual.

Both pinned readers accept three units at 0.3333 USD against a payment of
1.00 USD. jledger accepts the 0.0001 USD residual for a two-posting group
with one explicit unit cost and one opposite settlement in the price
commodity. The residual must be at most half a unit of the last written
decimal place of the settlement, inclusive. For example, 1.00 allows
0.005, while 1.0000 allows only 0.00005. The comparison uses integers.

The written price, units and cash amount remain exact. The transaction has
`roundedCost: true` and the journal counts these transactions in
`roundedCostCount`. The CLI and explorer disclose the count. Total costs,
split settlements, inferred amounts and assertions retain their exact checks.

## Virtual postings

A label inside an account name is literal. For example,
`expenses:reading:books/magazines:news stand (terminal)  3.25` posts a real,
unitless expense of 3.25. The two spaces separate the account from its amount.
Parentheses must balance within one path component. Account declarations and
`apply account` prefixes follow the same rule. Only parentheses enclosing
the whole posting account, as in `(memo:points)`, make it unbalanced virtual.

```journal
2026-03-04 Groceries
  expenses:food       15.25 USD
  assets:cash
  (memo:points)        3 POINTS
  [budget:food]       10 EUR
  [budget:remaining]
```

Cash falls by 15.25 USD. The points need no counterpart. The bracketed
postings balance independently, so the remaining budget falls by 10 EUR.
One amount may be omitted per balancing group when that group has an
explicit amount. A missing parenthesized amount is a unitless zero.

Reports and balance checks include all three kinds under the account name
inside the delimiters. Using the same expense account for both a purchase
and its budget therefore adds both amounts to spending. The explorer flags
journals with virtual postings and labels each kind in transaction details.
Select **Real postings only** to exclude both virtual kinds from filtered
income, spending, comparisons and register amounts. Account balances, Finances,
assignment and assertion checks still use the full journal. Text searches and
transaction details keep the original transaction context.

Assignments use the combined account balance in posting order. Only real and
bracketed amounts affect the corresponding group’s counterpart. An earlier
omitted counterpart in the assigned scope is ambiguous even across groups.
Nested wrappers and whitespace just inside wrappers produce diagnostics.

## Payees and tags

```journal
payee Corner Café
tag project
2026-03-04 Corner Café | team lunch | patio
  expenses:food  12.50 USD
  assets:cash
```

The payee is “Corner Café” and the note is “team lunch | patio”. Only the
first pipe in a transaction description separates the two fields. Either
side may be empty. With no pipe, hledger uses the entire description for
both fields. The inspector shows that text once. Register search keeps
the complete description in either case.

A payee declaration runs to the first semicolon. A tag name is one token,
so put whitespace before a trailing comment. Declarations are optional by default.
The parser retains duplicates and locations through includes, accepts
undeclared names by default and rejects unsupported indented rules. [More filters](explorer-filters.md#more-filters)
matches exact tag names and optional values on transactions, postings and
inherited account declarations.

### Optional metadata checks

Run `pnpm jledger -f example.journal check --strict-payees --strict-tags`.
Use either flag alone or combine them with `--strict-accounts`. Core accepts
the corresponding `strictPayees`, `strictTags` and `strictAccounts` booleans.
Ordinary imports remain permissive. A failed check disables reports.

- Payees match the exact text before the first pipe, including case. An empty
  payee fails the check. Add a name to the transaction and declare it.
- Tag checks cover transaction, posting and account tags, including unused
  accounts. Declare each custom name once, regardless of its values. Built-in
  `type`, `date`, `date2` and `assert` names are exempt. Exemption does not
  execute expressions.
- Declarations apply across all selected files, even after first use. Each
  missing name produces one diagnostic. Account tags are checked before
  transaction and posting tags.

The metadata check fixtures compare both options with hledger 1.52
`check payees` and `check tags`. Ledger 3.3.2 verifies ordinary postings
and balances for the same files.

### Attached tags

```journal
account expenses  ; budget:household
2026-03-04 Corner Café  ; project:office
  expenses:food  12.50 USD  ; receipt:, note: team lunch
    ; paid: card
  assets:cash
```

The project belongs to the transaction. The food posting has an empty
receipt flag, a note, a payment method and an inherited budget. A comma
starts another field. Colons inside values are preserved. Indented
semicolon comments can continue the header, a posting or an account
declaration. Dates and account types still use their own validation rules.

Posting tags retain their written order and duplicates. The resolver adds
account tags from the posting account up to its parents, keeping only the
first inherited occurrence of each name and value pair and skipping pairs
already on the posting. Transaction tags stay separate. The inspector shows
the first 50 entries with their source locations and indicates overflow.
The original journal remains unchanged.

## Market prices

```journal
P 2026-01-01 EUR 1.25 USD
P 2026-02-01 14:30:00 "Meal Units" 4.50 USD
```

A price records the value of one unit of the first commodity in the quoted
amount. The date follows the journal calendar and year rules. Optional local
times use `HH:MM` or `HH:MM:SS`. Time zones and nested costs remain errors.
Use quotes for commodity names containing spaces or digits. Prices share
the active amount format and default commodity settings.

Core keeps `journal.prices` in expanded source order with exact quantities,
timestamps and line locations. Call `createPriceLookup(journal)` to build
a direct lookup function. Calling it with `('EUR', 'USD', '2026-01-31')`
returns the January quote above. The latest date on or before the requested
day wins. On the same day the last declaration wins, regardless of time.
Missing pairs return `undefined`. The lookup never inverts rates, chains
quotes, uses a future price or fetches prices.

Explorer reports still show original units. Prices cannot balance transactions, affect
assertions or introduce new choices in the spending currency selector.

## Automatic and periodic rules

The [Paisa example](../packages/examples/paisa-demo.journal) illustrates
two forms retained as structured metadata in `Journal.rules`.

- A simple account selector such as `= Expenses:Rent` or a literal payee
  pattern such as `= expr payee=~/Internet/` can carry indented tag comments.
  The parser retains the selector, tags and source locations. It never runs
  expressions or applies tags to transactions.
- A dated template such as `~ Monthly from 2024-11-01 to 2025-01-01` retains
  the date range and balanced single-commodity postings. At most one amount
  may be omitted. Reports include only recorded activity and generate no
  scheduled transactions.

The CLI and explorer disclose these rules. Active aliases, account scopes,
automatic financial postings, undated schedules and unsupported forms still
produce a diagnostic at the rule header and disable reports.

For example, the [automatic fee](../packages/core/fixtures/compatibility/rule-automatic.journal)
leaves a 10 USD purchase at 10 USD in hledger’s default report but increases
the cash outflow to 11 USD in Ledger. To inspect actuals with jledger, use
a separate journal containing the intended explicit postings. Keep planned
rent and other [periodic amounts](../packages/core/fixtures/compatibility/rule-monthly.journal)
separate from recorded activity. jledger never edits the source.

### Comment boundaries

A star in column one starts a heading, including `*Title` and `** Title`.
It ends the preceding transaction. Indented `* food  3 USD` is a cleared
posting. Use `;` or `#` for ordinary line comments. Both pinned readers
ignore the [heading fixture](../packages/core/fixtures/compatibility/comment-headings.journal)
and its commented transaction when calculating balances.

Put `comment` and `end comment` on their own lines starting in column one.
Trailing spaces and tabs are allowed. Both reference readers accept an open
block through EOF. jledger requires the closing marker so an accidental
omission cannot silently hide every later transaction. Unmatched end markers,
`comment ; label` and Ledger-only `%` and `|` line comments also disable reports.
