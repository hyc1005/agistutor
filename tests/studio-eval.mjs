import {createServer} from 'vite';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {launch} from './helpers.mjs';
import {cases,simulate} from './studio-cases.mjs';
import {verifyProject,inspectPixels} from './studio-evidence.mjs';

import {ledger,validatePayload,authorize,paidCompletion,model,endpoint,canonical} from './studio-budget.mjs';
import {randomUUID} from 'node:crypto';
import {measure} from './studio-usage.mjs';
const paid=process.argv[3]==='--paid';
const probe=process.env.STUDIO_PROBE==='1';
if(paid&&probe)throw Error('recovery probes are offline only');
if(process.argv.length>3&&!paid||process.argv[2]&&!Object.hasOwn(cases,process.argv[2]))throw Error('expected [case] [--paid]');
const purpose=process.env.STUDIO_PURPOSE||'presentation';
if(!['presentation','publication'].includes(purpose))throw Error('invalid purpose');
const mode=process.env.STUDIO_MODE||'standard';
if(!['quick','standard','refine'].includes(mode)||paid&&(!process.argv[2]||process.argv.length!==4))throw Error('invalid evaluation parameters');
if(paid)await authorize();
const root='.verification/eval-'+Date.now();
await mkdir(root,{recursive:true});
const db=ledger(paid?new URL('../.verification/studio-first-four.sqlite',import.meta.url):root+'/simulation.sqlite');
const server=await createServer({server:{host:'127.0.0.1',port:5348,hmr:false,watch:null}});
await server.listen();
const base=server.resolvedUrls.local[0];
try{
  for(const [id,spec] of Object.entries(cases)){
    if(process.argv[2] && id!==process.argv[2])continue;
    const dir=root+'/'+id;
    await mkdir(dir,{recursive:true});
    const {browser,page}=await launch({width:1600,height:1080});
    const log={runId:randomUUID(),id,version:1,dataVersion:1,promptVersion:1,paid,model:paid?canonical:'simulated',mode,purpose,vision:'unassessed',turns:[],requests:[],artifacts:[],toolErrors:0,stop:'failure'};
    try{
      log.promptVersion=5;
      log.probe=probe;
      log.evidenceVersion=2;
      db.claim(id,log.runId);
      await run(page,id,spec,dir,log);
      log.stop=id==='missing'?'needs-data':'delivered';
      console.log(id,'OK');
    }catch(e){
      if(log.stop==='failure')log.failure=e.code==='ERR_ASSERTION'?'evidence':e.name==='TimeoutError'?'timeout':'execution';
      if(paid)log.checkLine=Number(e.stack?.match(/studio-(?:eval|evidence)\.mjs:(\d+)/)?.[1])||null;
      console.error(id,paid?[log.stop,log.failure,log.checkLine]:e);process.exitCode=1}
    finally{await browser.close();await writeFile(dir+'/result.json',JSON.stringify(log,null,2))}
  }
}finally{console.log(root,paid?'paid':'mock',db.used());db.close();await server.close()}

