import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createServer} from 'vite';
import {launch} from './helpers.mjs';

const shotDir = '.verification/handoff-a-e';
fs.mkdirSync(shotDir, { recursive: true });

const server=await createServer({server:{host:'127.0.0.1',hmr:false,watch:null}});
await server.listen();
const {browser,page,errors}=await launch({width:1440,height:900});
try {
  const base=server.resolvedUrls.local[0];
  await page.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());

  // Seed legacy v1 dev storage to verify it does NOT overwrite new defaults.
  await page.addInitScript(() => {
    try {
      sessionStorage.setItem('agis.dev.reply.v1', JSON.stringify({ speed: 55, size: 16, leading: 1.8, blur: 0.9, rise: 2 }));
    } catch { /* ignore */ }
  });

  // 1. Legacy ?replyLab=1 link must NOT auto-open dialog, must NOT render outer header button, and must strip only replyLab.
  await page.goto(base+'?replyLab=1&keep=yes#/studio',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'设置'}).waitFor({timeout:12000});
  const lab=page.getByRole('dialog',{name:'回复动效调试'});
  assert.equal(await lab.count(), 0, 'legacy ?replyLab=1 must not auto-open ReplyLab');
  assert.equal(await page.getByRole('button',{name:'回复动效调试'}).count(), 0, 'ReplyLab trigger must not sit in outer Studio header');
  const cleanedUrl = await page.evaluate(() => location.search + location.hash);
  assert.equal(cleanedUrl, '?keep=yes#/studio');

  // 2. Navigate to course with ?replyLab=1 and click globe: teaching drawer opens once, 0 outer ReplyLab triggers & 0 dialogs.
  await page.goto(base+'?replyLab=1#/curriculum/earth',{waitUntil:'domcontentloaded'});
  await page.locator('.chapter-readout p').first().waitFor({timeout:20000});
  await page.locator('.teaching-launch').click({timeout:10000});
  await page.getByRole('dialog',{name:'AI 地理助教'}).waitFor({timeout:5000});
  assert.equal(await lab.count(), 0, 'opening teaching drawer with ?replyLab=1 must not auto-open ReplyLab');
  assert.equal(await page.getByRole('button',{name:'回复动效调试'}).count(), 0, 'ReplyLab trigger must not sit in outer teaching drawer header');

  // Reload & navigate back/forward: still 0 ReplyLab dialogs.
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('.chapter-readout p').first().waitFor({timeout:20000});
  assert.equal(await lab.count(), 0);
  await page.goto(base+'#/studio',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'设置'}).waitFor({timeout:12000});
  assert.equal(await lab.count(), 0);

  // 3. Open Settings > Preferences > Developer Debug to launch ReplyLab with exact 7 user-specified defaults.
  await page.getByRole('button',{name:'设置'}).click();
  await page.getByRole('button',{name:'偏好',exact:true}).click();
  const trigger = page.getByRole('button',{name:'回复动效调试'});
  await trigger.waitFor({timeout:5000});
  await trigger.click();
  await lab.waitFor({timeout:5000});
  const button=name=>lab.getByRole('button',{name,exact:true});
  async function chooseSample(name) {
    await lab.getByRole('button',{name:'示例内容'}).click();
    await lab.getByRole('option',{name,exact:true}).click();
  }
  const speed=lab.getByRole('slider',{name:'显示速度'});
  const size=lab.getByRole('slider',{name:'正文字号'});
  const leading=lab.getByRole('slider',{name:'行高'});
  const fade=lab.getByRole('slider',{name:'正文淡入'});
  const blur=lab.getByRole('slider',{name:'初始模糊'});
  const rise=lab.getByRole('slider',{name:'标题上移'});
  const heading=lab.getByRole('slider',{name:'标题入场'});

  assert.equal(await speed.getAttribute('aria-valuenow'),'80');
  assert.equal(await size.getAttribute('aria-valuenow'),'15');
  assert.equal(await leading.getAttribute('aria-valuenow'),'1.45');
  assert.equal(await fade.getAttribute('aria-valuenow'),'190');
  assert.equal(await blur.getAttribute('aria-valuenow'),'1.2');
  assert.equal(await rise.getAttribute('aria-valuenow'),'5.5');
  assert.equal(await heading.getAttribute('aria-valuenow'),'240');

  const md=lab.locator('.agent-md');
  await chooseSample('数据分析');
  await button('看全文').click();
  await lab.locator('table').waitFor();
  assert.equal(await md.evaluate(el=>getComputedStyle(el).fontSize),'15px');
  assert.match(await md.locator('.agent-md-notice').innerText(),/范围/);
  await lab.screenshot({path:`${shotDir}/reply-lab-wide.png`});

  await size.press('ArrowRight');
  assert.equal(await size.getAttribute('aria-valuenow'),'15.5');
  await button('工作台宽度').click();
  await button('重播').click();
  await lab.locator('[aria-busy=true]').waitFor();
  await lab.locator('[aria-busy=false]').waitFor({timeout:8000});
  // Narrow width must NOT subtract 1px anymore!
  assert.equal(await md.evaluate(el=>getComputedStyle(el).fontSize),'15.5px');

  await chooseSample('操作步骤');
  await button('看全文').click();
  assert.equal(await lab.locator('ol li').count(),3);
  await lab.screenshot({path:`${shotDir}/reply-lab-narrow.png`});

  assert.match(await md.locator('.agent-md-notice').innerText(),/检查/);
  await page.evaluate(()=>{document.documentElement.dataset.theme='dark'});
  await lab.screenshot({path:`${shotDir}/reply-note-dark.png`});
  await page.evaluate(()=>{document.documentElement.dataset.theme='light'});
  await chooseSample('制图交付');
  await button('看全文').click();
  assert.match(await md.locator('.agent-md-notice.is-important').innerText(),/尚未导出/);
  await chooseSample('自定义');
  await lab.locator('textarea').fill('> 一段普通引文\n\n> **检查**　确认单位。\n\n> **文献**　原文。\n\n```md\n> **检查**　代码\n```');
  await button('看全文').click();
  assert.equal(await md.locator('blockquote').count(),2);
  assert.equal(await md.locator('.agent-md-notice').count(),1);
  assert.match(await md.locator('pre').innerText(),/检查/);
  await lab.locator('textarea').fill('## 自定义\n\n**离线测试**\n|A|B|\n|---|---|\n|1|2|');
  await button('看全文').click();
  await lab.locator('table').waitFor();
  await button('应用到本页').click();
  await lab.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--reply-size')),'15.5px');
  // Dev apply must NOT overwrite formal localStorage preferences!
  assert.equal(await page.evaluate(()=>localStorage.getItem('agistutor:reply:preferences:v1')), null);

  await trigger.click();
  await button('重置').click();
  assert.equal(await size.getAttribute('aria-valuenow'),'15');
  await button('应用到本页').click();

  await page.setViewportSize({width:390,height:844});
  await trigger.click();
  await chooseSample('概念解释');
  await button('看全文').click();
  assert.ok(await lab.evaluate(el=>el.scrollWidth<=el.clientWidth));
  await page.screenshot({path:`${shotDir}/reply-lab-mobile.png`});

  // Esc closes dialog and restores focus to trigger button.
  await page.keyboard.press('Escape');
  await lab.waitFor({state:'hidden'});
  const focusedLabel = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  assert.equal(focusedLabel, '回复动效调试');

  // 4. Verify formal Settings > Preferences > Appearance & Reading persists cleanly (already open on 偏好 tab).
  await page.setViewportSize({width:1440,height:900});
  const settingsSize = page.getByRole('slider',{name:'正文字号'});
  assert.equal(await settingsSize.getAttribute('aria-valuenow'),'15');
  for(let i=0;i<3;i++) await settingsSize.press('ArrowRight');
  await page.screenshot({path:`${shotDir}/settings-reading-dev.png`});
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('agistutor:reply:preferences:v1') ?? 'null'));
  assert.equal(stored?.version, 1);
  assert.equal(stored?.size, 16.5);
  await page.getByRole('button',{name:'恢复阅读默认', exact: true}).click();
  assert.equal(await settingsSize.getAttribute('aria-valuenow'),'15');

  assert.deepEqual(errors,[]);
  console.log('Reply lab & settings passed');
} finally {
  await browser.close();
  await server.close();
}
