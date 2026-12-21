import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { REELS, stubApi, stubAuthEmulator, watchConsole } from './stubs.ts';

// WCAG 2.2 AA (axe) on every route in both themes, plus 44 px targets and
// no horizontal scroll at 375 px.
const ROUTES = ['/', `/dossier/${REELS[0]?._id}`, '/tracker', '/no-such-page'];
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

for (const theme of ['light', 'dark'] as const) {
  for (const path of ROUTES) {
    test(`axe: ${path} in the ${theme} theme`, async ({ page }) => {
      const errors = watchConsole(page);
      await stubApi(page);
      await stubAuthEmulator(page);
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
      if (theme === 'dark') await page.getByRole('button', { name: 'Dark theme' }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

      const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();

      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}

test('every button and link in the shell and the feed is at least 44 x 44 px', async ({ page }) => {
  await stubApi(page);
  await stubAuthEmulator(page);
  await page.goto('/');
  await expect(page.getByRole('article')).toHaveCount(2);

  const small = await page
    .locator('header a, header button, main button, main a')
    .evaluateAll((els) =>
      els
        .map((el) => ({ text: el.textContent?.trim(), box: el.getBoundingClientRect() }))
        .filter(({ box }) => box.width < 44 || box.height < 44)
        .map(({ text, box }) => `${text} ${Math.round(box.width)}x${Math.round(box.height)}`)
    );

  expect(small).toEqual([]);
});

test('no horizontal scroll at 375 px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await stubApi(page);
  await stubAuthEmulator(page);
  for (const path of ROUTES) {
    await page.goto(path);
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});
