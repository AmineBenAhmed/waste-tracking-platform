import { expect, test } from '@playwright/test';

test('enterprise portal renders navigation', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
  await expect(page.getByText('Tableau de bord').first()).toBeVisible();
});
