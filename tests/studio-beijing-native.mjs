import {readFile} from 'node:fs/promises';
import {createServer} from 'vite';
import {launch} from './helpers.mjs';
import assert from 'node:assert/strict';
const geo=process.argv[2]?JSON.parse(await readFile(process.argv[2],'utf8')):{
  type:'FeatureCollection',
  features:[['北京市','110000',115],['邻区','130000',118]].map(([name,adcode,x])=>({
    type:'Feature',properties:{name,adcode},geometry:{type:'Polygon',coordinates:[[[x,39],[x+2,39],[x+2,41],[x,41],[x,39]]]}
  }))
};
const server=await createServer({server:{host:'127.0.0.1',port:5318,hmr:false}});
await server.listen();
const {browser,page}=await launch({width:1600,height:1080});
try{
  await page.route('**/*',route=>route.request().url().startsWith(server.resolvedUrls.local[0])?route.continue():route.abort());

  await page.goto(server.resolvedUrls.local[0]+'#/studio',{waitUntil:'domcontentloaded',timeout:60000});
  await page.getByRole('button',{name:'打开 RustGIS 画布',exact:true}).click();
  await page.locator('.studio-canvas-float-bar button:not([disabled])',{hasText:'导出工程'}).waitFor({timeout:60000});


  await page.evaluate(async geo=>{
    const {RustGisBridge}=await import('/src/agent/adapters/rustgis-bridge.ts');
    const bridge=new RustGisBridge();
    bridge.attach(document.querySelector('iframe.studio-iframe'));
    const {RustGisStudioAdapter}=await import('/src/agent/adapters/rustgis-studio-adapter.ts');
    const adapter=new RustGisStudioAdapter(bridge);
    const run=(name,args={})=>bridge.runCommand(name,args);
    const map=()=>bridge.getProjectSnapshot().project.maps[0];
    await run('layer.addDataText',{fileName:'china.geojson',text:JSON.stringify(geo)});
    await bridge.waitForProject(p=>p.maps[0].layers[0]?.dataset.features.length===geo.features.length,undefined,12000);
    const layer='china';
    const match={layer,field:'adcode',value:'110000'};
    const tool=async(name,args)=>{
      const result=await adapter.callTool(name,args);
      if(!result.ok)throw Error(result.content);
      return JSON.parse(result.content);
    };
    const probe=await tool('inspect_layer_data',{layer,field:'name',search:'北京'});
    if(!probe.samples.some(s=>s.value==='北京市'))throw Error('Missing Beijing');
    await run('map.basemap',{name:'blank',color:'#fce4e5'});
    await tool('highlight_features',{...match,color:'#b73535',otherColor:'#d9dde1'});
    if(map().layers[0].labels.enabled)throw Error('Unexpected labels');
    await tool('highlight_features',{...match,color:'#90182a'});
    await tool('highlight_features',{...match,labelField:'name'});
    await tool('highlight_features',{...match,otherTransparency:30});
    const l=map().layers[0];
    if(map().layers.length!==1 || String(l.renderer.Unique.classes[0][1].fill)!=='144,24,42,255' ||
       String(l.renderer.Unique.other.fill)!=='217,221,225,179' || !l.labels.enabled || l.labels.where!=="adcode = '110000'") throw Error('Four-turn verification failed');
    const before=adapter.budget.commands.length;
    await tool('highlight_features',{...match,otherTransparency:30,labelField:'name'});
    if(adapter.budget.commands.length!==before)throw Error('Duplicate highlight was replayed');
    if((await adapter.getContext()).state.viewport==='out_of_view') throw Error('False empty viewport');
    window.check=async()=>{
      const saved=bridge.getProjectSnapshot().raw;
      await run('layer.rename',{layer,name:'temporary'});
      await bridge.waitForProject(p=>p.maps[0].layers[0].name==='temporary');
      bridge.sendProjectText(saved);
      await run('layer.rename',{layer,name:'reloaded'});
      await bridge.waitForProject(p=>p.maps[0].layers[0].name==='reloaded');
      const restored=map().layers[0];
      if (!restored.labels.enabled || String(restored.renderer.Unique.other.fill)!=='217,221,225,179')throw Error('Reload failed');
      await run('layer.rename',{layer:'reloaded',name:layer});
      await run('layer.definitionQuery',{layer,where:"adcode = '110000'"});
      await run('layer.copy',{layer});
      await run('layer.paste');
      await run('layer.transparency',{value:30});
      await bridge.waitForProject(p=>p.maps[0].layers.length===2 && p.maps[0].layers[0].transparency===30);
      return map().layers.map(l=>l.definition_query);
    };
  },geo);
  await page.waitForTimeout(900);
  await page.screenshot({path:process.argv[2]?'.verification/native-bj.png':'.verification/native-fixture.png'});
  // Inspect the map, excluding the left legend and the ribbon.
  const image=await page.locator('iframe.studio-iframe').screenshot();
  const pixels=await page.evaluate(async bytes=>{
    const bitmap=await createImageBitmap(await (await fetch('data:image/png;base64,'+bytes)).blob());
    const ctx=new OffscreenCanvas(bitmap.width,bitmap.height).getContext('2d');
    ctx.drawImage(bitmap,0,0);
    const data=ctx.getImageData(300,220,bitmap.width-300,bitmap.height-260).data;
    let n=0;
    for(let i=0;i<data.length;i+=4)if(data[i]===144 && data[i+1]===24 && data[i+2]===42)n++;
    return n;
  },image.toString('base64'));
  assert.ok(pixels>5,'Beijing fill absent in map viewport');
  console.log('Beijing fill pixels:',pixels);
  await page.evaluate(async()=>{(await import('/src/i18n.ts')).setLocale('en')});
  await page.getByRole('button',{name:'Export project'}).waitFor();
  await page.locator('.studio-ctx-chip.is-canvas').filter({hasText:'china'}).waitFor();
  for(const width of [1440,1024,768]){
    await page.setViewportSize({width,height:900});
    const bar=await page.locator('.studio-canvas-float-bar').boundingBox();
    const frame=await page.locator('iframe.studio-iframe').boundingBox();
    assert.ok(bar && frame && bar.y+bar.height<=frame.y);
  }
  assert.deepEqual(await page.evaluate(()=>window.check()),Array(2).fill("adcode = '110000'"));
  console.log('Single-layer Beijing edits and native query/copy contracts passed');
}finally{await browser.close();await server.close()}
