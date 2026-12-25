import test from 'node:test';
import assert from 'node:assert/strict';
import {allowTarget} from '../dev-proxy-policy.ts';
import {viewportHealth} from '../src/agent/adapters/rustgis-viewport.ts';
import {AgentCore} from '../src/agent/core.ts';
import {RustGisBridge} from '../src/agent/adapters/rustgis-bridge.ts';
import {RustGisStudioAdapter} from '../src/agent/adapters/rustgis-studio-adapter.ts';
import {focusExtent,filterFeatures,formatRankingText,inspectLayer,quantitativeRanking} from '../src/agent/adapters/rustgis-layer-data.ts';
import {preflightNativeCommand,renderCommandCatalog,renderCompactCommandCatalog,RUSTGIS_COMMANDS,searchCommandCatalog} from '../src/agent/adapters/rustgis-command-registry.ts';
import {parseOpenAiSseStream} from '../src/agent/transports/direct-llm.ts';

function setup(fail=false) {
  const calls=[];
  const layer={name:'china',id:4,renderer:{Single:{}},labels:{enabled:false},dataset:{
    fields:[{name:'adcode',ty:'Text'},{name:'name',ty:'Text'},{name:'center',ty:'Text'}],
    features:['北京市','河北省','北京市',null].map((name,i)=>({
      attrs:[{Text:i===1?'130000':'110000'},name?{Text:name}:'Null',{Text:'private'}],geometry:'private'
    }))}};
  const project={maps:[{layers:[layer]}]};
  const bridge={
    getProjectSnapshot:()=>({project}),
    runCommand:async(command,params)=>{
      calls.push([command,params]);
      if(fail)throw Error('[error.unknown-command] unknown command');
      if(command==='layer.classStyle'){
        const style={fill:params.color.slice(1).match(/../g).map(c=>parseInt(c,16))};
        if(params.other)layer.renderer.Unique.other=style;
        else layer.renderer={Unique:{field:params.field,classes:[[params.value,style]]}};
      }
      if(command==='labels.enable')layer.labels.enabled=params.on;
      if(command==='labels.field')layer.labels.field=params.field;
      if(command==='labels.class.update')layer.labels.where=params.where;
    },
    waitForProject:async check=>assert.ok(check(project)),
  };
  return {adapter:new RustGisStudioAdapter(bridge),calls,layer};
}
test('local inspection limits samples and excludes geometry, coordinates and nulls',()=>{
  const {layer}=setup();
  const result=inspectLayer(layer,{field:'name',search:'北京'});
  assert.deepEqual(result.samples,[{value:'北京市',count:2}]);
  assert.equal(result.exactMatches,0);
  assert.equal(inspectLayer(layer,{field:'name',search:'北京市'}).exactMatches,2);
  assert.equal(result.missing,1);
  assert.equal(inspectLayer(layer,{field:'name',limit:1}).truncated,true);
  assert.deepEqual(inspectLayer(layer,{field:'center'}).samples,[]);
  assert.throws(()=>inspectLayer(layer,{field:'missing'}));
  assert.throws(()=>inspectLayer(layer,{field:'name',limit:200}));
});
test('highlight confirms target, preserves prior styling and rejects zero matches',async()=>{
  const {adapter,calls,layer}=setup();
  const tool=extra=>adapter.callTool('highlight_features',{layer:'china',field:'adcode',value:110000,...extra});
  assert.equal((await tool({value:4,color:'#123456',otherColor:'#ffffff'})).ok,false);
  assert.equal(calls.length,0);
  assert.equal((await tool({color:'#123456',otherColor:'#ffffff'})).ok,true);
  assert.equal((await tool({otherTransparency:30,labelField:'name'})).ok,true);
  assert.deepEqual(layer.renderer.Unique.other.fill,[255,255,255,179]);
  const before=calls.length;
  assert.equal((await tool({otherTransparency:30,labelField:'name'})).ok,true);
  assert.equal(calls.length,before);
  assert.equal(layer.labels.where,"adcode = '110000'");
  assert.doesNotMatch((await adapter.getContext()).summary,/private/);
  assert.equal((await tool({value:'130000',color:'#333333'})).ok,false);
});
test('batch normalizes aliases, projection fitting and manual layout guard',async()=>{
  const {adapter,calls}=setup();
  const batch=steps=>adapter.callTool('run_rustgis_batch',{steps});
  await batch([{command:'map.projection',params:{type:'mercator'}},{command:'layer.transparency',params:{transparency:30}}]);
  assert.deepEqual(calls.map(c=>c[0]),['map.projection','map.zoomFull','layer.transparency']);
  assert.deepEqual(calls[2][1],{value:30});
  const rect={x:0,y:0,w:20,h:20};
  const result=await batch([{command:'layout.addFrame',params:rect},{command:'layout.addElement',params:rect}]);
  assert.equal(result.ok,false);
  assert.equal(calls.length,4);
});
test('unknown namespace breaker spans batch and single call with hints',async()=>{
  const {adapter,calls}=setup(true);
  let count=0;
  const agent=new AgentCore({adapter,transport:{async completeTurn({messages}){
    if(count++) {
      assert.match(messages.at(-1).content,/select.byAttributes/);
      return {content:'',toolCalls:[{id:'b',name:'run_rustgis_command',args:{command:'select.fake2'}}]};
    }
    return {content:'',toolCalls:[{id:'a',name:'run_rustgis_batch',args:{steps:[{command:'select.fake'}]}}]};
  }}});
  assert.match(await agent.runTurn('制作专题图'),/select\.\*/);
  // Preflight blocks unknown commands locally before hitting the RustGIS bridge.
  assert.equal(calls.length,0);
});
test('context is appended once to final result and system prefix is stable',async()=>{
  const {adapter}=setup();
  const requests=[];
  const agent=new AgentCore({adapter,transport:{async completeTurn({messages}){
    requests.push(messages);
    return {content:'',toolCalls:requests.length===1?[
      {id:'a',name:'inspect_project',args:{}},
      {id:'b',name:'highlight_features',args:{layer:'china',field:'adcode',value:'110000',color:'#223344',otherColor:'#ffffff'}}
    ]:[]};
  }}});
  await agent.runTurn('制作专题图');
  assert.equal(requests[0].length,2);
  assert.equal(requests[0][0].content,requests[1][0].content);
  assert.equal(JSON.parse(requests[1].at(-1).content).latestCanvas.layers[0].renderer.type,'Unique');
  assert.doesNotMatch(requests[1].at(-2).content,/latestCanvas/);
});
test('bridge waits for matching state and cleans up after timeout and cancellation',async()=>{
  const bridge=new RustGisBridge();
  const ac=new AbortController();
  const waiting=bridge.waitForProject(()=>false,ac.signal);
  ac.abort();
  await assert.rejects(waiting,/停止/);
  await assert.rejects(bridge.waitForProject(()=>false,undefined,5),/超时/);
  assert.equal(bridge.projectListeners.size,0);
});
test('malformed tool arguments never become implicit default edits',async()=>{
  const delta={tool_calls:[{index:0,id:'bad',function:{name:'undo_redo',arguments:'{"action":'}}]};
  const stream=new Response('data: '+JSON.stringify({choices:[{delta}]})+'\n\ndata: [DONE]\n\n').body;
  await assert.rejects(parseOpenAiSseStream(stream),/JSON/);
});
test('viewport rejects far-away data only in a supported coordinate system',()=>{
  const camera={center:{x:0,y:0},res:100,bearing:0,pitch:0};
  const point={x:116,y:40};
  const layer={dataset:{features:[{geometry:{Polygon:[[[point]]]}}]}};
  const map={projection:'WebMercator',camera,layers:[layer]};
  const frame={width:1200,height:800};
  assert.equal(viewportHealth(map,frame),'out_of_view');
  assert.equal(viewportHealth({...map,projection:{Custom:'albers'}},frame),'unknown');
  assert.equal(viewportHealth({...map,camera:{...camera,pitch:30}},frame),'unknown');
  camera.center={x:12913060,y:4865942};
  assert.equal(viewportHealth(map,frame),'possible_intersection');
  assert.equal(viewportHealth({...map,layers:[]},frame),'no_visible_layers');
});
test('proxy permits builtins and explicitly configured exact origins only',()=>{
  assert.ok(allowTarget('https://api.deepseek.com/v1/models','GET'));
  assert.ok(!allowTarget('https://example.org/v1/models','GET'));
  assert.ok(!allowTarget('https://api.deepseek.com','DELETE'));
  assert.ok(allowTarget('http://localhost:11434/v1','POST','http://localhost:11434'));
  assert.ok(!allowTarget('http://localhost:11434/v1','POST'));
});

