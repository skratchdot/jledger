# Architecture

## One engine, two ways to open a journal

```mermaid
flowchart LR
  Files[User-selected files] --> Browser[Browser file adapter]
  Disk[Explicit local files] --> CLI[Loopback CLI adapter]
  CLI -->|read-only same-origin API| Explorer[Web explorer]
  Browser --> Explorer
  Explorer --> Core[Core parser and accounting reports]
  CLI --> Core
  Core --> Diagnostics[Source-located diagnostics]
  Core --> Reports[Exact commodity-aware reports]
```

The [core report index](reporting.md) owns transaction search, posting
predicates and exact income and expense aggregation. The worker supplies
the event-loop yield and cancellation callbacks and commits only results
for the active index.

The browser uses a dedicated module worker for parsing, indexing, full-text filtering,
and exact report aggregation. React receives metadata, aggregate results, on-demand
details, and only the visible transaction window. TanStack Virtual bounds the
register and account DOM. [Date ranges](explorer-filters.md) are inclusive and
match the same posting as account, commodity and effective status filters. The worker and visible rows share that matcher;
range errors are validated independently of journal diagnostics.
[Posting status](posting-status.md) resolves explicit markers before transaction
inheritance in core; the worker and bounded previews use the shared matcher. Raw
markers/header status remain intact, with effective status explained in details.
Full-month scopes aggregate the prior calendar month; closed custom date ranges
aggregate the immediately preceding equal-length range in that same worker scan,
keeping non-date filters fixed. Exact income/spending deltas, transaction counts
and explicit prior date bounds cross as bounded report metadata. Only current-period
IDs become register matches, and the existing query generation guard rejects stale comparisons.
A bounded UI reducer retains up to 50 filter-history steps, grouping nearby text
edits and recording complete scope changes atomically. Undo/redo reuse the same
worker query/cancellation path; successful journal commits clear both stacks while
failed/cancelled replacements retain them. History contains configurations only
and is never persisted.
Active filter chips and bounded named presets copy only the seven-field report
configuration on the UI thread. Presets are scoped to the worker's successful-load
revision, so replacing/reloading a journal resets them even with identical names.
Failed file reads preserve the prior session. Applying a snapshot uses the same
query/debounce/cancellation flow and clears selected details; financial computation
stays in the worker. Presets are never written to URLs or browser storage. Searches debounce
for 100 ms; worker scans yield between chunks so newer searches cancel stale work. Files and local-server JSON are read
in the worker, keeping large payload decoding off the UI thread.

[Import cancellation](imports.md) stages replacements in a separate worker, keeping
one committed worker and at most one pending worker. A completed load swaps ownership
and terminates the old worker. Cancellation/supersession terminates the candidate,
even during synchronous parsing; worker identity and request IDs reject late replies.
Filters and local-server mode reset only on commit. Reading progress is batched by
file count; parsing/indexing is an indeterminate phase. Keeping the old journal raises
peak memory during replacement, and this does not make parsing incremental.

[Literal aliases](account-aliases.md) resolve postings and declarations in the
worker parser before validation/classification. File-local immutable scopes cache
canonical names and shared original-name/directive provenance. Original names also
enter the worker text index; account filtering remains canonical.

[Account rollups](account-hierarchy.md) are computed from direct balances in core
and built in the worker, together with a subtree/fold index. Summaries expose counts;
the virtualized account list requests bounded row windows for inclusive or direct
mode. Expand/collapse changes visibility without changing balances or report scope.
Account-name search uses a normalized worker-side name cache and parent indices,
revealing matches with ancestor context without changing balances or register scope.
It debounces for 100 ms, invalidating pending view/window IDs immediately. Clearing
search restores the prior folds. Independent load/view/window IDs discard stale
account responses without cancelling financial queries. The committed load ID remains usable after failed replacement
attempts. Import state commits atomically after report/index construction;
hierarchy-limit errors retain the previous complete import and folds with a warning.
[Journal-defined account types](account-types.md) retain declaration/tag provenance
in core. An isolated cached resolver is created in the worker per import; filtered
income/spending uses its canonical classifications. Only on-demand transaction
details carry classification provenance to React. Invalid type values and conflicts across independent roots
disable every report; there is no persisted browser classification configuration.

