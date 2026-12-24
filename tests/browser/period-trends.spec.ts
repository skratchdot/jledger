import { expect, test } from '@playwright/test';

test('income and savings trends preserve exact year totals and drill into deficits', async ({
  page,
}) => {
  await page.goto('./#/finances/income');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'periods.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(`2022-12-31 Work
  revenue:contract  -300.01 USD
  assets:cash
2023-01-01 Food
  expenses:food  15.20 USD
  assets:cash
2023-02-01 Work
  revenue:contract  -10.10 USD
  assets:cash
`),
  });
  await page.getByRole('button', { name: 'Yearly', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Explore 2022 net income, 300.01 USD' }),
  ).toBeVisible();
  await page.goto('./#/finances/savings');
  await page.getByRole('button', { name: 'Yearly', exact: true }).click();
  await page
    .getByRole('button', { name: 'Explore 2023 net savings, -5.10 USD' })
    .click();
  await expect(page.getByLabel('From date', { exact: true })).toHaveValue(
    '2023-01-01',
  );
  await page
    .getByRole('button', { name: 'Explore 2023-01 net savings, -15.20 USD' })
    .click();
  await expect(page.getByLabel('Through date', { exact: true })).toHaveValue(
    '2023-01-31',
  );
});

test('journal checks link to files and their readable source', async ({
  page,
}) => {
  await page.goto('./#/journal/diagnostics');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'review.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from('2022-12-31 Work\n  revenue  -30 USD\n  assets:cash\n'),
  });
  await page.getByRole('link', { name: /Review files/ }).click();
  await page
    .getByRole('button', { name: 'review.journal', exact: true })
    .click();
  await page.getByLabel('Wrap lines').uncheck();
  await expect(page.getByLabel('Journal lines')).toContainText(
    '2022-12-31 Work',
  );
});
