import {readFile,mkdir} from 'node:fs/promises';
import {createServer} from 'vite';
import {launch} from './helpers.mjs';
import assert from 'node:assert/strict';
const reviewTest=process.env.STUDIO_REVIEW_TEST==='1';
const benchmark=process.argv[5];
const design=benchmark?JSON.parse(await readFile('.verification/design-1214/design.json','utf8')):{color:'#BC502D',otherColor:'#F2EFE6',paper:'#e1edf2'};
const geo=process.argv[2]&&process.argv[2]!=='fixture'?JSON.parse(await readFile(process.argv[2],'utf8')):{
  type:'FeatureCollection',
  features:[['北京市','110000',115],['邻区','130000',118]].map(([name,adcode,x])=>({
    type:'Feature',properties:{name,adcode},geometry:{type:'Polygon',coordinates:[[[x,39],[x+2,39],[x+2,41],[x,41],[x,39]]]}
  }))
};
await mkdir('.verification',{recursive:true});
const server=await createServer({server:{host:'127.0.0.1',port:5337,hmr:false}});
await server.listen();
const {browser,page}=await launch({width:1600,height:1080});
try{
  await page.route('**/*',route=>route.request().url().startsWith(server.resolvedUrls.local[0])?route.continue():route.abort());

  await page.goto(server.resolvedUrls.local[0]+'#/studio',{waitUntil:'domcontentloaded',timeout:60000});
  await page.getByRole('button',{name:'打开 RustGIS 画布',exact:true}).click();
  await page.locator('.studio-canvas-float-bar button:not([disabled])',{hasText:'导出工程'}).waitFor({timeout:60000});


  const downloads=[];
  page.on('download',dl=>downloads.push(dl));
  const render=await page.evaluateHandle(async ({geo,native,design,benchmark,reviewTest})=>{
    const {RustGisBridge}=await import('/src/agent/adapters/rustgis-bridge.ts');
    const bridge=new RustGisBridge();
    bridge.attach(document.querySelector('iframe.studio-iframe'));
    const {RustGisStudioAdapter}=await import('/src/agent/adapters/rustgis-studio-adapter.ts');
    const adapter=new RustGisStudioAdapter(bridge);
    let reviews=0;
    if(reviewTest)adapter.review.begin('refine',new AbortController().signal,async image=>{
      if(!image.startsWith('data:image/png'))throw Error('missing preview');
      reviews++;
      return '本地模拟，检查指北针与上方留白';
    });
    const run=(name,args={})=>bridge.runCommand(name,args);
    const map=()=>bridge.getProjectSnapshot().project.maps[0];
    await run('layer.addDataText',{fileName:'china.geojson',text:JSON.stringify(geo)});
    await bridge.waitForProject(p=>p.maps[0].layers[0]?.dataset.features.length===geo.features.length,undefined,12000);
    const layer='china';


    await bridge.probeCapability();
    const tool=async(name,args)=>{
      const res=await adapter.callTool(name,args);
      if(!res.ok) throw Error(res.content);
      return JSON.parse(res.content);
    };
    const command=(command,params)=>tool('run_rustgis_command',{command,params});
    if(!native) await command('map.projection',{type:'equal_earth'});
    await command('map.basemap',{name:'blank',color:design.paper});
    await tool('highlight_features',{layer,field:'adcode',value:'110000',color:design.color,otherColor:design.otherColor,label:'北京市',otherLabel:'其他省级行政区'});
    await command('labels.field',{layer,field:'name'});
    await command('labels.scaleRange',{layer,min:15000000});
    await command('labels.enable',{layer,on:true});
    return async ({style,position})=>{
      const title='北京市区位图_'+style+(position??'');
      const report=await tool('publish_map',{name:title,surrounds:position,title:'北京市区位图',...(style==='aligned'?{}:{style}),locator:'inset',focus:{layer,field:'adcode',value:'110000'},sources:geo.features.length>2?'省级行政区数据':'合成测试数据',reference:native?(map().projection==='WebMercator'?'网络墨卡托（EPSG:3857）':String(map().projection)):'Equal Earth'});
      let boxes=await tool('inspect_layout',{layout:title});
      if(reviewTest){
        if(reviews!==1||!boxes.audit.includes('本地模拟'))throw Error('review unavailable or duplicate');
        await command('layout.export',{layout:title,path:'draft.png',dpi:180});
        const arrow=boxes.boxes.find(b=>b.kind==='NorthArrow');
        const pos=arrow.y+0.5;
        await command('layout.update',{layout:title,element:arrow.id,y:pos});
        const next=await tool('inspect_layout',{layout:title});
        if(!adapter.review.draft||reviews!==2||!next.audit.includes('本地模拟')||
           Math.abs(next.boxes.find(b=>b.id===arrow.id).y-pos)>.05)throw Error('revision was not verified');
        if(JSON.stringify(boxes.boxes.filter(b=>b.id!==arrow.id))!==JSON.stringify(next.boxes.filter(b=>b.id!==arrow.id)))
          throw Error('unrelated elements changed');
        boxes=next;
      }
      const file=await command('layout.export',{layout:title,dpi:style==='aligned'?180:96});
      await command('layout.export',{layout:title,path:'check.svg',dpi:96});
      return {report,boxes,file,projection:map().projection,ids:bridge.projectionIds};
    };
  },{geo,design,benchmark,reviewTest,native:process.argv[4]==='default'});
  const {publicationStyles}=await import('../src/agent/adapters/publication.ts');
  const styles=process.argv[3]==='all'?publicationStyles:[process.argv[3]??'classic'];
  const failures=[];
  for(const position of benchmark?['inside','outside']:[undefined]) for(const style of styles){
    const started=performance.now();
    try{
      downloads.length=0;
      console.log('Style',style);
      const result=await render.evaluate((fn,arg)=>fn(arg),{style,position});
      console.log('Projection',result.projection,'available presets',result.ids.length,'review',result.boxes.review);
      assert.ok(result.ids.includes('equalEarth'));
      if(process.argv[4]!=='default') assert.match(JSON.stringify(result.projection),/equalearth/i);
      assert.equal(result.boxes.boxes.filter(b=>b.kind==='MapFrame').length,2);
      if(style==='aligned'){
        assert.equal(result.report.style,'aligned');
        if(position!=='inside')assert.deepEqual(result.boxes.overMap,[]);
        const {boxes}=result.boxes;
        const main=boxes.filter(b=>b.kind==='MapFrame').sort((a,b)=>b.w*b.h-a.w*a.h)[0];
        for(const kind of ['NorthArrow','Legend','ScaleBar']){
          const el=boxes.find(b=>b.kind===kind);
          assert.ok(position==='inside' && kind!=='Legend'?el.x+el.w<=main.x+main.w:el.x>=main.x+main.w+4,kind);
        }
      }
      assert.deepEqual(result.boxes.outside,[]);
      assert.deepEqual(result.boxes.review,[]);
      if(!reviewTest)assert.deepEqual(result.report.report.boxes,result.boxes.boxes);
      for(let i=0;downloads.length<(reviewTest?3:2) && i<200;i++)await page.waitForTimeout(100);
      assert.equal(downloads.length,reviewTest?3:2);
      const draft=downloads.find(d=>d.suggestedFilename()==='draft.png');
      if(reviewTest)await draft.saveAs('.verification/studio-review-draft.png');
      const dl=downloads.find(d=>d!==draft&&d.suggestedFilename().endsWith('.png'));
      const svg=await readFile(await downloads.find(d=>d.suggestedFilename().endsWith('.svg')).path(),'utf8');
      assert.match(svg,/aria-label="北京市"/);
      assert.match(svg,/其他省级行政区/);
      assert.doesNotMatch(svg,/aria-label="china"/);
      assert.equal(dl.suggestedFilename(),'agistutor_北京市区位图_'+style+(position??'')+(process.argv[4]==='default'?'.png':'_EqualEarth.png'));
      const output=benchmark?'.verification/publication-design-'+position+'.png':'.verification/'+(process.argv[2]?'publication-'+style+(process.argv[4]==='default'?'-default':''):'publication-fixture')+'.png';
      await dl.saveAs(draft?'.verification/studio-review-final.png':output);
      // Measure only the known test fill within the main frame, excluding the legend and locator.
      const frame=result.boxes.boxes.filter(b=>b.kind==='MapFrame').sort((a,b)=>b.w*b.h-a.w*a.h)[0];
      const stats=await page.evaluate(async ({png,frame,width,height,rgb})=>{
        const img=new Image();
        img.src='data:image/png;base64,'+png;
        await img.decode();
        const canvas=document.createElement('canvas');
        canvas.width=img.width;canvas.height=img.height;
        const ctx=canvas.getContext('2d');
        ctx.drawImage(img,0,0);
        const w=Math.round(frame.w*img.width/width),h=Math.round(frame.h*img.height/height);
        const {data}=ctx.getImageData(frame.x*img.width/width,frame.y*img.height/height,w,h);
        let count=0,x=0,y=0;
        for(let i=0;i<data.length;i+=4){
          if(data[i]!==rgb[0] || data[i+1]!==rgb[1] || data[i+2]!==rgb[2])continue;
          x+=i/4%w;y+=Math.floor(i/4/w);count++;
        }
        return {coverage:count/(w*h),dx:x/count/w-.5,dy:y/count/h-.5};
      },{rgb:design.color.slice(1).match(/../g).map(x=>parseInt(x,16)),png:(await readFile(draft?'.verification/studio-review-final.png':output)).toString('base64'),frame,width:result.boxes.width,height:result.boxes.height});
      const elapsedMs=Math.round(performance.now()-started);
      console.log('Main frame',position,stats,elapsedMs);
      assert.ok(stats.coverage>.004 && stats.coverage<.2);
      assert.ok(Math.abs(stats.dx)<.1 && Math.abs(stats.dy)<.1);
      if(benchmark){
        const {appendFile}=await import('node:fs/promises');
        await appendFile('.verification/design-1214/render.jsonl',JSON.stringify({
          at:new Date().toISOString(),task:'beijing-render-v1',position,elapsedMs,stats
        })+'\n');
      }
    }catch(error){console.error(style,error.message);failures.push(style)}
  }
  assert.deepEqual(failures,[]);
} finally {await browser.close();await server.close()}
