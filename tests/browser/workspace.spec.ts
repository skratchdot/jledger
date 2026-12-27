import { openFilters } from './filter-controls';
import { expect, test, type Page } from '@playwright/test';

const nav = (page: Page) => page.getByRole('navigation', { name: 'Workspace' });
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const loadJournal = (page: Page) =>
  page.getByLabel('Import journal files').setInputFiles({
    name: 'private.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(`2024-05-01 A&B
  expenses:food  4 USD
  assets:bank
2024-05-02 Other
  expenses:rent  42 USD
  assets:bank
`),
  });

test('sidebar pages survive navigation and reload at the deployment base', async ({
  page,
}) => {
  await page.goto('./');
  await loadJournal(page);
  await expect(page.getByRole('table')).toContainText('A&B');
  await nav(page).getByRole('link', { name: 'Activity', exact: true }).click();
  await nav(page).getByRole('link', { name: 'Transactions' }).click();
  await expect(page).toHaveURL(/#\/activity\/transactions$/);
  await expect(heading(page)).toHaveText('Transactions');
  await nav(page).getByRole('link', { name: 'Reports', exact: true }).click();
  await nav(page).getByRole('link', { name: 'Custom reports' }).click();
  await expect(heading(page)).toHaveText('Custom reports');
  await page.goBack();
  await expect(heading(page)).toHaveText('Reports');
  await page.goBack();
  await expect(page.getByRole('table')).toContainText('A&B');
  await page.goForward();
  await nav(page).getByRole('link', { name: 'Balance sheet' }).click();
  await expect(
    page.getByRole('region', { name: 'Balance sheet' }),
  ).toBeVisible();
  await page.reload();
  await expect(heading(page)).toHaveText('Balance sheet');
  await loadJournal(page);
  await expect(
    page.getByRole('region', { name: 'Balance sheet' }),
  ).toBeVisible();
});

test('filtered bookmarks restore on import and keep journal filenames out', async ({
  page,
}) => {
  await page.goto(
    './#/activity/transactions?account=expenses%3Afood&commodity=USD',
  );
  await loadJournal(page);
  const table = page.getByRole('table', { name: 'Transaction register' });
  await expect(table).toHaveAttribute('aria-rowcount', '2');
  await expect(table).toContainText('A&B');
  await page.getByLabel('Search transactions').fill('A&B');
  await openFilters(page);
  await page.getByText('Link to filtered view', { exact: true }).click();
  const url = await page.getByLabel('Filtered view URL').inputValue();
  expect(url).toContain('query=A%26B');
  expect(url).not.toContain('private.journal');
  await page.goto(url);
  await page.reload();
  await loadJournal(page);
  await expect(page.getByLabel('Search transactions')).toHaveValue('A&B');
  await expect(table).toHaveAttribute('aria-rowcount', '2');
});
test('narrow sidebar exposes every planned page without overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('./');
  for (const [section, count] of Object.entries({
    activity: 4,
    finances: 4,
    accounts: 4,
    investments: 4,
    reports: 4,
    journal: 3,
    settings: 4,
  })) {
    await page.getByRole('button', { name: 'Open navigation' }).click();
    await nav(page)
      .getByRole('button', { name: 'Expand ' + section + ' pages' })
      .click();
    const links = nav(page).locator('.workspace-links a');
    await expect(links).toHaveCount(count);
    const title = (await links.last().innerText()).trim();
    await links.last().click();
    await expect(nav(page)).toBeHidden();
    await expect(heading(page)).toHaveText(title);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
});

test('offline bookmarks keep the destination and release imported data', async ({
  page,
  context,
}) => {
  await page.goto('./#/finances/spending');
  await loadJournal(page);
  await expect(page.getByLabel('Filtered totals')).toContainText('46.00 USD');
  const more = page.locator('.filter-toggle');
  await openFilters(page);
  const saved = page.locator('.saved-filters summary');
  const first = await more.boundingBox();
  const second = await saved.boundingBox();
  expect(
    first!.x + first!.width <= second!.x ||
      first!.y + first!.height <= second!.y,
  ).toBeTruthy();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await expect(heading(page)).toHaveText('Spending');
  await expect(page.getByText('Explore sample journal')).toBeVisible();
  await expect(page.getByText('private.journal')).toHaveCount(0);
  await nav(page).getByRole('link', { name: 'Settings', exact: true }).click();
  await nav(page).getByRole('link', { name: 'Privacy', exact: true }).click();
  await expect(heading(page)).toHaveText('Privacy');
});

test('navigation dismisses and switches layouts at the mobile breakpoint', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await page.goto('./');
  const menu = page.getByRole('button', { name: 'Open navigation' });
  await expect(menu).toBeVisible();
  await expect(nav(page)).toBeHidden();
  await menu.press('Enter');
  await expect(nav(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await menu.click();
  await page.getByRole('button', { name: 'Close navigation' }).click();
  await expect(nav(page)).toBeHidden();
  await menu.click();
  await page.mouse.click(5, 200);
  await expect(nav(page)).toBeHidden();
  await menu.click();
  await page.setViewportSize({ width: 701, height: 600 });
  await expect(menu).toBeHidden();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(nav(page)).toBeVisible();
  await page.setViewportSize({ width: 700, height: 600 });
  await expect(menu).toBeVisible();
  await expect(nav(page)).toBeHidden();
});

test('empty journal views offer one file picker in the main area', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./#/accounts');
  const main = page.getByRole('main');
  await expect(
    main.getByRole('heading', { name: 'Open a journal' }),
  ).toBeVisible();
  await expect(
    main.getByRole('button', { name: /Import journals/ }),
  ).toHaveCount(0);
  const picker = page.waitForEvent('filechooser');
  await main.getByRole('button', { name: 'Choose journal files' }).click();
  expect((await picker).isMultiple()).toBe(true);
  await main.getByRole('button', { name: 'Explore sample journal' }).click();
  await expect(
    main.getByRole('button', { name: 'Close journals' }),
  ).toBeVisible();
  await expect(
    main.getByRole('button', { name: /Import journals/ }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(
    page
      .getByRole('dialog')
      .getByRole('button', { name: 'Import journals', exact: true }),
  ).toBeVisible();
});
