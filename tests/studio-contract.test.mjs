import test from 'node:test';
import assert from 'node:assert/strict';
import {allowTarget} from '../dev-proxy-policy.ts';
import {viewportHealth} from '../src/agent/adapters/rustgis-viewport.ts';
import {AgentCore} from '../src/agent/core.ts';
import {RustGisBridge} from '../src/agent/adapters/rustgis-bridge.ts';
import {RustGisStudioAdapter} from '../src/agent/adapters/rustgis-studio-adapter.ts';
import {inspectLayer} from '../src/agent/adapters/rustgis-layer-data.ts';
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
  assert.equal(calls.length,2);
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
