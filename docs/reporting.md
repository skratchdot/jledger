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

The result has a `report`, `matches` and `runningTotals`. Each ID in `matches` indexes one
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
Income displays with the revenue account sign reversed. The exact decimal
string `report.surplus` equals income minus spending. When a comparison is
available, `comparison.surplus` is the prior result and
`comparison.surplusChange` is the current result minus the prior result.

The optional second argument accepts `yieldControl` and `cancelled` callbacks.
Cancellation returns `null`. Replacing the journal discards the previous
index, including pending results. The [More filters panel](explorer-filters.md#more-filters)
uses the same posting criteria as the worker’s register preview. Each row
contains up to three matching postings. Inspect a transaction to see all
of its postings, including those outside the selected scope.

### Overview

The cards show filtered income, spending, net surplus and transaction count.
The small lines trace the last 12 available monthly values, each on its own
scale. For comparable periods, income and spending show the change from the
previous period. The savings rate is net surplus divided by positive income,
rounded to a tenth of a percentage point. It is omitted for zero or negative
income. Filters that exclude income or expenses can change the rate.

**Income vs. spending** groups the same posting amounts by calendar year for
long histories and by month for shorter ones. Switch intervals or page backward
to inspect earlier activity. Select a bar pair to intersect the current range
with that period. Empty journal months are omitted, so adjacent bars can have
gaps between their dates. Focus or hover for exact amounts.

**Spending mix** groups expense accounts one level below their root, or at
the root when it has direct expenses. Select an account to regroup at its
next level. Direct postings appear separately. The chart shows the five
largest positive groups and combines remaining positive groups as Other.
Refunds reduce each group first. Groups at or below zero are excluded from
the circle, so its total can exceed net spending. See Spending details for
the signed amounts. Percentage labels round independently.

Select **View matching transactions** to inspect the current filters in the
register. Use Undo to retrace period and category selections.

### Spending by year

Finances → Spending stacks net expenses by account for each year in one
commodity. The six categories with the largest sums of absolute yearly net
amounts keep their colors across pages. Other categories are grouped separately
above and below zero. Negative segments represent net refunds. Each page covers
up to 20 years on a common scale. Years without journal months are omitted.
Years may be partial and amounts are nominal.

Hover or focus a column to read its amounts. Select a year label to narrow
the dates, a named category in the legend to explore it across dates, or
a named segment to do both. The next level shows child accounts and any
direct postings separately. Use Undo to go back.

Displayed amounts use shared positive, negative and neutral colors. The colors
follow the numeric sign. A purchase can be positive in an expense account
and negative in the bank account.

### Account running totals

For an account query, `runningTotals` aligns with `matches`. Otherwise it is empty.
Select an account to see cumulative signed movement in the selected commodity.
The total starts at zero for the current filters. It includes all matching splits
and descendants, even when a preview is truncated. Posting dates determine
eligibility. Totals advance by transaction date, then source order within each
date. The register displays the newest date first. Use the balance sheet for
closing balances that include earlier activity.

An unrestricted register omits the total because both sides of a balanced
entry would usually cancel. Any account name works for browsing and totals.
For category reports, declare custom roots with e.g. `account Outgoings  ; type:X`
or `account Earnings  ; type:R`. The standard `revenue` root is inferred as income.

## Balance sheet, cash movement and net assets

```ts
import { financialStatements } from '@jledger/core';

const statements = await financialStatements(journal, {
  from: '2025-02-01',
  through: '2025-02-04',
  valuation: { commodity: 'USD', earliestPriceDate: '2025-01-01' },
});
```

In the [household example](../packages/core/fixtures/compatibility/statement-household.journal)
cash opens at 1,000 USD. Paying 10 USD toward a 15 USD card charge leaves
990 USD cash and 5 USD owed. A 50 USD transfer changes the two participating
cash accounts but cancels in their combined movement. The three shares
held since January add 630 USD at the February 4 price. Net assets are
985 USD plus three shares, or 1,615 USD when valued.

- `units` groups direct account positions by original commodity. Opening
  balances use all postings before `from`. Movement includes both boundary
  dates. Closing equals opening plus movement. Effective posting dates take
  precedence. Set `realOnly` to exclude both virtual posting groups.
- Cash accounts belong to assets. Liabilities display the amount owed as
  positive, so net assets equal assets less liabilities. Only cash account
  postings contribute to cash movement. Equity, revenue and expense accounts
  stay outside this statement. Unclassified positions are listed separately
  and excluded from the classified subtotals.
- Requesting `valuation` values each commodity’s net position with the last
  direct journal quote through the closing day. Quantities already in the
  requested unit and zero net positions need no price. Quote dates and source
  lines remain available for inspection. No freshness cutoff applies unless
  `earliestPriceDate` is supplied.
- A missing or stale required quote or a nonzero unclassified balance gives
  `valuation.total` a null value. Check `valuation.lines` for the affected
  units and reasons. No partial sum is presented as a complete valuation.
- Like the report index, statements accept cooperative cancellation via
  a final control argument. This core API returns position data to its
  caller. Browser integrations should page it in the worker.

## Finances in the explorer

Finances opens on the latest effective posting month for the
[starting commodity](explorer-filters.md#starting-commodity). If the commodity
appears only in prices, Finances uses the latest posting month in the journal.
Price dates alone never create a statement month.

The arrows move between months with postings in any commodity, skipping empty
months. **Latest in journal** goes to the last of these months. When the
selected commodity's latest posting is earlier, **Latest for commodity**
returns to that month. Switching commodities keeps the closing date fixed
for comparison. Changing the month returns holdings to the first page.

It uses the full journal independently of Overview filters. Pick a reporting
commodity to see that unit’s cash flow and closing balances. Net assets
combine all units using the latest available direct journal prices through
month end. The explorer never fetches external quotes.

**Show price details** lists conversions and unresolved commodities, ten per
page. Each direct quote shows its date, source file and line along with the
rate, net balance and converted value when available. A missing direct quote
or a nonzero unclassified balance prevents a combined total.

By default, Finances warns when a required quote predates the statement
month and uses the last recorded rate. Select **Require prices from this month**
to withhold the combined total whenever a required price is older. A quote
on the first day qualifies. The rule follows month changes and resets when
you leave Finances or replace the journal. Cash movement and original-unit
balances remain available under either rule.

Each row shows one account’s direct balance. Select it to open Overview with
the reporting commodity and all transactions for the account **and its
descendants** through the closing date. Earlier months contribute to the
opening balance. Use filter history to restore the previous Overview scope.
The worker sends at most 20 positions per page.

## Monthly expense budgets

Import [Paisa](../packages/examples/paisa-demo.journal), open **Finances**,
and select November 2024 and INR. The six expense targets total 32,000 INR.
Recorded spending against those targets is 31,600 INR, leaving 400 INR.
Rent is 3,800 INR over plan even though the overall balance is positive.
Tax and restaurant spending have no target and are excluded from this comparison.

The panel appears for journals with [monthly templates](compatibility.md#automatic-and-periodic-rules).
It uses the statement month and commodity. The month menu still lists months
with recorded postings only. A plan never creates a transaction or changes
the cash or balance sheet reports.

- Templates start on the first of a month and stop before the stated end
  date. A relevant partial-month template makes the budget unavailable
  with a source diagnostic. No prorating is assumed.
- Expense targets for the same account add together. Actuals use real
  expense postings by effective posting date, including refunds. Each
  posting goes to its closest budgeted ancestor or its own direct target.
  There is no exchange-rate conversion or carryover.
- Remaining equals planned less actual. A negative value means overspending.
  The totals cover every target, including those on other pages.
- Select a target to see its real expense postings in Overview. A parent
  includes descendants except those assigned to a more specific target.
  Comparisons and date changes use the selected month's plan. Clear the
  budget filter to see the broader account activity. Changing accounts,
  switching commodities or turning off **Real postings only** also clears it.

In core, `await monthlyBudget(journal, '2024-11', 'INR')` returns decimal
strings for each account and for the combined totals. The worker caches
the statement and sends ten budget accounts per page.

## Spending rankings

Pass `{ activity: true }` as the second argument to `index.query` to include
`report.activity`. The worker requests it only for the Activity view. Both
lists contain at most ten rows. Ranking uses exact decimal comparisons and
ties follow register order, with the newest transaction date first and
source order for equal dates. Payee ties follow the first matching expense
transaction for each payee. See [Activity](explorer-filters.md#activity)
for examples of split and refund handling.

### Daily activity

When activity is requested, `report.activity.calendar` contains the selected
month or the latest month with a matching posting. With no matches and no
selected month, the month is an empty string. Only dates with matches appear
in `days`, so a response carries at most 31 daily summaries.

Each day counts a transaction once even when several of its postings match.
A transaction with postings on different dates can count on multiple days.
For example, an expense dated January 31 with its cash counterpart dated
February 1 adds spending on January 31 and a transaction with no spending on
February 1. Daily counts therefore cannot be summed to get the register count.

### Account and investment pages

Assets and Liabilities group classified direct accounts before pagination.
Assets include cash. A positive debt balance means money owed. Selecting an
account opens the register through the statement close, including descendants.
Unclassified balances are flagged and can be inspected in Holdings.

Portfolio shows gross assets, including cash, by commodity. Performance holds
the previous month-end asset quantities fixed and compares them at the previous
and selected month-end prices. For example, two shares moving from 100 to 130
contribute 60 even if you bought a third share during the month. The displayed
rate divides the price change by the opening value when that value is positive.
This excludes the effects of quantities bought or sold, fees and dividends.
It measures price exposure only. It cannot tell you your realized gains or
total investment return.

Both pages use declared or inferred account types and direct P prices on or
before each close, with no automatic quote fetching. A missing required price
makes the affected total unavailable. Quote dates appear alongside the amounts.
The investment month selector includes months with price entries only. Select
a commodity to inspect its holdings at that close.

### Income statement and custom reports

The income statement shows income, spending and net surplus under the current
filters. For a bounded period, use the comparison to explore the previous
period. Custom reports let you change the measure, group by month or year,
rank income or spending by account, and hide or show comparison bars. Account
rows show direct postings. Selecting one includes subaccounts in the register.
Filtered links preserve the report destination and filters. Grouping, ordering
and display controls stay local to the view.

### Workspace settings

General, Appearance and Defaults apply to the open tab. Reloading clears those
choices. A preferred start page applies to manual imports from Overview. An
explicit destination or filtered link takes precedence. Hiding sidebar file
names only changes that part of the screen. Source views and transaction
details can still show filenames.
