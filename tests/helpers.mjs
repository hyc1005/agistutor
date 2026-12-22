import { chromium, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

export const base = process.env.DEMO_URL ?? 'http://127.0.0.1:5183';

export async function launch(viewport = { width: 1440, height: 900 }, extra = {}) {
  await mkdir('.verification', { recursive: true });
  const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=swiftshader', '--enable-webgl'] });
  const context = await browser.newContext({ viewport, ...extra });
  const page = await context.newPage();
  if (['source','build'].includes(process.env.AGISTUTOR_OFFLINE)) {
    const { offlineSite } = await import('./teaching-offline.mjs');
    await offlineSite(page, browser, base);
  }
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

export async function runAttributeQuery(page, expression) {
  await page.getByRole('button', { name: '打开按属性查询', exact: true }).click();
  const field = page.locator('#lesson-where');
  // Wait for the embedded engine to accept the native tool or return its fallback.
  await page.waitForTimeout(800);
  if (await field.isVisible()) {
    await field.fill(expression);
    await page.getByRole('button', { name: '运行查询' }).click();
    await page.getByText('查询已执行', { exact: true }).waitFor();
    return;
  }
  // Native canvas positions at 1440 × 900. Match count changes the panel height.
  await page.mouse.click(1270, 376);
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText(expression);
  await page.waitForTimeout(500);
  await page.mouse.click(1380, 419);
}
