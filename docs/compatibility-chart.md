# Journal compatibility by feature

[Supported syntax](compatibility.md) · [Test methodology](conformance.md) · [Roadmap](roadmap.md)

Counts describe synthetic examples, including intentional errors. Each example
appears once. The three tool columns count accepted journals. Acceptance alone
does not establish equal amounts or dates.

- **Blocked** counts cases rejected by jledger that at least one reference accepts.
  Some reflect deliberate restrictions. Cases rejected by all three tools are excluded from this column.
- **Ledger differences** counts supported examples flagged for different accounts,
  commodity identities, quantities or dates in Ledger. Ledger rejections are separate from these value differences.

<!-- prettier-ignore -->
| Feature | Cases | jledger | hledger 1.52 | Ledger 3.3.2 | Blocked | Ledger differences |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Comments | 1 | 1 | 1 | 1 | 0 | 0 |
| Virtual postings | 15 | 11 | 11 | 10 | 2 | 0 |
| Payees and tags | 18 | 16 | 16 | 16 | 0 | 0 |
| Automatic and periodic rules | 4 | 0 | 3 | 2 | 3 | 0 |
| Financial statements | 1 | 1 | 1 | 1 | 0 | 0 |
| Market prices | 8 | 6 | 6 | 5 | 0 | 0 |
| Costs | 22 | 16 | 18 | 18 | 2 | 1 |
| Balance assignments | 30 | 26 | 28 | 16 | 3 | 0 |
| Assertions | 53 | 37 | 38 | 6 | 1 | 0 |
| Posting dates | 35 | 29 | 29 | 24 | 1 | 11 |
| Default years | 19 | 16 | 17 | 12 | 1 | 0 |
| Default commodities | 21 | 17 | 17 | 18 | 2 | 14 |
| Quoted commodities | 19 | 15 | 15 | 15 | 2 | 4 |
| Amount formats | 21 | 21 | 21 | 18 | 0 | 6 |
| Precision | 6 | 6 | 6 | 6 | 0 | 0 |
| Includes | 19 | 14 | 14 | 10 | 0 | 1 |
| Accounts and types | 34 | 30 | 32 | 33 | 4 | 1 |
| Aliases | 19 | 16 | 18 | 16 | 2 | 6 |
| Posting status | 7 | 7 | 7 | 7 | 0 | 0 |
| Zero balances | 16 | 15 | 15 | 13 | 0 | 0 |
| Basic transactions | 4 | 3 | 3 | 3 | 0 | 0 |
| Total | 372 | 303 | 316 | 250 | 23 | 44 |

## Full example journals

