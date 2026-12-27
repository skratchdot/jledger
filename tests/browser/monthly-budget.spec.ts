import { openFilters } from './filter-controls';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

const panel = (page: Page) =>
  page.getByRole('region', { name: 'Monthly budget' });
const table = (page: Page) =>
  panel(page).getByRole('table', { name: 'Budget by account' });

test('Paisa November compares only planned expenses and drills into that month', async ({
  page,
}) => {
  await page.goto('./');
  const name = 'paisa-demo.journal';
  await page.getByLabel('Import journal files').setInputFiles({
    name,
    mimeType: 'text/plain',
    buffer: await readFile(
      new URL('../../packages/examples/' + name, import.meta.url),
    ),
  });
  await page.getByLabel('Commodity', { exact: true }).selectOption('INR');
  await page.getByRole('link', { name: 'Finances', exact: true }).click();
  const month = page.getByLabel('Statement month');
  await page.getByLabel('Reporting commodity').selectOption('INR');
  await month.selectOption('2024-10');
  await expect(panel(page)).toContainText(
    'No expense budget for this month and commodity.',
  );
  await month.selectOption('2024-11');
  const budget = table(page);
  // The November hledger budget rows exclude unplanned Tax and Restaurants.
  await expect(panel(page).locator('dl dd')).toHaveText([
    '32,000.00 INR',
    '31,600.00 INR',
    '400.00 INR',
  ]);
  await expect(budget.locator('tbody tr')).toHaveCount(6);
  for (const [account, planned, actual, remaining] of [
    ['Rent', '15,000.00', '18,800.00', '-3,800.00'],
    ['Interest:Homeloan', '6,000.00', '0.00', '6,000.00'],
    ['Food', '5,000.00', '4,500.00', '500.00'],
    ['Utilities', '2,000.00', '1,900.00', '100.00'],
    ['Shopping', '3,000.00', '2,200.00', '800.00'],
    ['Clothing', '1,000.00', '4,200.00', '-3,200.00'],
  ] as const) {
    const row = budget
      .locator('tbody tr')
      .filter({ hasText: 'Expenses:' + account });
    await expect(row.locator('td')).toHaveText(
      [planned + ' INR', actual + ' INR', remaining + ' INR'],
      { useInnerText: true },
    );
  }
  await budget
    .getByRole('button', { name: 'View Expenses:Utilities', exact: true })
    .click();
  await expect(
    page.getByRole('link', { name: 'Overview', exact: true }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(
    page.getByLabel('Reporting period', { exact: true }),
  ).toHaveValue('2024-11');
  await expect(page.getByLabel('From date')).toHaveValue('2024-11-01');
  await expect(page.getByLabel('Through date')).toHaveValue('2024-11-30');
  await expect(page.getByLabel('Commodity', { exact: true })).toHaveValue(
    'INR',
  );
  await expect(
    page.getByRole('list', { name: 'Active filters' }),
  ).toContainText('Account: Expenses:Utilities');
  await expect(page.getByLabel('Filtered totals')).toContainText(
    '1,900.00 INR',
  );
  const register = page.getByRole('table', { name: 'Transaction register' });
  await expect(register).toHaveAttribute('aria-rowcount', '3');
  await expect(register).toContainText('Internet');
  await expect(register).toContainText('Mobile');
});

test('mobile budget pages exclude virtual spending and reset on replacement', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('./');
  const upload = (text: string) =>
    page.getByLabel('Import journal files').setInputFiles({
      name: 'plan.journal',
      mimeType: 'text/plain',
      buffer: Buffer.from(text),
    });
  const accounts = Array.from(
    { length: 13 },
    (_, i) => 'expenses:item' + String(i + 1).padStart(2, '0'),
  );
  await upload(
    [
      '~ Monthly from 2024-02-01 to 2024-03-01',
      ...accounts.map((account) => '  ' + account + '  10 USD'),
      '  assets:cash',
      '',
      '2024-02-29 Receipt',
      ...accounts.map((account) => '  ' + account + '  1 USD'),
      '  assets:cash',
      '  (expenses:item01)  99 USD',
      '',
    ].join('\n'),
  );
  await expect(page.getByRole('table')).toContainText('Receipt');
  const finances = page.getByRole('link', { name: 'Finances', exact: true });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await finances.click();
  const region = panel(page);
  const rows = table(page).locator('tbody tr');
  await expect(region.locator('dl dd')).toHaveText([
    '130.00 USD',
    '13.00 USD',
    '117.00 USD',
  ]);
  const next = region.getByRole('button', { name: 'Next budget accounts' });
  const previous = region.getByRole('button', {
    name: 'Previous budget accounts',
  });
  await expect(rows).toHaveCount(10);
  await expect(previous).toBeDisabled();
  await next.click();
  await expect(rows).toHaveCount(3);
  await expect(next).toBeDisabled();
  await previous.click();
  await expect(rows).toHaveCount(10);
  await region
    .getByRole('button', { name: 'View expenses:item01', exact: true })
    .click();
  await openFilters(page);
  await expect(
    page.getByRole('checkbox', { name: 'Real postings only' }),
  ).toBeChecked();
  await expect(page.getByLabel('Filtered totals')).toContainText('1.00 USD');
  await expect(page.getByLabel('Filtered totals')).not.toContainText(
    '100.00 USD',
  );
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await finances.click();
  await expect(rows).toHaveCount(10);
  await upload('2024-02-29 New\n  expenses:food  2 USD\n  assets:cash\n');
  await expect(
    page.getByRole('region', { name: 'Cash movement' }),
  ).toContainText('-2.00 USD');
  await expect(region).toHaveCount(0);
});

test('parent targets exclude separately budgeted children until cleared', async ({
  page,
}) => {
  await page.goto('./');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'plan.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(`~ Monthly from 2024-02-01 to 2024-03-01
  expenses:food  50 USD
  expenses:food:cafe  10 USD
  assets:cash

2024-02-01 Market
  expenses:food:market  3 USD
  assets:cash
2024-02-02 Coffee
  expenses:food:cafe  6 USD
  assets:cash
`),
  });
  const register = page.getByRole('table', { name: 'Transaction register' });
  await expect(register).toContainText('Coffee');
  await page.getByRole('link', { name: 'Finances', exact: true }).click();
  await panel(page)
    .getByRole('button', { name: 'View expenses:food', exact: true })
    .click();
  await expect(register).toContainText('Market');
  await expect(register).toHaveAttribute('aria-rowcount', '2');
  await page.getByRole('button', { name: 'Clear budget filter' }).click();
  await expect(register).toContainText('Coffee');
  await page.getByRole('button', { name: 'Undo filter change' }).click();
  await expect(register).toHaveAttribute('aria-rowcount', '2');
});
