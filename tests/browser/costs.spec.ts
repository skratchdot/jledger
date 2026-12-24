import { expect, test } from '@playwright/test';

test('cash assignments and foreign purchases keep units and exact cash in the inspector', async ({
  page,
}) => {
  await page.goto('./');
  const file = (name: string, text: string) => ({
    name,
    mimeType: 'text/plain',
    buffer: Buffer.from(text),
  });
  await page
    .getByLabel('Import journal files')
    .setInputFiles([
      file(
        'main.journal',
        '2024-01-01 Opening\n  assets:cash  = 100 USD\n  equity:opening\ninclude trip.journal\n2024-01-04 Check\n  assets:cash  0 USD = 97.65 USD\n  equity:opening\n',
      ),
      file(
        'trip.journal',
        '2024-01-02 Lunch\n  expenses:food  3 EUR @ 1.25 USD\n  assets:cash\n2024-01-03 Refund\n  expenses:food  -1 EUR @@ 1.40 USD\n  assets:cash\n',
      ),
    ]);
  await expect(
    page.getByRole('button', { name: '· Lunch', exact: true }),
  ).toBeVisible();
  const dialog = page.getByRole('dialog');
  for (const [name, amount, detail] of [
    ['Lunch', '3.00 EUR', 'unit cost 1.25 USD'],
    ['Refund', '-1.00 EUR', 'total cost 1.40 USD'],
    ['Opening', '100.00 USD', 'assigned'],
    ['Check', '0.00 USD', 'balance checked: 97.65 USD'],
  ] as const) {
    await page
      .getByLabel('Commodity', { exact: true })
      .selectOption(amount.slice(-3));
    await page.getByRole('button', { name: '· ' + name, exact: true }).click();
    await expect(dialog.locator('dd').first()).toContainText(amount);
    await expect(dialog.locator('dd').first()).toContainText(detail);
    await page.getByRole('button', { name: 'Close', exact: true }).click();
  }
});
