import {parseProject} from '../src/campus.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {RustGisStudioAdapter} from '../src/agent/adapters/rustgis-studio-adapter.ts';
import {AgentCore} from '../src/agent/core.ts';
import {planTurn} from '../src/agent/studio-policy.ts';
import {reduceAgentEvent,INITIAL_CHAT_TIMELINE} from '../src/agent/ui/chat-stream-reducer.ts';

function setup(fail=()=>false){
  const calls=[];
  let project;
  function change(fill=[255,0,0,170]){
    project={maps:[{layers:[{name:'Districts',renderer:{Single:{fill}},dataset:{fields:[{name:'pop',ty:'Integer'}]}}]}]};
  }
  change();
  const adapter=new RustGisStudioAdapter({
    getProjectSnapshot:()=>({project}),
    async runCommand(name,params){
      calls.push(name);
      if(fail(name,calls))throw Error('preview unavailable');
      if(name==='layer.color')change(params.color==='#ff0000'?undefined:[0,0,255,170]);
      return {id:1};
    }
  });
  return {adapter,calls,change};
}
const red={layer:'Districts',color:'#ff0000'};

test('unexecuted color change gets one correction, no premature success, no lost transcript',async()=>{
  const {adapter,calls}=setup();
  const events=[];
  const requests=[];
  const agent=new AgentCore({adapter,onEvent:e=>events.push(e),transport:{
    async completeTurn(req){
      requests.push(req);
      if(requests.length===1){
        req.onDelta({textDelta:'虚假完成'});
        return {content:'虚假完成',toolCalls:[]};
      }
      if(requests.length===2){
        assert.match(req.messages.at(-1).content,/尚缺填充颜色变化/);
        return {content:'',toolCalls:[{id:'change',name:'run_rustgis_command',args:{command:'layer.color',params:{layer:'Districts',color:'#0000ff'}}}]};
      }
      return {content:'处理结束',toolCalls:[]};
    }
  }});
  assert.equal(await agent.runTurn('只换片区的填充色，别动其他图层'),'处理结束');
  assert.equal(requests.length,3);
  assert.deepEqual(calls,['layer.color']);
  assert.doesNotMatch(JSON.stringify(events),/虚假完成/);
  await agent.runTurn('当前图层是什么？');
  const next=requests.at(-1).messages;
  // Append-only under threshold preserves KV prefix stability and full transcript
  assert.ok(next.some(m=>m.toolCallId==='change'));
  assert.ok(agent.getMessages().some(m=>m.toolCallId==='change'));
});

test('repeated successful reads stop, novel matching field searches are allowed',async()=>{
  const {adapter}=setup();
  const layer=adapter.budget.bridge.getProjectSnapshot().project.maps[0].layers[0];
  layer.dataset.fields=[{name:'adcode',ty:'Text'},{name:'name',ty:'Text'}];
  layer.dataset.features=['1','2','3','4'].map(n=>({attrs:[{Text:'110000'},{Text:n}]}));
  let calls=0;
  const agent=new AgentCore({adapter,transport:{async completeTurn({messages}){
    calls++;
    if(calls===3)assert.match(messages.at(-1).content,/不重复试探/);
    return {content:'',toolCalls:[{name:'inspect_layer_data',id:String(calls),args:{layer:'Districts',field:'name',search:String(Math.min(4,calls))}}]};
  }}});
  assert.match(await agent.runTurn('按已有属性整理地图'),/未获得新证据/);
  assert.equal(calls,7);
});

test('a manual project change invalidates repeat detection',async()=>{
  const {adapter,change}=setup();
  let calls=0;
  const agent=new AgentCore({adapter,transport:{async completeTurn({messages}){
    if(++calls===3)change([8,8,8,255]);
    if(calls===5){
      assert.doesNotMatch(messages.at(-1).content,/相同状态下已返回/);
      return {content:'检查结束',toolCalls:[]};
    }
    return {content:'',toolCalls:[{name:'inspect_project',id:String(calls),args:{}}]};
  }}});
  assert.equal(await agent.runTurn('检查图层'),'检查结束');
});

test('do not force an export for advice, negation or missing source fields',async()=>{
  const {adapter,calls}=setup();
  for(const input of ['如何导出会议用图？','先不要导出 PNG','按年均收入制图，导出 PNG']){
    let n=0;
    const agent=new AgentCore({adapter,transport:{async completeTurn(){
      n++;
      return {content:input.includes('收入')?'缺少收入字段，请补充数据':'说明',toolCalls:[]};
    }}});
    await agent.runTurn(input);
    assert.equal(n,1);
  }
  assert.deepEqual(calls,[]);
});

