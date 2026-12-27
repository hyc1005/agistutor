import {readFile} from 'node:fs/promises';
import {createServer} from 'vite';
import {launch} from './helpers.mjs';
import assert from 'node:assert/strict';
const geo=JSON.parse(await readFile(process.argv[2],'utf8'));
const capital=geo.features.find(f=>+f.properties.adcode===110000);
const server=await createServer({server:{host:'127.0.0.1',port:5312,hmr:false}});
await server.listen();
const {browser,page}=await launch({width:1600,height:1080});
try{
  await page.route('**/*',route=>route.request().url().startsWith(server.resolvedUrls.local[0])?route.continue():route.abort());

  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForTimeout(1800);
  await page.screenshot({path:'.verification/audit-home.png'});
  await page.locator('.hero-floating-tools a[href="#/studio"]').click();
  await page.getByRole('button',{name:'打开 RustGIS 画布',exact:true}).click();
  await page.locator('.studio-canvas-float-bar button:not([disabled])',{hasText:'导出工程'}).waitFor({timeout:60000});
  const project=await page.evaluate(async({others,bj})=>{
    const {RustGisBridge}=await import('/src/agent/adapters/rustgis-bridge.ts');
    const {RustGisStudioAdapter}=await import('/src/agent/adapters/rustgis-studio-adapter.ts');
    const bridge=new RustGisBridge();
    const detach=bridge.attach(document.querySelector('iframe.studio-iframe'));
    const agent=new RustGisStudioAdapter(bridge);
    const command=(command,params)=>bridge.runCommand(command,params);
    const delay=ms=>new Promise(r=>setTimeout(r,ms));
    await command('map.basemap',{name:'blank',color:'#fce4e5'});
    for(const [fileName,features,color,outline] of [['其他省级行政区.geojson',others,'#e0e1e2','#a4a5aa'],['北京市.geojson',[bj],'#b92f41','#8f2131']]){
      await command('layer.addDataText',{fileName,text:JSON.stringify({type:'FeatureCollection',features})});
      const name=fileName.split('.')[0];
      for(let i=0;i<50&&!bridge.getProjectSnapshot().project?.maps[0]?.layers.some(l=>l.name===name);i++)await delay(150);
      const result=await agent.callTool('edit_layer_style',{layer:name,color,outline,width:1});
      if(!result.ok)throw Error(result.error+' '+bridge.getProjectSnapshot().project?.maps[0]?.layers.map(l=>l.name));
    }
    await command('map.zoomToExtent',{extent:[111.405,36,121.405,43.6]});
    await delay(1600);
    await command('layer.color',{layer:'北京市',color:'#90182a'});
    await command('labels.field',{layer:'北京市',field:'name'});
    await command('labels.enable',{layer:'北京市',on:true});
    await command('layer.transparency',{layer:'其他省级行政区',value:20});
    await command('map.basemap',{name:'blank',color:'#fff0ed'});
    await delay(800);
    const original=bridge.getProjectSnapshot().project.maps[0].camera;
    await command('map.zoomToExtent',{extent:[114,37,119,42]});
    await delay(800);
    await command('map.prevExtent',{});
    await delay(1200);
    const map=bridge.getProjectSnapshot().project.maps[0];
    if (JSON.stringify(original)!==JSON.stringify(map.camera)) throw Error('View was not restored');
    const snapshot=bridge.getProjectSnapshot().project;
    detach();
    return snapshot;
  },{others:geo.features.filter(f=>f!==capital),bj:capital});
  await page.screenshot({path:'.verification/audit-studio.png'});
  console.log(project.maps[0].basemap,project.maps[0].layers.map(l=>[l.name,l.dataset.features.length,JSON.stringify(l.renderer)]));
  assert.equal(project.maps[0].layers.length,2);
  assert.equal(project.maps[0].layers.reduce((n,l)=>n+l.dataset.features.length,0),geo.features.length);
  assert.equal(project.maps[0].basemap,'Blank');
  assert.deepEqual(project.maps[0].paper,[255,240,237,255]);

  const download = page.waitForEvent('download');
  await page.getByRole('button',{name:'导出工程'}).click();
  await (await download).saveAs('.verification/audit.rgis.json');
  const saved=JSON.parse(await readFile('.verification/audit.rgis.json','utf8'));
  assert.deepEqual(saved.maps[0],project.maps[0]);
  assert.equal(saved.maps[0].layers[0].labels.enabled,true);
  assert.equal(saved.maps[0].layers[1].transparency,20);
  assert.deepEqual(saved.maps[0].layers[0].renderer.Single.fill.slice(0,3),[144,24,42]);
  await page.reload();
  await page.locator('input[type=file]').setInputFiles([process.argv[2],process.argv[2]]);
  await page.locator('.studio-ctx-chip.is-canvas').filter({hasText:/china/i}).waitFor({timeout:65000});
  await page.getByText(/未重复导入/).waitFor();
  await page.reload();
  await page.evaluate(()=>{
    window.addEventListener('message',e=>{
      if(e.data?.rustgis==='project'&&e.data.text)window.reloadedMap=JSON.parse(e.data.text).maps[0];
    });
  });
  await page.locator('input[type=file]').setInputFiles('.verification/audit.rgis.json');
  await page.locator('.studio-ctx-chip.is-canvas').filter({hasText:'北京市'}).waitFor({timeout:65000});
  await page.waitForTimeout(1400);
  await page.screenshot({path:'.verification/audit-reopen.png'});
  // The iframe emits edits, not an acknowledgement echo for a loaded project.
  await page.evaluate(async()=>{
    const {RustGisBridge}=await import('/src/agent/adapters/rustgis-bridge.ts');
    const bridge=new RustGisBridge();
    const detach=bridge.attach(document.querySelector('iframe.studio-iframe'));
    await bridge.runCommand('layer.rename',{layer:'北京市',name:'北京（验证）'});
    detach();
  });
  await page.waitForFunction(()=>window.reloadedMap?.layers?.length===2,null,{timeout:12000});
  const state=await page.evaluate(()=>({paper:window.reloadedMap.paper,center:window.reloadedMap.camera.center}));
  assert.deepEqual(state.paper,project.maps[0].paper);
  assert.deepEqual(state.center,project.maps[0].camera.center);
  console.log('Local project round trip passed');
}finally{await browser.close();await server.close();}