import {elementId,layoutReport,exportPath} from '../src/agent/adapters/publication.ts';
import {diagnosticReport} from '../src/agent/diagnostics.ts';

test('layout checks the entire box, ignores invisible items and allows frame nesting',()=>{
  const box=(id,kind,x,w=10)=>({id,kind:{[kind]:{}},x,y:5,w,h:10});
  const result=layoutReport({width:100,height:40,elements:[
    box(1,'MapFrame',0,100),box(2,'Legend',85),box(3,'Text',91),
    {...box(4,'Text',-20),visible:false},box(5,'ScaleBar',75)
  ]});
  assert.deepEqual(result.outside,[3]);
  assert.deepEqual(result.review,[[2,3]]);
  assert.equal(elementId({element:3}),3);
  assert.equal(elementId({id:0}),0);
  assert.equal(exportPath('北京/区位 图?'),'agistutor_北京区位_图.png');
});

test('turn diagnostics omit private payloads and prior turns',()=>{
  const events=[{kind:'user'},{kind:'user',text:'private',timing:{model:'test',mode:'refine',reviewMs:123,elapsedMs:500,status:'done'}},{kind:'tool',toolTrace:{
    name:'inspect_project',status:'error',resultText:'unknown projection private',
    args:{secret:'private'},commands:['map.projection','private data']
  }}];
  const report=diagnosticReport(events,'turn','test');
  assert.equal(report.events.length,2);
  assert.equal(report.events[0].timing.reviewMs,123);
  assert.equal(report.events[0].timing.mode,'refine');
  assert.equal(report.events[1].failure,'projection');
  assert.doesNotMatch(JSON.stringify(report),/private/);
});

