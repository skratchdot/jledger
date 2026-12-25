import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatCommodityName } from './amounts.js';
import cases from '../fixtures/compatibility/cases.json';
import hledger from '../fixtures/compatibility/hledger-1.json';
import ledger from '../fixtures/compatibility/ledger-1.json';
import {
  add,
  compare,
  negate,
  isZero,
  accountHierarchy,
  createAccountTypeResolver,
  createPostingTagResolver,
  matchesAccountType,
  balances,
  effectivePostingDate,
  effectivePostingStatus,
  parseJournal,
  splitDescription,
  type Tag,
} from './index.js';

const canonical = (value: string) => {
  const exact = add('0', value);
  return exact.includes('.')
    ? exact.replace(/0+$/, '').replace(/\.$/, '')
    : exact;
};

// Arithmetic parity treats omitted/commodityless zero report rows as zero.
// Raw captures and complete posting identities remain untouched. Never apply this
// projection to product reports or use rounded/display quantities here.
const nonzeroBalances = <T extends { quantity: string }>(rows: readonly T[]) =>
  rows.filter((row) => !isZero(row.quantity));

describe('compatibility corpus v1 (captured hledger 1.52 / Ledger 3.3.2)', () => {
  for (const fixture of cases) {
    it(`${fixture.id}: ${fixture.supported ? 'posting semantics and direct report parity' : 'diagnostics disable reports'}`, () => {
      const name = `${fixture.id}.journal`;
      const journal = parseJournal(
        (fixture.sources ?? [name]).map((sourceName) => ({
          name: sourceName,
          text: readFileSync(
            new URL(`../fixtures/compatibility/${sourceName}`, import.meta.url),
            'utf8',
          ),
        })),
        fixture.defaultYear ? { defaultYear: fixture.defaultYear } : undefined,
      );
      if (!fixture.supported) {
        expect(journal.diagnostics.length).toBeGreaterThan(0);
        expect(
          journal.diagnostics.every((d) => d.file === name && d.line > 0),
        ).toBe(true);
        expect(() => balances(journal)).toThrow('reports are disabled');
        return;
      }
      expect(journal.diagnostics).toEqual([]);
      if (fixture.checkMetadata) {
        const reference = hledger[fixture.id as keyof typeof hledger];
        expect(reference).toMatchObject({
          payees:
            parseJournal(journal.sources, { strictPayees: true }).diagnostics
              .length === 0,
          tags:
            parseJournal(journal.sources, { strictTags: true }).diagnostics
              .length === 0,
        });
      }
      if (fixture.strictAccounts) {
        const strict = parseJournal(journal.sources, { strictAccounts: true });
        const reference = hledger[fixture.id as keyof typeof hledger];
        expect('strictAccounts' in reference && reference.strictAccounts).toBe(
          strict.diagnostics.length === 0,
        );
        if (strict.diagnostics.length) {
          expect(strict.diagnostics[0]?.code).toBe('undeclared-account');
          expect(() => balances(strict)).toThrow('reports are disabled');
        }
      }
      if (fixture.prices) {
        const expected = hledger[fixture.id as keyof typeof hledger];
        // Single-file P samples use ISO dates. hledger prices sorts the
        // report and omits time, so check source order and time independently.
        const lines = journal.sources[0]!.text.split(/\r?\n/);
        const directives = lines.flatMap((line, i) => {
          const match = /^P (\S+)(?: (\d{2}:\d{2}(?::\d{2})?))? /.exec(line);
          return match ? [[match[1], match[2], name, i + 1]] : [];
        });
        expect(
          journal.prices.map(({ date, time, source }) => [
            date,
            time,
            source.file,
            source.line,
          ]),
        ).toEqual(directives);
        const report = [...journal.prices]
          .sort((a, b) => a.date.localeCompare(b.date))
          .map(({ date, commodity, amount }) => {
            const quantity = amount.quantity.replace(
              '.',
              fixture.priceDecimalMark ?? '.',
            );
            const base = formatCommodityName(commodity);
            const quote = formatCommodityName(amount.commodity);
            return `P ${date} ${base} ${quantity} ${quote}\n`;
          })
          .join('');
        expect(report).toEqual(
          'prices' in expected ? expected.prices : undefined,
        );
      }
      if (fixture.attachedTags) {
        const expected = hledger[fixture.id as keyof typeof hledger];
        const tagsFor = createPostingTagResolver(journal);
        const pair = ({ name, value }: Tag) => [name, value];
        expect(
          journal.transactions.map((t) => ({
            transaction: (t.tags ?? []).map(pair),
            postings: t.postings.map((p) => ({
              account: p.account,
              tags: tagsFor(p).map(pair),
            })),
          })),
        ).toEqual(
          'attachedTags' in expected ? expected.attachedTags : undefined,
        );
      }
      if (fixture.metadata) {
        const expected = hledger[fixture.id as keyof typeof hledger];
        const unique = (values: string[]) => [...new Set(values)].sort();
        const declared = (kind: 'payee' | 'tag') =>
          unique(
            journal.metadataDeclarations
              .filter((d) => d.kind === kind)
              .map((d) => d.name),
          );
        const descriptions = journal.transactions.map((t) =>
          splitDescription(t.description),
        );
        expect({
          payees: unique(descriptions.map((d) => d.payee)),
          notes: unique(descriptions.map((d) => d.note)),
          declaredPayees: declared('payee'),
          declaredTags: declared('tag'),
        }).toEqual('metadata' in expected ? expected.metadata : undefined);
      }
      if (fixture.costs) {
        const expected = hledger[fixture.id as keyof typeof hledger];
        // hledger signs total costs with the posting quantity. jledger
        // preserves the written cost and applies the sign during balancing.
        const costs = journal.transactions
          .flatMap((t) => t.postings)
          .flatMap(({ amount, cost }, postingIndex) => {
            if (!cost) return [];
            // hledger JSON exposes the resolved cost but does not distinguish
            // an inferred annotation from an explicit one. Verify provenance
            // separately using the source fixture's contract.
            expect(cost.inferred ?? false).toBe(fixture.inferredCosts ?? false);
            const quantity =
              cost.kind === 'total' && compare(amount.quantity, '0') < 0
                ? negate(cost.amount.quantity)
                : cost.amount.quantity;
            return [
              {
                postingIndex,
                kind: cost.kind,
                commodity: cost.amount.commodity,
                quantity: canonical(quantity),
              },
            ];
          });
        expect(costs).toEqual('costs' in expected ? expected.costs : undefined);
      }
      const projection = (transactionDatesOnly = false) =>
        journal.transactions
          .flatMap((t) =>
            t.postings.map((p) => ({
              date: transactionDatesOnly
                ? t.date
                : effectivePostingDate(p, t.date),
              description: t.description,
              account: p.account,
              ...(p.virtual ? { virtual: p.virtual } : {}),
              commodity: p.amount.commodity,
              quantity: canonical(p.amount.quantity),
            })),
          )
          .sort((a, b) => a.date.localeCompare(b.date));
      const postings = projection();
      const report = balances(journal).flatMap((b) =>
        b.amounts.map((a) => ({
          account: b.account,
          commodity: a.commodity,
          quantity: canonical(a.quantity),
        })),
      );
      for (const [tool, reference] of [
        ['hledger', hledger],
        ['ledger', ledger],
      ] as const) {
        const expected = reference[fixture.id as keyof typeof reference];
        if (fixture.referenceAcceptance?.[tool] === false) {
          expect(expected.accepted).toBe(false);
          continue;
        }
        expect(expected.accepted).toBe(true);
        if (fixture.secondaryDates) {
          if (tool === 'hledger') {
            const dates = journal.transactions.map((t) => ({
              transaction: t.date2 ?? null,
              postings: t.postings.map((p) => p.date2 ?? null),
            }));
            expect(dates).toEqual(
              'secondaryDates' in expected
                ? expected.secondaryDates
                : undefined,
            );
          } else {
            const effective = journal.transactions.flatMap((t) =>
              t.postings.map(
                (p) => p.date2 ?? t.date2 ?? effectivePostingDate(p, t.date),
              ),
            );
            const captured =
              'effectiveDates' in expected
                ? expected.effectiveDates
                : undefined;
            if (fixture.ledgerSecondaryDatesDiffer) {
              // These cases use the header date2 in Ledger, including
              // brackets inside tag values and standalone date2 tags.
              expect(captured).not.toEqual(effective);
              expect(captured).toEqual(
                journal.transactions.flatMap((t) =>
                  t.postings.map(() => t.date2),
                ),
              );
            } else expect(captured).toEqual(effective);
          }
        }
        if (tool === 'ledger' && fixture.ledgerParity === false) {
          // Captured acceptance is not accounting parity. The declared difference
          // must be real, and live verification still checks both full captures.
          const primary = hledger[fixture.id as keyof typeof hledger];
          // Compare posting values independently from hledger-only metadata.
          expect(
            'postings' in expected ? expected.postings : undefined,
          ).not.toEqual('postings' in primary ? primary.postings : undefined);
          continue;
        }
        if (tool === 'ledger' && fixture.ledgerPostingDatesDiffer) {
          // Partial years, duplicate markers and header comments can differ.
          // Keep quantity and balance parity checked.
          const captured = 'postings' in expected ? expected.postings : [];
          expect(captured).not.toEqual(postings);
          const withoutDates = (rows: typeof postings) =>
            rows.map(({ date: _date, ...row }) => JSON.stringify(row)).sort();
          expect(withoutDates(captured)).toEqual(withoutDates(postings));
        } else {
          expect(
            tool === 'ledger' && fixture.ledgerUsesTransactionDates
              ? projection(true)
              : postings,
          ).toEqual('postings' in expected ? expected.postings : undefined);
        }
        expect('balances' in expected).toBe(true);
        expect(nonzeroBalances(report)).toEqual(
          nonzeroBalances('balances' in expected ? expected.balances : []),
        );
        if (
          tool === 'hledger' &&
          fixture.accountTypes &&
          'accountTypes' in expected
        ) {
          const classify = createAccountTypeResolver(journal);
          const accounts = [
            ...new Set(
              journal.transactions.flatMap((t) =>
                t.postings.map((p) => p.account),
              ),
            ),
          ].sort();
          for (const type of ['A', 'L', 'E', 'R', 'X', 'C', 'V', 'G'] as const)
            expect(
              accounts.filter((account) =>
                matchesAccountType(classify(account).type, type),
              ),
            ).toEqual(expected.accountTypes[type]);
        }
        if (tool === 'hledger' && fixture.postingStatuses) {
          if (!('statusPostings' in expected))
            throw new Error('Missing hledger status membership capture');
          for (const status of ['*', '!', ''] as const) {
            const filtered = journal.transactions
              .flatMap((t) =>
                t.postings
                  .filter((p) => effectivePostingStatus(p, t.status) === status)
                  .map((p) => ({
                    date: effectivePostingDate(p, t.date),
                    description: t.description,
                    account: p.account,
                    commodity: p.amount.commodity,
                    quantity: canonical(p.amount.quantity),
                  })),
              )
              .sort((a, b) => a.date.localeCompare(b.date));
            expect(filtered).toEqual(expected.statusPostings[status]);
          }
        }
        if (fixture.hierarchy?.includes(tool)) {
          const hierarchy = accountHierarchy(journal);
          const posted = new Set(hierarchy.direct.map((b) => b.account));
          const rollups = hierarchy.inclusive
            .filter((b) => tool !== 'ledger' || posted.has(b.account))
            .flatMap((b) =>
              b.amounts.map((a) => ({
                account: b.account,
                commodity: a.commodity,
                quantity: canonical(a.quantity),
              })),
            )
            .sort(
              (a, b) =>
                a.account.localeCompare(b.account) ||
                a.commodity.localeCompare(b.commodity),
            );
          expect('rollups' in expected).toBe(true);
          expect(nonzeroBalances(rollups)).toEqual(
            nonzeroBalances('rollups' in expected ? expected.rollups : []),
          );
        }
      }
    });
  }
});

