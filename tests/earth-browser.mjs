import { expect } from '@playwright/test';
import { base, launch, report } from './helpers.mjs';
import { earthChapters } from '../src/earth-content.ts';

const { browser, page, errors } = await launch();
page.setDefaultTimeout(8000);
try {
  const mobile = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  try {
    await mobile.goto(base + '/#/');
    const mobileMap = mobile.locator('.hero-map');
    const mobileLeft = mobileMap.getByRole('button', { name: /向左流/ });
    await expect(mobileMap.getByRole('img')).toBeVisible();
    await mobileLeft.tap();
    await expect(mobileLeft).toHaveAttribute('aria-pressed', 'true');
    await expect(mobileMap.locator('output')).toContainText('下游在左');
    await expect(mobileMap.locator('svg text')).toHaveText(['缓坡 · 迎流', '陡坡 · 背流']);
    const [mapBox, toggleBox, linkBox] = await Promise.all([
      mobileMap.getByRole('img').boundingBox(),
      mobileLeft.boundingBox(),
      mobileMap.getByRole('link').boundingBox(),
    ]);
    expect(linkBox.y + linkBox.height).toBeLessThanOrEqual(mapBox.y);
    expect(mapBox.y + mapBox.height).toBeLessThan(toggleBox.y);
  } finally { await mobile.close(); }

  await page.goto(base + '/#/projection');
  const nav = page.locator('.chapter-toc-btn');
  await expect(nav).toHaveCount(11);
  await expect(page.locator('body')).not.toContainText('投影');
  await page.screenshot({ path: '.verification/earth-intro.png' });
  await nav.last().click();
  await expect(page.locator('.chapter-toc-progress')).toContainText('2 / 11');
  for (const [i, ch] of earthChapters.entries()) {
    await nav.nth(i).click();
    await expect(page.locator('.geo-quiz h3')).toContainText(ch.zh.title);
    const lab = page.locator('.chapter-stage-viewport');
    await expect(lab.locator('output')).toBeVisible();
    if (i===3) {
      await lab.getByRole('button', {name:'外核',exact:true}).click();
      await expect(lab.locator('output')).toContainText('液态');
      await lab.locator('summary').click();
      await expect(lab.locator('details svg')).toBeVisible();
      await lab.locator('summary').click();
      await page.screenshot({ path: '.verification/earth-interior.png' });
    } else if(i===7) {
      const photos=lab.locator('figure img');
      await expect(photos).toHaveCount(4);
      await Promise.all((await photos.all()).map(el=>el.evaluate(img=>img.decode())));
      await lab.getByRole('button',{name:'放大大理岩'}).click();
      await expect(lab.locator('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
    } else {
      const slider=lab.locator('.field-transport [role=slider]');
      await slider.press('Home');
      const view=lab.locator('.field-view');
      await view.scrollIntoViewIfNeeded();
      const box=await view.boundingBox();
      await page.mouse.move(box.x+10,box.y+20);
      await page.mouse.down();
      await page.mouse.move(box.x+box.width/2,box.y+20,{steps:5});
      await page.mouse.up();
      expect(Number(await slider.getAttribute('aria-valuenow'))).toBeCloseTo(50,0);
      await lab.getByRole('button',{name:'播放',exact:true}).click();
      await expect.poll(async()=>Number(await slider.getAttribute('aria-valuenow'))).toBeGreaterThan(51);
      await lab.getByRole('button',{name:'暂停',exact:true}).click();
      await slider.press('End');
      if(i===2) await lab.getByLabel('年降水量').press('End');
      if(i===9) await lab.getByLabel('年抽水量').press('End');
      if(i===5) {
        await expect(lab.locator('output')).toContainText('V 形谷');
        await lab.getByRole('button',{name:/冰川侵蚀/}).click();
      }
      if(i===6) {
        await lab.getByRole('button',{name:'粗砂落底'}).click();
        const coarse = lab.locator('[data-grain=coarse]');
        const fine = lab.locator('[data-grain=fine]');
        await expect(coarse).toHaveAttribute('data-settled','true');
        await expect(fine).toHaveAttribute('data-settled','false');
        const first = await coarse.getAttribute('cx');
        await slider.press('End');
        expect(await coarse.getAttribute('cx')).toBe(first);
        await expect(fine).toHaveAttribute('data-settled','true');
        const before = Number(await fine.getAttribute('cx'));
        await lab.getByRole('button',{name:'快流'}).click();
        expect(Number(await fine.getAttribute('cx'))).toBeGreaterThan(before);
      }
      if(i===10) await lab.getByRole('button',{name:'智人',exact:true}).click();
      await expect(lab.locator('output')).toContainText({0:'这里曾是海底',1:'0.0%',2:'350',4:'6.25%',5:'U 形谷',6:'分选',8:'300 km',9:'-80',10:'智人'}[i]);
    }
    const quiz = page.locator('.geo-quiz');
    await quiz.locator('.ex-quiz-option').nth((ch.zh.answer+1)%3).click();
    await expect(quiz.locator('.ex-quiz-feedback.is-wrong')).toBeVisible();
    await quiz.locator('.ex-quiz-option').nth(ch.zh.answer).click();
    await expect(quiz.locator('.ex-quiz-feedback.is-correct')).toContainText(ch.zh.feedback);
  }
  await expect(page.locator('.chapter-toc-progress')).toContainText('11 / 11');
  await page.evaluate(async () => {
    const { resetCurriculumProgress } = await import('/src/progress-store.ts');
    resetCurriculumProgress();
  });
  await page.getByRole('button',{name:'继续未读章节'}).click();
  await expect(page.locator('.chapter-toc-progress')).toHaveText('1 / 11');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.getByRole('button',{name:'播放',exact:true}).click();
  await expect(page.locator('.field-transport [role=slider]')).toHaveAttribute('aria-valuenow','100');
  await page.reload();
  await expect(page.locator('.chapter-toc-progress')).toContainText('1 / 11');
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>{localStorage.setItem('agistutor:locale','en');localStorage.setItem('agistutor:theme','dark');});
  await page.reload();
  for (const [i,ch] of earthChapters.entries()) {
    await nav.nth(i).click();
    await expect(page.locator('.geo-quiz h3')).toContainText(ch.en.title);
    await expect(page.locator('.geo-lab output')).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
  console.log('Eleven chapter experiments, quiz feedback, progress and narrow English layout passed');
} finally {
  await browser.close();
  report(errors);
}