test('internal preview cannot fulfill an export and repeated unsupported claims are corrected locally',async()=>{
  const {adapter}=setup();
  adapter.callTool=async()=>({ok:true,content:'{"report":{"name":"Roads"}}',commands:['layout.publication','layout.export']});
  let n=0;
  const agent=new AgentCore({adapter,transport:{async completeTurn(){
    if(++n===1)return {content:'',toolCalls:[{id:'pub',name:'publish_map',args:{title:'Roads'}}]};
    return {content:'已导出文件',toolCalls:[]};
  }}});
  assert.match(await agent.runTurn('生成道路交通图并导出 PNG'),/未确认文件导出/);
  assert.equal(n,3);
});

test('silent decisions count toward telemetry without adding an invented reply',()=>{
  let state={...INITIAL_CHAT_TIMELINE,items:[{id:'u',kind:'user',text:'map'}]};
  for(const promptTokens of [3400,3710]){
    state=reduceAgentEvent(state,{type:'assistant_message',message:{id:'tmp',role:'assistant',content:''},usage:{promptTokens}});
  }
  assert.equal(state.items.length,1);
  assert.deepEqual(state.items[0].silentUsage.map(u=>u.promptTokens),[3400,3710]);
});

test('closing step is read-only and a real blocker never triggers another decision',async()=>{
  const {adapter,calls}=setup();
  const layer=adapter.budget.bridge.getProjectSnapshot().project.maps[0].layers[0];
  layer.dataset.fields=[{name:'adcode',ty:'Text'},{name:'name',ty:'Text'}];
  layer.dataset.features=['1','2','3'].map(n=>({attrs:[{Text:'110000'},{Text:n}]}));
  let n=0;
  const agent=new AgentCore({adapter,maxSteps:4,transport:{async completeTurn({tools,toolChoice}){
    if(++n===4){
      assert.ok(tools.length>0,'keep tools schema intact for prefix cache');
      assert.equal(toolChoice,'none');
      return {content:'缺少制图数据，请补充',toolCalls:[]};
    }
    return {content:'',toolCalls:[{name:'inspect_layer_data',id:String(n),args:{layer:'Districts',field:'name',search:String(n)}}]};
  }}});
  assert.match(await agent.runTurn('导出专题图'),/缺少制图数据/);
  assert.deepEqual(calls,[]);
});

test('host allowance spans turns, keeps the last response tool-free and stops before dispatch',async()=>{
  const {adapter}=setup();
  let left=3;
  const agent=new AgentCore({adapter,remainingRequests:()=>left,transport:{async completeTurn({tools,toolChoice,messages}){
    left--;
    if(left===2)return {content:'说明',toolCalls:[]};
    if(left===1){
      assert.ok(tools.length);
      assert.equal(toolChoice,'auto');
      return {content:'',toolCalls:[{id:'check',name:'inspect_project',args:{}}]};
    }
    assert.ok(tools.length>0,'keep tools schema intact for prefix cache');
    assert.equal(toolChoice,'none');
    assert.match(messages.at(-1).content,/剩余决策次数 1/);
    return {content:'缺少可用图层',toolCalls:[]};
  }}});
  await agent.runTurn('什么是缓冲区？');
  assert.match(await agent.runTurn('导出活动区图'),/缺少可用图层/);
  assert.match(await agent.runTurn('再看一下'),/额度已用完/);
  assert.equal(left,0);
});

