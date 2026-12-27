import { openFilters } from './filter-controls';
import { expect, test } from '@playwright/test';

test('mobile activity opens the latest matching month and drills into leap-day postings', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('./');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'calendar.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(`2024-02-14 ! Market lunch
  expenses:food  5 USD
  assets:cash

2024-03-01 ! Market split
  expenses:food  0.10 USD  ; date:2/29
  expenses:fees  0.20 USD  ; [2/29]
  assets:cash

2024-03-05 ! Market coffee
  expenses:food  2 USD
  assets:cash

2024-04-01 * Market cleared
  expenses:food  12 USD
  assets:cash

2024-04-03 ! Unrelated
  expenses:travel  30 USD
  assets:cash
`),
  });
  const search = page.getByLabel('Search transactions');
  const status = page.getByLabel('Status', { exact: true });
  const month = page.getByLabel('Reporting period', { exact: true });
  const from = page.getByLabel('From date', { exact: true });
  const through = page.getByLabel('Through date', { exact: true });
  const register = page.getByRole('table', { name: 'Transaction register' });
  await expect(register).toHaveAttribute('aria-rowcount', '6');
  await search.fill('Market');
  await openFilters(page);
  await status.selectOption('!');
  await expect(register).toHaveAttribute('aria-rowcount', '4');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('link', { name: 'Activity', exact: true }).click();
  const calendar = page.getByRole('region', { name: 'Activity calendar' });
  const action = (name: string) => calendar.getByRole('button', { name });
  await expect(action('View 2024-03-05')).toBeVisible();
  await expect(month).toHaveValue('');
  await expect(from).toHaveValue('');
  await expect(through).toHaveValue('');
  await expect(register).toContainText('Market lunch');

  await action('Previous activity month').click();
  await expect(month).toHaveValue('2024-02');
  await expect(from).toHaveValue('2024-02-01');
  await expect(through).toHaveValue('2024-02-29');
  await expect(register).toHaveAttribute('aria-rowcount', '3');
  const leap = action('View 2024-02-29');
  await expect(leap).toHaveAccessibleDescription(/0\.30 USD/);
  await expect(leap).toHaveAccessibleDescription(/1 transaction/);
  await expect(action('View 2024-02-28')).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await leap.click();
  await expect(month).toHaveValue('custom');
  await expect(from).toHaveValue('2024-02-29');
  await expect(through).toHaveValue('2024-02-29');
  await expect(search).toHaveValue('Market');
  await expect(status).toHaveValue('!');
  await expect(register).toHaveAttribute('aria-rowcount', '2');
  await expect(register).toContainText('Market split');
  await expect(register).toContainText('posted 2024-02-29');
  await expect(register).not.toContainText('assets:cash');
  await expect(action('Show full month')).toBeVisible();
  await page.getByRole('button', { name: 'Undo filter change' }).click();
  await expect(month).toHaveValue('2024-02');
  await expect(from).toHaveValue('2024-02-01');
  await expect(through).toHaveValue('2024-02-29');
  await expect(register).toContainText('Market lunch');
  await leap.click();
  await action('Show full month').click();
  await expect(month).toHaveValue('2024-02');
  await expect(register).toHaveAttribute('aria-rowcount', '3');
  await action('Next activity month').click();
  await expect(month).toHaveValue('2024-03');
  await expect(from).toHaveValue('2024-03-01');
  await expect(through).toHaveValue('2024-03-31');
  await expect(register).toContainText('Market coffee');
  await expect(register).not.toContainText('Market lunch');
});

test('navigation skips missing journal months and preserves an empty selected month', async ({
  page,
}) => {
  await page.goto('./');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'salary.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(`2024-12-31 Salary
  income:work  -123.45 USD
  assets:cash
2025-02-01 Food
  expenses:food  1 USD
  assets:cash
`),
  });
  await expect(page.getByRole('table')).toHaveAttribute('aria-rowcount', '3');
  await page.getByRole('link', { name: 'Activity', exact: true }).click();
  const calendar = page.getByRole('region', { name: 'Activity calendar' });
  const previous = calendar.getByRole('button', {
    name: 'Previous activity month',
  });
  const next = calendar.getByRole('button', { name: 'Next activity month' });
  await previous.click();
  const salary = calendar.getByRole('button', { name: 'View 2024-12-31' });
  await expect(salary).toHaveAccessibleDescription(/123\.45 USD/);
  await expect(previous).toBeDisabled();
  await page.getByLabel('Search transactions').fill('Food');
  await expect(salary).toHaveCount(0);
  await expect(
    page.getByLabel('Reporting period', { exact: true }),
  ).toHaveValue('2024-12');
  await expect(page.getByRole('table')).toHaveAttribute('aria-rowcount', '1');
  await next.click();
  await expect(
    calendar.getByRole('button', { name: 'View 2025-02-01' }),
  ).toBeVisible();
  await expect(next).toBeDisabled();
  await expect(page.getByRole('table')).toContainText('Food');
});
