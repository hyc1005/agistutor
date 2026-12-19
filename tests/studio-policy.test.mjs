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
        {name:'run_rustgis_batch',id:'b',args:{steps:Array(5).fill({command:'map.zoomFull'})}},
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
  assert.ok(planTurn('改颜色').limit<planTurn('制作 A4 版面').limit);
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
