import type { Page } from '@playwright/test';

export async function openFilters(page: Page) {
  const toggle = page.getByRole('button', { name: /^Filters( \(\d+\))?$/ });
  if ((await toggle.getAttribute('aria-expanded')) === 'false')
    await toggle.click();
}
export async function customDates(page: Page) {
  await page
    .getByLabel('Reporting period', { exact: true })
    .selectOption('custom');
}
