import { expect } from '@playwright/test';
import { launch, report, base } from './helpers.mjs';

process.env.AGISTUTOR_OFFLINE = 'source';
const { browser, page, errors } = await launch();
const requests = [];
let release;
const hold = new Promise(resolve => { release = resolve; });
try {
  await page.route('**/*', async route => {
    const req = route.request();
    if (req.url().includes('/rustgis/index.html')) return route.fulfill({
      contentType:'text/html',body:'<script>setTimeout(()=>parent.postMessage({rustgis:"ready"},location.origin),120)</script>'
    });
    if (req.url().endsWith('/mock-plate.svg')) return route.fulfill({
      contentType:'image/svg+xml', body:'<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><circle cx="10" cy="10" r="8"/></svg>'
    });
    if (req.url().endsWith('/chat/completions')) {
      requests.push(req.postDataJSON());
      if (requests.length === 1) await hold;
      return route.fulfill({ json: { choices: [{ message: { content: '模拟回答' } }] } });
    }
    return route.fallback();
  });
  await page.goto(base + '/#/curriculum/earth', { waitUntil:'domcontentloaded' });
  await expect(page.locator('.studio-canvas')).toBeVisible({timeout:15000});
  await page.locator('.teaching-launch').waitFor();
  await expect.poll(() => page.evaluate(async () => {
    const { readLesson } = await import('/src/agent/teaching-reading.ts');
    return readLesson('这里').visible.join(' ');
  })).toContain('高山雪线');
  await page.evaluate(async () => {
    const { updateProviderState, createProviderFromPreset } = await import('/src/agent/providers/registry.ts');
    const profile = createProviderFromPreset('openai', 'mock');
    updateProviderState(() => ({ providers: [{ ...profile, baseUrl: location.origin + '/mock', requiresApiKey: false, enabled: true }],
      activeProviderId: 'mock', activeModelId: 'gpt-4o' }));
    const ctx = await import('/src/agent-context.ts');
    for (const title of ['A 图', 'B 图']) {
      ctx.setAgentActiveMedia({ id:title, title, kind:'plate', caption:'样例', src:'/private-test' });
      ctx.requestAgentAssist({intent:'inspect-media', prompt:'讲解' + title});
    }
  });
  await expect.poll(() => requests.length).toBe(1);
  expect(JSON.stringify(requests[0])).toContain('A 图');
  expect(JSON.stringify(requests[0])).toContain('高山雪线');
  expect(JSON.stringify(requests[0])).not.toContain('private-test');
  await expect(page.getByText('待发送（', {exact:false})).toBeVisible();
  release();
  await page.getByText('立即发送').click({timeout:15000});
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[1].messages.at(-1).content).toContain('B 图');
  await expect(page.locator('.studio-msg-assistant')).toHaveCount(2);
  await page.evaluate(async () => {
    (await import('/src/agent-context.ts')).setAgentActiveMedia(null);
    const p = document.querySelector('.chapter-readout p');
    if (!p) throw Error('Missing earth text');
    const range = document.createRange();
    range.selectNodeContents(p);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  });
  await page.getByRole('button',{name:'引用到助教'}).click({timeout:15000});
  await page.locator('.compact-agent-composer textarea').fill('解释');
  await page.getByText('发送', {exact:true}).click();
  await expect.poll(() => requests.length).toBe(3);
  expect(requests[2].messages.at(-1).content).toContain('"quote"');
  await page.locator('.compact-agent-composer-tray').getByRole('button', { name: '移除' }).click();
  await page.evaluate(async () => {
    (await import('/src/agent-context.ts')).setAgentActiveMedia({
      id:'mock', title:'模拟标本', src:'/mock-plate.svg', kind:'specimen', caption:'圆'
    });
  });
  await page.locator('.compact-vision-btn').click({timeout:15000});
  await page.locator('.teaching-vision-confirm').getByRole('button', { name: '取消' }).click({timeout:15000});
  expect(requests).toHaveLength(3);
  await page.locator('.compact-vision-btn').click();
  await page.getByText('确认发送一次').click({timeout:15000});
  await expect.poll(() => requests.length).toBe(4);
  expect(JSON.stringify(requests[3])).toContain('data:image/jpeg');
  await page.locator('.compact-agent-composer textarea').fill('继续');
  await page.getByText('发送',{exact:true}).click();
  await expect.poll(() => requests.length).toBe(5);
  expect(JSON.stringify(requests[4])).not.toContain('image_url');
  await page.evaluate(() => { location.hash = '#/'; });
  await expect(page.locator('.compact-agent-drawer')).toHaveCount(0);
  await expect(page.locator('.teaching-launch')).toHaveCount(0);
  await page.evaluate(async () => {
    (await import('/src/agent-context.ts')).requestAgentAssist({intent:'general'});
  });
  await expect(page.locator('.compact-agent-drawer')).toBeVisible();
  await expect(page.locator('.studio-msg')).toHaveCount(0);
  const courses = await page.evaluate(async () => (await import('/src/curriculum.ts')).COURSES.map(c=>c.id));
  for (const id of courses) {
    const route = '#/curriculum/' + id;
    await page.evaluate(hash => {location.hash=hash;}, route);
    await page.waitForFunction(hash => window.__AGIS_AGENT_CONTEXT__?.route === hash,route);
    await expect(page.locator('.course-detail h1').first()).toBeVisible();
    await expect(page.locator('.teaching-launch')).toBeVisible();
    const evidence = await page.evaluate(async () => (await import('/src/agent/teaching-reading.ts')).readLesson('这里'));
    expect(evidence.visible.length, id).toBeGreaterThan(0);
  }
  console.log('Curriculum routes:',courses.length);
  const routes = ['#/lab/building-area','#/lab','#/remote/lab','#/projection/lab','#/software/lab','#/database/lab','#/cartography/lab'];
  for (const route of routes) {
    console.log('Checking',route);
    await page.evaluate(route => { location.hash = route; }, route);
    if (route === '#/software/lab') await page.getByText('待复核工程',{exact:true}).click();
    await page.waitForFunction(route => window.__AGIS_AGENT_CONTEXT__?.route === route &&
      window.__AGIS_AGENT_CONTEXT__?.lab?.status === 'ready',route,{timeout:12000});
    await page.locator('.teaching-launch').click({timeout:15000});
    const count = requests.length;
    await page.locator('.compact-agent-composer textarea').fill('这一步怎么做');
    await page.getByText('发送',{exact:true}).click();
    await expect.poll(() => requests.length).toBe(count+1);
    const text = requests.at(-1).messages.at(-1).content;
    expect(text).toContain('"lab"');
    expect(text).not.toMatch(/expectedFeatureIds|initialProject|geometry_type|mock-plate/);
    await page.evaluate(() => { location.hash = '#/learn/building-area'; });
    await page.waitForFunction(() => !window.__AGIS_AGENT_CONTEXT__?.lab);
  }
  await page.setViewportSize({width:390,height:844});
  await page.locator('.teaching-launch').click();
  await expect(page.locator('.compact-agent-composer textarea')).toBeVisible();
  await page.evaluate(() => {location.hash = '#/studio';});
  await expect(page.locator('.compact-agent-drawer,.teaching-launch')).toHaveCount(0);
  report(errors);
  console.log('Teaching checks:', requests.length, 'mock requests');
} finally {
  release();
  await browser.close();

}
