import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('price details open holdings in the original unit at the selected close', async ({
  page,
}) => {
  await page.goto('./#/investments/prices');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'statements.journal',
    mimeType: 'text/plain',
    buffer: await readFile(
      new URL(
        '../../packages/core/fixtures/compatibility/statement-household.journal',
        import.meta.url,
      ),
    ),
  });
  await page.getByLabel('Reporting commodity').selectOption('USD');
  await page.getByLabel('Statement month').selectOption('2025-02');
  await page.getByRole('button', { name: 'Explore holdings in AAPL' }).click();
  await expect(page).toHaveURL(/#\/investments\/holdings$/);
  await expect(page.getByLabel('Reporting commodity')).toHaveValue('AAPL');
  await expect(page.getByLabel('Statement month')).toHaveValue('2025-02');
  await expect(page.getByRole('region', { name: 'Holdings' })).toContainText(
    'assets:shares',
  );
  await expect(
    page.getByRole('region', { name: 'Balance sheet' }),
  ).toContainText('3 AAPL');
});

test('a journal without templates gets a readable budget example on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('./#/reports/budget');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'plain.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      '2025-01-01 Lunch\n  expenses:food  2 USD\n  assets:cash\n',
    ),
  });
  await page.getByText('Example journal entry').click();
  await expect(
    page.getByRole('region', { name: 'Monthly budget' }).locator('pre'),
  ).toContainText('~ Monthly');
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 375);
});
