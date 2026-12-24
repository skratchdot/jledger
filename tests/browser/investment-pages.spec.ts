import { test, expect } from '@playwright/test';
test('asset values, price-only change and holding drill-down use the same close', async ({
  page,
}) => {
  await page.goto('./#/investments');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'shares.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(`P 2025-01-30 ABC 100 USD
P 2025-02-15 ABC 130 USD
P 2025-03-15 ABC 140 USD
2025-01-02 Opening
  assets:stock  2 ABC
  equity
2025-02-02 Purchase
  assets:stock  1 ABC
  equity
2025-02-14 Fee
  expenses  10 USD
  liabilities:card
`),
  });
  await page.getByLabel('Reporting commodity').selectOption('USD');
  const portfolio = page.getByRole('region', {
    name: 'Portfolio by commodity',
  });
  await expect(portfolio).toContainText('420.00 USD');
  await page.getByLabel('Statement month').selectOption('2025-02');
  await expect(portfolio).toContainText('390.00 USD');
  await portfolio.getByRole('link', { name: /Compare performance/ }).click();
  const performance = page.getByRole('region', { name: 'Price performance' });
  await expect(performance).toContainText('60.00 USD');
  await expect(performance).toContainText('(30.0%)');
  await performance.getByRole('button', { name: /ABC/ }).click();
  await expect(page.getByLabel('Reporting commodity')).toHaveValue('ABC');
  await expect(page.getByRole('region', { name: 'Holdings' })).toContainText(
    'assets:stock',
  );
});
