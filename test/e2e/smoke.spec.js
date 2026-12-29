import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { addMedia, cards, image, savedToStorage } from '../helpers.js';

test('an added image is still there after a reload', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await addMedia(page, [image('a.png'), image('b.png')]);
  await expect(cards(page)).toHaveCount(2);
  await savedToStorage(page);
  await page.reload();
  await expect(cards(page)).toHaveCount(2);
  const widths = await cards(page).locator('img').evaluateAll((images) => images.map((img) => img.naturalWidth));
  expect(widths).toEqual([1, 1]);
  expect(errors).toEqual([]);
});

test('the main screen has no serious accessibility violations', async ({ page }) => {
  await page.goto('/');
  await addMedia(page, [image('a.png')]);
  await expect(cards(page)).toHaveCount(1);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const serious = violations.filter((v) => ['serious', 'critical'].includes(v.impact));
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
});
