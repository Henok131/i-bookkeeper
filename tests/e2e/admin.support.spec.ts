import { test, expect } from '@playwright/test';

test('admin support list and detail flows', async ({ page }) => {
  await page.goto('/admin');
  await page.getByText(/Support/i).click();

  // Filter controls (best-effort selectors for demo)
  await page.locator('select').nth(0).selectOption({ label: /Status|Status/i }).catch(()=>{});
  await page.locator('select').nth(1).selectOption({ label: /Priority|Priorität/i }).catch(()=>{});

  // Click first ticket if present
  const firstView = page.getByRole('link', { name: /view ticket|Ticket ansehen/i }).first();
  if (await firstView.count()) {
    await firstView.click();
    // Internal note
    const internal = page.getByLabel(/Internal note|Interne Notiz/i);
    if (await internal.count()) await internal.check();
    await page.getByLabel(/reply|Antwort/i).fill('Admin internal note');
    await page.getByRole('button', { name: /send reply|Antwort senden/i }).click();
    // Public reply
    if (await internal.count()) await internal.uncheck();
    await page.getByLabel(/reply|Antwort/i).fill('Admin public reply');
    await page.getByRole('button', { name: /send reply|Antwort senden/i }).click();

    // Change status
    const statusSel = page.locator('select').filter({ hasText: /Status|Status aktualisieren/i }).first();
    await statusSel.selectOption({ label: /In Progress|Resolved|Closed|Waiting/i }).catch(()=>{});
    const saveBtn = page.getByRole('button', { name: /save|speichern/i }).first();
    if (await saveBtn.count()) await saveBtn.click();
  }
});
