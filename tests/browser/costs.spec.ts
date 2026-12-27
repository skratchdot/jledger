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

test('an assigned cash balance and a priced lunch infer only the fee', async ({
  page,
}) => {
  await page.goto('./');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'fee.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(`2026-01-01 Opening
  assets:cash  100 USD
  equity:opening
2026-01-02 Lunch
  assets:cash  = 96 USD
  expenses:food  3 EUR @ 1.25 USD
  expenses:fees
`),
  });
  const commodity = page.getByLabel('Commodity', { exact: true });
  const totals = page.getByLabel('Filtered totals');
  await commodity.selectOption('USD');
  await expect(totals).toContainText('0.25 USD');
  await page.getByRole('button', { name: '· Lunch', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const amounts = dialog.locator('dd');
  await expect(amounts.nth(0)).toContainText('-4.00 USD assigned');
  await expect(amounts.nth(1)).toContainText('3.00 EUR · unit cost 1.25 USD');
  await expect(amounts.nth(2)).toContainText('0.25 USD inferred');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await commodity.selectOption('EUR');
  await expect(totals).toContainText('3.00 EUR');
});

test('exchange details distinguish an inferred cost from the written amounts', async ({
  page,
}) => {
  await page.goto('./');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'exchange.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(`2026-01-02 Lunch
  expenses:food  3 EUR
  assets:cash  -4 USD
`),
  });
  await page.getByLabel('Commodity', { exact: true }).selectOption('EUR');
  await expect(page.getByLabel('Filtered totals')).toContainText('3.00 EUR');
  await page.getByRole('button', { name: '· Lunch', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('dd').first()).toContainText(
    '3.00 EUR · inferred total cost 4.00 USD',
  );
  await expect(dialog.locator('dd').last()).toContainText('-4.00 USD');
  await expect(dialog.locator('pre')).not.toContainText('@');
});

test('a dated counterpart moves spending while its cash assignment stays in January', async ({
  page,
}) => {
  await page.goto('./');
  const input = page.getByLabel('Import journal files');
  await input.setInputFiles(
    'packages/core/fixtures/compatibility/dated-counterpart-assignment.journal',
  );
  const month = page.getByLabel('Reporting period', { exact: true });
  await month.selectOption('2025-02');
  await expect(page.getByLabel('Filtered totals')).toContainText('5.00 USD');
  await expect(page.getByRole('table')).toContainText('posted 2025-02-02');
  await expect(page.getByRole('table')).not.toContainText('assets:cash');
  await month.selectOption('2025-01');
  await expect(page.getByRole('table')).toContainText('assets:cash');
  await expect(page.getByRole('table')).not.toContainText('expenses:food');
  await input.setInputFiles(
    'packages/core/fixtures/compatibility/dated-dependent-assignment.journal',
  );
  await expect(page.getByRole('alert')).toContainText(
    'dated-dependent-assignment.journal:3',
  );
  await expect(page.getByRole('table')).toHaveCount(0);
});

test('assigned cash infers a split price and blocks a repeating rate', async ({
  page,
}) => {
  await page.goto('./');
  const input = page.getByLabel('Import journal files');
  await input.setInputFiles(
    'packages/core/fixtures/compatibility/exchange-split-assignment.journal',
  );
  await page.getByRole('button', { name: '· Trade', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('inferred unit cost 0.50 USD');
  await expect(dialog).toContainText('assigned');
  await expect(dialog.locator('pre')).not.toContainText('@');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await input.setInputFiles(
    'packages/core/fixtures/compatibility/exchange-repeating-assignment.journal',
  );
  await expect(page.getByRole('alert')).toContainText(
    'exchange-repeating-assignment.journal:1',
  );
  await expect(page.getByRole('table')).toHaveCount(0);
});
