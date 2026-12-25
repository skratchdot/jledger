import { expect, test } from '@playwright/test';

test('the explorer serves its favicon under the application base path', async ({
  page,
}) => {
  await page.goto('./');
  const icon = page.locator('link[rel="icon"]');
  await expect(icon).toHaveAttribute(
    'href',
    new URL('favicon.svg', page.url()).pathname,
  );
  await icon.evaluate(async (link: HTMLLinkElement) => {
    const image = new Image();
    image.src = link.href;
    await image.decode();
  });
});
