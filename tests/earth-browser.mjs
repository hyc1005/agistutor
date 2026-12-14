import { expect } from '@playwright/test';
import { base, launch, report } from './helpers.mjs';
import { earthChapters } from '../src/earth-content.ts';

const { browser, page, errors } = await launch();
page.setDefaultTimeout(8000);
try {
  await page.goto(base + '/#/curriculum/earth');
  const nav = page.locator('.geo-nav button');
  await expect(nav).toHaveCount(11);
  await expect(page.locator('body')).not.toContainText('投影');
  await page.screenshot({ path: '.verification/earth-intro.png' });
  await nav.last().click();
  await expect(page.locator('.geo-nav strong')).toContainText('2 / 11');
  for (const [i, ch] of earthChapters.entries()) {
    await nav.nth(i).click();
    await expect(page.locator('.geo-body h2')).toContainText(ch.zh.title);
    const lab = page.locator('.geo-lab');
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
      const slider=lab.locator('.field-transport input');
      await slider.press('Home');
      const view=lab.locator('.field-view');
      await view.scrollIntoViewIfNeeded();
      const box=await view.boundingBox();
      await page.mouse.move(box.x+10,box.y+20);
      await page.mouse.down();
      await page.mouse.move(box.x+box.width/2,box.y+20,{steps:5});
      await page.mouse.up();
      expect(Number(await slider.inputValue())).toBeCloseTo(50,0);
      await lab.getByRole('button',{name:'播放',exact:true}).click();
      await expect.poll(async()=>Number(await slider.inputValue())).toBeGreaterThan(51);
      await lab.getByRole('button',{name:'暂停',exact:true}).click();
      await slider.press('End');
      if(i===0) await lab.getByRole('button',{name:/向左流/}).click();
      if(i===5) {
        await expect(lab.locator('output')).toContainText('V 形谷');
        await lab.getByRole('button',{name:/冰川侵蚀/}).click();
      }
      if(i===6) await lab.getByLabel('水平流速').press('End');
      if(i===10) await lab.getByRole('button',{name:'智人',exact:true}).click();
      await expect(lab.locator('output')).toContainText({0:'下游在左',1:'0.0%',2:'350',4:'6.25%',5:'U 形谷',6:'1200 m',8:'300 km',9:'-80',10:'智人'}[i]);
    }
    const quiz = page.locator('.geo-quiz');
    await quiz.locator('button').nth((ch.zh.answer+1)%3).click();
    await expect(quiz.locator('.retry')).toBeVisible();
    await quiz.locator('button').nth(ch.zh.answer).click();
    await expect(quiz.locator('.right')).toContainText(ch.zh.feedback);
  }
  await expect(page.locator('.geo-nav strong')).toContainText('11 / 11');
  await page.reload();
  await expect(page.locator('.geo-nav strong')).toContainText('11 / 11');
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>{localStorage.setItem('agistutor:locale','en');localStorage.setItem('agistutor:theme','dark');});
  await page.reload();
  for (const [i,ch] of earthChapters.entries()) {
    await nav.nth(i).click();
    await expect(page.locator('.geo-body h2')).toContainText(ch.en.title);
    await expect(page.locator('.geo-lab output')).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
  console.log('Eleven chapter experiments, quiz feedback, progress and narrow English layout passed');
} finally {
  await browser.close();
  report(errors);
}
