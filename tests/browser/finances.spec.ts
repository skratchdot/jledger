import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('monthly finances respect quote dates and drill into the bank register', async ({
  page,
}) => {
  await page.goto('./');
  const buffer = await readFile(
    new URL(
      '../../packages/core/fixtures/compatibility/statement-household.journal',
      import.meta.url,
    ),
  );
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'statement-household.journal',
    mimeType: 'text/plain',
    buffer,
  });
  await page.getByLabel('Commodity', { exact: true }).selectOption('USD');
  await expect(page.getByRole('table')).toContainText('Transfer');
  await page.getByRole('button', { name: /Finances/ }).click();
  await expect(
    page.getByRole('heading', { name: 'Finances', exact: true }),
  ).toBeVisible();
  const month = page.getByLabel('Statement month');
  await expect(month).toHaveValue('2025-02');
  await page.getByLabel('Reporting commodity').selectOption('USD');
  const net = page.getByRole('region', { name: 'Priced net assets' });
  await expect(net).toContainText('1,615.00 USD');
  await expect(
    page.getByRole('region', { name: 'Cash movement' }),
  ).toContainText('-10.00 USD');

  await month.selectOption('2025-01');
  await expect(net).toContainText('Valuation unavailable');
  await expect(net).toContainText('missing prices');
  await expect(net).not.toContainText('1,615.00 USD');

  await month.selectOption('2025-02');
  await expect(net).toContainText('1,615.00 USD');
  await page
    .getByRole('region', { name: 'Holdings' })
    .getByRole('button', { name: 'View assets:bank', exact: true })
    .click();
  await expect(page.getByRole('button', { name: /Overview/ })).toHaveAttribute(
    'aria-current',
    'page',
  );
  const register = page.getByRole('table');
  await expect(register).toHaveAttribute('aria-rowcount', '2');
  await expect(register).toContainText('Transfer');
  await expect(register).toContainText('50.00 USD');
});

test('mobile holdings page through accounts and clear on invalid replacement', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('./');
  const upload = (text: string) =>
    page.getByLabel('Import journal files').setInputFiles({
      name: 'holdings.journal',
      mimeType: 'text/plain',
      buffer: Buffer.from(text),
    });
  const accounts = Array.from(
    { length: 23 },
    (_, i) => '  assets:bank:' + String(i + 1).padStart(2, '0') + '  1 USD',
  );
  await upload(
    ['2025-02-04 Deposits', ...accounts, '  income:salary', ''].join('\n'),
  );
  await expect(page.getByRole('table')).toContainText('Deposits');
  await page.getByRole('button', { name: /Finances/ }).click();
  const holdings = page.getByRole('region', { name: 'Holdings' });
  const rows = holdings.getByRole('listitem');
  const previous = holdings.getByRole('button', { name: 'Previous holdings' });
  const next = holdings.getByRole('button', { name: 'Next holdings' });
  await expect(rows).toHaveCount(20);
  await expect(previous).toBeDisabled();
  await next.click();
  await expect(rows).toHaveCount(3);
  await expect(next).toBeDisabled();
  await expect(holdings).toContainText('21–23 of 23');
  await previous.click();
  await expect(rows).toHaveCount(20);
  const valuation = page.getByRole('region', { name: 'Priced net assets' });
  await expect(valuation).toContainText('23.00 USD');
  await upload('P 2025-02-04 EUR unknown\n');
  await expect(page.getByRole('alert')).toContainText('holdings.journal:1');
  await expect(holdings).toHaveCount(0);
  await expect(valuation).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Cash movement' })).toHaveCount(
    0,
  );
});

test('statement periods follow posting dates on open and keep a common close across units', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('./');
  const open = (text: string) =>
    page.getByLabel('Import journal files').setInputFiles({
      name: 'periods.journal',
      mimeType: 'text/plain',
      buffer: Buffer.from(text),
    });
  await open(`P 2026-01-01 USD 1.5 CAD
2024-01-01 Open
  assets:cash  20 USD
  equity
2024-05-01 Lunch
  expenses:food  5 USD ; [2/29]
  assets:cash  -5 USD ; [2/29]
2024-04-01 Shares
  assets:fund  2 ABC
  equity
2024-07-01 Shares
  assets:fund  1 ABC
  equity`);
  await expect(page.getByRole('table')).toContainText('Lunch');
  await page.getByRole('button', { name: 'Finances' }).click();
  const month = page.getByLabel('Statement month');
  const unit = page.getByLabel('Reporting commodity');
  const periods = page.getByRole('navigation', { name: 'Statement periods' });
  const previous = periods.getByRole('button', {
    name: 'Previous posting month',
  });
  const next = periods.getByRole('button', { name: 'Next posting month' });
  await expect(month).toHaveValue('2024-02');
  await expect(periods).toContainText('Latest posting in USD · February 2024');
  await expect(
    page.getByRole('region', { name: 'Cash movement' }),
  ).toContainText('15.00 USD');
  await previous.click();
  await expect(month).toHaveValue('2024-01');
  await expect(previous).toBeDisabled();
  await periods.getByText('Latest for commodity').click();
  await next.click();
  await expect(month).toHaveValue('2024-04');
  await periods.getByText('Latest in journal').click();
  await expect(month).toHaveValue('2024-07');
  await expect(next).toBeDisabled();
  await previous.click();
  await unit.selectOption('CAD');
  await expect(month).toHaveValue('2024-04');
  await expect(periods).toContainText('only in prices');
  await expect(periods.getByText('Latest for commodity')).toHaveCount(0);
  await unit.selectOption('USD');
  await expect(month).toHaveValue('2024-04');
  await periods.getByText('Latest for commodity').click();
  await expect(month).toHaveValue('2024-02');
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 375);
  await open('2022-03-01 Deposit\n  assets:bank  5 EUR\n  income');
  await expect(month).toHaveValue('2022-03');
  await expect(unit).toHaveValue('EUR');
  await expect(periods.getByRole('button')).toHaveCount(0);
});
