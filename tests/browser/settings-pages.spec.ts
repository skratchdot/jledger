import { expect, test, type Page } from '@playwright/test';

const openPage = (page: Page, name: string) =>
  page
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name, exact: true })
    .click();

const loadFile = (page: Page, item = 'Lunch') =>
  page.getByLabel('Import journal files').setInputFiles({
    name: 'example.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      '2024-05-01 ' + item + '\n  expenses:food  4 USD\n  assets:bank\n',
    ),
  });

test('general preferences show session details and hide sidebar names without closing files', async ({
  page,
}) => {
  await page.goto('./#/settings/general');
  const session = page.getByRole('region', { name: 'Current session' });
  await expect(session).toContainText('No files open');
  await loadFile(page);
  await expect(session).toContainText('On this device');
  const listed = page.locator('.sidebar').getByText('example.journal');
  await expect(listed).toBeVisible();
  await page.getByLabel('Show file names in the sidebar').uncheck();
  await page.getByLabel('Allow drag and drop').uncheck();
  await expect(listed).toHaveCount(0);
  await openPage(page, 'Appearance');
  await openPage(page, 'General');
  await expect(page.getByLabel('Allow drag and drop')).not.toBeChecked();
  await page.getByRole('button', { name: 'Reset all preferences' }).click();
  await expect(page.getByLabel('Allow drag and drop')).toBeChecked();
  await expect(listed).toBeVisible();
  await session.getByRole('link', { name: 'View open files' }).click();
  await expect(
    page.getByRole('button', { name: 'example.journal' }),
  ).toBeVisible();
});

test('appearance applies immediately on a narrow screen and clears on refresh', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('./#/settings/appearance');
  const example = page.getByText('Example transactions');
  const before = await example.evaluate((node) => getComputedStyle(node).color);
  await page.getByLabel('Larger text').check();
  await page.getByLabel('Higher contrast').check();
  await expect(example).toHaveCSS('font-size', '15px');
  await expect(example).not.toHaveCSS('color', before);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await openPage(page, 'Defaults');
  await expect(page.getByLabel('Start page')).toHaveCSS('font-size', '16px');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.reload();
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await openPage(page, 'Appearance');
  await expect(page.getByLabel('Larger text')).not.toBeChecked();
  await expect(page.getByLabel('Higher contrast')).not.toBeChecked();
});

test('report defaults apply on Overview imports and preserve explicit destinations', async ({
  page,
}) => {
  await page.goto('./#/settings/defaults');
  await page.getByLabel('Start page').selectOption('/finances/spending');
  await page.getByLabel('Spending display').selectOption('tables');
  await page.getByLabel('Include subaccounts').uncheck();
  await openPage(page, 'Overview');
  await expect(page.getByText('Explore sample journal')).toBeVisible();
  await loadFile(page);
  await expect(page).toHaveURL(/#\/finances\/spending$/);
  await expect(
    page.getByRole('button', { name: 'Tables', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page
    .getByRole('navigation', { name: 'Workspace' })
    .getByRole('link', { name: /^Accounts/ })
    .click();
  await expect(page.getByLabel('Include subaccounts')).not.toBeChecked();
  await openPage(page, 'Activity');
  await openPage(page, 'Transactions');
  await loadFile(page, 'Dinner');
  await expect(
    page.getByRole('table', { name: 'Transaction register' }),
  ).toContainText('Dinner');
  await expect(page).toHaveURL(/#\/activity\/transactions$/);
});
