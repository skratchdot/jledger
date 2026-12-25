# Product direction and roadmap

## North star

A helpful, private, offline-capable explorer for personal plain text journals.
The first priority is everyday income and spending: fast answers, interactive
visualizations, powerful filtering, and a clear path from every chart to its
underlying transactions. Investments and net worth are the next major track.

Two equal entry points should share one product:

- `jledger server` opens selected journals on your own machine.
- A static website (including GitHub Pages) imports journals on your device.

No sign-in, backend account, or upload should be necessary. Plain text files remain
the source of truth. Useful error explanations are a feature, not an afterthought.

## Milestone 0 — working foundation (bootstrapped)

- pnpm workspace, TypeScript, Vite, Vitest, React/TanStack Start SPA,
  Tailwind CSS, and shadcn components built on Base UI.
- Off-thread parsing/search/reporting and TanStack Virtual register/accounts;
  a 200,000-transaction browser regression for responsiveness and complete browsing.
- Browser-safe core with exact decimals, a strict journal subset, provenance,
  balancing, and explicit unsupported-syntax diagnostics.
- Read-only CLI check/balance/server, with `-f > LEDGER_FILE > ~/.hledger.journal`.
- Static imports, drag-and-drop, account balances, searchable register,
  status/month/commodity/account filters, and transaction inspection.
- Clickable spending categories and monthly charts.
- Offline app shell without persisting personal data.
- Unit/integration/browser checks and automatic Pages deployment with manual recovery.

This milestone demonstrates the architecture. It does not establish broad journal
compatibility, investment valuation, npm distribution, or production-grade performance.

## Milestone 1 — journal correctness (active)

Use the [compatibility chart](compatibility-chart.md) to choose work and
the [syntax contract](compatibility.md) to explain what users can rely on.
Target hledger 1.52 first and document Ledger 3.3.2 differences. Preserve
the [streaming parser](parser.md). Extract fields as needed for each feature.

