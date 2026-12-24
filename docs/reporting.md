# Querying a journal in core

Build one index for a valid, immutable journal. In the explorer the index,
parsed journal and matching transaction IDs stay in the worker. The UI
requests windows from the current result. Callers can run the same query
without React, the filesystem or a browser.

```ts
import { createReportIndex, parseJournal } from '@jledger/core';

const journal = parseJournal(sources);
const index = createReportIndex(journal);
const result = await index.query({
  commodity: 'USD',
  month: '2026-03',
  dateFrom: '',
  dateTo: '',
  account: 'expenses',
  query: '',
  status: 'all',
  realOnly: true,
  tag: { name: 'project', value: 'home' },
});
```

The result has a `report` and `matches`. Each ID in `matches` indexes one
original transaction, newest header date first with source order for ties.
A transaction can appear in adjacent periods when its postings have different
dates. Only matching postings contribute to the amounts in each period.

## Scope

- `commodity` selects one exact identifier. The empty string selects unitless
  postings. Monetary values are decimal strings. No valuation is implicit.
- `query` searches the description, code and original and resolved account names.
  Optional `payee` matches a whole payee and `description` matches a substring.
  These comparisons ignore case. Optional `source` matches an exact file name.
- `account` includes descendants at colon boundaries. `excludeAccount` removes a
  subtree. Empty account filters have no effect. `status` accepts `all`, `*`,
  `!` or the empty string for unmarked postings. An explicit posting status
  takes precedence over the transaction status.
- `month`, `dateFrom` and `dateTo` restrict effective posting dates. Empty
  strings leave those bounds open. Comparisons use the preceding calendar
  month or an equal number of preceding days for a closed custom range.
- Optional `minimum` and `maximum` are inclusive signed posting amounts.
  `realOnly` excludes both virtual groups. `tag` matches an exact name and
  optional exact value on the transaction, posting or inherited account.
  Omitting the value allows any value. An empty value requires an empty flag.
- Posting filters must agree on a single posting. A matching account on one
  side and a matching amount on the other cannot satisfy the query together.

The report includes spending, income, category and income account totals,
monthly series, surplus and a previous period when available. The worker
uses the same calculation for both periods. A refund reduces spending.
Income displays with the revenue account sign reversed.

The optional second argument accepts `yieldControl` and `cancelled` callbacks.
Cancellation returns `null`. Replacing the journal discards the previous
index, including pending results. The optional structured filters are
available in core. The current visual controls expose the original seven
fields described in [explorer filters](explorer-filters.md).