test('a manual edit during a premature response prevents automatic retry',async()=>{
  const {adapter,change}=setup();
  let n=0,final;
  const agent=new AgentCore({adapter,onEvent:e=>{if(e.type==='done')final=e},transport:{async completeTurn(){
    n++;change([0,1,2,255]);
    return {content:'已换色',toolCalls:[]};
  }}});
  await agent.runTurn('请给地块换色');
  assert.equal(n,1);
  assert.equal(final.unverified,true);
});
test('both tool paths skip satisfied styles, then see manual edits',async()=>{
  const {adapter,change,calls}=setup();
  const native=()=>adapter.callTool('run_rustgis_command',{command:'layer.color',params:red});
  const style=()=>adapter.callTool('edit_layer_style',red);
  await native();await style();
  assert.deepEqual(calls,[]);
  change([1,2,3]);await native();await style();
  change([2,3,4]);await style();await native();
  assert.deepEqual(calls,['layer.color','layer.color']);
});
test('do not create the same layout again when activation fails',async()=>{
  for(const recover of [true,false]){
    const {adapter,calls}=setup((name,history)=>name==='layout.activate'&&(!recover||history.length===9));
    const result=await adapter.callTool('apply_publication_layout',{title:'test'});
    assert.equal(result.ok,recover);
    assert.equal(calls.filter(c=>c==='layout.new').length,1);
    assert.equal(calls.filter(c=>c==='layout.activate').length,2);
    if(recover)assert.equal(result.recovered,1);
    else assert.match(result.error,/layout.activate/);
  }
});
test('missing metric waits for a decision; valid field issues one command',async()=>{
  const {adapter,calls}=setup();
  const run=field=>adapter.callTool('apply_thematic_map',{layer:'Districts',field});
  assert.equal((await run('area')).ok,false);
  assert.match(adapter.budget.blocked,/字段/);
  assert.deepEqual(calls,[]);
  adapter.budget.start(5);
  assert.equal((await run('pop')).ok,true);
  assert.deepEqual(calls,['layer.symbology']);
});
test('budget blocks oversized batch and subsequent calls; Q&A does not resume',async()=>{
  const {adapter,calls}=setup();
  let report,turn=0;
  const agent=new AgentCore({adapter,onEvent:e=>{if(e.report)report=e.report;},transport:{
    async completeTurn({tools,messages}){
      if(!turn++)return {content:'',toolCalls:[
        {name:'run_rustgis_batch',id:'b',args:{steps:Array(65).fill({command:'map.zoomFull'})}},
        {name:'run_rustgis_command',id:'c',args:{command:'layout.new'}}
      ]};
      if(turn===2){
        assert.equal(tools.length,0);
        assert.deepEqual(messages.filter(m=>m.role==='tool').map(m=>m.toolCallId),['b','c']);
      }else assert.ok(tools.length);
      return {content:'ok',toolCalls:[]};
    }
  }});
  await agent.runTurn('调整颜色');
  assert.equal(report.pending.length,2);
  await agent.runTurn('比例尺有什么用？');
  assert.deepEqual(calls,[]);
  await agent.runTurn('继续');
  assert.equal(turn,3);
});
test('recovery metadata reaches collapsible trace',()=>{
  const started=reduceAgentEvent(INITIAL_CHAT_TIMELINE,{type:'tool_start',call:{name:'apply_publication_layout',id:'1',args:{}}});
  assert.match(started.liveStatus,/编排出版版面/);
  const end=reduceAgentEvent(started,{type:'tool_end',result:{callId:'1',ok:true,recovered:1,content:'ok'}});
  assert.equal(end.items[0].toolTrace.recovered,1);
});
test('paused task distinguishes questions, instructions and uncertainty',()=>{
  assert.ok(planTurn('把图例移到右边',{}).resume);
  assert.ok(planTurn('这样好吗',{}).readOnly);
  assert.ok(planTurn('什么是等面积投影？').readOnly);
  assert.equal(planTurn('改颜色').limit,planTurn('制作 A4 版面').limit);
});
test('a failed command cannot be followed by an unqualified success',async()=>{
  const {adapter}=setup(()=>true);
  let step=0;
  const agent=new AgentCore({adapter,transport:{async completeTurn(){
    if(step++===0)return {content:'',toolCalls:[{id:'failed',name:'run_rustgis_command',args:{command:'map.zoomFull'}}]};
    return {content:'已完成全部修改',toolCalls:[]};
  }}});
  assert.match(await agent.runTurn('调整地图范围'),/未能完成/);
});
test('stopping between commands does not dispatch another operation',async()=>{
  const stop=new AbortController();
  const {adapter,calls}=setup(()=>{stop.abort();return false;});
  adapter.budget.start(16,stop.signal);
  const result=await adapter.callTool('run_rustgis_batch',{steps:[{command:'map.zoomFull'},{command:'layout.new'}]});
  assert.equal(result.ok,false);
  assert.deepEqual(calls,['map.zoomFull']);
});
test('questions about progress do not authorize changes',()=>{
  for(const text of ['完成了吗？','能否继续？','已经执行了多少步？'])assert.equal(planTurn(text,{}).readOnly,true);
});
test('layout uses a blank A4 rather than layering decorations over a preset',async()=>{
  const {adapter,calls}=setup();
  const result=await adapter.callTool('apply_publication_layout',{title:'A4'});
  assert.equal(result.ok,true);
  assert.equal(calls.length,9);
  assert.equal(calls.includes('layout.page'),false);
});
test('a local map with an explicit paper color keeps its extent, layers and single background',async()=>{
  const {adapter,calls}=setup();
  const project=adapter.budget.bridge.getProjectSnapshot().project;
  Object.assign(project.maps[0],{basemap:'Blank',paper:[252,228,229,255]});
  const result=await adapter.callTool('apply_publication_layout',{
    title:'北京',backgroundColor:'#fce4e5',preserveView:true,theme:'atlas-clean'
  });
  assert.ok(result.ok);
  assert.ok(calls.every(c=>c.startsWith('layout.')));
  assert.equal(calls.filter(c=>c==='layout.addFrame').length,1);
});