Core consumes named UTF-8 source strings and returns transactions and diagnostics.
Source files remain authoritative; derived reports are disposable. Locations retain
file names and line numbers. Quantities are decimal strings with exact BigInt-backed
addition and multiplication, so JSON and browser/Node boundaries do not lose precision.
[Amount formats](amount-formats.md) normalize input punctuation using
string operations. Decimal marks follow file/include scope; commodity styles flow
through include expansion in source order. No format context is transferred to the
UI or applied as rounding to financial report quantities.
[Default commodities](default-commodities.md) and their fallback formats are copied
with file-local context into includes and restored on return. They do not mutate
the shared commodity-format map. Bare posting/assertion amounts carry an optional
shared `commoditySource` location; explicit and balancing-inferred amounts omit it.
Financial normalization and default resolution stay in the worker, with directive
locations exposed only through existing row/detail metadata.
[Quoted commodity names](quoted-commodities.md) decode to literal identities in
the worker parser. Amount splitting preserves their whitespace; formats, assertions
and report matching share those same keys. Read-only display adds necessary quotes.
[Balance assertions](assertions.md) are checked after successful parsing and
transaction balancing, in effective posting-date order across the expanded bundle.
Total `==` checks lazily maintain nonzero commodity sets for the checked direct
accounts. Validation includes every balance, while diagnostic text samples at most
five extras with an explicit remainder count. Posting metadata retains total scope
for source drill-down; ordinary/plain postings omit that optional flag.
Single-commodity inclusive `=*` checks index only asserted accounts/commodities and
cache each distinct posting account's matching checked ancestors. Running updates
use those exact colon-boundary matches, avoiding a complete account scan per check.
Strict total inclusive `==*` scopes retain every descendant commodity and maintain
separate lazy nonzero sets for repeated checks. They reject child-only extra
commodities even in the sampled hledger acceptance gap. The ancestor index updates
each checked scope once per posting; partial-only scopes stay commodity-targeted.
Inclusive/total flags cross to details together to explain the full check scope.
[Explicit default years](default-years.md) resolve month/day transaction headers
from file/include context or a caller-supplied year. The browser worker and
CLI supply the local calendar year once per load. Core never reads the clock. Includes inherit the year
and restore their parent on return; independent roots start unset. Canonical dates
are established before assertions/reports, while optional inferred-year provenance
reaches on-demand transaction details. Month/day posting overrides use the resolved
transaction year, independently of the active directive; secondary dates remain separate metadata.
Attached indented semicolon continuation comments can supply the same primary date.
The parser retains one pending posting reference per file and a separate optional
`dateSource` for the marker. Ordinary posting source locations remain unchanged,
and the on-demand worker excerpt includes final-posting date continuations.
The first valid primary and secondary markers each retain their own provenance.
[Primary posting dates](posting-dates.md) also drive monthly charts and filters;
transaction rows retain their original date and expose posting overrides.
The running-balance pass is skipped when no assertions are present. Assertion
failures disable the complete report set.
The present accounting parser is a strict subset, not a complete journal grammar.
It streams the [source-preserving syntax layer](syntax.md), whose line nodes retain
full source spans and distinguish comments, postings, headers, directives, and
unknown text. Callers can explicitly retain a read-only tree and reconstruct its
original decoded text exactly; the explorer does not retain that extra tree.
The [selected-source include graph](includes.md) preserves directive order while
requiring every target in the supplied bundle. A complete grammar and safe
transformation API are still needed before authoring is introduced.

The UI uses React, Tailwind CSS, and a shadcn-style Base UI Button component with
local ownership of its source and styling. `components.json` supplies shadcn aliases.
No third-party UI implementation is copied without retaining its license notice.

Start prerenders a generic document for the client-only (`ssr: false`) explorer
route, producing a static SPA with complete route hydration metadata. It has no server
functions and does not receive journal data during builds. The CLI serves only the
client artifact, not Start's SSR build. This keeps the static-host and local-server
interfaces identical. Start's server features remain available if a concrete future
need arises, but the explorer must continue to work without them.

There is currently one route. Additional static routes will need prerendering or a
GitHub Pages-compatible navigation strategy; do not assume Pages rewrites unknown
URLs to an SPA shell. Base paths are explicit in Vite, the router, and the worker.

Spending tables consume the same category/month aggregates as charts, without a
second accounting path. Category ranking uses exact decimal comparisons in the
worker, so approximate chart dimensions cannot decide which categories make the
top-30 cutoff. Native table pages mount at most 25 data rows each; the
worker continues to own scanning, exact totals and filter matching. Pagination does
not reduce the existing aggregate payload or establish a new memory limit. Display
and page state remain in component memory and are excluded from filter presets.

The monthly chart also consumes those aggregates through pages of at most 12 bars.
Memoized approximate geometry uses the full report scale across pages; exact sums
and month matching remain in the worker. Completed reports reset page state with
keyboard focus recovery, while pending reports retain their mounted page and expose
busy/disabled controls. Pagination bounds DOM without shrinking aggregate transfers.

Monthly income is accumulated alongside income-account totals during the same
cancellable worker scan, normalized to positive credits there, and mapped to the
same scoped journal-month sequence as spending. The UI's closed-by-default income
timeline consumes these exact aggregates through the shared 25-row table; it does
no financial arithmetic. Both income views use the committed report commodity,
existing month/account filter paths, and journal-revision resets.

The overview's income-account disclosure consumes a separate current-period worker
aggregate from the same posting-filter scan. Credit signs and exact ranking are
computed there using the existing type resolver; React performs no financial sums.
The report includes its committed commodity; metrics, chart values and all report
tables use it so pending input changes cannot relabel completed financial values.
The requested commodity stays in the controls and posting-filter inputs. Updating
metric/chart regions expose busy state, while existing request IDs reject stale replies. The disclosure mounts a 25-row table page only while open, sharing
the report table's pagination/focus behavior and the existing account/history filter
path. Successful journal revisions remount it; no new filter or persisted state is added.

