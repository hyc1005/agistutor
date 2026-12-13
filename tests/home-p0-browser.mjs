import { expect } from '@playwright/test';
import { base, launch, report } from './helpers.mjs';

const errors = [];

// 1. Desktop prefers-reduced-motion: static hero (no CTA buttons), clickable Agent orb popover, static polar finale
{
  const { browser, page, errors: errs } = await launch(
    { width: 1440, height: 900 },
    { reducedMotion: 'reduce' },
  );
  try {
    await page.addInitScript(() => {
      localStorage.setItem('agistutor:theme', 'light');
      localStorage.setItem('agistutor:locale', 'zh');
    });
    await page.goto(`${base}/#/`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.hero-stage h1')).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(450);

    await expect(page.locator('.hero-stage h1')).toHaveText('AGISTutor');
    await expect(page.locator('.hero-stage .button')).toHaveCount(0);

    const orbTrigger = page.locator('.earth-orb-trigger');
    await expect(orbTrigger).toBeVisible();
    await orbTrigger.click();

    const popover = page.locator('#agent-orb-popover');
    await expect(popover).toBeVisible();
    await expect(popover).toContainText('AI 地理助教');
    await expect(popover).toContainText('即将接入');

    await page.keyboard.press('Escape');
    await expect(popover).toHaveCount(0);

    const polarCanvas = page.locator('.polar-finale-canvas');
    await expect(polarCanvas).toBeVisible();
  } finally {
    await browser.close();
    errors.push(...errs);
  }
}

// 2. Mobile touch viewport: .hero-stage must allow pan-y vertical scroll
{
  const { browser, page, errors: errs } = await launch(
    { width: 390, height: 844 },
    { hasTouch: true, isMobile: true },
  );
  try {
    await page.addInitScript(() => {
      localStorage.setItem('agistutor:theme', 'light');
      localStorage.setItem('agistutor:locale', 'zh');
    });
    await page.goto(`${base}/#/`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.hero-stage h1')).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(450);

    const touchAction = await page.locator('.hero-stage').evaluate(
      (el) => getComputedStyle(el).touchAction,
    );
    expect(touchAction, 'mobile hero touch-action').toBe('pan-y');

    const beforeY = await page.evaluate(() => window.scrollY);
    await page.evaluate(() => window.scrollBy(0, 420));
    await page.waitForTimeout(150);
    const afterY = await page.evaluate(() => window.scrollY);
    expect(afterY, 'mobile page should scroll vertically').toBeGreaterThan(beforeY + 200);
  } finally {
    await browser.close();
    errors.push(...errs);
  }
}

// 3. Desktop 3-act scroll journey + 13px minimum font-size floor audit
{
  const { browser, page, errors: errs } = await launch({ width: 1440, height: 900 });
  try {
    await page.addInitScript(() => {
      localStorage.setItem('agistutor:theme', 'light');
      localStorage.setItem('agistutor:locale', 'zh');
    });
    await page.goto(`${base}/#/`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.hero-stage h1')).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(500);

    // Act 1: Hero phase
    await expect(page.locator('.earth-orb-fixed')).toHaveClass(/is-phase-hero/);
    await expect(page.locator('.hero-stage .button')).toHaveCount(0);

    // Act 2: Mid-page scroll -> orb docks on right & popover opens on click
    await page.evaluate(() => window.scrollTo(0, 1100));
    await page.waitForTimeout(400);
    await expect(page.locator('.earth-orb-fixed')).toHaveClass(/is-phase-dock/);

    await page.locator('.earth-orb-trigger').click();
    await expect(page.locator('#agent-orb-popover')).toBeVisible();

    const checkSelectors = async (selectors) => {
      return page.evaluate((sels) => {
        const violations = [];
        for (const sel of sels) {
          for (const el of document.querySelectorAll(sel)) {
            const fs = parseFloat(getComputedStyle(el).fontSize);
            if (fs < 13) violations.push({ sel, fontSize: fs, text: el.textContent?.trim().slice(0, 24) });
          }
        }
        return violations;
      }, selectors);
    };

    const violations = await checkSelectors([
      '.hero-audience',
      '.hero-subtitle',
      '.earth-orb-status-badge',
      '.earth-orb-popover-desc',
      '.earth-orb-action',
      '.starter-card-head > span',
      '.split-index',
      '.status-chip',
    ]);
    expect(violations, '13px floor (graph view + droplet orb)').toEqual([]);

    await page.keyboard.press('Escape');

    // Act 3: Bottom scroll -> orb drops & unfolds into North Pole Earth
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(500);
    await expect(page.locator('.earth-orb-fixed')).toHaveClass(/is-phase-(drop|unfolded)/);

    // Switch to list view to check list-specific selectors
    const listTab = page.locator('.view-toggle [role="tab"]').nth(1);
    if (await listTab.isVisible()) {
      await listTab.click();
      await page.waitForTimeout(200);
      const listViolations = await checkSelectors([
        '.route-item-prereq',
        '.case-chip',
        '.route-stage-heading > span',
        '.status-chip',
      ]);
      expect(listViolations, '13px floor (list view)').toEqual([]);
    }
  } finally {
    await browser.close();
    errors.push(...errs);
  }
}

console.log('HOME P0 BROWSER REGRESSION PASSED (3-act droplet orb + reduced-motion + mobile pan-y + 13px floor)');
report(errors);