test('paused view changes distinguish commands from questions',()=>{
  assert.equal(planTurn('撤销上一步',{}).resume,true);
  assert.equal(planTurn('可以撤销吗？',{}).readOnly,true);
  assert.equal(planTurn('回到上一视图',{}).resume,true);
  assert.match(setup().adapter.systemPrompt,/map.prevExtent/);
});

test('lab accepts legacy seeds and Route B snapshots but rejects invalid projects',()=>{
  const project={active_map:0,maps:[{layers:[]}],gp_history:[]};
  for(const format of [1,2])assert.equal(parseProject(JSON.stringify({...project,format})).format,format);
  assert.equal(parseProject(JSON.stringify({...project,format:3})),null);
  assert.equal(parseProject(JSON.stringify({...project,format:2,active_map:2})),null);
});

test('P0-2: target-level color, export format, stale export, polite color prompt, zero-match stall, and readOnly closing',async()=>{
  const {StudioProgress}=await import('../src/agent/studio-progress.ts');
  // 1. Wrong layer color change must still report missing color change
  const ctxMulti1={hostId:'s',summary:'',fingerprint:'v1',state:{panelContext:{layers:[
    {name:'wetlands',style:{fill:[255,0,0,255]}},
    {name:'roads',style:{fill:[200,200,200,255]}},
  ]}}};
  const ctxMulti2={hostId:'s',summary:'',fingerprint:'v2',state:{panelContext:{layers:[
    {name:'wetlands',style:{fill:[255,0,0,255]}},
    {name:'roads',style:{fill:[0,0,255,255]}},
  ]}}};
  const pWrong=new StudioProgress('把 wetlands 图层的填充色换成深绿色',ctxMulti1);
  pWrong.observe({id:'1',name:'run_rustgis_command',args:{command:'layer.color',params:{layer:'roads',color:'#0000ff'}}},
    {callId:'1',name:'run_rustgis_command',ok:true,content:'{}',commands:['layer.color']},'v1');
  assert.deepEqual(pWrong.missing(ctxMulti2),['填充颜色变化']);

  // 2. Changing only otherColor must not fulfill target fill color change
  const ctxU1={hostId:'s',summary:'',fingerprint:'u1',state:{panelContext:{layers:[
    {name:'parks',renderer:{colors:[[10,20,30,255]],other:[200,200,200,255]}},
  ]}}};
  const ctxU2={hostId:'s',summary:'',fingerprint:'u2',state:{panelContext:{layers:[
    {name:'parks',renderer:{colors:[[10,20,30,255]],other:[180,180,180,255]}},
  ]}}};
  const pOther=new StudioProgress('只换目标区域的填充色',ctxU1);
  pOther.observe({id:'1',name:'highlight_features',args:{layer:'parks',field:'park_name',value:'A',otherColor:'#b4b4b4'}},
    {callId:'1',name:'highlight_features',ok:true,content:'{}',commands:['layer.classStyle']},'u1');
  assert.deepEqual(pOther.missing(ctxU2),['填充颜色变化']);

  // 3. Requested SVG but exported PNG must report missing export
  const pSvg=new StudioProgress('导出 SVG 格式',ctxMulti1);
  pSvg.observe({id:'1',name:'run_rustgis_command',args:{command:'layout.export',params:{path:'map.png'}}},
    {callId:'1',name:'run_rustgis_command',ok:true,content:'{}',commands:['layout.export']},'v1');
  assert.deepEqual(pSvg.missing(ctxMulti1),['文件导出回执']);

  // 4. Stale export before edit must report missing export
  const pStale=new StudioProgress('换 wetlands 填充色并导出 PNG',ctxMulti1);
  pStale.observe({id:'1',name:'run_rustgis_command',args:{command:'layout.export',params:{path:'old.png'}}},
    {callId:'1',name:'run_rustgis_command',ok:true,content:'{}',commands:['layout.export']},'v1');
  pStale.observe({id:'2',name:'run_rustgis_command',args:{command:'layer.color',params:{layer:'wetlands',color:'#006400'}}},
    {callId:'2',name:'run_rustgis_command',ok:true,content:'{}',commands:['layer.color']},'v2');
  const ctxWetlandChanged={hostId:'s',summary:'',fingerprint:'v3',state:{panelContext:{layers:[
    {name:'wetlands',style:{fill:[0,100,0,255]}},
    {name:'roads',style:{fill:[200,200,200,255]}},
  ]}}};
  assert.deepEqual(pStale.missing(ctxWetlandChanged),['文件导出回执']);

  // 5. Polite confirmation question about color must trigger one retry
  const pAsk=new StudioProgress('只换目标的填充色，其他保持不变。',ctxMulti1);
  assert.equal(pAsk.correct(ctxMulti1,'请问希望改成什么颜色？请确认后再执行修改。',true),'retry');

  // 6. Novel zero-match inspect_layer_data calls must trigger stalled after 3 steps
  const pZero=new StudioProgress('导出 PNG',ctxMulti1);
  for(let i=0;i<3;i++){
    pZero.observe({id:String(i),name:'inspect_layer_data',args:{layer:'wetlands',field:'name',search:'miss'+i}},
      {callId:String(i),name:'inspect_layer_data',ok:true,content:JSON.stringify({matched:0,exactMatches:0,samples:[]})},'v1');
    pZero.finishStep();
  }
  assert.equal(pZero.stalled,true);

  // 7. Read-only turn with remaining === 1 must set toolChoice='none' while keeping schema prefix intact
  const {adapter}=setup();
  const seenChoices=[];
  const roAgent=new AgentCore({adapter,remainingRequests:()=>1,transport:{async completeTurn({tools,toolChoice}){
    seenChoices.push({toolCount:tools.length,toolChoice});
    return {content:'当前工程投影为 WebMercator',toolCalls:[]};
  }}});
  await roAgent.runTurn('请问当前工程投影是什么？');
  assert.equal(seenChoices.length,1);
  assert.equal(seenChoices[0].toolChoice,'none');
  assert.ok(seenChoices[0].toolCount>0);
});

