import { expect, test, type Page } from '@playwright/test';

async function upload(page: Page, text: string) {
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'activity.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(text),
  });
}

async function openActivity(page: Page) {
  await page
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name: 'Activity', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Activity', exact: true }),
  ).toBeVisible();
  return {
    payees: page.getByRole('region', { name: 'Top payees' }),
    purchases: page.getByRole('region', { name: 'Largest purchases' }),
    register: page.getByRole('table', { name: 'Transaction register' }),
  };
}

test('net payees and individual purchases drill into the same filtered register across views', async ({
  page,
}) => {
  await page.goto('./');
  await upload(
    page,
    `2025-01-02 Corner Shop | Supplies
  expenses:home  60 USD
  expenses:tools  30 USD
  assets:cash

2025-01-03 Corner Shop | Return
  expenses:tools  -30 USD
  assets:cash

2025-01-04 Corner Shop | Tape
  expenses:home  5 USD
  assets:cash

2025-01-05 Market | Groceries
  expenses:food  70 USD
  assets:cash

2025-02-01 Elsewhere
  expenses:travel  500 USD
  assets:cash
`,
  );
  await page
    .getByLabel('Reporting period', { exact: true })
    .selectOption('2025-01');
  const { payees, purchases, register } = await openActivity(page);
  const merchants = payees.getByRole('listitem');
  await expect(merchants).toHaveCount(2);
  await expect(merchants.first()).toContainText('Market');
  await expect(merchants.last()).toContainText('65.00 USD');
  await expect(merchants.last()).toContainText('3 transactions');
  await expect(purchases.getByRole('listitem')).toHaveCount(3);
  await expect(purchases).not.toContainText('Return');
  const biggest = purchases.getByRole('listitem').first();
  await expect(biggest).toContainText('90.00 USD');
  await payees
    .getByRole('button', { name: 'Filter payee Corner Shop', exact: true })
    .click();
  await expect(merchants).toHaveCount(1);
  await expect(register).toHaveAttribute('aria-rowcount', '4');
  await expect(register).toContainText('Return');
  await expect(purchases).not.toContainText('Market');
  await purchases
    .getByRole('button', {
      name: 'Inspect purchase Corner Shop | Supplies',
      exact: true,
    })
    .click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('pre')).toContainText('Corner Shop | Supplies');
  await expect(dialog.locator('pre')).toContainText('expenses:tools');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();

  await page.getByRole('link', { name: /Accounts/ }).click();
  await expect(register).toHaveAttribute('aria-rowcount', '4');
  await expect(register).not.toContainText('Market');
  await page.getByRole('link', { name: 'Overview', exact: true }).click();
  await expect(page.getByLabel('Filtered totals')).toContainText('65.00 USD');
  await page.getByRole('button', { name: 'Clear payee filter' }).click();
  await expect(page.getByLabel('Filtered totals')).toContainText('135.00 USD');
  await openActivity(page);
  await expect(merchants).toHaveCount(2);
  await expect(register).toHaveAttribute('aria-rowcount', '5');
});

test('narrow Activity ranks ten exact amounts and drops stale rows after search and replacement', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('./');
  const text = Array.from({ length: 12 }, (_, i) => {
    const suffix = String(i).padStart(2, '0');
    // Two entries tie for the final slot. Only one should be shown.
    const cents = i === 1 ? '02' : suffix;
    return `2025-03-01 Merchant ${suffix} | Order ${suffix}\n  expenses:home  9007199254740993.${cents} USD\n  assets:cash\n`;
  }).join('\n');
  await upload(page, text);
  await expect(page.getByRole('table')).toHaveAttribute('aria-rowcount', '13');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  const { payees, purchases, register } = await openActivity(page);
  for (const group of [payees, purchases]) {
    const rows = group.getByRole('listitem');
    await expect(rows).toHaveCount(10);
    await expect(rows.first()).toContainText('9,007,199,254,740,993.11 USD');
    await expect(rows.last()).toContainText('9,007,199,254,740,993.02 USD');
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  const search = page.getByLabel('Search transactions');
  await search.fill('Order 11');
  await search.fill('Order 00');
  await expect(register).toHaveAttribute('aria-rowcount', '2');
  for (const group of [payees, purchases]) {
    await expect(group.getByRole('listitem')).toHaveCount(1);
    await expect(group).toContainText('9,007,199,254,740,993.00 USD');
  }
  await upload(page, 'P 2025-03-01 EUR unknown\n');
  await expect(page.getByRole('alert')).toContainText('activity.journal:1');
  await expect(payees).toHaveCount(0);
  await expect(purchases).toHaveCount(0);
  await expect(register).toHaveCount(0);
});
