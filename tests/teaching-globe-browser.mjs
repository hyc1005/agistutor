import { expect } from '@playwright/test';
import { launch, base, report } from './helpers.mjs';

process.env.AGISTUTOR_OFFLINE = 'build';
const { browser, page, errors } = await launch();
const globe = page.locator('.teaching-launch');
const hint = page.locator('.teaching-hint');
const drawer = page.locator('.compact-agent-drawer');
const pixels = () => page.locator('.teaching-globe canvas').evaluate(el => el.toDataURL());
const snap = name => page.screenshot({path:'.verification/globe-' + name + '.png'});
const bottom = () => page.evaluate(() => scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
const top = () => page.evaluate(() => scrollTo({top:0,behavior:'instant'}));
const width = async () => (await globe.boundingBox()).width;
const paused = async () => {
  const before = await pixels();
  await page.waitForTimeout(350);
  expect(await pixels() === before).toBe(true);
};
try {
  await page.goto(base + '/#/curriculum/earth');
  await expect(page.locator('.chapter-readout-question').first()).toBeVisible({timeout:15000});
  await expect(globe).toBeVisible();
  await page.mouse.move(6,6);
  await expect(hint).toBeHidden();
  const initial = await pixels();
  await expect.poll(async () => (await pixels()) !== initial).toBe(true);
  const checkDock = async radius => {
    await expect.poll(() => globe.evaluate(el => {
      const box = el.getBoundingClientRect();
      return [box.width,box.height,document.querySelector('.teaching-foot').getBoundingClientRect().right - box.right,
        box.y + box.height / 2 - document.documentElement.clientHeight / 2];
    })).toEqual([radius,radius * 2,0,0]);
  };
  await checkDock(44);
  await snap('reading');
  await globe.hover();
  await expect(hint).toHaveText('问助教');
  await expect(hint).toBeVisible();
  await paused();
  await snap('hover');
  await page.mouse.move(6,6);
  const stopped = await pixels();
  await expect.poll(async () => (await pixels()) !== stopped).toBe(true);
  await page.evaluate(() => {
    const range = document.createRange();
    range.selectNodeContents(document.querySelector('.chapter-readout-question'));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  });
  await expect(hint).toBeVisible();
  await expect(hint).toHaveText('引用到助教');
  await globe.click();
  await expect(drawer.getByRole('button', { name: '移除', exact: true })).toBeVisible();
  await expect(drawer.locator('.studio-msg')).toHaveCount(0);
  await drawer.locator('textarea').press('Escape');
  await expect(globe).toBeVisible();
  await page.mouse.move(6,6);
  await page.evaluate(() => scrollTo({top:document.documentElement.scrollHeight-innerHeight-180,behavior:'instant'}));
  await expect.poll(width).toBeGreaterThan(140);
  await snap('transition');
  await bottom();
  await expect.poll(width).toBeGreaterThan(1300);
  await snap('footer');
  const box = await globe.boundingBox();
  expect(await page.evaluate(y => !!document.elementFromPoint(10,y)?.closest('.teaching-launch'),box.y+6)).toBe(false);
  await globe.hover();
  await paused();
  const scroll = await page.evaluate(() => scrollY);
  await page.mouse.click(350,875);
  await expect(drawer).toBeVisible();
  await drawer.getByRole('button',{name:'关闭',exact:true}).click();
  await expect.poll(() => page.evaluate((s) => Math.abs(scrollY - s), scroll)).toBeLessThanOrEqual(48);
  await top();
  await expect.poll(width).toBeLessThan(140);
  await globe.focus();
  await globe.press('Enter');
  await expect(drawer).toBeVisible();
  await drawer.locator('textarea').press('Escape');
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(() => document.documentElement.dataset.theme='dark');
  await page.waitForTimeout(350);
  await paused();
  const slider = page.getByRole('slider').first();
  await expect.poll(() => slider.evaluate(el => {
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.right - 5, r.bottom - 5));
  })).toBe(true);
  await checkDock(36);
  await snap('mobile');
  await bottom();
  await expect.poll(width).toBeGreaterThan(360);
  await snap('mobile-footer');
  const touch = await page.context().newCDPSession(page);
  await touch.send('Emulation.setTouchEmulationEnabled',{enabled:true});
  const start = await page.evaluate(() => scrollY);
  const finger = (type,y) => touch.send('Input.dispatchTouchEvent',{
    type, touchPoints:y ? [{x:190,y}] : [],
  });
  await finger('touchStart',690);
  for (const y of [710,735,760,785,810]) {
    await finger('touchMove',y);
    await page.waitForTimeout(35);
  }
  await page.waitForTimeout(180);
  await finger('touchEnd');
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(start);
  await expect(drawer).toHaveCount(0);
  await bottom();
  await expect.poll(width).toBeGreaterThan(360);
  await finger('touchStart',765);
  await finger('touchEnd');
  await expect(drawer).toBeVisible();
  await touch.send('Emulation.setTouchEmulationEnabled',{enabled:false});
  await touch.detach();
  await page.setViewportSize({width:1440,height:900});
  await page.evaluate(() => { location.hash='#/'; });
  await expect(globe).toHaveCount(0);
  await expect(page.locator('.earth-orb-trigger')).toBeAttached();
  await expect(page.locator('.earth-orb-trigger')).toBeVisible();
  await page.locator('.earth-orb-trigger').click();
  await expect(drawer).toBeVisible();
  console.log('Globe checks passed: spin, hover, selection, reversible footer, hit area, keyboard, reduced motion, home');
} finally {
  report(errors);
  await browser.close();
}
