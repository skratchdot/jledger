# Journal parser decision

Keep the streaming TypeScript scanner. Use small parsers for fields with
explicit source ranges and a separate evaluator for context-sensitive rules.
The first extraction should return account, status, amount, cost and assertion
spans from a posting. A quoted commodity can contain two spaces, so splitting
the whole posting on whitespace loses information. Resolve decimal marks and
defaults only after establishing the file context. Keep each original quantity
alongside its exact normalized value and balance in a separate pass.

## What the experiment measures

[Peggy grammar](../scripts/journal.peggy) recognizes physical lines, block
comments, date and directive prefixes, indentation and trivia. It produces
the same line kinds and UTF-16 ranges as [the scanner](syntax.md). Both
classify an indented cost as a posting even when accounting rejects it.
This experiment tests replacing the source layer. It leaves posting fields,
amount parsing, include resolution, validation and accounting unchanged.

- Run `pnpm compare:parsers` for strict record equality on the corpus and six
  boundary inputs, followed by timing on repeated three-line transactions.
- Run `pnpm test:peggy` to substitute the generated scanner in the core suite.
  The existing syntax tree helper still uses its internal scanner binding.
  Accounting consumes the substituted export. Peggy is a development dependency.
- Run `pnpm test` for the production path. See [reference reproduction](conformance.md#reproduce)
  for live verification.

All 267 distinct sources across 238 cases and six additional inputs matched.
Both paths passed 926 core tests. On Linux x64, Node 26.15.1, Peggy 5.1.1,
the median of seven runs after two warmups was as follows. Order alternates,
GC runs before timing, and both sides materialize all records. Grammar
generation and file reads are excluded.

| Transactions | TypeScript ms | Peggy ms |
| -----------: | ------------: | -------: |
|        1,000 |          0.94 |    15.59 |
|       10,000 |          4.65 |    64.14 |
|      100,000 |         81.92 |   572.78 |

The prototype takes about seven times as long at the largest size and retains
the entire array. Production can consume the generator one line at a time.
These timings describe one grammar and workload. They cannot predict complete
import latency or rule out a generated grammar for a bounded field. Revisit
that option if a difficult construct benefits from clearer rules and passes
the same differential, diagnostic and large-file checks.

## Language inventory

Use the [hledger journal manual](https://hledger.org/1.52/hledger.html#journal)
and [Ledger manual](https://ledger-cli.org/docs.html) for candidate syntax.
Use pinned executions for behavior. This planning list groups related forms.
The [contract](compatibility.md) and [captures](conformance.md) define the
tested subset. Backlog entries need probes even where a line appears to parse.

| Family              | Current evidence                                                  | Remaining work or boundary                                                  |
| ------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Source and comments | BOM, LF/CRLF, line, inline and block comments                     | More delimiters, metadata attachment, malformed recovery                    |
| Headers             | Full dates, explicit years, status, code, description             | Secondary dates, payee/note fields, alternate calendars and date defaults   |
| Postings            | Indentation, account paths, status, primary date overrides        | Virtual and balanced virtual groups, secondary posting dates                |
| Amounts             | Signed exact decimals, grouping, explicit styles, quoted names, D | Inferred styles, escaping, ambiguous signs, precision and rounding rules    |
| Balancing           | One omitted amount, per-commodity zero sums                       | Mixed inference, conversion postings, tolerance rules                       |
| Costs               | Rejection samples                                                 | Unit and total costs, signed costs, implicit prices, cost assertions        |
| Running balances    | Direct and inclusive partial/total checks                         | Assignments, child-only extra commodity divergence, ordering interactions   |
| Accounts            | Declarations, types, literal aliases                              | Regex aliases, apply/end scopes, subdirectives, strict checks               |
| Files               | Literal selected includes, independent roots                      | Repetition, globs, quoted paths, explicit roots, nested state isolation     |
| Metadata            | Limited type and date tags                                        | Payee/tag declarations, inheritance, values, checks, notes and links        |
| Rules               | Rejection samples                                                 | Automatic postings, periodic templates, modifiers and query matching        |
| Markets             | No valuation                                                      | P prices, price databases, commodity conversions, dated valuation           |
| Inventory           | No lot accounting                                                 | Ledger lot costs, dates, labels, basis, gains and booking                   |
| Ledger extensions   | Outside current subset                                            | Expressions, definitions, checks, buckets, apply blocks and time directives |
| External effects    | Read-only selected inputs                                         | Exclude script execution, shell expansion and automatic network access      |
| Other readers       | Journal input only                                                | CSV rules, timeclock and timedot belong to separate adapters                |
