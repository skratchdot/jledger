import { expect, test } from '@playwright/test';

test('two decades of annual spending drill down within the current dates', async ({
  page,
}) => {
  await page.goto('./#/finances/spending');
  const text =
    'account outings  ; type:X\n' +
    Array.from(
      { length: 21 },
      (_, i) => `${2000 + i}-05-01 Purchase ${i}
  outings:food  ${i === 19 ? '-0.50' : '1.00'} USD
  assets:cash
`,
    ).join('\n');
  await page.getByLabel('Import journal files').setInputFiles({
    name: 'years.journal',
    mimeType: 'text/plain',
    buffer: Buffer.from(text),
  });
  const chart = page.getByRole('region', {
    name: 'Annual spending',
    exact: true,
  });
  const bars = chart.getByRole('button', { name: /^Explore \d{4} spending/ });
  await expect(bars).toHaveCount(20);
  await chart.getByRole('button', { name: 'Earlier years' }).click();
  await expect(bars).toHaveCount(1);
  await expect(bars.first()).toContainText('2000');
  const through = page.getByLabel('Through date', { exact: true });
  await through.fill('2019-07-01');
  const year = chart.getByRole('button', {
    name: 'Explore 2019 spending, -0.50 USD',
  });
  await year.focus();
  await expect(chart).toContainText('-0.50 USD');
  await year.press('Enter');
  await expect(page.getByLabel('From date', { exact: true })).toHaveValue(
    '2019-01-01',
  );
  await expect(through).toHaveValue('2019-07-01');
  await expect(
    page.getByRole('table', { name: 'Transaction register' }),
  ).toHaveAttribute('aria-rowcount', '2');
  await expect(page.getByLabel('Filtered totals')).toContainText('-0.50 USD');
});
