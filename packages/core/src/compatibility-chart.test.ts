import { expect, it } from 'vitest';
import cases from '../fixtures/compatibility/cases.json';
import hledger from '../fixtures/compatibility/hledger-1.json';
import ledger from '../fixtures/compatibility/ledger-1.json';

// First match owns the case so that cross-feature examples count once.
const families: [string, RegExp][] = [
  ['Comments', /^comment-/],
  ['Virtual postings', /^virtual-/],
  ['Payees and tags', /^metadata-/],
  ['Automatic and periodic rules', /^rule-/],
  ['Financial statements', /^statement-/],
  ['Market prices', /^price-/],
  ['Costs', /(^|-)cost$/],
  ['Balance assignments', /-assignment$/],
  ['Assertions', /^(assertion|inclusive|total)/],
  ['Posting dates', /^(posting|continuation)/],
  ['Default years', /^default-year/],
  ['Default commodities', /^default-commodity/],
  ['Quoted commodities', /^quoted/],
  ['Amount formats', /^(format|commodity-|decimal)/],
  ['Precision', /^(exact|large)/],
  ['Includes', /^include/],
  ['Accounts and types', /^account/],
  ['Aliases', /^alias/],
  ['Posting status', /^status/],
  ['Zero balances', /^zero/],
  [
    'Basic transactions',
    /^(everyday|commodities|commodities-inference|unbalanced)$/,
  ],
];

const decisions: Record<string, string> = {
  'dated-dependent-assignment':
    'The February 1 assignment would count a February 2 expense. Use explicit amounts.',
  'dated-target-assignment':
    'An assignment target must use its transaction date. Remove the posting date.',
  'account-local-alias':
    'Ledger rewrites food to expenses:food. hledger keeps food. Use a top-level alias.',
  'account-local-assert':
    'Ledger rejects the positive posting. hledger ignores the account assertion.',
  'rule-automatic':
    'Ledger applies the fee by default. hledger requires automatic postings to be enabled.',
  'rule-monthly':
    'Scheduled rent requires an explicit projection period and separate reporting.',
  'rule-invalid-automatic':
    'Default hledger output omits a rule whose generated postings would be unbalanced.',
  'implicit-rounded-cost':
    'The inferred price needs eleven decimal places. Write the exact unit cost explicitly.',
  'exchange-repeating-assignment':
    'The assigned cash delta implies a repeating split price. Write exact total costs.',
  'implicit-repeating-cost':
    'Rounding required. Specify an exact total cost for each priced posting.',
  'virtual-cross-group':
    'Ledger allows real and bracketed amounts to cancel each other. hledger balances them separately.',
  'virtual-unbalanced':
    'Ledger uses the real counterpart to cover a bracketed shortfall. hledger rejects the shortfall.',
  'inclusive-total-child-extra':
    'Strict check. A child holds an extra currency that hledger overlooks.',
  'posting-partial-invalid-leap':
    'Invalid date. The transaction year has no February 29.',
  'default-year-wide':
    'Missing support. Sorting, filters and display assume four-digit years.',
  'default-commodity-integer':
    'Dialect difference. Ledger leaves amounts unitless when this D format lacks a decimal mark.',
  'default-commodity-mark-conflict':
    'Dialect difference. Ledger leaves amounts unitless despite the conflicting decimal marks.',
  'quoted-escape':
    'Ledger extension. A backslash escapes a quote in this name.',
  'quoted-semicolon':
    'Ledger extension. The semicolon belongs to the commodity name.',
  'account-type-invalid':
    'Invalid type. Guessing a classification could change spending totals.',
  'account-type-invalid-word':
    'Invalid type. The word gain has no supported account type.',
  'alias-empty':
    'Hierarchy restriction. The replacement creates an unnamed account.',
  'alias-invalid':
    'Hierarchy restriction. hledger preserves an empty component and Ledger removes it.',
};

it('keeps the compatibility chart in sync with the tested corpus', async () => {
  const groups = new Map(
    families.map(([label]) => [label, [] as typeof cases]),
  );
  for (const fixture of cases) {
    const family = families.find(([, pattern]) => pattern.test(fixture.id));
    if (!family) throw new Error('Classify fixture ' + fixture.id);
    groups.get(family[0])!.push(fixture);
  }

  const accepted = (
    capture: Record<string, { accepted: boolean }>,
    id: string,
  ) => capture[id]!.accepted;
  const rows = [];
  const gaps = [];
  groups.set('Total', cases);
  for (const [label, fixtures] of groups) {
    const h = fixtures.filter((f) => accepted(hledger, f.id));
    const l = fixtures.filter((f) => accepted(ledger, f.id));
    const supported = fixtures.filter((f) => f.supported);
    const blocked = fixtures.filter(
      (f) => !f.supported && (h.includes(f) || l.includes(f)),
    );
    const differences = supported.filter(
      (f) =>
        f.ledgerParity === false ||
        f.ledgerPostingDatesDiffer ||
        f.ledgerSecondaryDatesDiffer ||
        f.ledgerUsesTransactionDates,
    );
    rows.push(
      '| ' +
        [
          label,
          fixtures.length,
          supported.length,
          h.length,
          l.length,
          blocked.length,
          differences.length,
        ].join(' | ') +
        ' |',
    );
    if (label !== 'Total' && blocked.length) {
      for (const f of blocked) {
        const reference = h.includes(f)
          ? l.includes(f)
            ? 'Both'
            : 'hledger'
          : 'Ledger';
        const reason = decisions[f.id];
        if (!reason) throw new Error('Explain blocked fixture ' + f.id);
        gaps.push(
          '| ' +
            label +
            ' | [' +
            f.id +
            '](../packages/core/fixtures/compatibility/' +
            f.id +
            '.journal) | ' +
            reference +
            ' | ' +
            reason +
            ' |',
        );
      }
    }
  }
  expect(gaps).toHaveLength(Object.keys(decisions).length);
  const strictRows = cases
    .filter((f) => f.strictAccounts)
    .map(({ id }) => {
      const result = (entry: object) => {
        if (!('strictAccounts' in entry))
          throw new Error('Missing strict result for ' + id);
        return entry.strictAccounts ? 'Pass' : 'Fail';
      };
      return (
        '| [' +
        id +
        '](../packages/core/fixtures/compatibility/' +
        id +
        '.journal) | ' +
        result(hledger[id as keyof typeof hledger]) +
        ' | ' +
        result(ledger[id as keyof typeof ledger]) +
        ' |'
      );
    });
  await expect(`# Journal compatibility by feature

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
${rows.join('\n')}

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
${strictRows.join('\n')}

## Blocked examples

Each example links to its source. The [language inventory](parser.md#language-inventory)
also tracks features outside this corpus.

<!-- prettier-ignore -->
| Feature | Example | Accepted by | Why jledger stops |
| --- | --- | --- | --- |
${gaps.join('\n')}

Generated from the fixture manifest and pinned captures. After reviewing changes,
run \`pnpm exec vitest run compatibility-chart -u\` and inspect the diff.
`).toMatchFileSnapshot('../../../docs/compatibility-chart.md');
});