async function run(page,id,{geo,target,prompts},dir,log){
  const files=[],states=[];
  let turn=0,n=0,start,fault,accepting=false;
  page.on('download',d=>{
    if(!/\.png$/i.test(d.suggestedFilename()))return;
    const file=files.length+'.png',sent=start,submitted=turn;
    files.push(d.saveAs(dir+'/'+file).then(async()=>{
      const bytes=await readFile(dir+'/'+file);
      const readable=await page.evaluate(async png=>{
        const img=new Image();
        img.src='data:image/png;base64,'+png;
        try{await img.decode();return img.width>0}catch{return false}
      },bytes.toString('base64'));
      if(readable)log.artifacts.push({file,turn:submitted,ms:Date.now()-sent});
    }));
  });
  await page.route('**/*',async route=>{
    const url=route.request().url();
    if(url.startsWith(base+'api/'))return route.abort();
    if(url.startsWith(base))return route.continue();
    if(url!==endpoint+'chat/completions'||fault)return route.abort();
    if(!accepting||turn>=prompts.length||route.request().method()!=='POST')return route.abort();
    const at=Date.now();
    const reserve=()=>{
      db.reserve(id,log.runId,'main');
      log.requests.push({turn,at,ms:null,usage:null});
    };
    try{
      let body;
      if(paid)body=await paidCompletion(route.request().postDataJSON(),reserve);
      else{
        reserve();
        validatePayload(route.request().postDataJSON());
        let delta=simulate(id,turn,n);
        if(probe){
          // Inject a premature final message before a write or export. Resume
          // only when the production decision loop supplies a correction.
          const first=simulate(id,turn,0).tool_calls?.[0]?.function?.name;
          const planned=delta.tool_calls?.[0]?.function;
          const missingAction=first==='highlight_features'||planned?.arguments.includes('"layout.export"');
          if(missingAction&&!log.turnProbe?.includes(turn)){
            (log.turnProbe??=[]).push(turn);
            delta={content:'已完成操作。'};
          }else{
            if(missingAction&&log.turnProbe?.includes(turn)&&!n)
              assert.match(route.request().postDataJSON().messages.at(-1).content,/尚缺/);
            n++;
          }
        }else n++;
        body='data: '+JSON.stringify({choices:[{delta}]})+'\n\ndata: [DONE]\n\n';
      }
      const record=log.requests.at(-1);
      record.ms=Date.now()-at;
      Object.assign(record,measure(route.request().postDataJSON(),body));
      if(paid){
        await writeFile(dir+'/result.json',JSON.stringify(log,null,2));
        console.log(id,log.requests.length,record.ms,record.usage,record.tools);
      }
      await page.evaluate(remaining=>document.documentElement.dataset.studioRemainingRequests=String(remaining),
        db.remaining(id));
      await route.fulfill({headers:{'access-control-allow-origin':'*','content-type':'text/event-stream'},body});
    }catch(e){
      fault=e;
      log.stop=/budget/.test(e.message)?'budget':'transport';
      if(/^provider \d+$/.test(e.message))log.http=Number(e.message.split(' ')[1]);
      if(paid)console.error(log.stop,log.http??'blocked');
      await route.abort();
    }
  });
  await page.addInitScript(()=>{
    window.failed=0;
    if(window===top)addEventListener('message',e=>{
      if(e.origin===location.origin&&e.data?.rustgis==='result'&&!e.data.ok)window.failed++;
      if(e.origin===location.origin&&e.data?.rustgis==='project')window.snap=JSON.parse(e.data.text);
    });
  });
  const button=name=>page.getByRole('button',{name,exact:true});
  await page.goto(base+'#/studio');
  await page.evaluate(remaining=>document.documentElement.dataset.studioRemainingRequests=String(remaining),
    db.remaining(id));
  await button('模型管理').click();
  await page.locator('.agent-provider-item').filter({hasText:'OpenCode Go'}).click();
  await page.locator('#pm-apikey').fill('session-only');
  const input=page.getByLabel('手动添加模型 ID');
  await input.fill(model);
  await input.press('Enter');
  await page.locator('.agent-model-chip').filter({has:page.getByText(model,{exact:true})}).first().click();
  await button('关闭').click();
  await page.locator('input[type=file]').setInputFiles({name:'regions.geojson',mimeType:'application/geo+json',buffer:Buffer.from(JSON.stringify(geo))});
  await page.waitForFunction(count=>window.snap?.maps[0].layers.some(l=>l.dataset.features.length===count),geo.features.length,{timeout:60000});
  await page.locator('.studio-canvas-float-bar button:not([disabled])',{hasText:'导出工程'}).waitFor({timeout:60000});
  const before=await page.evaluate(()=>window.snap);
  const modeLabels={quick:'快速',standard:'标准',refine:'精修'};
  await button('模型管理').click();
  const selector=page.getByRole('button',{name:'工作模式',exact:true});
  assert.equal((await selector.textContent())?.trim(),'标准');
  const pickMode=async m=>{
    await selector.click();
    await page.getByRole('option',{name:new RegExp('^'+modeLabels[m])}).click();
  };
  for(const mode of ['quick','refine','standard'])await pickMode(mode);
  await pickMode(log.mode);
  await page.getByRole('dialog',{name:'工作台设置'}).getByRole('button',{name:'关闭',exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>window.snap),before);
  for(const prompt of prompts){
    n=0;
    await page.locator('.studio-composer textarea').fill(prompt);
    accepting=true;
    start=Date.now();
    await button('发送').click();
    await button('发送').waitFor({timeout:240000});
    log.turns.push(Date.now()-start);
    accepting=false;
    log.reviewMs=(log.reviewMs??0)+Number(await page.locator('.studio-composer').getAttribute('data-review-ms'));
    log.toolErrors=await page.evaluate(()=>window.failed);
    if(fault)throw fault;
    if(!log.requests.some(r=>r.turn===turn))throw Error('model not reached');
    if(id==='edit'&&turn===2)await page.waitForFunction(()=>window.snap.maps[0].layers[0].labels.enabled,null,{timeout:7500});
    states.push(await page.evaluate(()=>window.snap));
    const m=states.at(-1).maps[0],l=m.layers[0];
    (log.checkpoints??=[]).push({turn,layers:m.layers.length,layouts:states.at(-1).layouts?.length,
      projectionUnchanged:JSON.stringify(m.projection)===JSON.stringify(before.maps[0].projection),
      classCount:l?.renderer?.Unique?.classes?.length,labels:l?.labels?.enabled===true});

    turn++;
  }
  const end=states.at(-1);
  await Promise.all(files);
  if(!target){
    assert.deepEqual(end,before);
    assert.equal(files.length,0);
    const reply=await page.locator('.studio-msg-assistant').last().innerText();
    for(const rule of [/人口/,/缺|没有|未提供|找不到|不含|无法/,/提供|补充|上传/])assert.match(reply,rule);
    assert.doesNotMatch(reply,/\d+\s*万?人/);
    return;
  }
  const audit=(await page.locator('.studio-composer').getAttribute('data-review-audit'))??'';
  log.localPreview=audit.includes('已检查本地预览');
  if(!paid){
    assert.equal(files.length,1);
    assert.equal(log.localPreview,log.mode!=='quick');
  }
  const evidence=verifyProject(before,states,target);
  assert.ok(log.artifacts.length);
  const png=(await readFile(dir+'/'+(files.length-1)+'.png')).toString('base64');
  assert.ok(png.startsWith('iVBORw0KGgo'));
  const stats=await page.evaluate(inspectPixels,{...evidence,png});
  log.pixels=stats;log.layout={outside:evidence.report.outside.length,review:evidence.report.review.length,overMap:evidence.report.overMap.length};
  assert.ok(stats.coverage>.004&&stats.coverage<.25&&!stats.edge);
  assert.ok(Math.abs(stats.dx)<.1&&Math.abs(stats.dy)<.1);
  if(id==='hainan')assert.ok(stats.right>10);
}
