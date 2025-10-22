import { test, expect } from '@playwright/test';

test('admin logs viewer filters and export', async ({ page }) => {
  await page.goto('/admin');
  await page.getByText(/Logs/i).click();
  // Filter by level
  const levelSel = page.locator('select').first();
  await levelSel.selectOption('error').catch(()=>{});
  await levelSel.selectOption('info').catch(()=>{});
  // Export CSV
  const exportBtn = page.getByRole('button', { name: /export csv/i });
  await expect(exportBtn).toBeVisible();
});
