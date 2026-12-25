# Amount formats

jledger keeps exact decimal strings for posting amounts, costs, assignments,
assertions and report arithmetic. The number of separators determines whether
a declaration is needed to distinguish grouping from a decimal fraction.

| Input         | No declaration | `decimal-mark .` | `decimal-mark ,` |
| ------------- | -------------- | ---------------- | ---------------- |
| `1.234`       | `1.234`        | `1.234`          | `1234`           |
| `1,234`       | `1.234`        | `1234`           | `1.234`          |
| `1.234.567`   | `1234567`      | `1234567`        | `1234567`        |
| `1,23,456.78` | `123456.78`    | `123456.78`      | `123456.78`      |
| `12.34,56`    | `1234.56`      | `1234.56`        | `1234.56`        |

- A single dot or comma marks a decimal fraction unless the active style
  specifies the other mark. Declare a style for a single grouping separator.
- Several occurrences of one separator group the integer digits. Group sizes
  can vary. With both punctuation marks, the final separator marks the decimal
  fraction and all preceding separators must be the other kind.
- Digits must surround every separator. Adjacent punctuation, mixed grouping
  styles such as `1,23.45,67`, leading or trailing separators, and space or
  apostrophe grouping yield diagnostics.

## Compact amounts and signs

A name made of letters or a single `$`, `€` or `£` may touch the quantity.
`USD12.50` and `12.50USD` both mean 12.50 USD. Use a single sign before
the amount or directly before the digits, as in `-USD 2`, `USD-2` or
`-2USD`. Both reference readers agree on the [compact fixture](../packages/core/fixtures/compatibility/format-compact.journal).
An explicit plus sign follows hledger. Ledger rejects `+USD 1`.

jledger rejects two signs even when both readers cancel them. It also
rejects `USD- 1`, which hledger reads as negative and Ledger rejects.
Quote literal names ending in a hyphen or containing digits to avoid
ambiguity. In a declaration, `commodity USD1.00` sets the format for USD.
Use `commodity "USD1.00"` for a literal identifier.

## Declaring a style

```journal
commodity EUR
  format 1.000,00 EUR

2026-01-01 Opening
  assets:cash  2.000 EUR = 2.000,00 EUR
  equity:opening
```

Both amounts mean 2000 EUR. The compact `commodity 1.000,00 EUR` declaration
works too. A bare `commodity EUR` resets the commodity to the active fallback.
A `format` subdirective must follow the declaration and name the same
commodity. Unsigned numeric examples need a decimal separator. A single
separator interpreted as grouping by the active style cannot define a new
style. Use both marks to make the decimal separator unambiguous.

Prefix and suffix commodity names require whitespace unless they are
[quoted](quoted-commodities.md) or a supported currency prefix such as
`$`, `€` or `£`. Amounts use the context active on their source line.
Later declarations do not change earlier readings.

## Includes and independent roots

These rules follow the sampled hledger 1.52 behavior:

- `decimal-mark` is local to a file, inherited by its included children. A change
  made in a child does not change its parent's mark on return.
- Commodity format changes flow through expanded includes in source order. A
  child's declaration can affect amounts read later in the parent. A bare commodity
  declaration clears the corresponding format, including an inherited format.
- An explicit file-local mark takes precedence over commodity-specific formats.
- [Default commodity `D` directives](default-commodities.md) supply a file-local
  fallback format for amounts without a commodity-specific style, as well as a
  currency for bare quantities. Both defaults restore after includes. The
  shared commodity-format map is independent of `D`.
- Independently selected graph roots start with independent parsing contexts, as
  hledger does when reading independent `-f` files. Select a shared definitions
  file through an include when it must affect a root's input interpretation.

The selected-file include policy is unchanged: no directory discovery or network
reads. Source strings, comments, paths, and line numbers remain authoritative;
format state is temporary parser state in the worker, not data sent to React.

## Display, interoperability, and validation

The explorer and CLI share English-style display formatting: comma thousands
separators, a decimal point, and at least the currency's standard decimal places
(for example, `1,234.50 USD`, `1,234 JPY`, and `1,234.500 KWD`). Common currency
symbols appear before the quantity, with a leading minus for negatives, such as
`-$1,234.50`. Currency codes and custom commodity names remain suffixes; names requiring
quotes are displayed with quotes. Custom
commodities receive grouping without extra decimal padding. Additional journal
precision is always preserved, even for currencies; display never rounds or
converts quantities to floating-point numbers.

Declarations control reading; their display precision, grouping, and prefix
preferences are not applied to reports. Original formatting remains in source
drill-down. A failed declaration, amount, or assertion disables every report.

The pinned corpus covers inferred and explicit marks, variable grouping, inline examples, format blocks, named
and symbol prefixes, declaration changes, includes, and precision beyond a declared
format's display scale. It distinguishes acceptance from accounting parity: Ledger
3.3.2 can accept hledger inline declarations or `decimal-mark` yet interpret some
amounts differently. Cases with `ledgerParity: false` compare jledger against the
hledger capture and require evidence that the Ledger capture differs. Live checks
still verify both complete reference captures. The sampled simple format block
agrees with both tools; no broader Ledger-format compatibility is implied.

Reference balances are captured independently of localized presentation. hledger's
JSON mantissas bypass commodity display rounding, within the pinned output's
[ten-place fractional precision limit](conformance.md#reference-json-precision-limit).
Ledger uses direct account `quantity(amount)` / `commodity(amount)` expressions.
Its report capture currently covers at most one nonzero commodity per account;
mixed account cases accepted only by hledger use its JSON capture. The
[zero-report comparison](conformance.md#closed-accounts-and-zero-report-rows) keeps
raw omission/label differences and compares all nonzero rows exactly. Higher-precision
hledger report capture and broader mixed-commodity Ledger serialization remain gaps.
