# Journal-defined account types

Income and spending follow explicit hledger-style account type declarations,
including inherited parent types. Configure types in the journal; no browser
settings, external service, or persistence is required.

```journal
account dépenses  ; type:X
account revenus
  ; type:revenue
account expenses  ; type:A
account dépenses:other-income  ; type:R

2026-01-01 Synthetic meal
  dépenses:repas  0.10 USD
  assets:cash
```

The meal contributes exactly `0.10 USD` to spending. Postings to `expenses` and its
children are assets, despite their English name. The explicitly typed
`dépenses:other-income` subtree is income rather than spending. Untyped/unrecognized
accounts still appear in balances and the register, but not income/spending totals.
Transaction details show each posting's type, its declaration account and source
line, or that an English-name default was used.

## Supported declaration subset

Use `account NAME` with a lowercase `type:` tag. Put at least **two whitespace
characters** (spaces or tabs) before the inline semicolon. With one space or
one tab, `account food ; type:X` declares the literal name `food ; type:X`.
It leaves `food` untyped. Use `account food  ; type:X` to declare an expense.

A contiguous, indented semicolon continuation comment also works. Blank lines,
hash comments, top-level comments, block comments, and other directives end the
continuation context. The first exact `type:` tag wins across comma-separated
tags and continuation lines. The keys `Type:` and `type :` have no classification
effect. A leading colon before a tag also works. For example,
`account food  ; :type:X` classifies food and its children as expenses.
Text inside another tag's value, such as `note: type:X`, is ignored.
An invalid first type value still disables reports, even if followed by a valid
one. Account declarations remain optional. Use More filters to match inherited tags.

| Code | Accepted word (case-insensitive) | Classification          |
| ---- | -------------------------------- | ----------------------- |
| A    | asset                            | Asset                   |
| L    | liability                        | Liability               |
| E    | equity                           | Equity                  |
| R    | revenue                          | Income                  |
| X    | expense                          | Expense                 |
| C    | cash                             | Cash; also an asset     |
| V    | conversion                       | Conversion; also equity |
| G    | gains                            | Gain; also income       |

Code values are also case-insensitive. `income`, plural `expenses`, and singular
`gain` are not accepted type values by the pinned hledger parser. In particular,
use `G` or `gains`.

Declarations apply to the **whole loaded journal**, including earlier transactions,
expanded includes, and independent selected roots. The nearest explicit declaration
on the exact account or an ancestor wins, with case-sensitive account matching and
colon segment boundaries. A child declaration overrides its parent. Untyped
redeclarations do not erase an earlier type.

Within one journal and its includes, hledger 1.52 chooses among separate typed
declarations for the same account in the following order, highest priority first.

`G > V > C > X > R > E > L > A`

For example, declaring both R and X gives X regardless of order. The resolver
uses the first source location of the winning type. Every separate typed
declaration still affects English-name defaults, including a lower-priority
type. In contrast, `type:R, type:X` on one declaration gives R alone.

Conflicting types for the same account across **independent roots** still
disable reports. hledger resolves types in each root before combining them,
so the precedence within an include tree does not generalize to this case.

## English-name defaults

Explicit declarations take precedence over all name defaults. Otherwise common
English names are recognized case-insensitively, including singular/plural
`asset(s)`, `debt(s)`, `liability`/`liabilities`, `equity`, `income(s)`/`revenue(s)`,
and `expense(s)`. Cash/bank/checking/saving descendants under assets, conversion
children under equity, and gain/loss children under income/revenue have subtype
defaults. These conventions are a convenience, not a substitute for declarations
for other languages or personal naming schemes.

As in the pinned reference, explicitly declaring a subtype elsewhere can suppress
its name inference: declaring a `C` account makes otherwise undeclared `assets:cash`
inherit asset type A; similarly V and G defaults fall back to equity E and income R.
This does not change ordinary income/spending totals because gains are income.
The corpus covers these sampled rules; no general financial statement parity is
implied.

## Core, worker and reference checks

