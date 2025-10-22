import { test, expect } from '@playwright/test';

test('language switcher EN -> DE and fallback', async ({ page }) => {
  await page.goto('/support');
  await expect(page.getByText(/Help & Support|Hilfe & Support/)).toBeVisible();
  await page.addInitScript(() => localStorage.setItem('lang', 'de'));
  await page.reload();
  await expect(page.getByText(/Hilfe & Support/)).toBeVisible();
});
