import { expect, test } from '@playwright/test';

test('declared payees and tags preserve searchable notes and the full source header', async ({
  page,
}) => {
  await page.goto('./');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'cafe.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(`payee Corner Café
tag project
2026-03-04 Corner Café | team lunch | patio
  expenses:food  12.50 USD
  assets:cash
2026-03-05 Grocery
  expenses:food  1 USD
  assets:cash
`),
  });
  await expect(page.getByLabel('Filtered totals')).toContainText('13.50 USD');
  await page.getByLabel('Search transactions').fill('patio');
  await expect(page.getByLabel('Filtered totals')).toContainText('12.50 USD');
  await page
    .getByRole('button', {
      name: '· Corner Café | team lunch | patio',
      exact: true,
    })
    .click();
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('heading', { name: 'Corner Café', exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByText('team lunch | patio', { exact: true }),
  ).toBeVisible();
  await expect(dialog.locator('pre')).toContainText(
    'Corner Café | team lunch | patio',
  );
});
