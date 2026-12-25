import { expect, test } from '@playwright/test';
for (const prefix of ['', 'journal:'])
  test(`wildcards with ${prefix || 'implicit reader'} expand selected files in order and forget previous matches`, async ({
    page,
  }) => {
    await page.goto('./');
    const file = (name: string, text: string) => ({
      name,
      mimeType: 'text/plain',
      buffer: Buffer.from(text),
    });
    const main = file('main.journal', `include ${prefix}month-?.journal\n`);
    const input = page.getByLabel('Import journal files');
    await input.setInputFiles([
      file(
        'month-2.journal',
        '2026-01-01 Lunch\n  expenses:food  3 USD = 5 USD\n  assets:cash',
      ),
      main,
      file(
        'month-1.journal',
        '2026-01-01 Breakfast\n  expenses:food  2 USD\n  assets:cash',
      ),
    ]);
    await expect(
      page.getByText(/Wildcard includes match only selected files/),
    ).toBeVisible();
    await expect(page.getByLabel('Filtered totals')).toContainText('5.00 USD');
    await page.getByRole('button', { name: '· Lunch', exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText('month-2.journal:1');
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await input.setInputFiles(main);
    await expect(page.getByRole('alert')).toContainText('main.journal:1');
    await expect(page.getByRole('table')).toHaveCount(0);
  });
