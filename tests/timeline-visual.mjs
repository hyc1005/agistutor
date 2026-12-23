import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {launch} from './helpers.mjs';

const tool = (id, name, start) => ({
  kind:'tool', id, text:name,
  toolTrace:{callId:id, name, args:{layer:'Countries'}, startedAt:start, finishedAt:start+320, status:'ok', resultText:'完成'},
});
const items = [
  {kind:'user', id:'u', text:'如何读懂这张亚洲 GDP 分布图？', timing:{elapsedMs:12400,status:'done',model:'fixture'}},
  {kind:'assistant', id:'a', reasoning:'先检查图层字段、统计单位与分级方法。', text:''},
  tool('1','inspect_layer_data',100), tool('2','inspect_layout',500),
  {kind:'assistant', id:'b', reasoning:'数据单位为百万美元，接下来核对图例。', text:''},
  tool('3','publish_map',900),
  {kind:'assistant', id:'c', reasoning:'结合图例解释颜色和数值的关系。', text:'## 从颜色读出 GDP 分布\n先看**图例**，再比较相邻区域。\n\n- 深色表示较高的 GDP 总量。\n- 同一色阶内的数值仍可能不同。\n\n> 总量与人均水平是两个不同的指标。'},
];
// Inject only fixture state, exercising both production render paths without a transport.
const server = await createServer({server:{host:'127.0.0.1',hmr:false,watch:null},plugins:[{
  name:'timeline-fixture',enforce:'pre',transform(code,id){
    if (!/\/(StudioPage|GlobalCompactAgent)\.tsx$/.test(id)) return;
    const view = id.endsWith('StudioPage.tsx') ? 'studio' : 'teaching';
    return code.replace('useState<ChatTimelineState>(INITIAL_CHAT_TIMELINE)',
      `useState<ChatTimelineState>(window.fixture); window.update_${view} = (next,live) => { setRunning(live); setTimeline(next); }`)
      .replace('[running, setRunning] = useState(false)', '[running, setRunning] = useState(window.live)');
  },
}]});
await server.listen();
const {browser,page,errors}=await launch();
try {
  const base=server.resolvedUrls.local[0];
  await page.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());
  await page.addInitScript(items=>{
    window.live=location.search.startsWith('?live');
    window.complete={items:structuredClone(items),liveStatus:null,activeAssistantId:null};
    if(window.live) {
      delete items[0].timing;
      Object.assign(items.at(-1),{streaming:true,text:''});
    }
    window.fixture={items,liveStatus:null,activeAssistantId:null};
  },items);
  for(const view of ['studio','teaching']){
    const url=view==='studio'?'#/studio':'#/curriculum/earth';
    const log=page.locator(view==='studio'?'.studio-messages':'.compact-agent-messages');
    const shot=state=>log.screenshot({path:`.verification/timeline-${view}-${state}.png`,animations:'disabled'});
    async function visit(query='') {
      await page.goto(base+query+url);
      if (view==='teaching') {
        // Wait for the course session key before opening the drawer.
        await page.locator('.chapter-readout p').first().waitFor({timeout:20000});
        await page.locator('.teaching-launch').click({timeout:10000});
      }
    }
    await visit();
    await log.locator('.agent-md').waitFor({timeout:10000});
    await page.waitForTimeout(500);
    const summary=log.locator('.agent-chain-toggle');
    assert.equal(await summary.getAttribute('aria-expanded'),'false');
    assert.match(await summary.innerText(),/5 个阶段.*3 项操作.*12.4/s);
    await shot('closed');
    await summary.click();
    await log.locator('.agent-trace-bundle-toggle').first().click();
    assert.equal(await log.locator('.agent-trace-row').count(),2);
    await shot('open');
    await log.locator('.agent-trace-head').first().click();
    assert.match(await log.locator('.agent-trace-details').innerText(),/Countries/);
    await log.locator('.agent-reasoning-toggle').first().click();
    assert.match(await log.locator('.agent-reasoning-body').innerText(),/统计单位/);
    await summary.click();
    assert.equal(await log.locator('.agent-md').count(),1);
    await visit('?live');
    await log.locator('.agent-reasoning-body').waitFor({timeout:10000});
    assert.equal(await log.locator('.agent-reasoning-body').count(),1);
    await shot('live');
    assert.ok(await log.evaluate(e=>e.scrollWidth<=e.clientWidth));
    const reply = '## 空间分辨率 · Spatial resolution\n\n像元大小为 **10 m**，每个像元覆盖 100 m²。'
      + ' Sentinel-2 imagery captures changes in land cover.\n\n'
      + '- 比较同一区域的影像时，先确认投影和时间。\n- 读取 `EPSG:4326` 时注意经纬度单位。\n\n'
      + '| 指标 | Value |\n| --- | --- |\n| 面积 | 1,000.25 m² |\n\n```js\nconst area = 10 * 10;\n```';
    const update = (text,live) => page.evaluate(({view,text,live})=>{
      const next=structuredClone(window.complete);
      next.items[0].text='10 米空间分辨率是什么意思？';
      Object.assign(next.items.at(-1),{text,streaming:live});
      if(live) delete next.items[0].timing;
      window['update_'+view](next,live);
    },{view,text,live});
    const md = log.locator('.agent-md');
    await update(reply.slice(0,42),true);
    await md.locator('.agent-md-h').waitFor({timeout:3000});
    await update(reply.slice(0,90),true);
    await page.waitForTimeout(110);
    await update(reply,true);
    await md.locator('.agent-word').first().waitFor({timeout:3000});
    assert.ok(!(await md.innerText()).includes('const area'));
    await log.screenshot({path:`.verification/reply-${view}-stream.png`});
    await update(reply,false);
    await log.locator('.agent-md[aria-busy="false"]').waitFor({timeout:1500});
    assert.equal(await md.locator('pre').innerText(),'const area = 10 * 10;');
    assert.match(await md.locator('table').innerText(),/1,000.25/);
    assert.equal(await md.locator('.agent-word').count(),0);
    await log.screenshot({path:`.verification/reply-${view}-complete.png`});
    assert.equal(await summary.getAttribute('aria-expanded'),'false');
    await page.emulateMedia({reducedMotion:'reduce'});
    await visit('?live&reduce');
    await log.locator('.agent-reasoning-body').waitFor({timeout:10000});
    const long = '地图阅读与空间分析。\n\n'.repeat(60);
    await update(long+'第一段结束',true);
    await md.getByText('第一段结束').waitFor({timeout:1500});
    assert.ok(await log.evaluate(e=>e.scrollTop>100));
    await log.evaluate(e=>{e.scrollTop=0});
    const jump = page.getByRole('button',{name:'回到最新'});
    await jump.waitFor({timeout:3000});
    await update(long+'第一段结束。新增文字',true);
    await md.getByText(/新增文字/).waitFor({timeout:1500});
    assert.equal(await log.evaluate(e=>e.scrollTop),0);
    await jump.click();
    assert.ok(await log.evaluate(e=>e.scrollTop>100));
    await page.emulateMedia({reducedMotion:'no-preference'});
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); await server.close(); }
