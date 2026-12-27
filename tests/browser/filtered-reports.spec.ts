import { customDates } from './filter-controls';
import { expect, test } from '@playwright/test';
const file = (text: string) => ({
  name: 'results.journal',
  mimeType: 'text/plain',
  buffer: Buffer.from(text),
});

test('income statement compares prior periods and drills into declared income accounts', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('./#/reports/income-statement');
  await page.getByLabel('Import journal files').setInputFiles(
    file(`account wages  ; type:R
account daily  ; type:X
2024-01-04 Pay
  wages:main  -100 USD
  assets:cash
2024-01-05 Fare
  daily:train  10 USD
  assets:cash
2024-02-05 Salary
  wages:main  -120 USD
  assets:cash
2024-02-06 Travel
  daily:train  35 USD
  assets:cash
2024-02-07 Refund
  daily:train  -0.30 USD
  assets:cash
`),
  );
  const statement = page.getByRole('table', { name: 'Income statement' });
  await expect(statement).toContainText('175.30 USD');
  const month = page.getByLabel('Reporting period', { exact: true });
  await month.selectOption('2024-02');
  await expect(statement).toContainText('85.30 USD');
  await expect(statement).toContainText('-4.70 USD');
  await expect(statement).toContainText('90.00 USD');
  await page.getByRole('button', { name: 'Explore previous period' }).click();
  await expect(month).toHaveValue('2024-01');
  await page.getByRole('button', { name: 'Filter account wages:main' }).click();
  await expect(statement).toContainText('100.00 USD');
  const register = page.getByRole('table', { name: 'Transaction register' });
  await expect(register).toHaveAttribute('aria-rowcount', '2');
  await expect(register).toContainText('Pay');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test('custom reports bound and reorder exact totals and preserve partial dates on drill-down', async ({
  page,
}) => {
  await page.goto('./#/reports/custom');
  const journal = Array.from(
    { length: 14 },
    (_, i) => `${2010 + i}-02-12 Item ${i}
  expenses:cost-${i}  9007199254740993.${String(i).padStart(2, '0')} USD
  assets:cash
`,
  ).join('\n');
  await page.getByLabel('Import journal files').setInputFiles(file(journal));
  const builder = page.getByRole('region', { name: 'Custom report controls' });
  const group = builder.getByRole('combobox', { name: 'Group by' });
  await expect(group).toHaveValue('Year');
  await group.selectOption('Account');
  const spending = page.getByRole('table', { name: 'Spending by account' });
  await expect(spending.getByRole('row')).toHaveCount(13);
  await expect(spending.getByRole('row').nth(1)).toContainText(
    '9,007,199,254,740,993.13 USD',
  );
  await builder.getByRole('combobox', { name: 'Order' }).selectOption('asc');
  await expect(spending.getByRole('row').nth(1)).toContainText(
    '9,007,199,254,740,993.00 USD',
  );
  await page
    .getByRole('region', { name: 'Spending by account' })
    .getByRole('button', { name: 'Next' })
    .click();
  await expect(spending.getByRole('row')).toHaveCount(3);
  await builder
    .getByRole('combobox', { name: 'Measure' })
    .selectOption('surplus');
  await expect(group).toHaveValue('Month');
  const through = page.getByLabel('Through date', { exact: true });
  await customDates(page);
  await through.fill('2023-02-16');
  await builder.getByLabel('Show bars').uncheck();
  await group.selectOption('Year');
  const surplus = page.getByRole('table', { name: 'Net surplus by year' });
  await expect(surplus.locator('.report-line-track')).toHaveCount(0);
  await surplus.getByRole('button', { name: 'Filter year 2010' }).click();
  await expect(through).toHaveValue('2010-12-31');
  await expect(surplus).toContainText('-9,007,199,254,740,993.00 USD');
  await page.getByRole('button', { name: 'Undo filter change' }).click();
  await expect(through).toHaveValue('2023-02-16');
  await builder.getByRole('combobox', { name: 'Order' }).selectOption('desc');
  await surplus.getByRole('button', { name: 'Filter year 2023' }).click();
  await expect(page.getByLabel('From date', { exact: true })).toHaveValue(
    '2023-01-01',
  );
  await expect(through).toHaveValue('2023-02-16');
});