describe('account classification reference evidence', () => {
  it('captures inherited expenses, child overrides, repeated declarations, and whitespace differences', () => {
    expect(hledger['account-type-inline'].accountTypes.X).toEqual([
      'dépenses:repas',
    ]);
    expect(hledger['account-type-continuation'].accountTypes).toEqual(
      hledger['account-type-inline'].accountTypes,
    );
    expect(hledger['account-type-word'].accountTypes).toEqual(
      hledger['account-type-inline'].accountTypes,
    );
    expect(hledger['account-type-repeated'].accountTypes).toEqual(
      hledger['account-type-inline'].accountTypes,
    );
    expect(hledger['account-type-child'].accountTypes.R).toEqual([
      'dépenses:repas',
    ]);
    expect(hledger['account-type-child'].accountTypes.X).toEqual([]);
    expect(hledger['account-type-no-separator'].accountTypes).toEqual(
      hledger['account-type-child'].accountTypes,
    );
    expect(hledger['account-type-single-space'].accountTypes.X).toEqual([]);
    expect(hledger['account-type-child'].accountTypes.A).toEqual([
      'assets:cash',
    ]);
    expect(hledger['account-type-child'].accountTypes.C).toEqual([
      'assets:cash',
    ]);
    expect(hledger['account-type-invalid'].accepted).toBe(false);
    expect(ledger['account-type-invalid'].accepted).toBe(true);
  });
});

