import test from 'node:test';
import assert from 'node:assert/strict';
import {createProviderFromPreset,getProviderState,updateProviderState} from '../src/agent/providers/registry.ts';
import {mergeCatalog,parseOverrides,parseModelSpec,modelCaption,discover,checkDiscovery} from '../src/agent/providers/discovery.ts';
import {testProviderConnection} from '../src/agent/providers/client.ts';

test('profile overrides are independent of vendor defaults',()=>{
  const p=createProviderFromPreset('openai');
  const patch=parseOverrides('anthropic=https://example.org/v1 models=https://example.org/list refresh=15 include=sonnet-* sonnet-small=200k',p);
  assert.equal(patch.protocol,'anthropic');
  assert.equal(patch.modelsUrl,'https://example.org/list');
  assert.equal(patch.refreshMinutes,15);
  assert.equal(patch.models.at(-1).contextOverride,200000);
  assert.notEqual(p.baseUrl,patch.baseUrl);
  assert.throws(()=>parseOverrides('url=file:///test',p));
  assert.throws(()=>parseModelSpec('x=0'));
});
test('include filters preserve manually pinned models, active model and custom context',()=>{
  const p=createProviderFromPreset('openai');
  p.models=[parseModelSpec('gpt-4o=200k'),parseModelSpec('my-chat=1m'),{id:'existing'}];
  p.include='gpt-*, o1';
  const merged=mergeCatalog(p,[{id:'gpt-4o'},{id:'unknown'},{id:'o1'}],'existing');
  assert.deepEqual(merged.map(m=>m.id),['gpt-4o','o1','my-chat','existing']);
  assert.equal(merged[0].tools,true);
  assert.match(modelCaption(merged[0]),/200K/);
});
test('200 HTML is not a successful directory response',async()=>{
  const result=await testProviderConnection(createProviderFromPreset('local-ollama'),undefined,async()=>new Response('<html>'));
  assert.equal(result.ok,false);
});
test('scheduled discovery coalesces simultaneous calls and ignores stale endpoints',async t=>{
  const state=getProviderState();
  const p={...createProviderFromPreset('local-custom','stub'),refreshMinutes:15,models:[{id:'cached'}]};
  const original=global.fetch;
  t.after(()=>{global.fetch=original;updateProviderState(()=>state);});
  let count=0;
  global.fetch=async url=>{
    if(url==='https://models.dev/api.json')throw Error('offline');
    count++;
    return Response.json({data:[{id:'new'}]});
  };
  updateProviderState(prev=>({...prev,providers:[p]}));
  checkDiscovery();
  const task=discover(p);
  assert.equal(task,discover(p));
  updateProviderState(prev=>({...prev,providers:[{...p,baseUrl:'http://localhost:8801/v1'}]}));
  await task;
  assert.equal(count,1);
  assert.equal(getProviderState().providers[0].models[0].id,'cached');
  checkDiscovery();
  assert.equal(count,1);
});

test('a changed endpoint can be tested while its old request is in flight',async t=>{
  const state=getProviderState();
  const original=global.fetch;
  t.after(()=>{global.fetch=original;updateProviderState(()=>state);});
  const first=createProviderFromPreset('local-custom','changing');
  const second={...first,baseUrl:'http://localhost:8898/v1'};
  let calls=0;
  global.fetch=async url=>{
    if(url==='https://models.dev/api.json')throw Error('offline');
    return Response.json({data:[{id:'response-'+(++calls)}]});
  };
  updateProviderState(prev=>({...prev,providers:[first]}));
  const old=discover(first);
  updateProviderState(prev=>({...prev,providers:[second]}));
  const fresh=discover(second);
  assert.notEqual(old,fresh);
  await Promise.all([old,fresh]);
  assert.equal(calls,2);
  assert.ok(getProviderState().providers[0].models.some(m=>m.id==='response-2'));
});
