# Explicit default commodities

A `D` directive assigns a commodity to later quantities that omit one:

```journal
D 1.00 USD
2024-01-01 Groceries
  expenses:food  12.34 = 12.34
  assets:cash
```

Both the posting and its assertion mean USD. The other posting still gets its
amount through ordinary transaction balancing. The sample quantity in `D` is a
format example: it neither scales amounts nor rounds them to its precision.

## Supported subset

Use uppercase `D`, whitespace and an unsigned numeric format example, such
as `D 1.00 USD`, `D $1.00`, `D 1.000,00 EUR` or `D 1.00 "Meal Credits"`.
Inline semicolon comments are allowed. A new default needs an explicit decimal
mark. Signed or missing examples, expressions, costs, and a following indented
`format` block are errors.

An omitted name and an explicitly empty name have different meanings.

- `D 1.00 USD` followed by `D 1.00` retains the original USD default and
  its format. The original directive remains the source of the commodity.
- `D 1.00 ""` explicitly switches to a unitless default. A posting such as
  `12.34 ""` also stays unitless under a USD default.
- A first `D 1,00` establishes a comma style for unitless quantities.

Defaults apply in source order to explicit bare posting quantities and bare
assertion quantities, including zero and negative values. Earlier quantities stay
unchanged. An explicit commodity keeps its identity. Before a `D`, a bare quantity
retains the literal empty commodity. An omitted posting amount is still inferred
from transaction balancing, including an explicit different currency; `D` does not
supply an amount. A [direct assignment](compatibility.md#costs-and-assignments) uses the active default for a bare target.

## Choosing a decimal mark

For a single separator, use the file's `decimal-mark`, then the format of
the commodity written in the amount, then the `D` format. With no style,
a single dot or comma is decimal. Multiple separators follow the
[amount-format rules](amount-formats.md).

The parser chooses punctuation before supplying the default commodity. For
example, after `D 1.00 USD` and `commodity 1.000,00 USD`, the bare amount
`1.234` means 1.234 USD and the explicit amount `1.234 USD` means 1234 USD.
A `commodity 1.000,00 ""` style also applies to bare numbers. The `D` format
is the fallback for explicit commodities without a declared format.

To change a style, use an example with both grouping and decimal marks.
A single separator read as grouping cannot establish a new decimal mark.

## Files and provenance

A child include inherits the parent's default commodity **and default format**.
Changes to either in the child stay local; both restore on return. Independent
selected roots start without either default. A `D` does not install a global
commodity-specific format. Ordinary `commodity` format declarations still flow
through includes as documented separately. Missing targets, unsupported child
syntax and any diagnostic disable every report; includes still use selected files.

`Amount.commoditySource` records the directive file/line only when a bare posting
or assertion quantity inherited its commodity. Explicit commodities and amounts
inferred by balancing omit this optional metadata. Parser amounts share the
location object, and ordinary aggregate balances contain only quantities and
commodity identities. Transaction details explain both amount and assertion
provenance. Original journals are unchanged, and parsing remains in the worker.
Runtime-neutral `parseAmount` callers can pass `defaultCommodity`,
`defaultCommodityFormat` and optional `defaultCommoditySource` in `AmountContext`.

## Reference evidence

The pinned hledger 1.52 captures compare complete postings and direct
balances for omitted and explicit symbols, changing formats, source order,
include scope, assertions and inferred quantities. Exact CSV cases cover
precision beyond the JSON output limit.

Ledger 3.3.2 accepts many sampled directives, but its captured bare postings remain
commodityless and some punctuation interpretations differ. Those cases declare
`ledgerParity: false` while live checks still verify their complete raw captures.
The bare-assertion sample declares Ledger rejection. The explicit-currency sample
retains posting and balance parity against both tools. Unsupported forms retain
acceptance-only evidence; a reference accepting one does not make jledger support
it. No conversion, valuation, automatic price fetching or general Ledger `D`
compatibility is implied.