describe('zero report arithmetic projection', () => {
  it('retains raw omission and commodity-label differences in reference captures', () => {
    expect(hledger['zero-closed'].balances).toEqual([]);
    expect(ledger['zero-closed'].balances).toEqual([]);
    expect(hledger['zero-empty'].balances).toEqual([
      { account: 'assets:cash', commodity: 'USD', quantity: '0' },
      { account: 'equity:opening', commodity: 'USD', quantity: '0' },
    ]);
    expect(ledger['zero-empty'].balances).toEqual([
      { account: 'assets:cash', commodity: '', quantity: '0' },
      { account: 'equity:opening', commodity: '', quantity: '0' },
    ]);
    expect(nonzeroBalances(hledger['zero-empty'].balances)).toEqual([]);
    expect(nonzeroBalances(ledger['zero-empty'].balances)).toEqual([]);
  });

  it('does not accept a rounded-away tiny residual or an omitted nonzero account', () => {
    const exact = nonzeroBalances(hledger['zero-tiny-residual'].balances);
    expect(exact).toHaveLength(2);
    expect(exact[0]!.quantity).toBe('0.0000000001');
    const rounded = exact.map((row) => ({ ...row, quantity: '0.00' }));
    expect(nonzeroBalances(rounded)).not.toEqual(exact);
    expect(nonzeroBalances(exact.slice(1))).not.toEqual(exact);
    // Even quantities finer than the pinned hledger JSON output limit remain
    // nonzero in this projection. Never use report display precision as tolerance.
    const finer = exact.map((row) => ({
      ...row,
      quantity: '0.000000000000000001',
    }));
    expect(nonzeroBalances(finer)).toEqual(finer);
    expect(nonzeroBalances(finer)).not.toEqual(nonzeroBalances(rounded));
  });

  it('does not combine currencies, discard signs or hide wrong account identities', () => {
    const rows = [
      { account: 'assets:cash', commodity: 'USD', quantity: '1' },
      { account: 'assets:cash', commodity: 'EUR', quantity: '-1' },
      { account: 'assets:cash', commodity: 'JPY', quantity: '-0.000' },
    ];
    const expected = rows.slice(0, 2);
    expect(nonzeroBalances(rows)).toEqual(expected);
    for (const changed of [
      expected.map((row) => ({ ...row, commodity: 'GBP' })),
      expected.map((row) => ({ ...row, account: 'assets:other' })),
      expected.map((row) => ({ ...row, quantity: '1' })),
      [
        ...expected,
        { account: 'assets:hidden', commodity: 'USD', quantity: '0.01' },
      ],
    ])
      expect(nonzeroBalances(changed)).not.toEqual(expected);
    expect(rows).toHaveLength(3);
    expect(rows[2]!.quantity).toBe('-0.000');
  });

  it('captures a nonzero direct parent even when its inclusive balance is zero', () => {
    expect(ledger['zero-parent-direct'].balances).toContainEqual({
      account: 'assets:bank',
      commodity: 'USD',
      quantity: '10',
    });
    expect(ledger['zero-parent-direct'].rollups).toContainEqual({
      account: 'assets:bank',
      commodity: '',
      quantity: '0',
    });
    expect(hledger['zero-parent-direct'].rollups).toContainEqual({
      account: 'assets:bank',
      commodity: 'USD',
      quantity: '0',
    });
  });
});

