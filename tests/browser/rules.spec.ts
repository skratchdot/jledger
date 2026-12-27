import { expect, test } from '@playwright/test';
test('rule diagnostics replace prior reports and distinguish scheduled activity from automatic fees', async ({
  page,
}) => {
  await page.goto('./');
  const sale = '2026-01-01 Lunch\n  expenses:food  10 USD\n  assets:cash\n';
  const upload = (text: string) =>
    page.getByLabel('Import journal files').setInputFiles({
      name: 'rules.journal',
      mimeType: 'text/plain',
      buffer: Buffer.from(text),
    });
  await upload(sale);
  await expect(page.getByLabel('Filtered totals')).toContainText('10.00 USD');
  await upload(
    sale +
      '= expenses\n  expenses:fee  1 USD\n  assets:cash  -1 USD\n~ monthly\n  expenses:rent  20 USD\n  assets:cash\n',
  );
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('rules.journal:4');
  await expect(alert).toContainText('Automatic posting rules');
  await expect(alert).toContainText('rules.journal:7');
  await expect(alert).toContainText('Periodic templates');
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByLabel('Filtered totals')).toHaveCount(0);
});
