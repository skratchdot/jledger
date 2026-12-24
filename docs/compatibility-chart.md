# Journal compatibility by feature

[Supported syntax](compatibility.md) · [Test methodology](conformance.md) · [Roadmap](roadmap.md)

Counts describe synthetic examples, including intentional errors. Each example
appears once. The three tool columns count accepted journals. Acceptance alone
does not establish equal amounts or dates.

- **Blocked** counts cases rejected by jledger that at least one reference accepts.
  Some reflect deliberate restrictions. Cases rejected by all three tools are excluded from this column.
- **Ledger differences** counts supported examples flagged for different quantities
  or dates in Ledger. Ledger rejections are separate from these value differences.

<!-- prettier-ignore -->
| Feature | Cases | jledger | hledger 1.52 | Ledger 3.3.2 | Blocked | Ledger differences |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Costs | 3 | 0 | 3 | 3 | 3 | 0 |
| Balance assignments | 4 | 0 | 4 | 1 | 4 | 0 |
| Assertions | 51 | 36 | 37 | 5 | 1 | 0 |
| Posting dates | 30 | 18 | 25 | 20 | 8 | 6 |
| Default years | 18 | 12 | 16 | 11 | 4 | 0 |
| Default commodities | 19 | 13 | 15 | 16 | 4 | 11 |
| Quoted commodities | 17 | 9 | 13 | 14 | 6 | 2 |
| Amount formats | 15 | 13 | 15 | 14 | 2 | 5 |
| Precision | 6 | 6 | 6 | 6 | 0 | 0 |
| Includes | 10 | 6 | 7 | 6 | 1 | 0 |
| Accounts and types | 22 | 15 | 20 | 22 | 7 | 0 |
| Aliases | 17 | 12 | 16 | 14 | 4 | 3 |
| Posting status | 7 | 7 | 7 | 7 | 0 | 0 |
| Zero balances | 16 | 15 | 15 | 13 | 0 | 0 |
| Basic transactions | 3 | 2 | 2 | 2 | 0 | 0 |
| Total | 238 | 164 | 201 | 154 | 44 | 27 |

## Blocked examples

H means only hledger accepts the example, L means only Ledger accepts it.
Follow a link to inspect the journal.

- **Costs** — [cost](../packages/core/fixtures/compatibility/cost.journal) (both), [quoted-cost](../packages/core/fixtures/compatibility/quoted-cost.journal) (both), [default-commodity-cost](../packages/core/fixtures/compatibility/default-commodity-cost.journal) (both)
- **Balance assignments** — [assertion-assignment](../packages/core/fixtures/compatibility/assertion-assignment.journal) (both), [total-assignment](../packages/core/fixtures/compatibility/total-assignment.journal) (H), [inclusive-assignment](../packages/core/fixtures/compatibility/inclusive-assignment.journal) (H), [inclusive-total-assignment](../packages/core/fixtures/compatibility/inclusive-total-assignment.journal) (H)
- **Assertions** — [inclusive-total-child-extra](../packages/core/fixtures/compatibility/inclusive-total-child-extra.journal) (H)
- **Posting dates** — [posting-date-secondary](../packages/core/fixtures/compatibility/posting-date-secondary.journal) (both), [posting-date-duplicate](../packages/core/fixtures/compatibility/posting-date-duplicate.journal) (both), [posting-partial-invalid-leap](../packages/core/fixtures/compatibility/posting-partial-invalid-leap.journal) (L), [posting-partial-day-only](../packages/core/fixtures/compatibility/posting-partial-day-only.journal) (H), [continuation-date-secondary](../packages/core/fixtures/compatibility/continuation-date-secondary.journal) (both), [continuation-date-duplicate](../packages/core/fixtures/compatibility/continuation-date-duplicate.journal) (both), [continuation-date-header](../packages/core/fixtures/compatibility/continuation-date-header.journal) (both), [continuation-date-orphan](../packages/core/fixtures/compatibility/continuation-date-orphan.journal) (H)
- **Default years** — [default-year-missing](../packages/core/fixtures/compatibility/default-year-missing.journal) (both), [default-year-full-not-anchor](../packages/core/fixtures/compatibility/default-year-full-not-anchor.journal) (both), [default-year-zero](../packages/core/fixtures/compatibility/default-year-zero.journal) (H), [default-year-wide](../packages/core/fixtures/compatibility/default-year-wide.journal) (H)
- **Default commodities** — [default-commodity-style-change](../packages/core/fixtures/compatibility/default-commodity-style-change.journal) (both), [default-commodity-integer](../packages/core/fixtures/compatibility/default-commodity-integer.journal) (L), [default-commodity-unitless](../packages/core/fixtures/compatibility/default-commodity-unitless.journal) (both), [default-commodity-mark-conflict](../packages/core/fixtures/compatibility/default-commodity-mark-conflict.journal) (L)
- **Quoted commodities** — [quoted-escape](../packages/core/fixtures/compatibility/quoted-escape.journal) (L), [quoted-semicolon](../packages/core/fixtures/compatibility/quoted-semicolon.journal) (L), [quoted-empty](../packages/core/fixtures/compatibility/quoted-empty.journal) (H), [quoted-equals](../packages/core/fixtures/compatibility/quoted-equals.journal) (both), [quoted-whitespace-only](../packages/core/fixtures/compatibility/quoted-whitespace-only.journal) (both), [quoted-backslash](../packages/core/fixtures/compatibility/quoted-backslash.journal) (both)
- **Amount formats** — [format-grouping-rejected](../packages/core/fixtures/compatibility/format-grouping-rejected.journal) (H), [format-conflict-rejected](../packages/core/fixtures/compatibility/format-conflict-rejected.journal) (both)
- **Includes** — [include-repeat](../packages/core/fixtures/compatibility/include-repeat.journal) (both)
- **Accounts and types** — [account-type-single-space](../packages/core/fixtures/compatibility/account-type-single-space.journal) (both), [account-type-repeated](../packages/core/fixtures/compatibility/account-type-repeated.journal) (both), [account-type-invalid](../packages/core/fixtures/compatibility/account-type-invalid.journal) (L), [account-type-duplicate-tags](../packages/core/fixtures/compatibility/account-type-duplicate-tags.journal) (both), [account-type-reverse-repeat](../packages/core/fixtures/compatibility/account-type-reverse-repeat.journal) (both), [account-type-invalid-word](../packages/core/fixtures/compatibility/account-type-invalid-word.journal) (L), [account-type-alternate-key](../packages/core/fixtures/compatibility/account-type-alternate-key.journal) (both)
- **Aliases** — [alias-comment](../packages/core/fixtures/compatibility/alias-comment.journal) (both), [alias-regex](../packages/core/fixtures/compatibility/alias-regex.journal) (both), [alias-empty](../packages/core/fixtures/compatibility/alias-empty.journal) (both), [alias-invalid](../packages/core/fixtures/compatibility/alias-invalid.journal) (both)

Generated from the fixture manifest and pinned captures. After reviewing changes,
run `pnpm exec vitest run compatibility-chart -u` and inspect the diff.