describe('exact CSV reference evidence', () => {
  it('captures residuals beyond JSON and declared display precision in both tools', () => {
    for (const reference of [hledger, ledger]) {
      const entry = reference['exact-residual'];
      expect(entry.postings[0]!.quantity).toBe('0.010000000000000001');
      expect(entry.balances).toContainEqual({
        account: 'assets:cash',
        commodity: 'USD',
        quantity: '0.000000000000000001',
      });
      expect(
        nonzeroBalances(
          entry.balances.map((row) => ({ ...row, quantity: '0.00' })),
        ),
      ).not.toEqual(nonzeroBalances(entry.balances));
      expect(reference['exact-unitless'].balances).toContainEqual({
        account: 'assets:cash',
        commodity: '',
        quantity: '0.0000000000000000000000001',
      });
      expect(reference['exact-unitless'].postings[0]!.quantity).toBe(
        '9007199254740993.0000000000000000000000001',
      );
      expect(reference['exact-quoted'].postings[0]).toMatchObject({
        description: 'A "quoted", description',
        commodity: 'travel miles',
        quantity: '1.000000000000000000001',
      });
    }
  });

  it('retains effective posting dates and exact inclusive parent residuals', () => {
    for (const reference of [hledger, ledger]) {
      const entry = reference['exact-posting-dates'];
      expect(entry.postings[0]).toMatchObject({
        date: '2024-02-29',
        account: 'assets:bank:child',
        quantity: '0.010000000000000001',
      });
      expect(entry.rollups).toContainEqual({
        account: 'assets:bank:child',
        commodity: 'USD',
        quantity: '0.000000000000000001',
      });
    }
    expect(hledger['exact-posting-dates'].rollups).toContainEqual({
      account: 'assets:bank',
      commodity: 'USD',
      quantity: '0.000000000000000001',
    });
  });
});

