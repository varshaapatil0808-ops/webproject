import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('end-to-end owner flow and accessibility check', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Clear, honest marketing help');

  const axeLanding = await new AxeBuilder({ page }).analyze();
  expect(axeLanding.violations).toEqual([]);

  // Try Sample Data Demo Shop
  await page.getByRole('button', { name: /Explore Sample Data Shop/i }).click();
  await expect(page).toHaveURL(/\/content/);
  await expect(page.getByText(/Viewing demo shop marked/i)).toBeVisible();

  // Draft new content in Content Studio (must start as draft, never auto-posted)
  await page.getByRole('button', { name: /Draft content for review/i }).click();
  await expect(page.getByText(/Draft — needs review/i).first()).toBeVisible();

  // Check Offer Lab Profit Guard
  await page.goto('/offers');
  await expect(page.getByRole('heading', { name: /Offer Lab with Profit Guard/i })).toBeVisible();

  // Check Analytics & Improvements
  await page.goto('/analytics');
  await expect(page.getByRole('heading', { name: /Analytics/i })).toBeVisible();

  await page.goto('/improvements');
  await expect(page.getByRole('heading', { name: /Evidence-Linked Improvements/i })).toBeVisible();
});
