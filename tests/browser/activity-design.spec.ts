import { expect, test } from '@playwright/test';

test('mobile register jumps by filtered row without rendering the entire journal', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('./#/activity/transactions');
  const text = Array.from(
    { length: 100 },
    (_, i) => `2024-01-01 Shop ${i}
  expenses:food  0.01 USD
  assets:cash
`,
  ).join('\n');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'shopping.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(text),
  });
  const summary = page.getByLabel('Filtered transaction totals');
  await expect(summary).toContainText('-1.00 USD');
  const jump = page.getByRole('spinbutton', { name: 'Jump to row' });
  await jump.fill('75');
  await jump.press('Enter');
  const register = page.getByRole('table', { name: 'Transaction register' });
  const target = register.locator('tr[aria-rowindex="76"]');
  await expect(target).toContainText('Shop 74');
  await expect(target).toContainText('#75');
  const scroll = page.getByLabel('Scrollable transaction register');
  expect(
    await scroll.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  expect(await register.getByRole('row').count()).toBeLessThan(50);
  await page.getByLabel('Search transactions').fill('Shop 74');
  await expect(summary).toContainText('-0.01 USD');
  await expect(jump).toHaveAttribute('max', '1');
  await expect(jump).toHaveValue('');
});

test('calendar totals follow the visible posting month and selected day', async ({
  page,
}) => {
  await page.goto('./#/activity/calendar');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'months.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(`2024-01-01 Last month
  expenses:food  80 USD
  assets:cash
2024-01-31 Deferred
  expenses:food  15 USD  ; [2024-02-01]
  assets:cash
2024-02-02 Lunch
  expenses:food  8 USD
  assets:cash
`),
  });
  const summary = page.getByLabel('Matching activity this month');
  await expect(summary).toContainText('23.00 USD');
  await page.getByRole('button', { name: 'View 2024-02-01' }).click();
  await expect(summary).toContainText('15.00 USD');
  await page.getByRole('button', { name: 'Previous activity month' }).click();
  await expect(summary).toContainText('80.00 USD');
});
