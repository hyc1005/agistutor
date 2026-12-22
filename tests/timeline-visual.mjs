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
      `useState<ChatTimelineState>(window.fixture); window.finish_${view} = () => { setRunning(false); setTimeline(window.complete); }`)
      .replace('[open, setOpen] = useState(false)', '[open, setOpen] = useState(true)')
      .replace('[running, setRunning] = useState(false)', '[running, setRunning] = useState(window.live)');
  },
}]});
await server.listen();
const {browser,page,errors}=await launch();
try {
  const base=server.resolvedUrls.local[0];
  await page.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());
  await page.addInitScript(items=>{
    window.live=location.search==='?live';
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
    await page.goto(base+url);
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
    await page.goto(base+'?live'+url);
    await log.locator('.agent-reasoning-body').waitFor({timeout:10000});
    assert.equal(await log.locator('.agent-reasoning-body').count(),1);
    await shot('live');
    assert.ok(await log.evaluate(e=>e.scrollWidth<=e.clientWidth));
    await page.evaluate(view=>window['finish_'+view](),view);
    await log.locator('.agent-md').waitFor({timeout:5000});
    assert.equal(await summary.getAttribute('aria-expanded'),'false');
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); await server.close(); }
