import { expect, test, type Page } from '@playwright/test';

const file = (name: string, text: string) => ({
  name,
  mimeType: 'text/plain',
  buffer: Buffer.from(text),
});
const comments = (n: number) =>
  Array.from({ length: n }, (_, i) => '; Note ' + (i + 1) + '\n').join('');
const source = (page: Page) =>
  page.getByRole('region', { name: 'Journal source' });
const lines = (page: Page) =>
  source(page)
    .getByRole('list', { name: 'Journal lines' })
    .getByRole('listitem');
async function openJournal(page: Page) {
  await page
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name: 'Journal', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Journal', exact: true }),
  ).toBeVisible();
}

test('mobile Journal pages through read-only lines and discards replaced sources', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('./');
  const upload = page.getByLabel('Import journal files');
  await upload.setInputFiles([
    file('main.journal', 'include archive.journal\n'),
    file(
      'archive.journal',
      comments(124) +
        '2025-01-01 Supplies\n  expenses:home  5 USD\n  assets:cash\n',
    ),
  ]);
  await expect(page.getByRole('table')).toContainText('Supplies');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await openJournal(page);
  const browser = source(page);
  const rows = lines(page);
  const select = browser.getByRole('combobox', {
    name: 'Journal file',
    exact: true,
  });
  await select.selectOption({ label: 'archive.journal' });
  await expect(rows).toHaveCount(50);
  await expect(rows.first()).toHaveAttribute('data-line', '1');
  await expect(rows.last().locator('code')).toHaveText('; Note 50');
  await expect(browser.locator('textarea,[contenteditable=true]')).toHaveCount(
    0,
  );
  const next = browser.getByRole('button', { name: 'Next page' });
  const previous = browser.getByRole('button', { name: 'Previous page' });
  await expect(previous).toBeDisabled();
  await next.click();
  await expect(rows.first()).toHaveAttribute('data-line', '51');
  await expect(rows.last().locator('code')).toHaveText('; Note 100');
  await previous.click();
  await expect(rows.first().locator('code')).toHaveText('; Note 1');
  await browser.getByLabel('Line number', { exact: true }).fill('126');
  await browser.getByRole('button', { name: 'Go', exact: true }).click();
  const posting = browser.locator('li[data-line="126"]');
  await expect(posting).toHaveAttribute('aria-current', 'location');
  await expect(posting.locator('code')).toHaveJSProperty(
    'textContent',
    '  expenses:home  5 USD',
  );
  await expect(next).toBeDisabled();
  await upload.setInputFiles(
    file(
      'new.journal',
      '2025-01-02 Fare\n  expenses:bus  2 USD\n  assets:cash\n',
    ),
  );
  await expect(select.locator('option')).toHaveCount(1);
  await expect(select.locator('option')).toHaveText('new.journal');
  await expect(rows.first().locator('code')).toHaveText('2025-01-02 Fare');
  await expect(browser).not.toContainText('Supplies');
  await expect(posting).toHaveCount(0);
});

test('transaction detail opens its source and file drill-down keeps other filters', async ({
  page,
}) => {
  await page.goto('./');
  await page
    .getByLabel('Import journal files')
    .setInputFiles([
      file(
        'main.journal',
        'include child.journal\n2025-01-02 Lunch nearby\n  expenses:food  4 USD\n  assets:cash\n',
      ),
      file(
        'child.journal',
        comments(54) +
          '2025-01-03 Lunch away\n  expenses:food  3 USD\n  assets:cash\n2025-01-04 Dinner\n  expenses:food  7 USD\n  assets:cash\n',
      ),
    ]);
  const search = page.getByLabel('Search transactions');
  const register = page.getByRole('table', { name: 'Transaction register' });
  await expect(register).toContainText('Dinner');
  await search.fill('Lunch');
  await expect(register).toHaveAttribute('aria-rowcount', '3');
  await page.getByRole('button', { name: '· Lunch away', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Open in Journal' }).click();
  await expect(dialog).toHaveCount(0);
  const browser = source(page);
  await expect(browser.locator('option:checked')).toHaveText('child.journal');
  await expect(browser.locator('li[data-line="55"]')).toHaveAttribute(
    'aria-current',
    'location',
  );
  const filterButton = browser.getByRole('button', {
    name: 'Filter transactions',
  });
  await expect(filterButton).toHaveCSS('color', 'rgb(255, 255, 255)');
  await filterButton.click();
  await expect(
    page.getByRole('link', { name: 'Overview', exact: true }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(search).toHaveValue('Lunch');
  await page.getByText('More filters', { exact: true }).click();
  await expect(
    page.getByRole('combobox', { name: 'Source file', exact: true }),
  ).toHaveValue('child.journal');
  await expect(register).toHaveAttribute('aria-rowcount', '2');
  await expect(register).toContainText('Lunch away');
  await expect(page.getByLabel('Filtered totals')).toContainText('3.00 USD');
});

test('invalid journals allow a diagnostic jump but never expose partial reports', async ({
  page,
}) => {
  await page.goto('./');
  await page
    .getByLabel('Import journal files')
    .setInputFiles([
      file(
        'main.journal',
        'include broken.journal\n2025-01-02 Valid\n  expenses:food  4 USD\n  assets:cash\n',
      ),
      file('broken.journal', comments(54) + 'P 2025-01-01 EUR unknown\n'),
    ]);
  await expect(page.getByRole('alert')).toContainText('broken.journal:55');
  await openJournal(page);
  await page
    .getByRole('button', { name: 'Go to broken.journal:55', exact: true })
    .click();
  const browser = source(page);
  await expect(browser.locator('option:checked')).toHaveText('broken.journal');
  const line = browser.locator('li[data-line="55"]');
  await expect(line).toHaveAttribute('aria-current', 'location');
  await expect(line.locator('code')).toHaveText('P 2025-01-01 EUR unknown');
  await expect(
    browser
      .getByRole('button', { name: 'Filter transactions' })
      .and(browser.locator(':enabled')),
  ).toHaveCount(0);
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByLabel('Filtered totals')).toHaveCount(0);
});
