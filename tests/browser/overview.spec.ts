import { expect, test } from '@playwright/test';

test('twenty years of renamed accounts drill into a month, a branch and a transaction', async ({
  page,
}) => {
  await page.goto('./');
  const text =
    'account Living  ; type:X\n' +
    Array.from(
      { length: 20 },
      (_, i) => `${2005 + i}-01-02 Pay
  assets:cash  100 USD
  revenue
${2005 + i}-01-04 Bakery
  Living:Food:Bread  20 USD
  assets:cash
${2005 + i}-02-01 Taxi
  Living:Transport  5 USD
  assets:cash
`,
    ).join('\n');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'history.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(text),
  });
  const totals = page.getByLabel('Filtered totals');
  await expect(totals).toContainText('75.0% savings rate');
  const flow = page.getByRole('region', { name: 'Income vs. spending' });
  await expect(
    flow.getByRole('button', { name: /Explore .* cash flow/ }),
  ).toHaveCount(20);
  const year = flow.getByRole('button', { name: 'Explore 2012 cash flow' });
  await year.focus();
  await expect(flow.locator('.flow-tip')).toContainText('25.00 USD');
  await year.press('Enter');
  await flow.getByRole('button', { name: 'Explore 2012-01 cash flow' }).click();
  await expect(totals).toContainText('80.0% savings rate');
  const branch = page.getByRole('button', {
    name: 'Explore spending in Living:Food',
    exact: true,
  });
  await branch.click();
  await page
    .getByRole('button', {
      name: 'Explore spending in Living:Food:Bread',
      exact: true,
    })
    .click();
  await expect(totals).not.toContainText('savings rate');
  await page.getByRole('link', { name: 'View matching transactions' }).click();
  const register = page.getByRole('table', { name: 'Transaction register' });
  await expect(register).toHaveAttribute('aria-rowcount', '2');
  await expect(register).toContainText('2012-01-04');
  await register.getByRole('button', { name: /Bakery/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Living:Food:Bread');
});

test('narrow overview keeps refund-only months visible without a misleading donut', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('./');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'refund.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      '2024-02-03 Return\n  expenses:food  -20.00 USD\n  assets:cash\n',
    ),
  });
  await expect(
    page.getByRole('region', { name: 'Spending mix' }),
  ).toContainText('No accounts with positive net spending');
  await expect(page.locator('.flow-bar.spending')).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
