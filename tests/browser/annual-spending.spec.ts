import { openFilters, customDates } from './filter-controls';
import { expect, test } from '@playwright/test';

test('two decades of annual spending drill down within the current dates', async ({
  page,
}) => {
  await page.goto('./#/finances/spending');
  const text =
    'account outings  ; type:X\n' +
    Array.from(
      { length: 21 },
      (_, i) => `${2000 + i}-05-01 Purchase ${i}
  outings:food  ${i === 19 ? '-0.50' : '1.00'} USD
  assets:cash
`,
    ).join('\n');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'years.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(text),
  });
  const chart = page.getByRole('region', {
    name: 'Annual spending',
    exact: true,
  });
  const bars = chart.getByRole('button', { name: /^Explore \d{4} spending/ });
  await expect(bars).toHaveCount(20);
  await chart.getByRole('button', { name: 'Earlier years' }).click();
  await expect(bars).toHaveCount(1);
  await expect(bars.first()).toContainText('2000');
  const through = page.getByLabel('Through date', { exact: true });
  await customDates(page);
  await through.fill('2019-07-01');
  const year = chart.getByRole('button', {
    name: 'Explore 2019 spending, -0.50 USD',
  });
  await year.focus();
  await expect(chart).toContainText('-0.50 USD');
  await year.press('Enter');
  await expect(page.getByLabel('From date', { exact: true })).toHaveValue(
    '2019-01-01',
  );
  await expect(through).toHaveValue('2019-07-01');
  await expect(
    page.getByRole('table', { name: 'Transaction register' }),
  ).toHaveAttribute('aria-rowcount', '2');
  await expect(page.getByLabel('Filtered totals')).toContainText('-0.50 USD');
});

test('stack segments narrow the account and year together and expose children', async ({
  page,
}) => {
  await page.goto('./#/finances/spending');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'stack.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(`account outings  ; type:X
2022-02-01 Lunch
  outings:food:cafe  4 USD
  assets:cash
2022-12-31 Groceries
  outings:food:market  15 USD ; [2023-01-02]
  assets:cash
2023-04-01 Return
  outings:travel  -5 USD
  assets:cash
`),
  });
  const chart = page.getByRole('region', {
    name: 'Annual spending',
    exact: true,
  });
  await expect(
    chart.getByRole('button', { name: /Explore outings:travel in 2023, -5/ }),
  ).toBeVisible();
  await chart
    .getByRole('button', { name: /Explore outings:food in 2023/ })
    .click();
  await openFilters(page);
  await page.getByText('Link to filtered view', { exact: true }).click();
  await expect(page.getByLabel('Filtered view URL')).toHaveValue(
    /account=outings%3Afood/,
  );
  await expect(page.getByLabel('From date', { exact: true })).toHaveValue(
    '2023-01-01',
  );
  await expect(
    chart.getByRole('button', {
      name: /Explore outings:food:market in 2023, 15/,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('table', { name: 'Transaction register' }),
  ).toHaveAttribute('aria-rowcount', '2');
});

test('legend keeps the full range when comparing a branch across years', async ({
  page,
}) => {
  await page.goto('./#/finances/spending');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'legend.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(`2019-01-01 First
  expenses:home:rent  50 USD
  expenses:food  15 USD
  assets:cash
2020-01-01 Second
  expenses:home:rent  70 USD
  assets:cash
`),
  });
  await page
    .getByRole('button', {
      name: 'Filter selected dates by expenses:home',
    })
    .click();
  await expect(
    page.getByRole('button', { name: /Explore expenses:home:rent in/ }),
  ).toHaveCount(2);
  await expect(page.getByLabel('Filtered totals')).toContainText('120.00 USD');
});
