import { expect, test } from '@playwright/test';

test('declared years flow through selected includes, exact reports and source explanations', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto('./');
  const root =
    'Y2024 ; annual journal\ninclude february.journal\n3/1 Refund\n  expenses:coffee  -0.05 USD\n  assets:cash\n\nY 2025\n1/1 * Next year salary\n  assets:cash  10 USD\n  income:salary\n';
  const child =
    '2/28 * Start\n  expenses:food  0.10 USD\n  assets:cash\n\n2/29 ! Leap coffee\n  expenses:coffee  0.20 USD\n  assets:cash\n\nyear 2028\n2/29 Child future\n  expenses:food  0.30 USD\n  assets:cash\n';
  await page.getByLabel('Import journal files').setInputFiles([
    { name: 'root.journal', mimeType: 'text/plain', buffer: Buffer.from(root) },
    {
      name: 'february.journal',
      mimeType: 'text/plain',
      buffer: Buffer.from(child),
    },
  ]);
  await expect(page.getByLabel('Filtered totals')).toContainText('0.55 USD');
  await expect(page.getByLabel('Filtered totals')).toContainText('10.00 USD');
  await page
    .getByLabel('Reporting period', { exact: true })
    .selectOption('2024-02');
  await expect(page.getByLabel('Filtered totals')).toContainText('0.30 USD');
  await expect(page.getByRole('table')).toHaveAttribute('aria-rowcount', '3');
  await page
    .getByRole('button', { name: '! Leap coffee', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toContainText(
    'Transaction date 2024-02-29',
  );
  await expect(page.getByRole('dialog')).toContainText(
    'Year 2024 supplied by root.journal:1.',
  );
  await expect(page.getByRole('dialog').locator('pre')).toContainText(
    '2/29 ! Leap coffee',
  );
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page
    .getByLabel('Reporting period', { exact: true })
    .selectOption('2024-03');
  await expect(page.getByLabel('Filtered totals')).toContainText('-0.05 USD');
  await expect(page.getByRole('table')).toContainText('Refund');
  await page
    .getByLabel('Reporting period', { exact: true })
    .selectOption('2028-02');
  await expect(page.getByLabel('Filtered totals')).toContainText('0.30 USD');
  await page
    .getByRole('button', { name: '· Child future', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toContainText(
    'Year 2028 supplied by february.journal:9.',
  );
  expect(
    requests.every(
      (request) =>
        new URL(request).hostname === '127.0.0.1' &&
        !/root\.journal|february\.journal/.test(request),
    ),
  ).toBe(true);
});

test('yearless headers use the local import year and invalid secondary dates still block reports', async ({
  page,
}) => {
  await page.goto('./');
  const text =
    '2024-12-31 Explicit\n  expenses:food  1 USD\n  assets:cash\n\n1/2 Missing year\n  expenses:food  1 USD\n  assets:cash\n';
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'year.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from('Y2024\n' + text),
  });
  await expect(page.getByLabel('Filtered totals')).toContainText('2.00 USD');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'year.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(text),
  });
  const year = await page.evaluate(() => new Date().getFullYear());
  await expect(page.getByText(/Dates without a year use/)).toContainText(
    String(year),
  );
  await page
    .getByRole('button', { name: '· Missing year', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toContainText(
    'Transaction date ' + year + '-01-02',
  );
  await expect(page.getByRole('dialog')).toContainText(
    'local calendar at import',
  );
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'year.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'Y2024\n2/29 Partial posting\n  expenses:food  1 USD ; [3/1=2/30]\n  assets:cash',
    ),
  });
  await expect(page.getByRole('alert')).toContainText('posting-date');
  await expect(page.getByRole('table')).toHaveCount(0);
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'year.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from('Y2024\n' + text),
  });
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('table')).toContainText('2024-01-02');
  await expect(page.getByRole('table')).toContainText('2024-12-31');
});

test('each include applies its own date context and opens the right transaction', async ({
  page,
}) => {
  await page.goto('./');
  const file = (name: string, text: string) => ({
    name,
    mimeType: 'text/plain',
    buffer: Buffer.from(text),
  });
  await page
    .getByLabel('Import journal files')
    .setInputFiles([
      file(
        'root.journal',
        'Y2024\ninclude fees.journal\nY2025\ninclude ./fees.journal\n',
      ),
      file(
        'fees.journal',
        '1/2 Fee\n  expenses:fees  2.50 USD\n  assets:cash\n',
      ),
    ]);
  await expect(page.getByLabel('Filtered totals')).toContainText('5.00 USD');
  await expect(page.getByText(/Dates without a year use/)).toHaveCount(0);
  for (const [year, line] of [
    ['2024', 1],
    ['2025', 3],
  ] as const) {
    await page
      .getByLabel('Reporting period', { exact: true })
      .selectOption(year + '-01');
    await expect(page.getByLabel('Filtered totals')).toContainText('2.50 USD');
    await page.getByRole('button', { name: '· Fee', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Transaction date ' + year + '-01-02');
    await expect(dialog).toContainText('root.journal:' + line);
    await expect(dialog.locator('pre')).toContainText('1/2 Fee');
    await page.getByRole('button', { name: 'Close', exact: true }).click();
  }
});
