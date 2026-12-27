import { openFilters } from './filter-controls';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

async function uploadDemo(page: Page, name: string) {
  const buffer = await readFile(
    new URL('../../packages/examples/' + name, import.meta.url),
  );
  await page.getByLabel('Import journal files').setInputFiles({
    name,
    mimeType: 'text/plain',
    buffer,
  });
}

test('Paisa demo reports only recorded transactions and preserves exact INR amounts', async ({
  page,
}) => {
  await page.goto('./');
  await uploadDemo(page, 'paisa-demo.journal');
  await expect(
    page.getByText('Automatic rules (5) are stored as metadata only.'),
  ).toBeVisible();
  await expect(
    page.getByText(
      'Scheduled templates (1) are excluded from recorded totals.',
    ),
  ).toBeVisible();
  await expect(page.getByLabel('Commodity', { exact: true })).toHaveValue(
    'INR',
  );
  await expect(page.getByLabel('Filtered totals').locator('strong')).toHaveText(
    [
      '23,372,308.66950270 INR',
      '10,944,790.7016 INR',
      '12,427,517.96790270 INR',
      '2,333',
    ],
  );
});

test('hledger demo discloses unit cost rounding and includes virtual expenses', async ({
  page,
}) => {
  await page.goto('./');
  await uploadDemo(page, 'hledger-demo.journal');
  await expect(
    page.getByText(
      'Balance checks rounded the total cost at the cash amount’s precision in 180 transactions',
    ),
  ).toBeVisible();
  await expect(
    page.getByText('Reports include virtual postings.'),
  ).toBeVisible();
  const commodity = page.getByLabel('Commodity', { exact: true });
  await expect(commodity).toHaveValue('USD');
  const totals = page.getByLabel('Filtered totals');
  await expect(totals.locator('strong')).toHaveText([
    '365,071.44 USD',
    '260,911.70 USD',
    '104,159.74 USD',
    '1,032',
  ]);
  await commodity.selectOption({ value: '' });
  await expect(totals).toContainText('583.36');
  await openFilters(page);
  await page.getByRole('checkbox', { name: 'Real postings only' }).check();
  await expect(totals).toContainText('582.36');
});

test('a trailing parenthesized account label stays part of a real posting', async ({
  page,
}) => {
  await page.goto('./');
  const account = 'expenses:reading:books/magazines:news stand (terminal)';
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'news.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      '2025-02-01 News\n  ' + account + '  3.25\n  assets:cash\n',
    ),
  });
  await page.getByRole('button', { name: 'Filter ' + account + ',' }).click();
  await expect(page.getByLabel('Filtered totals')).toContainText('3.25');
  await expect(
    page.getByRole('checkbox', { name: 'Real postings only' }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: '· News', exact: true }).click();
  await expect(page.getByRole('dialog').locator('dl')).toContainText(account);
});
