import { expect, test } from '@playwright/test';

test('the header and favicon share the logo under the application base path', async ({
  page,
}) => {
  await page.goto('./');
  const logo = new URL('favicon.svg', page.url()).pathname;
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', logo);
  const mark = page.locator('.brand img');
  await expect(mark).toHaveAttribute('src', logo);
  await expect(mark).toBeVisible();
  await mark.evaluate((image: HTMLImageElement) => image.decode());
});
