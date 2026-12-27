import { expect, test } from '@playwright/test';

test('virtual postings contribute to reports and show their balancing rules until replacement', async ({
  page,
}) => {
  await page.goto('./');
  const upload = (text: string) =>
    page.getByLabel('Import journal files').setInputFiles({
      name: 'budget.journal',
      mimeType: 'text/plain',
      buffer: Buffer.from(text),
    });
  const disclosure = page.getByText('Reports include virtual postings.');
  const totals = page.getByLabel('Filtered totals');
  await upload(`2024-01-01 Budget
  expenses:food  1.10 USD
  assets:cash
  (expenses:memo)  2.20 USD
  [expenses:budget]  3.30 USD
  [equity:budget]  -3.30 USD
`);
  await expect(disclosure).toBeVisible();
  await expect(totals).toContainText('6.60 USD');
  await page
    .getByRole('button', { name: 'Filter expenses:memo', exact: true })
    .click();
  await expect(totals).toContainText('2.20 USD');
  await page.getByRole('button', { name: '· Budget', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const amounts = dialog.locator('dd');
  await expect(amounts.nth(0)).not.toContainText('virtual posting');
  await expect(amounts.nth(2)).toContainText(
    '2.20 USD · Unbalanced virtual posting',
  );
  await expect(amounts.nth(3)).toContainText(
    '3.30 USD · Balanced virtual posting',
  );
  await expect(dialog.locator('pre')).toContainText('(expenses:memo)');
  await expect(dialog.locator('pre')).toContainText('[expenses:budget]');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page
    .getByRole('button', { name: 'Clear filters', exact: true })
    .click();

  await upload(`2024-02-01 Meal
  expenses:food  1.10 USD
  assets:cash
`);
  await expect(totals).toContainText('1.10 USD');
  await expect(disclosure).toHaveCount(0);
  await page.getByRole('button', { name: '· Meal', exact: true }).click();
  await expect(dialog.locator('dl')).not.toContainText('virtual posting');
});
