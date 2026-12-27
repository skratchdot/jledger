import { openFilters } from './filter-controls';
import { expect, test, type Page } from '@playwright/test';

async function openJournal(page: Page) {
  await page.goto('./');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'archive.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(`1999-12-31 ! Market prior
  expenses:food  1 USD
  assets:cash

2000-01-30 ! Market outside
  expenses:food  2 USD
  assets:cash

2000-01-31 ! Market boundary
  expenses:food  4 USD
  assets:cash

2000-01-31 * Insurance
  expenses:home  8 USD  ; date:2000-02-29
  assets:cash

2001-03-02 ! Market abroad
  expenses:food  16 EUR
  assets:bank
`),
  });
  const commodity = page.getByLabel('Commodity', { exact: true });
  await commodity.selectOption('USD');
  await expect(page.getByLabel('Filtered totals')).toContainText('15.00 USD');
  const choose = (label: string) =>
    page
      .getByLabel('Reporting period', { exact: true })
      .selectOption({ label });
  const bounds = async (from: string, through: string, selection = '') => {
    await expect(page.getByLabel('From date', { exact: true })).toHaveValue(
      from,
    );
    await expect(page.getByLabel('Through date', { exact: true })).toHaveValue(
      through,
    );
    await expect(
      page.getByLabel('Reporting period', { exact: true }),
    ).toHaveValue(selection);
  };
  const register = page.getByRole('table', { name: 'Transaction register' });
  return { choose, bounds, commodity, register };
}

test('archived periods use the latest effective posting even outside search and status filters', async ({
  page,
}) => {
  const { choose, bounds, register } = await openJournal(page);
  const search = page.getByLabel('Search transactions');
  const status = page.getByLabel('Status', { exact: true });
  await search.fill('Market');
  await openFilters(page);
  await status.selectOption('!');
  await expect(register).toHaveAttribute('aria-rowcount', '4');
  await choose('Latest month');
  await bounds('2000-02-01', '2000-02-29', '2000-02');
  await expect(register).toHaveAttribute('aria-rowcount', '1');
  await choose('Last 30 days');
  await bounds('2000-01-31', '2000-02-29', 'Last 30 days');
  await expect(register).toHaveAttribute('aria-rowcount', '2');
  await expect(register).toContainText('Market boundary');
  await choose('Year to date');
  await bounds('2000-01-01', '2000-02-29', 'Year to date');
  await expect(register).toHaveAttribute('aria-rowcount', '3');
  await expect(register).toContainText('Market outside');
  await page.getByRole('button', { name: 'Undo filter change' }).click();
  await bounds('2000-01-31', '2000-02-29', 'Last 30 days');
  await page.getByRole('button', { name: 'Redo filter change' }).click();
  await bounds('2000-01-01', '2000-02-29', 'Year to date');
  await choose('All dates');
  await bounds('', '');
  await expect(search).toHaveValue('Market');
  await expect(status).toHaveValue('!');
  await expect(register).toHaveAttribute('aria-rowcount', '4');
  await expect(register).toContainText('Market prior');
});

test('mobile Activity and Accounts keep dates until a shortcut uses the new commodity', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const { choose, bounds, commodity, register } = await openJournal(page);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('link', { name: 'Activity', exact: true }).click();
  await choose('Latest month');
  await bounds('2000-02-01', '2000-02-29', '2000-02');
  await expect(register).toContainText('posted 2000-02-29');
  await commodity.selectOption('EUR');
  await expect(page.locator('optgroup').first()).toHaveAttribute(
    'label',
    'Latest EUR posting · 2001-03-02',
  );
  await expect(register).toHaveAttribute('aria-rowcount', '1');
  await bounds('2000-02-01', '2000-02-29', '2000-02');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('link', { name: /Accounts/ }).click();
  await choose('Latest month');
  await bounds('2001-03-01', '2001-03-31', '2001-03');
  await expect(register).toContainText('Market abroad');
  await choose('Last 30 days');
  await bounds('2001-02-01', '2001-03-02', 'Last 30 days');
  await expect(commodity).toHaveValue('EUR');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