describe('quoted commodity reference identities', () => {
  it('keeps literal backslashes distinct from Ledger escapes', () => {
    const literal = hledger['quoted-backslash-identities'];
    const escaped = ledger['quoted-backslash-identities'];
    expect(literal.postings.map((p) => p.commodity)).toEqual([
      'A\\B',
      'A\\B',
      'A\\\\B',
      'A\\\\B',
    ]);
    // Ledger consumes the first backslash in each of these two names.
    // Verify this is the only difference in both projections.
    for (const key of ['postings', 'balances'] as const) {
      expect(escaped[key]).toEqual(
        literal[key].map((row) => ({
          ...row,
          commodity: row.commodity.replace('\\', ''),
        })),
      );
    }
  });

  it('distinguishes a quoted empty name from a space and a bare default', () => {
    expect(hledger['quoted-empty-default'].postings[0]!.commodity).toBe('');
    expect(hledger['quoted-whitespace-only'].postings[0]!.commodity).toBe(' ');
    expect(hledger['default-commodity-unitless'].postings[0]!.commodity).toBe(
      'USD',
    );
    expect(
      hledger['default-commodity-empty-quoted'].postings[0]!.commodity,
    ).toBe('');
  });
});

it('captures repeated include years in both tools and the Ledger default commodity difference', () => {
  const primary = hledger['include-repeat-context'];
  const alternate = ledger['include-repeat-context'];
  expect(
    primary.postings.map(({ date, commodity }) => [date, commodity]),
  ).toEqual([
    ['2024-01-02', 'USD'],
    ['2024-01-02', 'USD'],
    ['2025-01-02', 'EUR'],
    ['2025-01-02', 'EUR'],
  ]);
  expect(alternate.postings).toEqual(
    primary.postings.map((row) => ({ ...row, commodity: '' })),
  );
  expect(alternate.balances).toEqual([
    { account: 'assets:cash', commodity: '', quantity: '-5' },
    { account: 'expenses:fees', commodity: '', quantity: '5' },
  ]);
});

describe('default reference reports for excluded rules', () => {
  const posting = (account: string, quantity: string) => ({
    date: '2025-01-10',
    description: 'Market',
    account,
    commodity: 'USD',
    quantity,
  });
  const market = [
    posting('Expenses:Food', '10'),
    posting('Assets:Cash', '-10'),
  ];

  const balancesWithoutRules = [
    { account: 'Assets:Cash', commodity: 'USD', quantity: '-10' },
    { account: 'Expenses:Food', commodity: 'USD', quantity: '10' },
  ];

  it('captures the automatic fee applied by Ledger alone', () => {
    expect(hledger['rule-automatic'].postings).toEqual(market);
    expect(hledger['rule-automatic'].balances).toEqual(balancesWithoutRules);
    expect(ledger['rule-automatic'].postings).toEqual([
      ...market,
      posting('Expenses:Fee', '1'),
      posting('Assets:Cash', '-1'),
    ]);
    expect(ledger['rule-automatic'].balances).toEqual([
      { account: 'Assets:Cash', commodity: 'USD', quantity: '-11' },
      { account: 'Expenses:Fee', commodity: 'USD', quantity: '1' },
      { account: 'Expenses:Food', commodity: 'USD', quantity: '10' },
    ]);
    expect(hledger['rule-invalid-automatic'].postings).toEqual(market);
    expect(ledger['rule-invalid-automatic'].accepted).toBe(false);
  });

  it('omits monthly rent in both default reports', () => {
    for (const reference of [hledger, ledger]) {
      expect(reference['rule-monthly'].postings).toEqual(market);
      expect(reference['rule-monthly'].balances).toEqual(balancesWithoutRules);
      expect(reference['rule-invalid-period'].accepted).toBe(false);
    }
  });
});