test('Studio reads returned IDs before a write and still delivers after eight rounds',async()=>{
  const {adapter,calls}=setup();
  adapter.bridge.projectionIds=['equalEarth','demoProjection'];
  let requests=0;
  const agent=new AgentCore({adapter,transport:{async completeTurn({tools}){
    assert.match(tools.find(t=>t.name==='list_engine_commands').description,/demoProjection/);
    requests++;
    if(requests===10)return {content:'已完成',toolCalls:[]};
    const call=requests===9?{name:'run_rustgis_batch',args:{steps:[{command:'map.projection',params:{type:'demo_projection'}}]}}:
      {name:'inspect_layer_data',args:{layer:'china',field:'name',limit:requests}};
    return {content:'',toolCalls:[{id:String(requests),...call}]};
  }}});
  assert.equal(await agent.runTurn('制作专题图'),'已完成');
  assert.equal(calls[0][1].type,'demoProjection');
  assert.equal(requests,10);
});
test('focus uses all exact matches and ignores neighbouring regions',()=>{
  const {layer}=setup();
  layer.dataset.features.pop(); // Last fixture row has a null name but also matches 110000.
  const rect=(x,y)=>({Polygon:[[{x,y},{x:x+1,y:y+1}]]});
  layer.dataset.features.forEach((f,i)=>f.geometry=rect([100,125,102,123][i],30));
  const target={field:'adcode',value:110000};
  const [w,s,e,n]=focusExtent(layer,target);
  assert.equal((w+e)/2,101.5);
  assert.equal((s+n)/2,30.5);
  assert.ok(w<100 && e>103 && e<125 && s<30 && n>31);
  assert.throws(()=>focusExtent(layer,{...target,value:'11'}));
  assert.throws(()=>focusExtent({...layer,visible:false},target));
  assert.throws(()=>focusExtent({...layer,definition_query:'foo'},target));
  // Valid definition_query filters visible features before computing focus extent.
  const filteredLayer={...layer,definition_query:"adcode = '110000' AND name = '北京市'"};
  const [fw,fs,fe,fn]=focusExtent(filteredLayer,target);
  assert.equal((fw+fe)/2,101.5);
  assert.equal((fs+fn)/2,30.5);
  // Target excluded by definition_query must throw rather than focusing invisible features.
  assert.throws(()=>focusExtent({...layer,definition_query:"adcode = '130000'"},target),/未匹配/);
  assert.throws(()=>focusExtent({...layer,definition_query:"unknown_col = '110000'"},target),/未知字段/);
  layer.dataset.features[0].geometry=rect(-179,30);
  assert.throws(()=>focusExtent(layer,target));
  layer.dataset.features[0].geometry={Point:{x:NaN,y:1}};
  assert.throws(()=>focusExtent(layer,target));
});

