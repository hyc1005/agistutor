import { expect } from '@playwright/test';
import { base, launch, report } from './helpers.mjs';

const errors = [];

// 1. Desktop prefers-reduced-motion: Act 2 must be statically visible & clickable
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
    await page.goto(`${base}/#/`, { waitUntil: 'load' });
    await page.waitForTimeout(400);

    const reducedAudit = await page.evaluate(() => {
      const viewport = document.querySelector('.hero-sticky-viewport');
      const act2 = document.querySelector('.hero-act2-layer');
      const panel = document.querySelector('.hero-act2-panel');
      return {
        act: viewport?.getAttribute('data-act'),
        viewportPos: viewport ? getComputedStyle(viewport).position : null,
        act2Pos: act2 ? getComputedStyle(act2).position : null,
        act2Opacity: act2 ? getComputedStyle(act2).opacity : null,
        panelPointer: panel ? getComputedStyle(panel).pointerEvents : null,
      };
    });

    expect(reducedAudit.act, 'reduced-motion data-act').toBe('both');
    expect(reducedAudit.viewportPos, 'reduced-motion viewport not sticky').toBe('relative');
    expect(reducedAudit.act2Pos, 'reduced-motion act2 static/relative').toBe('relative');
    expect(Number(reducedAudit.act2Opacity), 'reduced-motion act2 visible').toBe(1);
    expect(reducedAudit.panelPointer, 'reduced-motion panel clickable').toBe('auto');

    // Verify Act 2 CTA is clickable (or Act 1 CTA if moved)
    const primaryCta = page.locator('.curriculum-hero .button.primary').first();
    await expect(primaryCta).toBeVisible();
    await primaryCta.click();
    await expect(page).toHaveURL(/#\/curriculum\/earth/);
  } finally {
    await browser.close();
    errors.push(...errs);
  }
}

// 2. Mobile touch viewport: .hero-globe-backdrop must allow pan-y vertical scroll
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
    await page.goto(`${base}/#/`, { waitUntil: 'load' });
    await page.waitForTimeout(400);

    const touchAction = await page.locator('.hero-globe-backdrop').evaluate(
      (el) => getComputedStyle(el).touchAction,
    );
    expect(touchAction, 'mobile globe touch-action').toBe('pan-y');

    // Verify vertical scroll works smoothly on mobile viewport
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

// 3. 13px minimum font-size floor audit on home page (both graph and list views)
{
  const { browser, page, errors: errs } = await launch({ width: 1440, height: 900 });
  try {
    await page.addInitScript(() => {
      localStorage.setItem('agistutor:theme', 'light');
      localStorage.setItem('agistutor:locale', 'zh');
    });
    await page.goto(`${base}/#/`, { waitUntil: 'load' });
    await page.waitForTimeout(400);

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

    const graphViolations = await checkSelectors([
      '.starter-card-head > span',
      '.split-index',
      '.status-chip',
    ]);
    expect(graphViolations, '13px floor (graph view)').toEqual([]);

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

console.log('HOME P0 BROWSER REGRESSION PASSED (reduced-motion + mobile pan-y + 13px floor)');
report(errors);
