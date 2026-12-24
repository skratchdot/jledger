import { test, expect } from '@playwright/test';
test('imported prices stay separate from spending and malformed prices stop reports', async ({
  page,
}) => {
  await page.goto('./');
  const upload = (price: string) =>
    page.getByLabel('Import journal files').setInputFiles({
      name: 'prices.journal',
      mimeType: 'text/plain',
      buffer: Buffer.from(
        price + '\n2026-01-01 Lunch\n  expenses:food  5 EUR\n  assets:cash\n',
      ),
    });
  await upload('P 2026-01-01 EUR 1.25 USD');
  await expect(page.getByText(/Journal prices loaded/)).toContainText('(1)');
  await expect(page.getByLabel('Filtered totals')).toContainText('5.00 EUR');
  await expect(
    page.getByLabel('Commodity', { exact: true }).locator('option'),
  ).toHaveCount(1);
  await upload('P 2026-01-01 EUR unknown');
  await expect(page.getByRole('alert')).toContainText('prices.journal:1');
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByText(/Journal prices loaded/)).toHaveCount(0);
});