test('P0-3: static prefix shrinks >=30%, multi-turn prefix stays 100% stable, project switch clears summaries, and Canvas diff omits unchanged fields',async()=>{
  const {adapter,change}=setup();
  // 1. Static prefix (system + schema) reduced >= 30% from v5 baseline (RustGIS system 4543 + 13 tools 8739 = 13282 B)
  const tools=adapter.listTools();
  assert.equal(tools.some(t=>t.name==='apply_publication_layout'),false);
  const sysBytes=Buffer.byteLength(adapter.systemPrompt);
  const schemaBytes=Buffer.byteLength(JSON.stringify(tools.map(t=>({type:'function',function:{name:t.name,description:t.description,parameters:t.parameters}}))));
  assert.ok(sysBytes+schemaBytes<=13282*0.7,`expected static prefix <= ${Math.floor(13282*0.7)}, got ${sysBytes+schemaBytes} (sys=${sysBytes}, schema=${schemaBytes})`);

  // 2. Changing review mode must NOT mutate adapter.systemPrompt (prefix cache stability)
  const beforePrompt=adapter.systemPrompt;
  adapter.review.begin('refine',new AbortController().signal);
  assert.equal(adapter.systemPrompt,beforePrompt);
  adapter.review.begin('quick',new AbortController().signal);
  assert.equal(adapter.systemPrompt,beforePrompt);

  // 3. Multi-turn prefix stability across 4 turns
  const turnPayloads=[];
  let seq=0;
  const agent=new AgentCore({adapter,transport:{async completeTurn({messages}){
    turnPayloads.push(messages.map(m=>JSON.stringify(m)));
    if(seq===0){seq++;return {content:'',toolCalls:[{id:'c1',name:'run_rustgis_command',args:{command:'layer.color',params:{layer:'Districts',color:'#0000ff'}}}]};}
    seq++;
    return {content:'完成轮次 '+seq,toolCalls:[]};
  }}});
  for(const prompt of ['第一轮换色','第二轮检查','第三轮微调','第四轮确认']){
    await agent.runTurn(prompt);
  }
  for(let i=1;i<turnPayloads.length;i++){
    const prev=turnPayloads[i-1],curr=turnPayloads[i];
    assert.ok(curr.length>prev.length);
    for(let j=0;j<prev.length;j++){
      assert.equal(curr[j],prev[j],`prefix mismatch at request ${i} message ${j}`);
    }
  }

  // 4. Switching project via reset(sessionId) clears old summaries/messages
  const sid=agent.getSessionId();
  agent.reset(sid);
  assert.equal(agent.getSessionId(),sid);
  assert.equal(agent.getMessages().length,0);

  // 5. Threshold-based archival compacts oldest turn and preserves failure details
  const {diffCanvasState}=await import('../src/agent/studio-progress.ts');
  const diff=diffCanvasState(
    {projection:'WebMercator',basemap:'Blank',layers:[{name:'A',fill:'#111'},{name:'B',fill:'#222'}]},
    {projection:'WebMercator',basemap:'Blank',layers:[{name:'A',fill:'#111'},{name:'B',fill:'#333'}]},
  );
  assert.equal('projection' in diff,false);
  assert.equal(diff.layers.length,1);
  assert.equal(diff.layers[0].name,'B');

  const {adapter:failAdapter}=setup(name=>name==='layer.nonexistent');
  const archivedReqs=[];
  let archStep=0;
  const archAgent=new AgentCore({adapter:failAdapter,archiveThresholdBytes:200,transport:{async completeTurn({messages}){
    archivedReqs.push(messages);
    if(archStep===0){archStep++;return {content:'',toolCalls:[{id:'e1',name:'run_rustgis_command',args:{command:'layer.nonexistent'}}]};}
    archStep++;
    return {content:'操作失败',toolCalls:[]};
  }}});
  await archAgent.runTurn('第一轮触发错误');
  await archAgent.runTurn('第二轮继续');
  const turn2Msgs=archivedReqs.at(-1);
  assert.equal(turn2Msgs.some(m=>m.role==='tool'),false);
  assert.ok(turn2Msgs.some(m=>m.role==='assistant'&&m.content.includes('失败记录')));
});

