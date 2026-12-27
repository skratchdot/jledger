import { expect, test, type Page } from '@playwright/test';

async function upload(page: Page, text: string) {
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'tags.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(text),
  });
}

async function activity(page: Page) {
  await page.getByRole('link', { name: 'Activity', exact: true }).click();
  const directory = page.getByRole('region', { name: 'Tag directory' });
  const tag = (pair: string) =>
    directory.getByRole('button', { name: 'Filter tag ' + pair, exact: true });
  return { directory, tag };
}

test('tag counts deduplicate splits and inherited tag drill-down preserves the transaction scope', async ({
  page,
}) => {
  await page.goto('./');
  await upload(
    page,
    `account expenses:food  ; team: Home
2025-01-01 Market earlier
  expenses:food:fruit  8 USD
  assets:cash

2025-02-01 Market split
  expenses:food:fruit  1 USD  ; team: Home
  expenses:food:bread  2 USD
  expenses:fees  4 USD
  assets:cash

2025-02-02 Market lunch
  expenses:food:cafe  5 USD
  assets:cash

2025-02-03 Market other
  expenses:travel  6 USD  ; team: Away
  assets:cash

2025-02-04 Grocer
  expenses:food  7 USD
  assets:cash
`,
  );
  const month = page.getByLabel('Reporting period', { exact: true });
  const search = page.getByLabel('Search transactions');
  const register = page.getByRole('table', { name: 'Transaction register' });
  await month.selectOption('2025-02');
  await search.fill('Market');
  await expect(register).toHaveAttribute('aria-rowcount', '4');
  const { directory, tag } = await activity(page);
  await expect(
    directory.getByRole('button', { name: /^Filter tag / }),
  ).toHaveCount(2);
  await expect(tag('team: Home')).toHaveAccessibleDescription('2 transactions');
  await expect(tag('team: Away')).toHaveAccessibleDescription('1 transaction');
  await tag('team: Home').click();
  await expect(
    page.getByRole('link', { name: 'Overview', exact: true }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(month).toHaveValue('2025-02');
  await expect(search).toHaveValue('Market');
  await expect(page.getByLabel('Tag name', { exact: true })).toHaveValue(
    'team',
  );
  await expect(page.getByLabel('Tag value', { exact: true })).toHaveValue(
    'Home',
  );
  await expect(register).toHaveAttribute('aria-rowcount', '3');
  await expect(register).toContainText('Market lunch');
  await expect(register).toContainText('Market split');
  await expect(page.getByLabel('Filtered totals')).toContainText('8.00 USD');
});

test('empty tag values select only the empty pair, not every value for the name', async ({
  page,
}) => {
  await page.goto('./');
  await upload(
    page,
    `2025-02-01 Missing  ; receipt:
  expenses:food  1 USD
  assets:cash

2025-02-02 Found  ; receipt: paid
  expenses:food  2 USD
  assets:cash
`,
  );
  const register = page.getByRole('table', { name: 'Transaction register' });
  await expect(register).toHaveAttribute('aria-rowcount', '3');
  const { tag } = await activity(page);
  await tag('receipt: empty').click();
  await expect(register).toHaveAttribute('aria-rowcount', '2');
  await expect(register).toContainText('Missing');
  await expect(register).not.toContainText('Found');
  await expect(page.getByLabel('Filtered totals')).toContainText('1.00 USD');
});

test('mobile tag paging and local search leave the register intact and clear on invalid replacement', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('./');
  const text = Array.from(
    { length: 13 },
    (_, i) =>
      `2025-03-01 Purchase ${i}  ; project: Unit${String(i).padStart(2, '0')}\n  expenses:food  1 USD\n  assets:cash\n`,
  ).join('\n');
  await upload(page, text);
  const register = page.getByRole('table', { name: 'Transaction register' });
  await expect(register).toHaveAttribute('aria-rowcount', '14');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  const { directory, tag } = await activity(page);
  const tags = directory.getByRole('button', { name: /^Filter tag / });
  const previous = directory.getByRole('button', { name: 'Previous tags' });
  const next = directory.getByRole('button', { name: 'Next tags' });
  await expect(tags).toHaveCount(10);
  await expect(previous).toBeDisabled();
  await next.click();
  await expect(tags).toHaveCount(3);
  await expect(next).toBeDisabled();
  await previous.click();
  await expect(tags).toHaveCount(10);
  await next.click();
  await expect(tags).toHaveCount(3);
  const search = directory.getByLabel('Search tags');
  await search.fill('Unit00');
  await expect(tags).toHaveCount(1);
  await expect(tag('project: Unit00')).toBeVisible();
  await expect(register).toHaveAttribute('aria-rowcount', '14');
  await search.clear();
  await expect(tags).toHaveCount(10);
  await upload(page, 'P 2025-03-01 EUR unknown\n');
  await expect(page.getByRole('alert')).toContainText('tags.journal:1');
  await expect(directory).toHaveCount(0);
  await expect(register).toHaveCount(0);
});
