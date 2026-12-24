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

Pause unrelated explorer features. Keep the existing read-only app usable while
we close language gaps in browser-safe core. Target hledger 1.52 first and
record Ledger 3.3.2 differences explicitly. The [language inventory and parser
decision](parser.md) sets the order. The [compatibility contract](compatibility.md)
defines what can ship today.

1. Separate syntax from evaluation as we touch each construct. Keep streaming
   source spans. Extract posting fields and amount tokens before adding cost
   syntax. Resolve defaults, aliases and includes in source order. Preserve raw
   inputs for diagnostics. Evaluate exact amounts and assertions separately.
2. Deliver costs and conversions as one batch. Start with unit and total costs,
   signed quantities, explicit and inferred counterpart postings, rounding and
   mixed commodities. Test both original units and balancing values. Never
   silently turn a cost into a market valuation.
3. Cover running balances and timing together. Handle assignments, effective
   dates, and virtual posting groups with ordering and cross-file tests.
4. Broaden file and directive coverage, then tackle generated transactions,
   prices and lots. Keep file selection explicit and isolate executable or
   environment-dependent Ledger features. Record intentional exclusions.

For each batch, first capture valid, invalid and interacting examples with
[both pinned tools](conformance.md). Compare acceptance separately from exact
postings and balances. Require file/line errors and disabled reports for remaining
unsupported financial forms. Update the contract and inventory in the same PR.
Preserve source round trips, worker cancellation and the 200,000-transaction
browser regression.

**Exit:** every inventory family has a tested implementation or a documented
exclusion with safety tests. Everyday multi-file journals combining costs,
assignments, assertions and posting dates must pass differential checks with
no unexplained differences. Review outstanding exclusions before resuming UI work.

## Milestone 2 — a great everyday finance workspace

Design the navigation around overview, register, accounts and reports. Make
periods, filters and queries linkable. Start with useful income and spending
defaults, then drill from each chart to matching postings and original source.
Keep search and reporting in the worker with bounded result windows.

- [Previous calendar month comparisons](explorer-filters.md#previous-calendar-month-comparison)
  now show exact income/spending/count changes under shared filters and link back
  to prior-period transactions. [Closed custom ranges](explorer-filters.md#previous-equal-length-range-comparison)
  now compare the immediately preceding equal-length date range with atomic
  drill-down, history and preset restoration. Longer trends, configurable comparison
  periods and merchant/category drill-down remain.
- [Monthly income less spending](explorer-filters.md#monthly-income-less-spending)
  now shows exact scoped differences with bounded pages and month/source drill-down.
  This is account-type-based income minus expenses, not cash movement or net worth.
  Cash-flow statements, recurring-payment exploration, and reconciliation views remain.
- Budgets using explicit supported semantics, with actual-vs-plan comparisons.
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
- Explicit valuation dates, commodity selection, and missing/stale-price warnings.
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
