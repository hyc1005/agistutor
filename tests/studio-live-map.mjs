// Opt-in, billable live test. The browser only sees a temporary session placeholder.
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const [file,tag='live',count='8']=process.argv.slice(2);
assert.ok(file && /^[a-z0-9-]+$/i.test(tag));
const dir='.verification/'+tag;
await mkdir(dir,{recursive:true});
let key=process.env.OPENCODE_GO_KEY;
if(!key && process.stdin.isTTY){
  process.stdin.setRawMode(true);
  console.log('Temporary key (hidden)');
  key=await new Promise(resolve=>{
    let input='';
    function accept(chunk){
      input+=chunk;
      if(/[\r\n]/.test(input)){
        process.stdin.off('data',accept);
        process.stdin.setRawMode(false);
        process.stdin.pause();
        resolve(input.trim());
      }
    }
    process.stdin.on('data',accept);
  });
}
if(!key)throw Error('Missing credential');
const server=await createServer({server:{host:'127.0.0.1',port:5327,hmr:false}});
await server.listen();
const base=server.resolvedUrls.local[0];
let browser;
try{
  browser=await chromium.launch({channel:'msedge',headless:false,args:['--start-maximized','--enable-webgl']});
  const page=await browser.newPage({viewport:null});
  page.setDefaultTimeout(35000);
  const endpoint='https://opencode.ai/inference/go/v1/chat/completions';
  let requests=0,downloads=0;
  const saved=[];
  page.on('download',d=>{
    const name=d.suggestedFilename().endsWith('.png')?'map.png':'project.rgis.json';
    downloads++;
    saved.push(d.saveAs(dir+'/'+name));
  });
  await page.route('**/*',async route=>{
    const req=route.request();
    if(!req.url().startsWith(base))return route.abort();
    if(req.url()!==base+'api/llm-proxy')return route.continue();
    const payload=req.postDataJSON();
    if(payload.endpoint!==endpoint || ++requests>32)return route.abort();
    payload.headers.authorization='Bearer '+key;
    return route.continue({postData:JSON.stringify(payload)});
  });
  await page.addInitScript(()=>{
    if(window===window.top){
      window.ops=[];
      addEventListener('message',e=>{
        if(e.origin!==location.origin)return;
        const d=e.data;
        if(d?.rustgis==='project')window.snap=JSON.parse(d.text);
        if(d?.rustgis==='result'&&!d.ok)window.ops.push('failed: '+String(d.error).slice(0,140));
      });
    }else{
      // Record commands actually delivered to the same-origin RustGIS iframe.
      addEventListener('message',e=>{
        if(e.origin!==location.origin)return;
        const d=e.data;
        if(d?.rustgis==='run' && Array.isArray(window.top?.ops))window.top.ops.push(d.command);
      });
    }
  });
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const shot=name=>page.screenshot({path:dir+'/'+name+'.png'});
  await page.goto(base+'#/studio');
  await click('模型管理');
  await page.locator('.agent-provider-item').filter({hasText:'OpenCode Go'}).click();
  await page.locator('#pm-apikey').fill('session-only');
  const model=page.getByLabel('手动添加模型 ID');
  await model.fill('deepseek-v4.1-flash');
  await model.press('Enter');
  await page.locator('.agent-model-chip').filter({hasText:'deepseek-v4.1-flash'}).first().click();
  await click('关闭');
  await page.locator('input[type=file]').setInputFiles(file);
  await page.waitForFunction(()=>window.snap?.maps[0].layers.some(l=>l.dataset.features.length===35),null,{timeout:90000});
  await page.waitForTimeout(900);
  await shot('upload');
  const prompts=[
    '用我上传的省级边界做一张以北京市为视觉中心的专题地图。北京用醒目的强调色，其他省级行政区浅灰色，背景浅红色。请你自己设计边界、投影、缩放和留白，避免重复底图。先不要标注。',
    '把北京市改成深红色，其他不变。',
    '只给北京市加上名称标注。',
    '把其他省份的透明度调整为 30%，北京保持不变。',
    '把背景换成淡蓝色。',
    '以北京为中心再放大一点。',
    '撤销上一步，回到放大前的视图。',
    '请把当前地图导出为 PNG 图片和可以重新打开的工程文件。'
  ];
  const records=[];
  for(const [i,prompt] of prompts.slice(0,Number(count)).entries()){
    console.log('Turn',i+1);
    await page.evaluate(()=>window.ops=[]);
    const start=Date.now(),before=requests;
    await page.locator('.studio-composer textarea').fill(prompt);
    await click('发送');
    await page.waitForTimeout(1200);
    await shot('working-'+i);
    await page.getByRole('button',{name:'发送',exact:true}).waitFor({timeout:180000});
    await page.waitForTimeout(1100);
    const state=await page.evaluate(()=>{
      const m=window.snap.maps[0];
      return {ops:window.ops,paper:m.paper,base:m.basemap,camera:m.camera,projection:m.projection,
        layers:m.layers.map(l=>[l.name,l.dataset.features.length,l.visible,l.transparency,l.labels.enabled,l.renderer.Single?.fill,Object.keys(l.renderer),l.definition_query]),
        reply:[...document.querySelectorAll('.studio-msg-assistant .agent-md')].at(-1)?.innerText.slice(-400) || '',
        paused:!!document.querySelector('.studio-pause')};
    });
    const record={turn:i+1,ms:Date.now()-start,requests:requests-before,downloads,...state};
    records.push(record);
    console.log(JSON.stringify(record).replaceAll(key,'[redacted]'));
    await writeFile(dir+'/report.json',JSON.stringify(records,null,2).replaceAll(key,'[redacted]'));
    await shot('turn-'+i);
    if(state.paused || requests>=32 || !record.requests)break;
  }
  await Promise.all(saved);
  await page.waitForTimeout(3500);
} finally {await browser?.close();await server.close();}