The [demo checks](conformance.md#full-example-journals) run separately from
the counts above. Both pinned readers agree with jledger on the transaction
and posting counts and every nonzero direct balance.

<!-- prettier-ignore -->
| Example | Transactions | Postings | Nonzero balances |
| --- | ---: | ---: | ---: |
| [hledger](../packages/examples/hledger-demo.journal) | 1,037 | 3,206 | 56 |
| [Paisa](../packages/examples/paisa-demo.journal) | 2,333 | 4,666 | 21 |

## Optional declaration checks

All four examples pass ordinary import and count once above. The
[strict account check](account-types.md#strict-account-checks) follows
hledger, including declarations after the first posting. Ledger checks in source order.

<!-- prettier-ignore -->
| Example | jledger and hledger | Ledger pedantic |
| --- | --- | --- |
| [account-strict-declared](../packages/core/fixtures/compatibility/account-strict-declared.journal) | Pass | Pass |
| [account-strict-parent](../packages/core/fixtures/compatibility/account-strict-parent.journal) | Fail | Fail |
| [account-strict-late](../packages/core/fixtures/compatibility/account-strict-late.journal) | Pass | Fail |
| [account-strict-virtual](../packages/core/fixtures/compatibility/account-strict-virtual.journal) | Fail | Fail |

## Blocked examples

Each example links to its source. The [language inventory](parser.md#language-inventory)
also tracks features outside this corpus.

<!-- prettier-ignore -->
| Feature | Example | Accepted by | Why jledger stops |
| --- | --- | --- | --- |
| Virtual postings | [virtual-cross-group](../packages/core/fixtures/compatibility/virtual-cross-group.journal) | Ledger | Ledger allows real and bracketed amounts to cancel each other. hledger balances them separately. |
| Virtual postings | [virtual-unbalanced](../packages/core/fixtures/compatibility/virtual-unbalanced.journal) | Ledger | Ledger uses the real counterpart to cover a bracketed shortfall. hledger rejects the shortfall. |
| Automatic and periodic rules | [rule-automatic](../packages/core/fixtures/compatibility/rule-automatic.journal) | Both | Ledger applies the fee by default. hledger requires automatic postings to be enabled. |
| Automatic and periodic rules | [rule-monthly](../packages/core/fixtures/compatibility/rule-monthly.journal) | Both | Scheduled rent requires an explicit projection period and separate reporting. |
| Automatic and periodic rules | [rule-invalid-automatic](../packages/core/fixtures/compatibility/rule-invalid-automatic.journal) | hledger | Default hledger output omits a rule whose generated postings would be unbalanced. |
| Costs | [implicit-repeating-cost](../packages/core/fixtures/compatibility/implicit-repeating-cost.journal) | Both | Rounding required. Specify an exact total cost for each priced posting. |
| Costs | [implicit-rounded-cost](../packages/core/fixtures/compatibility/implicit-rounded-cost.journal) | Both | The inferred price needs eleven decimal places. Write the exact unit cost explicitly. |
| Balance assignments | [dated-dependent-assignment](../packages/core/fixtures/compatibility/dated-dependent-assignment.journal) | Both | The February 1 assignment would count a February 2 expense. Use explicit amounts. |
| Balance assignments | [dated-target-assignment](../packages/core/fixtures/compatibility/dated-target-assignment.journal) | Ledger | An assignment target must use its transaction date. Remove the posting date. |
| Balance assignments | [exchange-repeating-assignment](../packages/core/fixtures/compatibility/exchange-repeating-assignment.journal) | Both | The assigned cash delta implies a repeating split price. Write exact total costs. |
| Assertions | [inclusive-total-child-extra](../packages/core/fixtures/compatibility/inclusive-total-child-extra.journal) | hledger | Strict check. A child holds an extra currency that hledger overlooks. |
| Posting dates | [posting-partial-invalid-leap](../packages/core/fixtures/compatibility/posting-partial-invalid-leap.journal) | Ledger | Invalid date. The transaction year has no February 29. |
| Default years | [default-year-wide](../packages/core/fixtures/compatibility/default-year-wide.journal) | hledger | Missing support. Sorting, filters and display assume four-digit years. |
| Default commodities | [default-commodity-integer](../packages/core/fixtures/compatibility/default-commodity-integer.journal) | Ledger | Dialect difference. Ledger leaves amounts unitless when this D format lacks a decimal mark. |
| Default commodities | [default-commodity-mark-conflict](../packages/core/fixtures/compatibility/default-commodity-mark-conflict.journal) | Ledger | Dialect difference. Ledger leaves amounts unitless despite the conflicting decimal marks. |
| Quoted commodities | [quoted-escape](../packages/core/fixtures/compatibility/quoted-escape.journal) | Ledger | Ledger extension. A backslash escapes a quote in this name. |
| Quoted commodities | [quoted-semicolon](../packages/core/fixtures/compatibility/quoted-semicolon.journal) | Ledger | Ledger extension. The semicolon belongs to the commodity name. |
| Accounts and types | [account-type-invalid](../packages/core/fixtures/compatibility/account-type-invalid.journal) | Ledger | Invalid type. Guessing a classification could change spending totals. |
| Accounts and types | [account-type-invalid-word](../packages/core/fixtures/compatibility/account-type-invalid-word.journal) | Ledger | Invalid type. The word gain has no supported account type. |
| Accounts and types | [account-local-alias](../packages/core/fixtures/compatibility/account-local-alias.journal) | Both | Ledger rewrites food to expenses:food. hledger keeps food. Use a top-level alias. |
| Accounts and types | [account-local-assert](../packages/core/fixtures/compatibility/account-local-assert.journal) | hledger | Ledger rejects the positive posting. hledger ignores the account assertion. |
| Aliases | [alias-empty](../packages/core/fixtures/compatibility/alias-empty.journal) | Both | Hierarchy restriction. The replacement creates an unnamed account. |
| Aliases | [alias-invalid](../packages/core/fixtures/compatibility/alias-invalid.journal) | Both | Hierarchy restriction. hledger preserves an empty component and Ledger removes it. |

Generated from the fixture manifest and pinned captures. After reviewing changes,
run `pnpm exec vitest run compatibility-chart -u` and inspect the diff.
