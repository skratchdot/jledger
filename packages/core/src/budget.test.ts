import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parseJournal } from './index.js';
import { monthlyBudget, UnsupportedBudgetPeriodError } from './budget.js';

const parse = (text: string) => parseJournal([{ name: 'budget', text }]);
const empty = { rows: [], planned: '0', actual: '0', remaining: '0' };
const plan = `~ Monthly from 2024-02-01 to 2024-04-01
  Expenses:Food  10.00 USD
  Expenses:Food:Cafe  1.01 USD
  Assets:Cash`;

it('sums repeated targets and assigns each real expense to its closest target on its effective date', async () => {
  const journal = parse(`${plan}
~ monthly from 2024-02-01 to 2024-03-01
  Expenses:Food  0.000000000000000001 USD
  Assets:Cash
2024-01-31 Dinner
  Expenses:Food:Cafe:Lunch  1.02 USD  ; date:2/1
  Expenses:Food  100 USD
  Assets:Cash
2024-02-29 Groceries
  Expenses:Food:Market  8.30 USD
  Expenses:Food  0.20 USD
  Expenses:Food:Cafe  9 USD  ; date:3/1
  Expenses:Foodie  6 USD
  (Expenses:Food)  4 USD
  [Expenses:Food]  1 USD
  [Assets]  -1 USD
  Assets:Cash
2024-02-02 Refund
  Expenses:Food  -0.50 USD
  Assets:Cash
2024-02-01 Foreign
  Expenses:Food  2 EUR
  Assets:Cash`);
  expect(await monthlyBudget(journal, '2024-02', 'USD')).toEqual({
    rows: [
      {
        account: 'Expenses:Food',
        planned: '10.000000000000000001',
        actual: '8.00',
        remaining: '2.000000000000000001',
      },
      {
        account: 'Expenses:Food:Cafe',
        planned: '1.01',
        actual: '1.02',
        remaining: '-0.01',
      },
    ],
    planned: '11.010000000000000001',
    actual: '9.02',
    remaining: '1.990000000000000001',
  });
  expect(await monthlyBudget(journal, '2024-03', 'USD')).toMatchObject({
    planned: '11.01',
    actual: '9',
  });
  expect(await monthlyBudget(journal, '2024-04', 'USD')).toEqual(empty);
  expect(await monthlyBudget(journal, '2024-02', 'EUR')).toEqual(empty);
});

it('uses declared expense types and excludes nonexpense children', async () => {
  const journal = parse(`account Spending  ; type:X
account Spending:Bank  ; type:A
~ monthly from 2024-02-01 to 2024-03-01
  Spending  20 USD
  Spending:Bank
2024-02-01 Market
  Spending:Food  2 USD
  Spending:Bank`);
  expect(await monthlyBudget(journal, '2024-02', 'USD')).toMatchObject({
    actual: '2',
    planned: '20',
    remaining: '18',
  });
});

it('refuses invalid journals, invalid months and relevant partial-month plans', async () => {
  const journal = parse(plan.replace('02-01', '02-10'));
  await expect(monthlyBudget(journal, '2024-02', 'USD')).rejects.toBeInstanceOf(
    UnsupportedBudgetPeriodError,
  );
  await expect(monthlyBudget(journal, '2024-02', 'USD')).rejects.toThrow(
    /budget:1:.*first day/,
  );
  await expect(
    monthlyBudget(parse(plan.replace('04-01', '04-15')), '2024-04', 'USD'),
  ).rejects.toThrow(/first day/);
  expect(await monthlyBudget(journal, '2024-02', 'EUR')).toEqual(empty);
  expect(await monthlyBudget(journal, '2024-01', 'USD')).toEqual(empty);
  await expect(monthlyBudget(journal, '2024-13', 'USD')).rejects.toThrow(
    /valid month/,
  );
  await expect(monthlyBudget(parse('bad'), '2024-01', 'USD')).rejects.toThrow(
    /reports are disabled/,
  );
});

it('cancels while scanning recorded postings', async () => {
  const journal = parse(
    plan +
      '\n' +
      '2024-02-01 Test\n  Expenses:Food  1 USD\n  Assets\n'.repeat(4100),
  );
  let yields = 0;
  expect(
    await monthlyBudget(journal, '2024-02', 'USD', {
      yieldControl: async () => {
        yields++;
      },
      cancelled: () => yields === 2,
    }),
  ).toBeNull();
});

it('compares Paisa spending only against the six monthly expense targets', async () => {
  const journal = parse(
    readFileSync(
      new URL('../../examples/paisa-demo.journal', import.meta.url),
      'utf8',
    ),
  );
  const november = await monthlyBudget(journal, '2024-11', 'INR');
  expect(november?.rows).toHaveLength(6);
  expect(november).toMatchObject({
    planned: '32000',
    actual: '31600',
    remaining: '400',
  });
  expect(await monthlyBudget(journal, '2024-12', 'INR')).toMatchObject({
    planned: '32000',
    actual: '0',
  });
  expect(await monthlyBudget(journal, '2025-01', 'INR')).toEqual(empty);
});
