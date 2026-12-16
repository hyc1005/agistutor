import { expect } from '@playwright/test';
import { base, launch, report } from './helpers.mjs';
import { COURSES } from '../src/curriculum.ts';

const { browser, page, errors } = await launch();
try {
  for (const course of COURSES.filter(item => item.outline)) {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(base + '/#/geography/gis');
      await page.reload();
      const entries = page.locator(width === 390 ? '.route-item-title' : '.route-node');
      await expect(entries).toHaveCount(COURSES.length);
      await entries.filter({ hasText: course.name }).first().click();
      await expect(page.locator('h1')).toHaveText(course.name);
      await expect(page.locator('.geography-chapter-list a')).toHaveCount(8);
      await page.screenshot({ path: '.verification/' + course.id + '-' + width + '.png', fullPage: true });
      for (const topic of course.outline.topics) {
        await page.getByRole('link', { name: topic.title, exact: true }).click();
        await expect(page.locator('h1')).toHaveText(topic.title);
        await expect(page.locator('.geography-chapter-list li')).toHaveCount(4);
        await expect(page.locator('a[href*="/lab"]')).toHaveCount(0);
        await page.locator('.back').click();
      }
      await page.locator('.back').click();
      await expect(page.locator('#course-route')).toBeFocused();
    }
    console.log(course.name + ' desktop and mobile passed');
  }
} finally {
  await browser.close();
  report(errors);
}
