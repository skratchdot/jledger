import { expect, test } from '@playwright/test';

test('inspector identifies transaction, posting and account tags with their source lines and clears them on reload', async ({
  page,
}) => {
  await page.goto('./');
  const upload = (text: string) =>
    page.getByLabel('Import journal files').setInputFiles({
      name: 'lunch.journal',
      mimeType: 'text/plain',
      buffer: Buffer.from(text),
    });
  await upload(`account expenses  ; team: Travel
2026-03-01 Lunch  ; trip: Paris
  expenses:food  3 USD  ; meal: lunch
  assets:cash
    ; receipt: paid
`);
  const dialog = page.getByRole('dialog');
  const tags = dialog.getByRole('region', { name: 'Journal tags' });
  await expect(page.getByLabel('Filtered totals')).toContainText('3.00 USD');
  await expect(page.getByRole('table')).not.toContainText('team: Travel');
  await page.getByRole('button', { name: '· Lunch', exact: true }).click();
  const items = tags.getByRole('listitem');
  await expect(items).toHaveCount(4);
  await expect(items.filter({ hasText: 'trip: Paris' })).toContainText(
    'Transaction · lunch.journal:2',
  );
  await expect(items.filter({ hasText: 'meal: lunch' })).toContainText(
    'Posting 1 · expenses:food · lunch.journal:3',
  );
  await expect(items.filter({ hasText: 'team: Travel' })).toContainText(
    'Posting 1 · expenses:food (inherited) · lunch.journal:1',
  );
  await expect(items.filter({ hasText: 'receipt: paid' })).toContainText(
    'Posting 2 · assets:cash · lunch.journal:5',
  );
  await expect(dialog.locator('pre')).toContainText('receipt: paid');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();

  await upload('2026-03-02 Dinner\n  expenses:food  7 USD\n  assets:cash');
  await page.getByRole('button', { name: '· Dinner', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'Dinner' })).toBeVisible();
  await expect(tags).toHaveCount(0);
});

test('inspector limits tags across posting and account annotations', async ({
  page,
}) => {
  await page.goto('./');
  const labels = Array.from({ length: 35 }, (_, i) => 'label: item' + i).join(
    ', ',
  );
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'many.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(`account expenses  ; ${labels}
2026-03-01 Supplies  ; trip: Paris
  expenses:paper  1 USD
  expenses:ink  3 USD
  assets:cash
`),
  });
  await page.getByRole('button', { name: '· Supplies', exact: true }).click();
  const tags = page.getByRole('region', { name: 'Journal tags' });
  await expect(tags.getByRole('listitem')).toHaveCount(50);
  await expect(tags).toContainText('Showing the first 50 tags.');
});
