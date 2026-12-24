import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test('cash assignments and foreign purchases keep units and exact cash in the inspector', async ({
  page,
}) => {
  await page.goto('./');
  const file = (name: string) => ({
    name,
    mimeType: 'text/plain',
    buffer: readFileSync(
      new URL(
        '../../packages/core/fixtures/compatibility/' + name,
        import.meta.url,
      ),
    ),
  });
  await page
    .getByLabel('Import journal files')
    .setInputFiles([
      file('household-assignment.journal'),
      file('trip.journal'),
    ]);
  const commodity = page.getByLabel('Commodity', { exact: true });
  await commodity.selectOption('EUR');
  await expect(page.getByLabel('Filtered totals')).toContainText('2.00 EUR');
  const dialog = page.getByRole('dialog');
  for (const [name, amount, detail, currency] of [
    ['Lunch', '3.00 EUR', 'unit cost 1.25 USD', 'EUR'],
    ['Refund', '-1.00 EUR', 'total cost 1.40 USD', 'EUR'],
    ['Opening', '100.00 USD', 'assigned', 'USD'],
    ['Salary', '2,000.00 USD', 'assets:cash', 'USD'],
    ['Check', '0.00 USD', 'balance checked: 2,097.65 USD', 'USD'],
  ] as const) {
    await commodity.selectOption(currency);
    await page.getByRole('button', { name: '· ' + name, exact: true }).click();
    await expect(dialog.locator('dd').first()).toContainText(amount);
    await expect(dialog.locator('dl')).toContainText(detail);
    await page.getByRole('button', { name: 'Close', exact: true }).click();
  }
});

test('a mixed reset shows every assigned and inferred amount in either currency', async ({
  page,
}) => {
  await page.goto('./');
  const name = 'mixed-reset-assignment.journal';
  await page.getByLabel('Import journal files').setInputFiles({
    name,
    mimeType: 'text/plain',
    buffer: readFileSync(
      new URL(
        '../../packages/core/fixtures/compatibility/' + name,
        import.meta.url,
      ),
    ),
  });
  for (const currency of ['EUR', 'USD']) {
    await page.getByLabel('Commodity', { exact: true }).selectOption(currency);
    await page
      .getByRole('button', { name: '· Clear other currencies', exact: true })
      .click();
    const details = page.getByRole('dialog').locator('dd');
    await expect(details).toHaveCount(4);
    for (const [i, label] of [
      '-4.00 EUR assigned',
      '-2.00 USD assigned',
      '4.00 EUR inferred',
      '2.00 USD inferred',
    ].entries()) {
      await expect(details.nth(i)).toContainText(label);
    }
    await page.getByRole('button', { name: 'Close', exact: true }).click();
  }
});