test('invalid focus never creates a partial layout',async()=>{
  const {adapter,calls}=setup();
  const focus={layer:'china',field:'name',value:'不存在'};
  for(const options of [{focus},{focus,extent:[0,0,1,1]},{focus:null}]){
    assert.equal((await adapter.callTool('publish_map',{title:'test',...options})).ok,false);
  }
  assert.deepEqual(calls,[]);
});
import {dockSidebarScaleBar,minimalGrid,sheetGrid,sidebarRankingSlot,textHeight} from '../src/agent/adapters/sheet-grid.ts';
import {mapRecipe} from '../src/agent/adapters/map-recipes.ts';

test('sheet grid aligns both scale rows and arrow outside the main frame',()=>{
  const elements=['Map Frame','Panel Box','Locator','Title','Legend','Scale Box','Scale Bar','Scale','North Arrow','Sources'].map((name,id)=>({
    id,name,x:id?202:15,y:15,w:id?80:182,h:id<2?176:8,kind:{}
  }));
  const grid=sheetGrid(elements);
  const [bar,num,arrow]=[6,7,8].map(i=>grid.get(i));
  assert.equal(bar.x,num.x);
  assert.equal(bar.w,num.w);
  assert.equal(arrow.y+arrow.h/2,(bar.y+num.y+num.h)/2);
  assert.equal(arrow.x+arrow.w,grid.get(2).x+grid.get(2).w);
  for(const rect of grid.values()) assert.ok(rect.x>=202 && rect.y>=15 && rect.y+rect.h<=191);
  const long=sheetGrid(elements,['非常长的分类项目'.repeat(3),'其他类别']);
  assert.ok(long.get(4).h>grid.get(4).h);
  assert.ok(long.get(2).h<grid.get(2).h);
  assert.throws(()=>sheetGrid(elements,Array(35).fill('分类')),/侧栏/);
  elements[4].h=130;
  assert.throws(()=>sheetGrid(elements),/侧栏/);
  assert.ok(textHeight('长标题'.repeat(10),70,20)>textHeight('短标题',70,20));
});
test('map examples prefer a full study area over cropping and report map occlusion',()=>{
  assert.match(mapRecipe('以北京为中心，完整展示全国'),/全域/);
  assert.match(mapRecipe('人口密度分级设色'),/数值字段/);
  assert.match(mapRecipe('制作地图集'),/页名/);
  const map={x:0,y:0,w:100,h:80,id:1,kind:{MapFrame:{}}};
  assert.deepEqual(layoutReport({elements:[map,{...map,id:2,kind:{NorthArrow:{}}}]}).overMap,[2]);
});

