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
| Costs | 10 | 8 | 8 | 8 | 0 | 1 |
| Balance assignments | 10 | 9 | 10 | 3 | 1 | 0 |
| Assertions | 51 | 36 | 37 | 5 | 1 | 0 |
| Posting dates | 34 | 28 | 28 | 23 | 1 | 10 |
| Default years | 19 | 16 | 17 | 12 | 1 | 0 |
| Default commodities | 21 | 17 | 17 | 18 | 2 | 14 |
| Quoted commodities | 19 | 15 | 15 | 15 | 2 | 4 |
| Amount formats | 20 | 20 | 20 | 17 | 0 | 6 |
| Precision | 6 | 6 | 6 | 6 | 0 | 0 |
| Includes | 12 | 9 | 9 | 8 | 0 | 1 |
| Accounts and types | 23 | 21 | 21 | 23 | 2 | 0 |
| Aliases | 19 | 16 | 18 | 16 | 2 | 6 |
| Posting status | 7 | 7 | 7 | 7 | 0 | 0 |
| Zero balances | 16 | 15 | 15 | 13 | 0 | 0 |
| Basic transactions | 3 | 2 | 2 | 2 | 0 | 0 |
| Total | 270 | 225 | 230 | 176 | 12 | 42 |

## Blocked examples

H means only hledger accepts the example, L means only Ledger accepts it.
Follow a link to inspect the journal.

- **Balance assignments** — [mixed-reset-assignment](../packages/core/fixtures/compatibility/mixed-reset-assignment.journal) (H)
- **Assertions** — [inclusive-total-child-extra](../packages/core/fixtures/compatibility/inclusive-total-child-extra.journal) (H)
- **Posting dates** — [posting-partial-invalid-leap](../packages/core/fixtures/compatibility/posting-partial-invalid-leap.journal) (L)
- **Default years** — [default-year-wide](../packages/core/fixtures/compatibility/default-year-wide.journal) (H)
- **Default commodities** — [default-commodity-integer](../packages/core/fixtures/compatibility/default-commodity-integer.journal) (L), [default-commodity-mark-conflict](../packages/core/fixtures/compatibility/default-commodity-mark-conflict.journal) (L)
- **Quoted commodities** — [quoted-escape](../packages/core/fixtures/compatibility/quoted-escape.journal) (L), [quoted-semicolon](../packages/core/fixtures/compatibility/quoted-semicolon.journal) (L)
- **Accounts and types** — [account-type-invalid](../packages/core/fixtures/compatibility/account-type-invalid.journal) (L), [account-type-invalid-word](../packages/core/fixtures/compatibility/account-type-invalid-word.journal) (L)
- **Aliases** — [alias-empty](../packages/core/fixtures/compatibility/alias-empty.journal) (both), [alias-invalid](../packages/core/fixtures/compatibility/alias-invalid.journal) (both)

Generated from the fixture manifest and pinned captures. After reviewing changes,
run `pnpm exec vitest run compatibility-chart -u` and inspect the diff.