1. **Implemented — [explicit costs and balance assignments](compatibility.md#costs-and-assignments).**
   Keep the foreign-purchase and refund browser regression, which verifies
   assignment, source units and closing cash across an include.
2. **Implemented — total and inclusive targets.** Keep strict checks for
   extra currencies held only by descendants.
3. **Implemented — posting dates and account declarations.** Supported examples have posting and balance comparisons.
   Account-local rules and overlapping dated assignments have tested exclusions. Keep
   invalid calendar dates and invalid type values visible as errors even when
   Ledger accepts the file.
4. **Implemented — commodities, formats and aliases.** Preserve literal
   commodity identities and compare inferred quantities to the reference tools.
5. **Implemented — repeated includes and caller years.** Interpret each directive
   in its current context, check expansion limits before parsing and keep source
   locations stable across visits. The explorer displays the local fallback year.
6. **Implemented — mixed balance assignments.** Compare each unit and counterpart
   against hledger, including nested targets and exact residuals.
7. **Implemented — [virtual postings](compatibility.md#virtual-postings).**
   Keep groups independent and identify their contributions to reports.
   Keep assignments in source order across groups. The explorer can filter
   spending, income and the register to real postings.
8. **Implemented — [payee and note fields and declarations](compatibility.md#payees-and-tags).**
   Keep full descriptions searchable.
9. **Implemented — [attached tags](compatibility.md#attached-tags).**
   Resolve inherited pairs in the worker. Preserve duplicate local tags and
   exact source locations. Filter by tag name and optional value from More filters.

10. **Implemented — assignments with priced counterparts.** Keep the original
    foreign units for account balances and infer the cash residual at cost.

### Parser baseline and reporting handoff

- [Implicit exchanges](compatibility.md#implicit-exchanges) cover both posting
  orders, zero-net transfers, assignments and split costs. Repeating unit rates
  and ambiguous multi-commodity resets require explicit prices.
- [Includes](includes.md) use the selected file graph. Native reader prefixes
  and component wildcards are supported. Recursive patterns and quoted targets
  are rejected. Unreferenced files are independent roots.
- [Account scopes](account-types.md#account-scopes), notes and optional strict
  account, payee and tag checks are covered by the compatibility corpus.
- Rules and projections remain outside recorded activity. [Statement tests](../packages/core/src/statements.test.ts)
  verify direct valuations and missing or stale prices. Keep holdings in original
  units when a complete valuation is unavailable.

The [inventory](parser.md#language-inventory) records the current scope.
Use new reference cases to expand it alongside reporting and explorer work.

Keep the [blocked examples](compatibility-chart.md#blocked-examples) visible
when adding new families. Four-digit dates remain a boundary until sorting,
range comparisons and month filters support wider years together. Review
dialect differences separately from missing syntax.

For each batch, first capture valid, invalid and interacting examples with
[both pinned tools](conformance.md). Compare acceptance separately from exact
postings and balances. Require file/line errors and disabled reports for remaining
unsupported financial forms. Update the contract and inventory in the same PR.
Preserve source round trips, worker cancellation and the 200,000-transaction
browser regression.

**Household regression:** the [opening balance and salary](../packages/core/fixtures/compatibility/household-assignment.journal)
and [travel purchases](../packages/core/fixtures/compatibility/trip.journal)
exercise two files, income, foreign spending, a refund and a closing assertion.
Use the same inputs for live comparisons and browser drill-down. Expect 2 EUR
of spending and 2,097.65 USD in cash.

Keep the explorer usable for verifying imports, diagnostics and original
entries as the reporting views expand. Preserve the same parser and exact
balances across the CLI, worker and explorer.

## Query and reporting baseline

The [core report index](reporting.md) now handles structured search, account
subtrees, date and amount ranges, income, spending and period comparisons
independently of the UI. [Financial statements](reporting.md#balance-sheet-cash-movement-and-net-assets)
cover cash movement, balance sheets, commodity positions and optional direct
valuation in core. Finances pages direct balances in the worker and links each
account to its register through the closing date.
Check that every aggregate reconciles to the matching postings. Keep indexing
and reporting in the worker and return bounded pages.

## Milestone 2 — a great everyday finance workspace

### Design and navigation

Use a spacious dashboard with a traditional expandable sidebar. Each sidebar destination now has a bookmarkable route. See the
[account, investment, report and settings guide](reporting.md#account-and-investment-pages). Keep the journal worker alive between routes.
Use a shared layout and theme variables for spacing, typography, colors and
chart series so a redesign can leave report calculations intact.

Keep exact amounts in the worker. Present them with the shared `Money`
component and sign colors, including a neutral zero. Use account types for
financial summaries and preserve actual account names in navigation. Plan a
Settings page for assigning roles to unrecognized roots without editing files.
Avoid guessing a role from amounts or hiding unclassified accounts.

For deep links, keep route and filter state in the URL fragment. Offer a way
to exclude names and searches or all filters. Explain browser history and
bookmark exposure before including private filters. Keep journal contents
and filesystem paths out of URLs. Restore the destination after file selection
when a link is opened without a loaded journal.

### Dashboard and reports

Start on Overview with income, spending, savings and prior-month changes.
Show top categories, large recent purchases and net worth when valuation
is available. Pick a useful period from the loaded journal and explain the
choice. A first visit should require no query syntax.

| Area        | Views                                                      |
| ----------- | ---------------------------------------------------------- |
| Activity    | Transactions, calendar, payees and tags                    |
| Finances    | Income, spending, cash flow and savings                    |
| Accounts    | Account tree, assets, liabilities and net worth            |
| Investments | Portfolio, holdings, performance and prices                |
| Reports     | Income statement, balance sheet, budget and custom reports |
| Journal     | Files, original source and diagnostics                     |
| Settings    | Display, defaults and privacy                              |

Use a shared filter model for visual controls and text queries. Support relative
dates, grouping periods, account trees, payees, description, amounts, commodities,
tags, status, source files, exclusions and saved searches. Preserve the scope
through category, month, transaction and source drill-down. Browser Back should
restore the previous view without leaking journal details into URLs.

### Existing features and remaining work

- The [Journal viewer](explorer-filters.md#journal-source-browser) pages through
  original files, links diagnostics and transaction details to source lines,
  and filters the register by source file.

- [Starting commodity](explorer-filters.md#starting-commodity) uses income and
  expense transaction counts to open Overview and Finances on everyday activity.
  [Finances](reporting.md#finances-in-the-explorer) starts on the latest posting
  month for that commodity and can jump to the latest month across all units.
- [Journal periods](explorer-filters.md#journal-periods) offer fixed date
  ranges based on the latest posting per commodity. The initial scope
  remains all dates so imports expose the complete register.

- [Activity](explorer-filters.md#activity) now shows daily activity, top payees and
  largest purchases within the register scope. The [tag directory](explorer-filters.md#tag-directory) links each tag and value to matching transactions.

- [Previous calendar month comparisons](explorer-filters.md#previous-calendar-month-comparison)
  now show exact income/spending/count changes under shared filters and link back
  to prior-period transactions. [Closed custom ranges](explorer-filters.md#previous-equal-length-range-comparison)
  now compare the immediately preceding equal-length date range with atomic
  drill-down, history and preset restoration. Longer trends, configurable comparison
  periods and merchant/category drill-down remain.
- [Monthly income less spending](explorer-filters.md#monthly-income-less-spending)
  now shows exact scoped differences with bounded pages and month/source drill-down.
  This is account-type-based income minus expenses, not cash movement or net worth.
  Cash movement is available in core. Explorer views for cash flow, recurring payments and reconciliation remain.
- [Monthly budgets](reporting.md#monthly-expense-budgets) compare planned
  expense accounts with real spending and link to the selected month's register.
  Unbudgeted spending and partial-month plans remain outside this comparison.
- Dashboard filters shared across charts and register; share/export _configuration_
  without accidentally embedding personal data in URLs or published artifacts.
- Read-only file watching and reload behavior for the CLI; clear stale-data indicators.
- Browser directory/project management and optional explicit local persistence.
- [Bounded filter undo/redo](explorer-filters.md#undo-and-redo-filter-changes) now
  restores complete scopes with grouped text edits and session-local history.
  Broader accessible/mobile interactions, table exports and inspectable explanations
  for derived metrics remain.

A charting library should be chosen after a few concrete visualization requirements
are known. Start with interactive native HTML/SVG and evaluate accessibility,
large datasets, bundle size, and maintenance before adding a large dependency.

## Milestone 3 — investments and net worth

- Cost/price annotations, market-price directives, lots, and multi-commodity balancing.
- [Finances](reporting.md#finances-in-the-explorer) shows quote sources, missing
  prices and older prices, with an optional statement-month cutoff. Arbitrary
  valuation dates beyond month-end selection remain.
- Account-type-aware balance sheets and net-worth history.
- Holdings, allocation, capital gains, and returns, with documented methodology.
- External price fetching only as an opt-in adapter with visible destinations and
  privacy implications. Offline valuations use prices already in the journal.

Paisa is useful inspiration for clarity, allocation, budgets, and financial planning.
jledger should develop its own implementation and visual language. Respect third-party
licenses; referencing a product does not authorize copying its code or assets.

## Milestone 4 — authoring and distribution

Lossless formatting, editor assistance, and safe transactional writes come after
read-only correctness. Authoring needs round-trip tests, backups/conflict detection,
and an explicit write-permission model. Also deliver a self-contained CLI artifact
with bundled static assets, npm/install smoke tests, release automation, and a
versioning policy for core/parser APIs.

## Decisions to make when evidence is available

- Which real journal features block the first users? Redacted/synthetic equivalents
  are preferable to sharing personal journals. More links and ideas can be collected
  in issues; categorize them by milestone and the user problem they solve.
- Which license fits the desired ecosystem? Decide before releasing packages.
- How closely should CLI flags and report text match hledger versus providing a
  smaller documented interface? Format compatibility and CLI parity are separate.
- How should browser includes and directory persistence work across Firefox,
  Safari, and Chromium? Avoid requiring one vendor's filesystem API.
- Is default persistence desirable at all? Keep memory-only behavior until an explicit
  privacy/forget-data design exists.

There is no need for a long specification before writing useful code. Keep a narrow
working slice, add representative fixtures and user scenarios, and plan the next
milestone in detail while leaving later implementation choices open.

## References

- [Plain Text Accounting](https://plaintextaccounting.org/): files as the portable
  accounting source, existing tools, community, and ecosystem.
- [hledger 1.52 journal manual](https://hledger.org/1.52/hledger.html#journal): primary
  format target and behavioral reference.
- [Ledger documentation](https://ledger-cli.org/docs.html): interoperability reference.
- [Paisa](https://paisa.fyi/): private personal-finance exploration and planning inspiration.
- [TanStack Start SPA mode](https://tanstack.com/start/latest/docs/framework/react/guide/spa-mode):
  one static client artifact for both distribution modes.

During bootstrap the documentation hosts were blocked by the environment proxy;
research used their official repository sources instead:
[PTA index](https://github.com/plaintextaccounting/plaintextaccounting/blob/master/src/index.md),
[hledger 1.52 manual](https://github.com/simonmichael/hledger/blob/1.52/hledger/hledger.m4.md),
[Ledger manual](https://github.com/ledger/ledger/blob/master/doc/ledger3.texi),
[Paisa docs](https://github.com/ananthakumaran/paisa/blob/master/docs/index.md),
[TanStack SPA guide](https://github.com/TanStack/router/blob/main/docs/start/framework/react/guide/spa-mode.md).