test('Stage A: filterFeatures SQL parser, quantitativeRanking, and sidebarRankingSlot',()=>{
  const rows=[
    ['China','Asia',14342903,'a@b.com'],
    ['Japan','Asia',5081770,'b@b.com'],
    ['India','Asia',2875142,'c@b.com'],
    ['South Korea','Asia',1646739,'d@b.com'],
    ['Indonesia','Asia',1119190,'e@b.com'],
    ['Bhutan','Asia',2530,'f@b.com'],
    ['Timor-Leste','Asia',2017,'g@b.com'],
    ['United States','North America',21433226,'h@b.com'],
  ];
  const layer={
    name:'Countries',
    visible:true,
    definition_query:"continent = 'Asia' AND gdp_md >= 2000",
    diagram:{kind:'bar',categories:[{field:'gdp_md',colour:[15,118,110,255]}]},
    dataset:{
      fields:[
        {name:'name',ty:'Text'},
        {name:'continent',ty:'Text'},
        {name:'gdp_md',ty:'Integer'},
        {name:'email',ty:'Text'},
      ],
      features:rows.map(([name,continent,gdp,email])=>({
        attrs:[{Text:name},{Text:continent},{Int:gdp},{Text:email}],
      })),
    },
  };
  assert.equal(filterFeatures(layer).length,7);
  assert.equal(filterFeatures({...layer,definition_query:"continent IN ('Asia', 'North America') AND NOT (name LIKE 'U%')"}).length,7);
  assert.throws(()=>filterFeatures({...layer,definition_query:"continent = 'Asia"}),/引号/);

  const ranking=quantitativeRanking([layer],{language:'zh'});
  assert.ok(ranking);
  assert.equal(ranking.metricField,'gdp_md');
  assert.equal(ranking.labelField,'name');
  assert.equal(ranking.top[0].label,'China');
  assert.equal(ranking.top[0].formatted,'14.3M');
  assert.equal(ranking.bottom[0].label,'Timor-Leste');
  assert.equal(ranking.bottom[0].formatted,'2,017');
  assert.ok(!ranking.top.some(e=>e.label==='United States'), 'filtered-out features must not enter ranking');

  // Sensitive metric or label fields must be excluded.
  const sensitiveLayer={
    ...layer,
    diagram:{kind:'bar',categories:[{field:'salary',colour:[0,0,0,255]}]},
    dataset:{
      fields:[{name:'name',ty:'Text'},{name:'salary',ty:'Integer'}],
      features:rows.map(([name,,gdp])=>({attrs:[{Text:name},{Int:gdp}]})),
    },
  };
  assert.equal(quantitativeRanking([sensitiveLayer]),null);

  // Sidebar slot fits Top 5 + Bottom 5 when Locator is absent and Legend is short.
  const noLocElements=['Map Frame','Panel Box','Title','Panel Rule','Legend Box','Legend','Scale Box','Scale Bar','Scale','North Arrow'].map((name,id)=>({
    id,name,x:id?202:15,y:15,w:id?80:182,h:id<2?176:8,kind:{}
  }));
  const patches=sheetGrid(noLocElements,['gdp_md'],true);
  const slot=sidebarRankingSlot(noLocElements,patches,inc=>formatRankingText(ranking,{language:'zh',includeBottom:inc}),true);
  assert.ok(slot && slot.includeBottom, 'short legend without locator should fit Top 5 + Bottom 5');
  const legendPatch=patches.get(5);
  assert.ok(slot.y>=legendPatch.y+legendPatch.h+4.9, 'ranking slot must not overlap legend');
  assert.ok(slot.y+slot.h<=191, 'ranking slot must stay within Panel Box');

  // Sidebar slot is skipped when Locator is present.
  const withLoc=[...noLocElements,{id:99,name:'Locator',x:202,y:50,w:80,h:40,kind:{}}];
  const locPatches=sheetGrid(withLoc,['gdp_md'],true);
  assert.equal(sidebarRankingSlot(withLoc,locPatches,inc=>formatRankingText(ranking,{includeBottom:inc}),true),null);
});

