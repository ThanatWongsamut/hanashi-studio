import { test as base, expect, type Page } from '@playwright/test';

export const test = base.extend<{ studio: Page }>({
  studio: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // Chromium reports observer loops on window without raising a pageerror.
    await page.addInitScript(() => {
      window.addEventListener('error', (event) => {
        if (event.message?.includes('ResizeObserver loop')) console.error(event.message);
      });
    });
    page.on('console', (message) => {
      if (message.type() === 'error' && message.text().includes('ResizeObserver loop'))
        errors.push(message.text());
    });
    page.on('response', (res) => {
      if (res.status() >= 400) errors.push(res.status() + ' ' + res.url());
    });
    await page.goto('/');
    await expect(page.locator('#generate')).toBeEnabled();
    await expect(page.locator('#connect')).toHaveClass(/connected/);
    await use(page);
    expect(errors).toEqual([]);
  },
});
export async function openSheet(page: Page) {
  await page.click('#openSheet');
  await expect(page.locator('#sheet')).toBeVisible();
  await expect(page.locator('#batchMode')).toBeEnabled();
}
export async function fits(page: Page, selector = 'html') {
  await expect
    .poll(() => page.locator(selector).evaluate((el) => el.scrollWidth - el.clientWidth))
    .toBeLessThanOrEqual(1);
}
export async function visitPhone(page: Page) {
  await page.setViewportSize({ width: 375, height: 812 });
  await fits(page);
}
export const picture = 'apps/web/public/yui.png';
export const upload = 'apps/web/public/assets/yui-master.png';
