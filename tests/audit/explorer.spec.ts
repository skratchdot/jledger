import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';

const revision = execFileSync('git', ['rev-parse', 'HEAD'], {
  encoding: 'utf8',
}).trim();
for (const [device, width, height] of [
  ['desktop', 1440, 900],
  ['mobile', 390, 844],
] as const) {
  test.describe(device, () => {
    test.use({
      viewport: { width, height },
      isMobile: device === 'mobile',
      hasTouch: device === 'mobile',
    });
    test('capture journal states', async ({ page }, info) => {
      const capture = async (state: string) => {
        await page.evaluate(() =>
          document.fonts.ready.then(() => window.scrollTo(0, 0)),
        );
        await page.screenshot({
          path: info.outputPath(revision + '-' + device + '-' + state + '.png'),
          fullPage: true,
          animations: 'disabled',
        });
      };
      await page.goto('/');
      const sample = page.getByRole('button', {
        name: 'Explore sample journal',
      });
      await expect(sample).toBeVisible();
      await capture('empty');
      await sample.click();
      await expect(page.getByLabel('Filtered totals')).toHaveAttribute(
        'aria-busy',
        'false',
      );
      await expect(
        page.getByRole('region', { name: 'Income vs. spending' }),
      ).toBeVisible();
      await capture('overview');
      await page.getByLabel('Import journal files').setInputFiles({
        name: 'invalid.journal',
        mimeType: 'text/plain',
        buffer: Buffer.from('invalid journal entry\n'),
      });
      await expect(page.locator('.diagnostics')).toBeVisible();
      await expect(page.locator('.page-heading .primary')).toBeEnabled();
      await capture('error');
    });
  });
}
