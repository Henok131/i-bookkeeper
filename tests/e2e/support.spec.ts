import { test, expect } from '@playwright/test';

test('support ticket create and reply', async ({ page }) => {
  // Assumes app running at localhost:5173 and test user exists
  await page.goto('http://localhost:5173/auth');
  // Implement sign-in helper as needed; placeholder waits for dashboard
  // await signIn(page, TEST_EMAIL, TEST_PASSWORD)

  await page.goto('http://localhost:5173/support');
  await page.getByRole('button', { name: /contact support/i }).click();
  await page.getByLabel(/subject/i).fill('E2E: Upload issue');
  await page.getByLabel(/message/i).fill('Cannot upload my PDF.');
  await page.getByRole('button', { name: /submit/i }).click();
  await expect(page.getByText(/submitted/i)).toBeVisible();

  await page.goto('http://localhost:5173/support/tickets');
  await page.getByText('E2E: Upload issue').click();
  await page.getByLabel(/reply/i).fill('More context');
  await page.getByRole('button', { name: /send/i }).click();
  await expect(page.getByText(/reply sent/i)).toBeVisible();
});
