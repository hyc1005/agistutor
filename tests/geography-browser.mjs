import { expect } from '@playwright/test';
import { base, launch, report } from './helpers.mjs';

export async function checkCourse(id, title) {
  const { browser, page, errors } = await launch();
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const width of [1440, 960, 959, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto(base + '/#/curriculum/' + id);
      await page.reload();
      await expect(page.locator('h1')).toHaveText(title);
      const tabs = page.locator('.studio-pill');
      await expect(tabs).toHaveCount(9);
      await expect(page.locator('.visual-card .geo-plate')).toHaveCount(2);
      expect(await page.locator('.geo-plate').first().evaluate(el =>
        getComputedStyle(el).getPropertyValue('--earth-gutenberg').trim())).toBeTruthy();
      await page.locator('.course-topics summary').first().click();
      await expect(page.locator('.concept-glossary-more')).toHaveCount(8);
      let baseline;
      for (let i = 0; i < 8; i++) {
        await tabs.nth(i).click();
        await expect(page.locator('.exhibit-frame')).toBeVisible();
        const buttons = page.locator('.earth-side-buttons button');
        for (let j = 0; j < 3; j++) {
          await buttons.nth(j).click();
          await expect(buttons.nth(j)).toHaveAttribute('aria-pressed', 'true');
          const layout = await page.evaluate(() => {
            const rect = selector => document.querySelector(selector).getBoundingClientRect();
            const left = rect('.studio-canvas');
            const right = rect('.studio-side');
            return {
              overflow: document.documentElement.scrollWidth - innerWidth,
              stacked: right.top >= left.bottom - 1,
              ratio: left.width / (left.width + right.width),
              heights: [left.height, right.height, rect('.studio-pager').top - right.top],
            };
          });
          expect(layout.overflow).toBeLessThanOrEqual(2);
          expect(layout.stacked).toBe(width < 960);
          if (width >= 960) {
            expect(layout.ratio).toBeCloseTo(0.6, 2);
            baseline ??= layout.heights;
            layout.heights.forEach((h, k) => expect(Math.abs(h - baseline[k])).toBeLessThanOrEqual(2));
          }
        }
        await expect(page.locator('.studio-mission.is-done')).toBeVisible();
        if (!i && (width === 1440 || width === 390)) {
          await page.screenshot({ path: '.verification/' + id + '-' + width + '.png', fullPage: true });
        }
      }
      await tabs.last().click();
      await expect(page.locator('.ex-quiz-seg')).toHaveCount(8);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
      if (width === 1440) {
        for (let j = 0; j < 8; j++) {
          await tabs.last().click();
          await page.locator('.ex-quiz-seg').nth(j).click();
          await page.locator('.ex-quiz-option').first().click();
          await expect(page.locator('.ex-quiz-feedback')).toBeVisible();
          await page.locator('.ex-quiz-chapter-link').click();
          await expect(tabs.nth(j)).toHaveAttribute('aria-current', 'step');
        }
      }
    }
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
        return kind === 'webgl2' ? null : original.call(this, kind, ...args);
      };
    });
    await page.reload();
    await expect(page.locator('.geo-comparison svg').first()).toBeVisible();
    await expect(page.locator('.geo-plate').first()).toBeVisible();
    console.log(title + ' 桌面、断点、移动端、交互、测验与无 WebGL2 检查通过');
  } finally {
    await browser.close();
    report(errors);
  }
}