`Journal.accountDeclarations` retains account names, declaration source locations,
and optional canonical types/tag locations. `createAccountTypeResolver(journal)`
refuses diagnostics and builds an isolated cached resolver. It uses declarations
once, walks account paths iteratively, and shares cached ancestor classifications.
`matchesAccountType` includes subtype membership (C in A, V in E, G in R).
The explorer creates its resolver in the worker on import, uses it for exact
filtered reports, and returns classification metadata only with on-demand details.
Changing imports replaces the resolver; no financial configuration is cached on disk.

The [conformance corpus](conformance.md) captures hledger 1.52 classification
queries independently from posting and balance parity. Marked supported cases
compare jledger's used-account sets for A/L/E/R/X/C/V/G against those captures.
Ledger 3.3.2 acceptance, postings and direct balances are compared where supported;
its tag system does not imply equivalent account classification.

Fixtures cover all codes and word values, English defaults, inheritance, child
overrides, same/conflicting repeated declarations, whitespace, non-ASCII accounts,
late included declarations, independent roots, and subtype inference. Unsupported
cases retain acceptance/classification evidence without claiming jledger support.
The live runner ignores tool configuration and uses `C.UTF-8` for reliable decoding.

A configurable account-type UI, general tag queries, statement reports, and broader
cross-root declaration compatibility remain future work.

[Literal account aliases](account-aliases.md) apply to subsequent account declarations
as well as postings. Types attach globally to the resulting canonical name; a type
declared before an alias is not retroactively renamed. Repeated declaration
precedence applies after alias resolution.

## Account scopes

Use a prefix to group related postings and declarations. A nested block
adds another component. Closing it restores the preceding prefix.

```journal
apply account home
account food  ; type:X
2025-01-02 Meal
  food  5 USD
  cash
end apply account
```

This declares `home:food` as spending and posts against `home:cash`.
A later unscoped `food` account stays separate. Virtual posting delimiters
surround the resulting account. Assertions and assignments use the full name.

A child file inherits its parent's prefix stack. Changes in the child expire
when it returns, and each independent root starts without a prefix. An open
scope at EOF is valid. An unmatched close disables reporting.

Use plain account paths with single internal spaces and nonempty components.
Keep comments on separate lines. The combined prefix, including the final
colon, is limited to 1,024 UTF-16 code units. Use the full closing directive
`end apply account`. Other apply directives remain unsupported.

jledger follows hledger by applying aliases to the prefixed name. In the
[alias example](../packages/core/fixtures/compatibility/account-scope-alias.journal),
`alias home = household` changes `home:food` to `household:food`.
Ledger 3.3.2 keeps `home:food`. The compatibility chart counts this difference.

## Strict account checks

Run `pnpm jledger -f example.journal check --strict-accounts` to catch
undeclared accounts and spelling mistakes. In core, pass `{ strictAccounts: true }`
to `parseJournal`. Ordinary imports continue to allow undeclared accounts.

Every posted account needs its own exact declaration, including virtual and
inferred postings. Declaring `expenses` gives children an inherited type but
does not declare `expenses:food`. The check runs after successful validation,
using the resolved names across all files, scopes and aliases. A missing name
produces one diagnostic at its first posting and disables reports.

The [comparison](compatibility-chart.md#optional-declaration-checks) uses
hledger 1.52 `check accounts` and Ledger 3.3.2 `--pedantic print`. The examples
declare USD to isolate account checks. jledger accepts later declarations
like hledger. This option checks accounts only.

## Account notes and rules

An indented `note TEXT` after an account declaration adds a literal note.
Core keeps each note in `AccountDeclaration.notes` with its file and line.
These notes describe the account and do not affect totals or transaction
search. Put type and tag comments before the first note.

```journal
account food  ; type:X
  note Weekly shopping
  note Shared household purchases
```

Semicolons inside a note remain literal. A subsequent comment such as
`; type:A` cannot change the classification. Blank lines end the block.

Other indented account directives disable reports. In the
[local alias example](../packages/core/fixtures/compatibility/account-local-alias.journal),
Ledger redirects `food` to `expenses:food` while hledger keeps `food`.
Use a [top-level alias](account-aliases.md) for a deliberate rewrite.
The [local assertion](../packages/core/fixtures/compatibility/account-local-assert.journal)
fails in Ledger and passes in hledger. jledger reports the directive's
location because it cannot enforce that expression.
