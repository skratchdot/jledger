import { openFilters, customDates } from './filter-controls';
import { expect, test, type Page } from '@playwright/test';

const file = (name: string, text: string) => ({
  name,
  mimeType: 'text/plain',
  buffer: Buffer.from(text),
});
async function load(page: Page) {
  await page.goto('./');
  await page.getByLabel('Import journal files').setInputFiles([
    file(
      'main.journal',
      `account expenses:food  ; team: Home
include purchases.journal
2025-01-05 Store | Lunch at home
  expenses:food:cafe  2.10 USD
  assets:cash
`,
    ),
    file(
      'purchases.journal',
      `2025-01-01 Store | Lunch special
  expenses:food:cafe  2.10 USD
  expenses:fees  1.00 USD
  assets:cash

2025-01-02 Store | Lunch split
  expenses:food:cafe  2.11 USD
  expenses:fees  2.10 USD
  assets:cash

2025-01-03 Store North | Lunch out
  expenses:food:cafe  2.10 USD
  assets:cash

2025-01-04 Store | Dinner
  expenses:food:cafe  2.10 USD
  assets:cash
`,
    ),
  ]);
  await expect(page.getByLabel('Filtered totals')).toContainText('13.61 USD');
  await page.getByRole('button', { name: /^Filters/ }).click();
  return (label: string) =>
    label === 'Source file'
      ? page.getByRole('combobox', { name: label, exact: true })
      : page.getByLabel(label, { exact: true });
}

test('a split cannot match an inherited tag and exact amount on different postings', async ({
  page,
}) => {
  const field = await load(page);
  const register = page.getByRole('table', { name: 'Transaction register' });
  const totals = field('Filtered totals');
  await field('Payee').fill('STORE');
  await field('Description').fill('lUnCh');
  await field('Source file').selectOption('purchases.journal');
  await expect(register).toHaveAttribute('aria-rowcount', '3');
  await expect(totals).toContainText('7.31 USD');
  await field('Minimum amount').fill('2.10');
  await field('Maximum amount').fill('2.10');
  await expect(totals).toContainText('4.20 USD');
  await expect(register).toContainText('Lunch split');
  await field('Tag name').fill('team');
  await field('Tag value').fill('Home');
  await expect(totals).toContainText('2.10 USD');
  await expect(register).toHaveAttribute('aria-rowcount', '2');
  await expect(register).toContainText('Lunch special');
  await expect(register).not.toContainText('Lunch split');
  await field('Tag value').fill('home');
  await expect(
    page.getByRole('button', {
      name: 'Filter expenses:food:cafe',
    }),
  ).toHaveCount(0);
  await field('Tag value').fill('Home');
  await expect(totals).toContainText('2.10 USD');
});

test('presets restore advanced restrictions and clear filters resets them', async ({
  page,
}) => {
  const field = await load(page);
  await field('Source file').selectOption('purchases.journal');
  const saved = {
    Payee: 'Store',
    Description: 'Lunch',
    'Exclude account': 'expenses:fees',
    'Minimum amount': '2.10',
    'Maximum amount': '2.11',
    'Tag name': 'team',
    'Tag value': 'Home',
  };
  await field('Exclude account').fill('expenses:food');
  await expect(field('Filtered totals')).toContainText('3.10 USD');
  for (const [name, value] of Object.entries(saved))
    await field(name).fill(value);
  await expect(field('Filtered totals')).toContainText('4.21 USD');
  await openFilters(page);
  await page.locator('.saved-filters > summary').click();
  await field('Filter name').fill('Lunch receipts');
  await page
    .getByRole('button', { name: 'Save current filters', exact: true })
    .click();
  const preset = page.getByRole('button', {
    name: 'Apply saved filter Lunch receipts',
  });
  await expect(preset).toHaveAttribute('aria-pressed', 'true');
  await page
    .getByRole('button', { name: 'Clear filters', exact: true })
    .click();
  await expect(field('Filtered totals')).toContainText('13.61 USD');
  for (const name of [...Object.keys(saved), 'Source file'])
    await expect(field(name)).toHaveValue('');
  await preset.click();
  await expect(field('Filtered totals')).toContainText('4.21 USD');
  await expect(field('Source file')).toHaveValue('purchases.journal');
  for (const [name, value] of Object.entries(saved))
    await expect(field(name)).toHaveValue(value);
});

test('signed bounds match cash and clearing advanced fields keeps text search', async ({
  page,
}) => {
  const field = await load(page);
  await field('Search transactions').fill('Lunch');
  await field('Minimum amount').fill('-3.10');
  await field('Maximum amount').fill('-3.10');
  const register = page.getByRole('table', { name: 'Transaction register' });
  await expect(register).toHaveAttribute('aria-rowcount', '2');
  await expect(register).toContainText('Lunch special');
  await expect(field('Filtered totals')).not.toContainText('3.10 USD');
  await field('Minimum amount').fill('5');
  await expect(field('Minimum amount')).toHaveAttribute('aria-invalid', 'true');
  await expect(register).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear advanced filters' }).click();
  await expect(field('Search transactions')).toHaveValue('Lunch');
  await expect(field('Filtered totals')).toContainText('11.51 USD');
  await expect(register).toHaveAttribute('aria-rowcount', '5');
});

test('narrow filters preserve decimal precision and show both validation errors', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const field = await load(page);
  await field('Minimum amount').fill('2.100000000000000001');
  await expect(field('Filtered totals')).toContainText('2.11 USD');
  await expect(page.getByRole('table')).toContainText('Lunch split');
  await expect(page.getByRole('table')).not.toContainText('expenses:fees');
  await field('Maximum amount').fill('2.10');
  await customDates(page);
  await field('From date').fill('2025-02-01');
  await field('Through date').fill('2025-01-01');
  await expect(page.getByRole('alert')).toContainText('Minimum amount');
  await expect(page.getByRole('alert')).toContainText('From date');
  await expect(field('Filtered totals')).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear amount filter' }).click();
  await expect(page.getByRole('alert')).not.toContainText('Minimum amount');
  await page.getByRole('button', { name: 'Clear dates', exact: true }).click();
  await expect(field('Filtered totals')).toContainText('13.61 USD');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
