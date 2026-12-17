import { COURSES } from '../src/curriculum.ts';
import { expect } from '@playwright/test';
import { base, launch, report } from './helpers.mjs';

const ROUTES = [
  ...COURSES.filter(c => c.chapterCount).map(c => ({ name: c.id, hash: '#/curriculum/' + c.id })),
  { name: 'home', hash: '#/' },
  { name: 'earth', hash: '#/curriculum/earth' },
  { name: 'gis', hash: '#/curriculum/gis' },
  { name: 'survey', hash: '#/curriculum/survey' },
  { name: 'structures', hash: '#/curriculum/structures' },
  { name: 'cartography', hash: '#/curriculum/cartography' },
  { name: 'database', hash: '#/curriculum/database' },
  { name: 'analysis', hash: '#/curriculum/analysis' },
  { name: 'remote', hash: '#/curriculum/remote' },
  { name: 'web3d', hash: '#/curriculum/web3d' },
  { name: '3s', hash: '#/curriculum/3s' },
  { name: 'courses', hash: '#/courses' },
];

const { browser, page, errors } = await launch({ width: 1440, height: 900 });

try {
  for (const theme of ['light', 'dark']) {
    await page.addInitScript((mode) => {
      try { localStorage.setItem('agistutor:theme', mode); } catch { /* ignore */ }
    }, theme);

    for (const route of ROUTES) {
      await page.goto(`${base}/${route.hash}`, { waitUntil: 'load' });
      await expect(page.locator('#root > *').first()).toBeVisible({ timeout: 10000 });
      await expect(page.locator('.scene-placeholder')).toHaveCount(0, { timeout: 10000 });
      await page.evaluate((mode) => {
        localStorage.setItem('agistutor:theme', mode);
        document.documentElement.dataset.theme = mode;
      }, theme);
      await page.waitForTimeout(250);

      const audit = await page.evaluate(() => {
        const bg = getComputedStyle(document.body).backgroundColor;
        const overflow = document.documentElement.scrollWidth - window.innerWidth;
        return {
          theme: document.documentElement.dataset.theme,
          bg,
          overflow,
        };
      });

      expect(audit.theme, `${route.name} theme attr`).toBe(theme);
      expect(audit.overflow, `${route.name} (${theme}) horizontal overflow`).toBeLessThanOrEqual(2);

      if (theme === 'dark') {
        const rgb = audit.bg.match(/\d+/g)?.map(Number) ?? [255, 255, 255];
        expect(Math.max(rgb[0], rgb[1], rgb[2]), `${route.name} dark mode body bg should be dark (${audit.bg})`).toBeLessThan(40);
      }

      if (route.name === 'home') {
        await page.screenshot({ path: `.verification/theme-${theme}-home.png` });
      }
    }
  }
  console.log(`THEME SMOKE PASSED: ${ROUTES.length} routes x 2 themes (light & dark)`);
} finally {
  await browser.close();
  report(errors);
}
