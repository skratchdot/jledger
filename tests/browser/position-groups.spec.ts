import { expect, test } from '@playwright/test';

test('asset and liability pages preserve the selected month and drill into classified accounts', async ({
  page,
}) => {
  await page.goto('./#/accounts/assets');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'accounts.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(`account wallet  ; type:C
account credit  ; type:L
2024-01-02 Opening
  wallet  100 USD
  credit:card  -10 USD
  unclassified  1 USD
  equity
2024-02-01 Payment
  credit:card  5 USD
  wallet
`),
  });
  const assets = page.getByRole('region', { name: 'Asset accounts' });
  await expect(assets.getByRole('listitem')).toHaveCount(1);
  await expect(assets).toContainText('1 unclassified account is excluded');
  await expect(assets).toContainText('wallet');
  await expect(assets).toContainText('95.00 USD');
  await page.getByLabel('Statement month').selectOption('2024-01');
  await page
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name: 'Liabilities', exact: true })
    .click();
  await expect(page.getByLabel('Statement month')).toHaveValue('2024-01');
  const debt = page.getByRole('region', { name: 'Liability accounts' });
  await expect(debt.getByRole('listitem')).toHaveCount(1);
  await expect(debt).toContainText('10.00 USD');
  await expect(debt).not.toContainText('wallet');
  await debt.getByRole('button', { name: 'View credit:card' }).click();
  await expect(page.getByLabel('Through date', { exact: true })).toHaveValue(
    '2024-01-31',
  );
  await expect(
    page.getByRole('table', { name: 'Transaction register' }),
  ).toHaveAttribute('aria-rowcount', '2');
});