test('local RustGIS command preflight normalizes aliases and blocks invalid commands before WASM',async()=>{
  // Safe command alias & param alias normalization
  assert.deepEqual(
    preflightNativeCommand('file.sample',{name:'countries'}),
    {command:'layer.addSample',params:{name:'countries'}},
  );
  assert.deepEqual(
    preflightNativeCommand('layer.definitionQuery',{layer:'Countries',filter:"continent = 'Asia'"}),
    {command:'layer.definitionQuery',params:{layer:'Countries',where:"continent = 'Asia'"}},
  );
  assert.deepEqual(
    preflightNativeCommand('labels.enable',{layer:'china',enabled:true}),
    {command:'labels.enable',params:{layer:'china',on:true}},
  );

  // Unknown command blocked with namespace catalog hint
  assert.throws(()=>preflightNativeCommand('layer.bogus',{}),/layer\.\*/);

  // Missing required param / invalid enum / numeric range / unsupported proportional renderer
  assert.throws(()=>preflightNativeCommand('layer.diagram',{layer:'Countries',kind:'bar'}),/fields/);
  assert.throws(()=>preflightNativeCommand('layer.diagram',{layer:'Countries',kind:'histogram',fields:['gdp_md']}),/bar \/ pie/);
  assert.throws(()=>preflightNativeCommand('layer.transparency',{value:150}),/100/);
  assert.throws(()=>preflightNativeCommand('layer.symbology',{layer:'Countries',type:'proportional',field:'pop_est'}),/proportional/);
  assert.throws(()=>preflightNativeCommand('layer.symbology',{layer:'Countries',type:'graduated'}),/field/);

  // Bridge never invoked when preflight rejects
  const {adapter,calls}=setup();
  const bad=await adapter.callTool('run_rustgis_command',{command:'layer.diagram',params:{layer:'china',kind:'histogram',fields:['a']}});
  assert.equal(bad.ok,false);
  assert.match(bad.content,/正确示例/);
  assert.equal(calls.length,0);

  // Single-source catalog covers all namespaces in RUSTGIS_COMMANDS and accepts "all"
  const catalog=renderCommandCatalog();
  assert.deepEqual(renderCommandCatalog('all'),catalog);
  for(const spec of RUSTGIS_COMMANDS){
    assert.ok(Array.isArray(catalog[spec.namespace])&&catalog[spec.namespace].length>0);
  }

  // Compact catalog includes all namespaces and collapses whole groups (all-or-count) when budget is tight
  const compact=renderCompactCommandCatalog();
  for(const spec of RUSTGIS_COMMANDS){
    const shortName=spec.command.slice(spec.namespace.length+1);
    assert.ok(compact.includes(shortName),`compact catalog missing ${spec.command}`);
  }
  assert.ok(adapter.systemPrompt.includes('可用原生命令目录'));
  const tight=renderCompactCommandCatalog(80);
  assert.match(tight,/按 namespace="/);
  for(const line of tight.split('\n')){
    const ns=line.match(/^- ([a-z]+)\.\*/)?.[1];
    assert.ok(ns,`unexpected catalog line: ${line}`);
    if(!line.includes('按 namespace=')){
      for(const spec of RUSTGIS_COMMANDS.filter(s=>s.namespace===ns)){
        assert.ok(line.includes(spec.command.slice(ns.length+1)));
      }
    }
  }

  // Enhanced list_engine_commands / searchCommandCatalog: exact command, alias, multi-token, and unknown hint
  assert.equal(searchCommandCatalog({command:'map.graticule'}).map?.length,1);
  assert.equal(searchCommandCatalog({search:'file.sample'}).layer?.[0]?.startsWith('layer.addSample'),true);
  assert.ok((searchCommandCatalog({search:'layer 填充'}).layer?.length??0)>=1);
  assert.deepEqual(searchCommandCatalog({command:'map.notARealCommand'}),{});
  const exactRes=await adapter.callTool('list_engine_commands',{command:'map.graticule'});
  assert.equal(exactRes.ok,true);
  assert.equal(exactRes.data.map?.length,1);
  const missRes=await adapter.callTool('list_engine_commands',{command:'map.notARealCommand'});
  assert.equal(missRes.ok,false);
  assert.match(missRes.content,/map\.\*/);

  // Top-level Studio tool mistakenly passed to run_rustgis_command gets clear redirect
  assert.throws(()=>preflightNativeCommand('list_engine_commands',{}),/工作台顶层工具/);
  assert.throws(()=>preflightNativeCommand('inspect_layout',{layout:'Map'}),/工作台顶层工具/);

  // layout.update supports visible:false for hiding credits/decorations; layoutReport includes MapFrame center
  assert.deepEqual(
    preflightNativeCommand('layout.update',{layout:'Map',element:5,visible:false}),
    {command:'layout.update',params:{layout:'Map',element:5,visible:false}},
  );
  const repWithCenter=layoutReport({width:297,height:210,elements:[
    {id:1,x:12,y:24,w:204,h:174,kind:{MapFrame:{scale:27000000,center:{x:10.4,y:51.2}}}}
  ]});
  assert.deepEqual(repWithCenter.boxes[0].center,[10.4,51.2]);
});

test('minimalGrid hides clutter, expands map frame, and floats non-overlapping legend + scale bar',()=>{
  const els=[
    {id:1,name:'Map Frame',x:15,y:27.4,w:267,h:147.1,kind:{MapFrame:{}}},
    {id:2,name:'Legend Box',x:19,y:162.5,w:24,h:8,kind:{Rectangle:{}}},
    {id:3,name:'Legend',x:21,y:164.5,w:20,h:4,kind:{Legend:{}}},
    {id:4,name:'Scale Box',x:200,y:159,w:78,h:11.4,kind:{Rectangle:{}}},
    {id:5,name:'Scale Bar',x:200,y:159,w:78,h:8,kind:{ScaleBar:{}}},
    {id:6,name:'Scale',x:200,y:167,w:78,h:3.4,kind:{Text:{text:'1:50,000,000'}}},
    {id:7,name:'Frame',x:10,y:10,w:277,h:190,kind:{Rectangle:{}}},
    {id:8,name:'Title',x:15,y:15,w:267,h:9.4,kind:{Text:{text:'亚洲主要国家 GDP 分布'}}},
    {id:9,name:'Reference Box',x:15,y:178.5,w:267,h:14.5,kind:{Rectangle:{}}},
    {id:10,name:'Reference Heading',x:17.5,y:181,w:262,h:3.3,kind:{Text:{text:'制图参考'}}},
    {id:11,name:'Reference',x:17.5,y:184.3,w:262,h:6.2,kind:{Text:{text:'WebMercator'}}},
  ];
  const patches=minimalGrid(els,['GDP（百万美元）'],false,{showSources:false,showReference:false});
  assert.equal(patches.get(7)?.visible,false,'outer frame hidden');
  assert.equal(patches.get(9)?.visible,false,'reference box hidden');
  assert.equal(patches.get(11)?.visible,false,'default reference hidden');
  const main=patches.get(1);
  assert.ok(main && main.w>=275 && main.h>=170,'main map frame expanded to full width & height');
  const legBox=patches.get(2);
  const scaleBox=patches.get(4);
  assert.ok(legBox && scaleBox && legBox.x+legBox.w+20<scaleBox.x,'floating legend and scale bar stay well separated');
  assert.equal(legBox.fill,'#FFFFFFE8');
  assert.equal(legBox.y+legBox.h,scaleBox.y+scaleBox.h);
  assert.equal(legBox.h,scaleBox.h);
  assert.equal(patches.get(3).x-legBox.x,4);
  assert.equal(patches.get(3).y-legBox.y,3);
  const multi=minimalGrid(els,['低','较低','中','较高','高'],true);
  assert.ok(multi.get(2).w>legBox.w && multi.get(2).h>legBox.h);
  assert.equal(multi.get(2).fill,multi.get(4).fill);
  assert.throws(()=>minimalGrid(els,Array(60).fill('过多类别')),/图例过高/);

  // With explicit reference, a compact 1-line footnote appears below the map frame
  const withRef=minimalGrid(els,['GDP'],false,{showSources:false,showReference:true});
  assert.equal(withRef.get(11)?.visible,true);
  assert.ok(withRef.get(11).y > withRef.get(1).y + withRef.get(1).h, 'footnote stays cleanly below expanded map frame');
});

test('dockSidebarScaleBar removes overMap on editorial/modular two-column styles without touching classic',()=>{
  const editorialEls=[
    {id:1,name:'Map Frame',x:15,y:33.2,w:180.9,h:141.3,kind:{MapFrame:{}}},
    {id:2,name:'Legend Box',x:201.9,y:18,w:80.1,h:28,kind:{Rectangle:{}}},
    {id:3,name:'Legend',x:203.9,y:20,w:76.1,h:24,kind:{Legend:{}}},
    {id:4,name:'Scale Box',x:153.2,y:159.2,w:38.7,h:11.4,kind:{Rectangle:{}}},
    {id:5,name:'Scale Bar',x:153.2,y:159.2,w:38.7,h:8,kind:{ScaleBar:{}}},
    {id:6,name:'Scale',x:153.2,y:167.2,w:38.7,h:3.4,kind:{Text:{text:'1:100M'}}},
    {id:7,name:'Reference Box',x:15,y:178.5,w:267,h:14.5,kind:{Rectangle:{}}},
  ];
  const patches=dockSidebarScaleBar(editorialEls);
  assert.ok(patches.size>=3,'scale bar group docked to right column');
  const patchedEls=editorialEls.map(e=>{
    const p=patches.get(e.id);
    return p?{...e,x:p.x,y:p.y,w:p.w,h:p.h}:e;
  });
  const rep=layoutReport({width:297,height:210,elements:patchedEls});
  assert.deepEqual(rep.overMap,[],'editorial overMap cleared');
  assert.deepEqual(rep.outside,[],'editorial outside empty');
  assert.deepEqual(rep.review,[],'editorial review empty');

  // Single-column classic style has no right sidebar -> untouched
  const classicEls=[
    {id:1,name:'Map Frame',x:15,y:27.4,w:267,h:147.1,kind:{MapFrame:{}}},
    {id:2,name:'Legend Box',x:19,y:162.5,w:24,h:8,kind:{Rectangle:{}}},
    {id:5,name:'Scale Bar',x:200,y:159,w:78,h:8,kind:{ScaleBar:{}}},
  ];
  assert.equal(dockSidebarScaleBar(classicEls).size,0);
});

test('preflightNativeCommand enriches diagram and graduated defaults while preserving explicit overrides',()=>{
  const diag=preflightNativeCommand('layer.diagram',{layer:'Countries',kind:'bar',fields:['gdp_md','pop_est']});
  assert.deepEqual(diag.params.fields,[
    {field:'gdp_md',color:'#096F73'},
    {field:'pop_est',color:'#CF681C'},
  ]);
  assert.deepEqual(diag.params.outline,{color:'#FFFFFF',width:0.45});
  assert.deepEqual(diag.params.size,{from:5,to:32});

  const customDiag=preflightNativeCommand('layer.diagram',{
    layer:'Countries',kind:'bar',fields:[{field:'gdp_md',color:'#112233'}],outline:{color:'#000000',width:1},size:{from:4,to:20}
  });
  assert.equal(customDiag.params.fields[0].color,'#112233');
  assert.deepEqual(customDiag.params.outline,{color:'#000000',width:1});
  assert.deepEqual(customDiag.params.size,{from:4,to:20});

  const grad=preflightNativeCommand('layer.symbology',{layer:'Countries',type:'graduated',field:'gdp_md'});
  assert.equal(grad.params.ramp,'YlGnBu');
});