test('P1-1: non-China NYC inspectLayer, numeric stats, sensitive deny-list, hyphen field SQL quoting, bbox albers guard, and dark sheetGrid',async()=>{
  const {inspectLayer,highlight}=await import('../src/agent/adapters/rustgis-layer-data.ts');
  const {sheetGrid}=await import('../src/agent/adapters/sheet-grid.ts');
  const {CommandBudget}=await import('../src/agent/adapters/command-budget.ts');

  const nycParks={name:'nyc_parks',renderer:{Single:{}},labels:{enabled:false},dataset:{
    fields:[{name:'signname',ty:'Text'},{name:'acres',ty:'Float'},{name:'address',ty:'Text'},{name:'globalid',ty:'Text'},{name:'iso_a3',ty:'Text'}],
    features:[
      {attrs:[{Text:'Bryant Park'},{Float:9.6},{Text:'42nd St Private'},{Text:'{UUID-1}'},{Text:'USA'}],geometry:{Polygon:[[{x:-73.984,y:40.753},{x:-73.982,y:40.754}]]}},
      {attrs:[{Text:'Madison Square Park'},{Float:6.2},{Text:'23rd St Private'},{Text:'{UUID-2}'},{Text:'CAN'}],geometry:{Polygon:[[{x:-73.988,y:40.742},{x:-73.986,y:40.743}]]}},
    ],
  }};
  assert.equal(inspectLayer(nycParks,{field:'signname'}).samples.length,2);
  assert.equal(inspectLayer(nycParks,{field:'iso_a3'}).samples.length,2,'unfamiliar non-sensitive field should allow bounded samples');
  assert.deepEqual(inspectLayer(nycParks,{field:'acres'}).stats,{min:6.2,max:9.6,distinctCount:2});
  assert.deepEqual(inspectLayer(nycParks,{field:'address'}).samples,[]);
  assert.deepEqual(inspectLayer(nycParks,{field:'globalid'}).samples,[]);

  // Hyphenated field name quoting in highlight()
  const cmds=[];
  const hyphenLayer={name:'rivers',id:9,renderer:{Single:{}},labels:{enabled:false},dataset:{
    fields:[{name:'river-name',ty:'Text'}],
    features:[{attrs:[{Text:'Hudson River'}]}],
  }};
  const hProj={maps:[{layers:[hyphenLayer]}]};
  const hBridge={
    getProjectSnapshot:()=>({project:hProj}),
    runCommand:async(cmd,p)=>{
      cmds.push([cmd,p]);
      if(cmd==='layer.classStyle'){
        const fill=p.color.slice(1).match(/../g).map(c=>parseInt(c,16));
        if(p.other)hyphenLayer.renderer.Unique.other={fill};
        else hyphenLayer.renderer={Unique:{field:p.field,classes:[[p.value,{fill}]]}};
      }
      if(cmd==='labels.class.update')hyphenLayer.labels.where=p.where;
      if(cmd==='labels.field')hyphenLayer.labels.field=p.field;
      if(cmd==='labels.enable')hyphenLayer.labels.enabled=p.on;
    },
    waitForProject:async check=>assert.ok(check(hProj)),
  };
  await highlight(hyphenLayer,{field:'river-name',value:'Hudson River',color:'#115599',otherColor:'#dddddd',labelField:'river-name'},new CommandBudget(hBridge));
  assert.equal(hyphenLayer.labels.where,'"river-name" = \'Hudson River\'');

  // Bbox-based albers guard: allows NYC, blocks China even without adcode
  const nycProj={active_map:0,maps:[{layers:[nycParks]}]};
  const nycAdapter=new RustGisStudioAdapter({getProjectSnapshot:()=>({project:nycProj}),runCommand:async()=>({}),waitForProject:async()=>{}});
  assert.equal((await nycAdapter.callTool('run_rustgis_command',{command:'map.projection',params:{type:'albers'}})).ok,true);

  const chinaNoAdcode={active_map:0,maps:[{layers:[{name:'basins',visible:true,dataset:{fields:[{name:'basin',ty:'Text'}],features:[{geometry:{Polygon:[[{x:115,y:28},{x:117,y:30}]]}}]}}]}]};
  const cnAdapter=new RustGisStudioAdapter({getProjectSnapshot:()=>({project:chinaNoAdcode}),runCommand:async()=>({}),waitForProject:async()=>{}});
  assert.equal((await cnAdapter.callTool('run_rustgis_command',{command:'map.projection',params:{type:'albers'}})).ok,false);

  // Dark paper credit color adaptation
  const elems=['Map Frame','Panel Box','Locator','Title','Legend','Scale Box','Scale Bar','Scale','North Arrow','Sources'].map((name,id)=>({
    id,name,x:id?202:15,y:15,w:id?80:182,h:id<2?176:8,kind:{Text:{text:'NYC Open Data'}},
  }));
  const darkPatches=sheetGrid(elems,['0.0 – 5.0','5.0 – 10.0'],false,true);
  assert.equal(darkPatches.get(9).color,'#CBD5E1');
});

