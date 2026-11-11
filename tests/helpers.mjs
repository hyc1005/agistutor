import { chromium, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

export const base = process.env.DEMO_URL ?? 'http://127.0.0.1:5183';

export async function launch(viewport = { width: 1440, height: 900 }, extra = {}) {
  await mkdir('.verification', { recursive: true });
  const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=swiftshader', '--enable-webgl'] });
  const context = await browser.newContext({ viewport, ...extra });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    const text = message.text();
    if (message.type() === 'error' && !text.includes('favicon') && !text.includes('Failed to load resource')) errors.push(`console: ${text}`);
  });
  return { browser, context, page, errors };
}

export async function waitMap(page, timeout = 25000) {
  await expect(page.locator('.map-loading')).toHaveCount(0, { timeout });
  await page.waitForTimeout(700);
}

export async function camera(page) {
  return page.locator('.map-canvas').first().evaluate((node) => node.dataset.camera ?? '');
}

export async function step(page, index) {
  await page.locator('.scene-list button').nth(index).click();
  await page.waitForTimeout(1000);
}

export function report(errors) {
  if (!errors.length) return;
  console.log('ERRORS:', errors.join('\n'));
  process.exitCode = 1;
}
