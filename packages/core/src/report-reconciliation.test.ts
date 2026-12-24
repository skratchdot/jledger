import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import fixtures from '../fixtures/compatibility/cases.json';
import {
  add,
  balances,
  compare,
  createReportIndex,
  matchesAccountType,
  negate,
  parseJournal,
} from './index.js';

it('reconciles every supported journal and commodity with direct account balances', async () => {
  for (const fixture of fixtures) {
    if (!fixture.supported) continue;
    const names = fixture.sources ?? [fixture.id + '.journal'];
    const journal = parseJournal(
      names.map((name) => ({
        name,
        text: readFileSync(
          new URL('../fixtures/compatibility/' + name, import.meta.url),
          'utf8',
        ),
      })),
      fixture.defaultYear ? { defaultYear: fixture.defaultYear } : undefined,
    );
    const index = createReportIndex(journal);
    const direct = balances(journal);
    for (const commodity of index.commodities) {
      const result = await index.query({
        commodity,
        query: '',
        account: '',
        status: 'all',
        dateFrom: '',
        dateTo: '',
        month: '',
      });
      const { report, matches } = result!;
      const label = fixture.id + ' ' + commodity;
      let spending = '0',
        income = '0';
      for (const { account, amounts } of direct) {
        const type = index.classify(account).type;
        const quantity =
          amounts.find((a) => a.commodity === commodity)?.quantity ?? '0';
        if (type === 'X') spending = add(spending, quantity);
        if (matchesAccountType(type, 'R'))
          income = add(income, negate(quantity));
      }
      const sum = (values: string[]) => values.reduce(add, '0');
      for (const value of [
        report.spending,
        sum(report.categories.map((row) => row[1])),
        sum(report.monthly.map((row) => row.value)),
      ])
        expect(compare(value, spending), label).toBe(0);
      for (const value of [
        report.income,
        sum(report.incomeAccounts.map((row) => row[1])),
        sum(report.monthlyIncome.map((row) => row.value)),
      ])
        expect(compare(value, income), label).toBe(0);
      expect(
        compare(
          sum(report.monthlySurplus.map((row) => row.value)),
          add(income, negate(spending)),
        ),
        label,
      ).toBe(0);
      expect(new Set(matches).size, label).toBe(report.count);
      expect(report.count, label).toBe(
        journal.transactions.filter((t) =>
          t.postings.some((p) => p.amount.commodity === commodity),
        ).length,
      );
    }
  }
});
