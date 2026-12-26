import assert from 'node:assert/strict';
import {createServer} from 'vite';

import {writeFile} from 'node:fs/promises';
const tag = process.argv[2] === 'before' ? 'before' : 'after';
const server=await createServer({server:{host:'127.0.0.1',port:5294,hmr:false}});
await server.listen();
process.env.DEMO_URL=server.resolvedUrls.local[0].replace(/\/$/,'');
const {launch}=await import('./helpers.mjs');
const {browser,page,errors}=await launch();
const records=[];
let failure;
try {
  await page.addInitScript(()=>{
    window.commands=[];
    window.addEventListener('message',e=>{
      if(e.data?.rustgis==='run') window.commands.push(e.data.command);
      if(e.data?.rustgis==='project' && e.data.text) window.snapshot=JSON.parse(e.data.text);
    });
  });
  await page.goto(server.resolvedUrls.local[0]+'#/studio');
  await page.getByRole('button',{name:'设置',exact:true}).click();
  await page.getByRole('button',{name:'添加服务'}).click();
  await page.locator('.agent-preset-chip').filter({hasText:'DeepSeek'}).click();
  await page.locator('#pm-apikey').fill('test-placeholder');
  await page.locator('.agent-model-chip').filter({hasText:'deepseek-chat'}).first().click();
  await page.getByRole('button',{name:'关闭',exact:true}).click();
  await page.getByRole('button',{name:'打开 RustGIS 画布',exact:true}).click();
  await page.locator('.studio-canvas-float-bar button:not([disabled])',{hasText:'导出工程'}).waitFor({timeout:60000});
  let current;
  await page.route('https://api.deepseek.com/v1/chat/completions',async route=>{
    try{
      const index=records.length;
      const calls=[
        [],
        [['load_sample_or_geojson',{kind:'sample', name:'countries'}],['run_rustgis_command',{command:'layer.color',params:{color:'#ff0000'}}]],
        [['run_rustgis_command',{command:'layer.color',params:{color:'#ff0000'}}]],
        [['publish_map',{name:'世界地图',title:'世界地图',locator:'none'}]],
        [['run_rustgis_batch',{steps:Array(65).fill({command:'map.zoomFull'})}]],
        [],[]
      ][index];
      const step=calls[current.requests++];
      const delta=step?{tool_calls:[{index:0,id:'call_'+index+'_'+current.requests,type:'function',function:{name:step[0],arguments:JSON.stringify(step[1])}}]}:{content:'本地固定回放结束。'};
      await route.fulfill({status:200,headers:{'access-control-allow-origin':'*','content-type':'text/event-stream; charset=utf-8'},body:'data: '+JSON.stringify({choices:[{delta}]})+'\n\ndata: [DONE]\n\n'});
    }catch(e){failure=e;await route.fulfill({status:502,body:'provider unavailable'});}
  });
  const frame=page.frames().find(f=>f!==page.mainFrame());
  for(const prompt of ['什么是等面积投影？一句话回答。','加载内置 countries 示例并把该图层填充改为 #ff0000，保留其余设置。','再把同一图层填充改为 #ff0000，保留其余设置。','创建名为世界地图的 A4 横版布局，保留现有配色并打开预览。','调整颜色','比例尺有什么用？','继续执行']){
    current={prompt,requests:0};
    await frame.evaluate(()=>window.commands=[]);
    const start=Date.now();
    if(prompt==='继续执行')await page.getByRole('button',{name:prompt,exact:true}).click();
    else{
      await page.locator('.studio-composer textarea').fill(prompt);
      await page.getByRole('button',{name:'发送',exact:true}).click();
    }
    await page.getByRole('button',{name:'发送',exact:true}).waitFor({timeout:240000});
    current.ms=Date.now()-start;
    if(records.length===1) await page.waitForFunction(()=>window.snapshot?.maps?.[0]?.layers?.[0]?.renderer?.Single?.fill?.[0]===255);
    if(records.length===3)await page.waitForFunction(()=>window.snapshot?.layouts?.[0]?.elements?.length>=6);
    await page.waitForTimeout(400);if(failure)throw failure;
    current.commands=await frame.evaluate(()=>window.commands);
    current.result=await page.evaluate(()=>({layers:window.snapshot?.maps?.[0]?.layers?.map(l=>[l.name,l.renderer]),layouts:window.snapshot?.layouts?.map(l=>[l.name,l.elements?.length])}));
    current.reply=(await page.locator('.studio-msg-assistant').allTextContents()).at(-1)?.slice(-350);
    console.log(JSON.stringify(current).slice(0,850));
    if(records.length===3)assert.deepEqual(await page.evaluate(()=>window.snapshot.layouts.map(l=>[l.width,l.height])),[[297,210]]);
    if(records.length===4)assert.equal(await page.locator('.agent-trace-bundle.is-error').count(),0);
    if(records.length>=4)assert.equal(await page.locator('.studio-pause').count(),records.length===6?0:1);
    records.push(current);
    await writeFile('.verification/studio-'+tag+'.json',JSON.stringify(records,null,2));
    await page.screenshot({path:'.verification/studio-'+tag+'-'+records.length+'.png'});
  }
  assert.deepEqual(errors,[]);

  assert.deepEqual(records[0].commands,[]);
  assert.deepEqual(records[2].commands,[]);
  assert.ok(records[3].result.layouts[0][1]>=10);
  assert.deepEqual(records.slice(4).flatMap(x=>x.commands),[]);
  await page.getByRole('button',{name:'查看会话上下文与缓存统计'}).click();
  await page.getByText('最近各轮 · 总用时').waitFor();
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'导出会话诊断'}).click();
  const {readFile}=await import('node:fs/promises');
  const diagnostic=JSON.parse(await readFile(await (await download).path(),'utf8'));
  const times=diagnostic.events.filter(e=>e.timing);
  assert.equal(times.length,records.length);
  assert.ok(times.every(e=>e.timing.elapsedMs>0 && e.timing.model));
  await import('./studio-e2e.mjs');
} finally {await browser.close();await server.close();}
