import { openFilters } from './filter-controls';
import { expect, test, type Page } from '@playwright/test';

const journal = `2025-01-12 Groceries
  expenses:food  3 USD
  assets:cash
  (expenses:plan)  6 USD

2025-02-01 Salary
  income:salary  -40 USD
  assets:cash
  (income:forecast)  -7 USD

2025-02-02 Lunch
  expenses:food  5 USD
  assets:cash
  [expenses:plan]  8 USD
  [equity:plan]

2025-02-03 Reservation
  (expenses:plan)  2 USD
`;

async function upload(page: Page, text: string) {
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'plan.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(text),
  });
}

test('real postings keep mixed transactions and apply to both months', async ({
  page,
}) => {
  await page.goto('./');
  await upload(page, journal);
  const real = page.getByRole('checkbox', { name: 'Real postings only' });
  await openFilters(page);
  await expect(real).not.toBeChecked();
  await page
    .getByLabel('Reporting period', { exact: true })
    .selectOption('2025-02');
  const totals = page.getByLabel('Filtered totals');
  const register = page.getByRole('table', { name: 'Transaction register' });
  const comparison = page.getByRole('region', {
    name: 'Previous month comparison',
  });
  await expect(totals).toContainText('47.00 USD');
  await expect(totals).toContainText('15.00 USD');
  await expect(comparison).toContainText('9.00 USD');
  await expect(register).toContainText('Reservation');
  await real.check();
  await expect(totals).toContainText('40.00 USD');
  await expect(totals).toContainText('5.00 USD');
  await expect(totals).not.toContainText('15.00 USD');
  await expect(comparison).toContainText('3.00 USD');
  await expect(comparison).toContainText('Change: +2.00 USD');
  await expect(register).toHaveAttribute('aria-rowcount', '3');
  await expect(register).toContainText('Lunch');
  await expect(register).toContainText('Salary');
  await expect(register).not.toContainText('Reservation');
  await page.getByRole('button', { name: 'Clear real-only filter' }).click();
  await expect(real).toBeFocused();
  await expect(real).not.toBeChecked();
  await expect(register).toContainText('Reservation');
  await expect(totals).toContainText('15.00 USD');
});

test('saved filters restore real postings only until journal replacement', async ({
  page,
}) => {
  await page.goto('./');
  await upload(page, journal);
  const real = page.getByRole('checkbox', { name: 'Real postings only' });
  await openFilters(page);
  await real.check();
  const totals = page.getByLabel('Filtered totals');
  await expect(totals).toContainText('8.00 USD');
  await page.locator('.saved-filters > summary').click();
  await page.getByLabel('Filter name', { exact: true }).fill('Actuals');
  await page
    .getByRole('button', { name: 'Save current filters', exact: true })
    .click();
  const preset = page.getByRole('button', {
    name: 'Apply saved filter Actuals',
  });
  await expect(preset).toHaveAttribute('aria-pressed', 'true');
  await page
    .getByRole('button', { name: 'Clear filters', exact: true })
    .click();
  await expect(real).not.toBeChecked();
  await expect(totals).toContainText('24.00 USD');
  await preset.click();
  await expect(real).toBeChecked();
  await expect(totals).toContainText('8.00 USD');
  await upload(page, '2025-04-01 Fare\n  expenses:bus  4 USD\n  assets:cash\n');
  await expect(totals).toContainText('4.00 USD');
  await expect(real).toHaveCount(0);
  await expect(preset).toHaveCount(0);
  await upload(page, journal);
  await expect(totals).toContainText('24.00 USD');
  await expect(real).not.toBeChecked();
});
