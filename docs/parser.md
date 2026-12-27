# Journal parser decision

Keep the streaming TypeScript scanner. Use small parsers for fields with
explicit source ranges and a separate evaluator for context-sensitive rules.
The first extraction should return account, status, amount, cost and assertion
spans from a posting. A quoted commodity can contain two spaces, so splitting
the whole posting on whitespace loses information. Resolve decimal marks and
defaults only after establishing the file context. Keep each original quantity
alongside its exact normalized value and balance in a separate pass.

Track tested examples in the [compatibility chart](compatibility-chart.md).

## Language inventory

Use the [hledger journal manual](https://hledger.org/1.52/hledger.html#journal)
and [Ledger manual](https://ledger-cli.org/docs.html) for candidate syntax.
Use pinned executions for behavior. The table groups tested syntax and explicit boundaries.
The [contract](compatibility.md) and [captures](conformance.md) define the
tested subset. New forms need probes even where a line appears to parse.

| Family              | Current evidence                                                                       | Boundary or separate reporting work                                         |
| ------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Source and comments | BOM, LF/CRLF, line, inline and block comments, star headings                           | [Excluded delimiters and blocks](compatibility.md#comment-boundaries)       |
| Headers             | Primary and secondary dates, explicit and fallback years, status, code, payee and note | Alternate calendars and extended years                                      |
| Postings            | Account paths, status, date overrides, virtual groups, real-only filtering             | Empty transactions excluded                                                 |
| Amounts             | Signed exact decimals, grouping, inferred and explicit punctuation, quoted names, D    | Sign and escape boundaries, precision and rounding rules                    |
| Balancing           | One omitted posting, including mixed amounts                                           | Conversions, [exact balancing](compatibility.md#exact-costs-and-rounding)   |
| Costs               | Unit and total costs, signed refunds, exact two-commodity exchanges                    | Multiple residuals, dated rates and repeating split costs                   |
| Running balances    | Standalone zero checks, direct and inclusive assignments and checks                    | Child-only extra commodities and overlapping dated assignments              |
| Accounts            | Declarations, notes, strict checks, types, scopes, literal and anchored aliases        | General regex aliases and account rules                                     |
| Files               | Repeated includes, journal prefix, component wildcards and independent roots           | Recursive patterns, quoted paths and explicit roots                         |
| Metadata            | Payees, tag declarations, attached values, inherited tags and exact tag filters        | [Declaration checks](compatibility.md#optional-metadata-checks), links      |
| Rules               | Tag-only selectors, dated monthly templates, source recovery and report comparisons    | Exclude automatic execution and scheduled projections                       |
| Markets             | Dated P directives, direct prices and closing net asset valuation                      | Price databases, conversion paths and return calculations                   |
| Inventory           | No lot accounting                                                                      | Ledger lot costs, dates, labels, basis, gains and booking                   |
| Ledger extensions   | Outside current subset                                                                 | Expressions, definitions, checks, buckets, scoped tags, and time directives |
| External effects    | Read-only selected inputs                                                              | Exclude script execution, shell expansion and automatic network access      |
| Other readers       | Journal input only                                                                     | CSV rules, timeclock and timedot belong to separate adapters                |

### Reading the inventory

The [chart](compatibility-chart.md) compares the recorded-journal corpus.
The [exchange tests](../packages/core/src/assignments.test.ts) also cover
assignment deltas, virtual groups and mixed omissions. Independent selected
roots follow the [bundle policy](includes.md), with no second import of a
referenced child. Market conversion paths and performance calculations are
report features separate from parsing price directives.

## Recorded-journal scope

The first explorer milestone reads explicit journal activity. The following
features remain excluded from reported results. Each exclusion produces
a source diagnostic and disables reporting. These are product boundaries,
not claims that the input is invalid in every dialect.

- Automatic financial postings and unsupported schedules need an execution
  mode or forecast period. [Metadata rules and dated monthly templates](compatibility.md#automatic-and-periodic-rules)
  remain separate from recorded transactions.
- Empty transactions, standalone conversion and quote directives (`C` and
  `N`), external price databases, link directives and dated costs are
  [tested exclusions](../packages/core/src/exclusions.test.ts). Use explicit
  postings and journal `P` prices. No external data is loaded.
- Inventory lots need cost basis, disposal and gain semantics. A brace cost,
  dated lot or label cannot be reduced to an ordinary exchange.
- Expressions, definitions, checks, buckets, tag scopes and
  indented account rules need an evaluator with explicit scope.
- Timeclock, timedot and CSV rules require separate readers. Script blocks,
  shell expansion and remote sources never run during import.
- Dates outside the four-digit Gregorian subset and recursive wildcard
  expansion remain unsupported.

[Exclusion tests](../packages/core/src/exclusions.test.ts) put each example
between valid transactions and verify source preservation and report refusal.
[Rule tests](../packages/core/src/rules.test.ts) check included files, error
locations and recovery. The [compatibility chart](compatibility-chart.md)
separately measures the pinned reference examples.