test('Phase 1B: multi-class sidebar compaction, orphan layout cleanup, and Graduated/Proportional progress checks',async()=>{
  const {sheetGrid}=await import('../src/agent/adapters/sheet-grid.ts');
  const {publish}=await import('../src/agent/adapters/publication.ts');
  const {rendererSummary}=await import('../src/agent/adapters/rustgis-layer-data.ts');
  const {StudioProgress}=await import('../src/agent/studio-progress.ts');
  const {CommandBudget}=await import('../src/agent/adapters/command-budget.ts');

  // 1. 11-class legend with Locator compacts textSize instead of throwing
  const elems=['Map Frame','Panel Box','Locator','Title','Legend','Legend Box','Scale Box','Scale Bar','Scale','North Arrow','Sources'].map((name,id)=>({
    id,name,x:id?202:15,y:15,w:id?80:182,h:id<2?176:8,kind:{Text:{text:'NYC Open Data'}},
  }));
  const compact=sheetGrid(elems,[
    'Neighborhood Park','Flagship Park','Playground','Triangle/Plaza','Nature Area',
    'Community Garden','Recreation Field','Waterfront Park','Historic House Park','Mall','Parkway',
    'Botanical Garden','Urban Forest Reserve',
  ],false,false);
  assert.ok(compact.get(4).textSize<11,'should compact legend textSize for 13 classes');
  assert.ok(compact.get(2).h>=24,'locator keeps readable minimum height');

  // 2. Extreme overflow triggers edit.undo to clean up orphan layout
  const undoCalls=[];
  const orphanProj={active_map:0,maps:[{layers:[{name:'big',visible:true,renderer:{Unique:{field:'c',classes:Array.from({length:25},(_,i)=>[`Very Long Category Label Number ${i}`,{fill:[10,20,30,255]}])}}}]}],layouts:[]};
  const orphanBudget=new CommandBudget({
    getProjectSnapshot:()=>({project:orphanProj}),
    runCommand:async(cmd,p)=>{
      undoCalls.push(cmd);
      if(cmd==='layout.publication')orphanProj.layouts.push({name:p.name,width:297,height:210,elements:elems});
      if(cmd==='edit.undo')orphanProj.layouts.pop();
      return {elements:[]};
    },
    waitForProject:async check=>check(orphanProj),
  });
  await assert.rejects(()=>publish(orphanBudget,{title:'Overflow Map'}),/侧栏内容超出可用高度/);
  assert.ok(undoCalls.includes('edit.undo'),'should undo orphan layout on sidebar overflow');
  assert.equal(orphanProj.layouts.length,0,'no orphan layout left behind');

  // 3. Graduated & Proportional rendererSummary + StudioProgress verification
  const gradSum=rendererSummary({name:'parks',renderer:{Graduated:{field:'acres',ramp:'viridis',classes:[{label:'0-2',style:{fill:[10,20,30,255]}},{label:'2-10',style:{fill:[40,80,120,255]}}]}}});
  assert.equal(gradSum.type,'Graduated');
  assert.equal(gradSum.ramp,'viridis');
  assert.deepEqual(gradSum.colors,[[10,20,30,255],[40,80,120,255]]);

  // RustGIS real snapshots may represent Graduated.classes as a numeric count
  const gradNumeric=rendererSummary({name:'Countries',renderer:{Graduated:{field:'pop_est',ramp:'YlGnBu',classes:5}}});
  assert.equal(gradNumeric.type,'Graduated');
  assert.equal(gradNumeric.classCount,5);
  assert.equal(gradNumeric.ramp,'YlGnBu');

  const propSum=rendererSummary({name:'subway',renderer:{Proportional:{field:'ridership',style:{fill:[200,50,50,255]}}}});
  assert.equal(propSum.type,'Proportional');
  assert.equal(propSum.field,'ridership');
  assert.deepEqual(propSum.colors,[[200,50,50,255]]);

  const ctxG1={hostId:'s',summary:'',fingerprint:'g1',state:{panelContext:{layers:[{name:'parks',renderer:gradSum},{name:'subway',renderer:propSum}]}}};
  const ctxG2={hostId:'s',summary:'',fingerprint:'g2',state:{panelContext:{layers:[{name:'parks',renderer:{...gradSum,ramp:'blues',colors:[[200,220,240,255],[20,60,120,255]]}},{name:'subway',renderer:propSum}]}}};
  const pGrad=new StudioProgress('把 parks 图层的分级设色改为蓝绿色带',ctxG1);
  pGrad.observe({id:'1',name:'run_rustgis_command',args:{command:'layer.symbology',params:{layer:'parks',type:'graduated',field:'acres',ramp:'blues'}}},
    {callId:'1',name:'run_rustgis_command',ok:true,content:'{}',commands:['layer.symbology']},'g1');
  assert.deepEqual(pGrad.missing(ctxG2),[]);

  const pWrongGrad=new StudioProgress('把 subway 图层的配色改一下',ctxG1);
  pWrongGrad.observe({id:'1',name:'run_rustgis_command',args:{command:'layer.symbology',params:{layer:'parks',type:'graduated',field:'acres',ramp:'blues'}}},
    {callId:'1',name:'run_rustgis_command',ok:true,content:'{}',commands:['layer.symbology']},'g1');
  assert.deepEqual(pWrongGrad.missing(ctxG2),['填充颜色变化']);
});
