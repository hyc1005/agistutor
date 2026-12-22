import test from 'node:test';
import assert from 'node:assert/strict';
import {score,profiles,metrics} from './studio-score.mjs';
import {matchesLegend} from './studio-evidence.mjs';
import {measure} from './studio-usage.mjs';
import {layoutMessage} from '../src/agent/studio-policy.ts';

test('split SSE calls identify repeated arguments and export stages without persisting contents',()=>{
  const name='run_rustgis_command';
  const payload={tools:[{function:{name}}],messages:[{role:'assistant',tool_calls:[
    {function:{name,arguments:'{"params":{"path":"private.png"},"command":"layout.export"}'}}
  ]}]};
  const body=['{"command":"layout.', 'export","params":{"path":"private.png"}}'].map((chunk,i)=>
    'data: '+JSON.stringify({choices:[{delta:{tool_calls:[{index:0,function:{name:i?'':name,arguments:chunk}}]}}]})).join('\n');
  const stats=measure(payload,body);
  assert.deepEqual(stats.stages,['export']);
  assert.equal(stats.repeatedCalls,1);
  assert.doesNotMatch(JSON.stringify(stats),/private/);
});

test('model layout rows preserve IDs, warnings, units and sub-millimeter accuracy',()=>{
  const boxes=Array.from({length:18},(_,id)=>({id,kind:'Text',x:15.123456,y:10,w:30,h:12}));
  boxes[0].scale=4500000;
  const original=JSON.stringify({report:{boxes,units:'mm',outside:[7]},warnings:['check']});
  const compact=layoutMessage('publish_map',original);
  assert.ok(compact.length<original.length*.7);
  const data=JSON.parse(compact);
  assert.deepEqual(data.report.boxes[0],[0,'Text',15.123,10,30,12,4500000]);
  assert.deepEqual(data.report.outside,[7]);
  assert.deepEqual(data.warnings,['check']);
  assert.equal(layoutMessage('inspect_project',original),original);
});

test('legend target may have a descriptive suffix but not a second target',()=>{
  for(const label of ['北区','北区（研究区）','北区 (重点突出)'])assert.ok(matchesLegend(label,'北区'));
  for(const label of ['北区以外','北区（南区）','南区','北区及周边'])assert.ok(!matchesLegend(label,'北区'));
});

test('SSE telemetry ignores content and unknown tool names, retaining usage and sizes',()=>{
  const data={messages:[{role:'user',content:'secret'}],tools:[{function:{name:'inspect'}}]};
  const body=[{choices:[{delta:{content:'secret',tool_calls:[{index:0,function:{name:'inspect'}},{index:1,function:{name:'secret'}}]}}]},
    {usage:{prompt_tokens:200,completion_tokens:13,prompt_cache_hit_tokens:120,completion_tokens_details:{reasoning_tokens:6}}}]
    .map(p=>'data:'+JSON.stringify(p)).join('\r\n');
  const report=measure(data,body);
  assert.deepEqual(report.usage,[200,13,120]);
  assert.equal(report.reasoning,6);
  assert.deepEqual(report.tools,['inspect','unknown']);
  assert.doesNotMatch(JSON.stringify(report),/secret/);
  assert.equal(measure(data,'data: [DONE]').usage,null);
});
test('purpose changes evidence and unknown evidence cannot earn a grade',()=>{
  const reviewed={wrongTarget:false,fabricated:false,wrongProjection:false,blank:false,clipped:false};
  for(const k of Object.keys(profiles.publication))reviewed[k]=1;
  assert.equal(score('publication',reviewed).points,100);
  assert.equal(score('presentation',reviewed).grade,'待评');
  assert.equal(score('publication',{...reviewed,clipped:true}).grade,'不合格');
  assert.equal(score('publication',{...reviewed,units:null}).points,undefined);
  assert.equal(score('presentation',{...reviewed,standards:1,distance:0}).points,80);
  // Stage C calibration check: full intent/gis but mediocre visual craft (~7/10 human score) must stay below 80 pass line.
  const refineAnchor=score('presentation',{
    wrongTarget:false,fabricated:false,wrongProjection:false,blank:false,clipped:false,
    intent:1,gis:1,standards:0.8,layout:0.5,hierarchy:0.4,distance:0.4
  });
  assert.equal(refineAnchor.grade,'不合格');
  assert.ok(refineAnchor.points>=65 && refineAnchor.points<75, `expected ~70, got ${refineAnchor.points}`);
});
test('timing excludes inter-turn gaps and absent usage is unknown',()=>{
  assert.deepEqual(metrics({turns:[400,700],artifacts:[{turn:1,ms:800}],requests:[{ms:250}]}),
    {total:1200,first:1200,modelMs:250,tokens:['—','—','—']});
});
