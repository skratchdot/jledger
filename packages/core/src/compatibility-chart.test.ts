import { expect, it } from 'vitest';
import cases from '../fixtures/compatibility/cases.json';
import hledger from '../fixtures/compatibility/hledger-1.json';
import ledger from '../fixtures/compatibility/ledger-1.json';

// First match owns the case so that cross-feature examples count once.
const families: [string, RegExp][] = [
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
  ['Basic transactions', /^(everyday|commodities|unbalanced)$/],
];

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
      const links = blocked.map(
        (f) =>
          '[' +
          f.id +
          '](../packages/core/fixtures/compatibility/' +
          f.id +
          '.journal) (' +
          (h.includes(f) ? (l.includes(f) ? 'both' : 'H') : 'L') +
          ')',
      );
      gaps.push('- **' + label + '** — ' + links.join(', '));
    }
  }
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

## Blocked examples

H means only hledger accepts the example, L means only Ledger accepts it.
Follow a link to inspect the journal.

${gaps.join('\n')}

Generated from the fixture manifest and pinned captures. After reviewing changes,
run \`pnpm exec vitest run compatibility-chart -u\` and inspect the diff.
`).toMatchFileSnapshot('../../../docs/compatibility-chart.md');
});
