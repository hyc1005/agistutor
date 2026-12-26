import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeStudy,samplesFor,samplePairs,groupPairs,fit,gamma,loss,scenes} from '../src/agent/gis-widgets/experiment.ts';

test('teaching samples are bounded, repeatable and independently editable',()=>{
  for(const scene of Object.keys(scenes)){
    const s=normalizeStudy({scene}), a=samplesFor(s);
    assert.deepEqual(a,samplesFor(s));
    const b=samplesFor({...s,edits:{S2:91}});
    assert.equal(b[1].z,91);
    assert.deepEqual(a.filter(x=>x.id!=='S2'),b.filter(x=>x.id!=='S2'));
    assert.equal(samplePairs(a).length,a.length*(a.length-1)/2);
  }
  assert.equal(normalizeStudy({count:1e9}).count,100);
});
test('hand computed bins, degeneracies and known spherical model',()=>{
  const p=[10,14,16,22].map((z,i)=>({x:i*10,y:0,z}));
  const bins=groupPairs(samplePairs([...p,p[0]]),10);
  assert.equal(bins[0].n,4);
  assert.equal(groupPairs(samplePairs(p),10)[0].g,28/3);
  assert.equal(fit(bins),null);
  const m={range:51,nugget:12,partialSill:62};
  const exact=groupPairs(samplePairs(samplesFor(normalizeStudy({})))).map(b=>({...b,g:gamma(b.h,m)}));
  assert.ok(loss(exact,fit(exact))<1e-10);
  assert.equal(fit(exact.map(b=>({...b,g:0}))),null);
});

import {teachingProps} from '../src/agent/teaching-intent.ts';
import {subjects} from '../src/agent/gis-diagrams/science.ts';
import {executeRenderGisDiagram} from '../src/agent/gis-diagrams/tool.ts';

test('teaching goals never override explicit views or unsupported charts',()=>{
  assert.equal(teachingProps('spectral_band_lab',{goal:'explore'}).view,'curve');
  assert.equal(teachingProps('spectral_band_lab',{goal:'calculate',view:'compare'}).view,'compare');
  assert.equal(teachingProps('variogram_curve',{goal:'calculate',study:{seed:22}}).study.auto,true);
  assert.deepEqual(teachingProps('unknown',{goal:'explore'}),{goal:'explore'});
});

test('six science plate compositions pass the existing sanitizer',()=>{
  for(const subject of subjects){
    const {data,ok}=executeRenderGisDiagram({subject,title:'图',summary:'说明',intensity:'<script>'});
    assert.ok(ok);
    assert.match(data.html,/<svg/);
    assert.doesNotMatch(data.html,/<script/);
  }
  assert.equal(executeRenderGisDiagram({subject:'__proto__',title:'图',summary:'说明'}).ok,false);
});