## Read-only local adapter

`jledger server` resolves file-selection precedence once, binds only to IPv4
loopback, and exposes `GET /api/journals`. The endpoint accepts no path parameters.
A reload rereads only the selected paths. Unquoted relative `include`
directives, including spaces and component wildcards, resolve among that explicit file allowlist
in core; they never cause filesystem discovery. Source names are relative to the selected files’ common directory.
Canonical selected paths are revalidated on each read, and final symlink opens are
refused. The common directory is a naming boundary, not authority to read its other
files. The browser enters this mode only with `?local=1`;
ordinary static visits do not probe a journal endpoint.

Host validation, origin checks, Fetch Metadata checks, no CORS, no-store responses,
and a restrictive response CSP protect this local endpoint from ordinary cross-site
access and DNS rebinding. Static asset realpaths must remain inside the asset root.
These controls are covered by integration tests. This is a single-user local tool,
not an authenticated network service; other processes/users on the host may reach
loopback. Do not add a public bind address without a separate authentication design.

## Privacy and offline behavior

- Import uses the File API. Parsing, filtering, and chart aggregation run locally in the journal worker.
- No upload, telemetry, external scripts, remote fonts, or market-price requests.
- Original files are never written. Import replaces the current in-memory set.
- No localStorage, IndexedDB, or browser file-handle persistence is used yet.
- The production service worker precaches an explicit list of public build assets;
  it never runtime-caches arbitrary requests and ignores all `/api/` requests.
- Worker cache versions are derived from asset content. Cache cleanup is scoped
  to this application and base path. Reloading offline restores the app, not the
  journal. Reimport to continue exploring offline.
- Closing a journal clears application state. It cannot guarantee secure erasure
  from browser/OS memory, extensions, crash dumps, or developer tools.
- A published static host can change the JavaScript it serves. A trusted self-hosted
  build or loopback distribution gives users control of the executable application.

A future opt-in persistence feature needs an explicit privacy UX, a forget-data
control, storage-lifetime rules, and a threat model. Browser encryption without
independent key handling must not be advertised as protection from compromised
application JavaScript.

## Package boundaries

Keep the parser in core while its types and report semantics evolve together.
Extract `@jledger/parser` only when a stable grammar/AST API or independent consumers
justify versioning it separately. Avoid a UI package until there is genuine reuse.
Examples form a workspace package so the web demo and tests share actual fixtures.

The CLI's current web-asset location assumes this monorepo layout. Standalone npm
packaging needs a deliberate asset-bundling step and install smoke tests. Do not
claim that publishing the current CLI package alone supplies the web application.

## Testing strategy

Vitest covers exact arithmetic, supported syntax, rejection paths, known balances,
file selection, and HTTP privacy controls. Playwright exercises the built client,
including import, filters, drill-down, diagnostics, offline reload, and selected
server journals. The static subpath run exercises a GitHub Pages-style location.

The [versioned conformance corpus](conformance.md) compares a small synthetic
subset with pinned hledger 1.52 and Ledger 3.3.2 executables. It separates
reference acceptance, posting semantics, and direct report parity. Extend its
coverage alongside each parser change. Neither a shared
file extension nor a passing demo constitutes full compatibility.

Large-journal checks and current limits are documented in [performance](performance.md).

## Register layout

The virtual register keeps native table elements, explicit row/column roles and logical
row indices, with CSS grid columns and a virtual body sized by TanStack Virtual.
Visible rows are positioned at measured offsets instead of changing the height of
a table between top/bottom spacer rows. This prevents loaded row heights from
changing the scroll extent before the virtualizer has measured them. TanStack's
end anchoring keeps the end visible during measurement corrections; browser scroll
anchoring is disabled on this scroll container so it cannot also adjust the offset.
Filters still reset the register to the start. Only visible worker windows cross
to React, and financial computation stays in the worker.

Register First/Last controls scroll the existing virtualizer without changing query
scope or requesting a whole result set. They remain mounted outside the scrollport
to retain keyboard focus and are disabled during report updates or empty results.

## Source snippets

On-demand transaction details scan newline boundaries through the requested source
range and slice only that excerpt. They preserve the existing line-based scope,
including final posting-date continuations, and normalize LF/CRLF for display.
No full-file split-line array is created. The worker lazily creates an index for
an inspected source, retaining one UTF-16 string offset every 256 lines encountered.
A lookup starts at the nearest known checkpoint and extends the index only through
the requested range. Warm lookups scan at most 255 prefix lines plus the excerpt;
a first lookup beyond the indexed prefix still scans that prefix. Sources remain
in the worker, and successful journal commits clear the per-source indexes. Failed
loads preserve the committed journal and indexes. No index enters React or storage.
These are decoded-string offsets, not file byte offsets or an authoring API.

## Monthly income less spending

The worker derives each month's difference with exact decimal addition/negation
from the existing income and spending maps after the cancellable query scan. It
adds no posting scan or accumulation map. The report adds one array proportional
to scoped journal months. A closed-by-default disclosure uses the shared paginated
table, completed report commodity and month-filter path. React computes no money
values; successful journal revisions reset disclosure state.
