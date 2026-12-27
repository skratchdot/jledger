import { test, expect } from '@playwright/test';
import { openFilters } from './filter-controls';

const journal = {
  name: 'sample.journal',
  mimeType: 'text/plain',
  buffer: Buffer.from(
    '2026-02-04 ! Lunch\n  expenses:food  9 USD\n  assets:cash\n',
  ),
};

test('mobile register is visible before scrolling and keeps collapsed criteria discoverable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./#/activity/transactions');
  await page.getByLabel('Import journal files').setInputFiles(journal);
  const row = page.getByRole('button', { name: /Lunch/ });
  await expect(row).toBeInViewport({ ratio: 1 });
  const toggle = page.getByRole('button', { name: /^Filters/ });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByLabel('From date')).toBeHidden();
  await openFilters(page);
  await page.getByLabel('Status', { exact: true }).selectOption('!');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveText('Filters (1)');
  await expect(page.getByLabel('Active filters')).toContainText(
    'Status: Pending',
  );
  await page
    .getByRole('button', { name: 'Clear filters', exact: true })
    .click();
  await expect(toggle).toHaveText('Filters');
  await page.getByRole('button', { name: 'Undo filter change' }).click();
  await expect(toggle).toHaveText('Filters (1)');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Import journals', exact: true })
    .click();
  await chooser;
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('skip link, panel escape and multi-file close preserve context', async ({
  page,
}) => {
  await page.goto('./');
  await page
    .getByLabel('Import journal files')
    .setInputFiles([journal, { ...journal, name: 'second.journal' }]);
  await expect(page.getByText(/2 journals open/)).toBeVisible();
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await skip.focus();
  await skip.press('Enter');
  await expect(page.locator('h1')).toBeFocused();
  await openFilters(page);
  await page.getByLabel('Payee', { exact: true }).press('Escape');
  await expect(
    page.getByRole('button', { name: 'Filters', exact: true }),
  ).toBeFocused();
  const close = page.getByRole('button', {
    name: 'Close journals',
    exact: true,
  });
  page.once('dialog', (dialog) => dialog.dismiss());
  await close.click();
  await expect(page.getByText(/2 journals open/)).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await close.click();
  await expect(page.getByText('Explore sample journal')).toBeVisible();
});
