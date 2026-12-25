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

    const agentDialog = page.getByRole('dialog', { name: 'AI 地理助教' });
    await expect(agentDialog).toBeVisible();
    await expect(agentDialog).toContainText('AI 地理助教');

    await agentDialog.getByRole('button', { name: '关闭' }).click();
    await expect(agentDialog).toHaveCount(0);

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
    const agentDialog = page.getByRole('dialog', { name: 'AI 地理助教' });
    await expect(agentDialog).toBeVisible();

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
      '.earth-orb-status-badge',
      '.earth-orb-popover-desc',
      '.earth-orb-action',
      '.starter-card-head > span',
      '.split-index',
      '.status-chip',
    ]);
    expect(violations, '13px floor (graph view + droplet orb)').toEqual([]);

    await agentDialog.getByRole('button', { name: '关闭' }).click();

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

// 4. Dual-viewport multi-scaling contract: 1280x720 (150%) vs 1920x1080 (100%)
{
  const measureHero = async (width, height) => {
    const { browser, page, errors: errs } = await launch({ width, height });
    try {
      await page.addInitScript(() => {
        localStorage.setItem('agistutor:theme', 'light');
        localStorage.setItem('agistutor:locale', 'zh');
      });
      await page.goto(`${base}/#/`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.hero-stage h1')).toBeVisible({ timeout: 10000 });
      await page.waitForTimeout(550);
      return await page.evaluate(() => {
        const hero = document.querySelector('.hero-stage').getBoundingClientRect();
        const next = document.querySelector('.starter-strip, .home-split').getBoundingClientRect();
        const orb = document.querySelector('.earth-orb-fixed').getBoundingClientRect();
        const h1 = parseFloat(getComputedStyle(document.querySelector('.hero-copy-col h1')).fontSize);
        return {
          vh: window.innerHeight,
          heroH: hero.height,
          act2Top: next.top,
          orbW: orb.width,
          h1,
          overflowX: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
    } finally {
      await browser.close();
      errors.push(...errs);
    }
  };

  const m720 = await measureHero(1280, 720);
  const m1080 = await measureHero(1920, 1080);

  for (const [label, m] of [['1280x720', m720], ['1920x1080', m1080]]) {
    expect(m.heroH, `${label} hero fills 100svh`).toBeGreaterThanOrEqual(m.vh - 1);
    expect(m.act2Top, `${label} Act 2 must not peek`).toBeGreaterThanOrEqual(m.vh - 1);
    expect(m.overflowX, `${label} zero horizontal overflow`).toBeLessThanOrEqual(2);
  }
  expect(m1080.orbW, '1920x1080 droplet scales up proportionally').toBeGreaterThan(m720.orbW * 1.35);
  expect(m1080.h1, '1920x1080 hero h1 scales up proportionally').toBeGreaterThan(m720.h1 * 1.25);
}

console.log('HOME P0 BROWSER REGRESSION PASSED (3-act droplet orb + reduced-motion + mobile pan-y + 13px floor + 1280x720/1920x1080 scaling)');
report(errors);
