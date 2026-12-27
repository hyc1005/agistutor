import test from 'node:test';
import assert from 'node:assert/strict';
import {captureIdw,restored,weights} from '../src/agent/experiment-memory.ts';
const pair=()=>({power:2,probeX:30,probeY:50,study:{scene:'pair',edits:{S1:20}},showWeights:true});
test('question retains observed values and normalized shares across later edits',()=>{
  const x=pair(), s=captureIdw('one','a',1,x);
  x.power=4;
  x.study.edits.S1=60;
  assert.equal(s.points[0].z,20);
  assert.ok(Math.abs(weights(s).weights[0]-.8)<1e-10);
  assert.ok(Math.abs(weights(captureIdw('one','a',2,x)).weights[0]-16/17)<1e-10);
  assert.deepEqual(restored(JSON.parse(JSON.stringify(s)),'one'),s);
  assert.equal(restored(s,'two'),undefined);
  s.points[0].x++;
  assert.equal(restored(s,'one'),undefined);
});
import {candidates,captureSpectrum,describe} from '../src/agent/experiment-memory.ts';
test('source selection crosses topics without crossing session boundaries',()=>{
  const widget={widgetId:'idw_surface',props:pair()};
  const a={id:'a',widget,live:captureIdw('one','a',5,pair())};
  const b={id:'b',widget};
  const props={targets:['healthy_veg','dry_soil']};
  const c={id:'c',primitive:{primitiveId:'spectral_band_lab',props},live:captureSpectrum('one','c',9,props)};
  assert.equal(candidates([a,b,c],'one','幂指数调到 3')[0].card,'a');
  assert.equal(candidates([a,b,c],'one','之前那张 IDW')[1].card,'b');
  assert.equal(candidates([a,c],'one','光谱')[0].card,'c');
  assert.match(describe(c.live),/健康植被/);
  assert.equal(candidates([a,c],'two','IDW').length,0);
  c.live.curves[0][0]=1;
  assert.equal(restored(c.live,'one'),undefined);
});
import { decide, facts } from '../src/agent/continuation.ts';
test('same experiment, distinct actions and calculated prompt evidence',()=>{
  const s=captureIdw('one','a',1,pair());
  assert.equal(decide(s,'公式含义').mode,'text');
  assert.equal(decide(s,'S1 的权重呢').mode,'emphasize');
  assert.equal(decide(s,'为什么出现牛眼').mode,'switch');
  assert.equal(decide(s,'幂指数调到4').mode,'derive');
  assert.match(facts(s,'S1 的权重呢'),/"w":0.8/);
  const t=captureSpectrum('one','t',0,{targets:['healthy_veg','dry_soil']});
  assert.equal(decide(t,'红光差多少').band,'red');
  assert.equal(decide(t,'怎么算 NDVI').view,'index');
  assert.match(facts(t,'近红外'),/"nir":0.52/);
});
import { examine, enclosed } from '../src/agent/ui/visual-lab/enclosure.ts';
import { samplesFor, normalizeStudy } from '../src/agent/gis-widgets/experiment.ts';
test('closed component requires a bounded interior, excludes a constant plane or boundary connection',()=>{
  const p=samplesFor(normalizeStudy({scene:'peak'}));
  const ring=examine(p,2);
  assert.equal(ring.peak.id,'S5');
  assert.equal(ring.level,35);
  assert.ok(ring.path.length);
  assert.equal(ring.row[50],60);
  assert.equal(examine(p.slice(0,4),2),undefined);
  assert.equal(examine(samplesFor(normalizeStudy({scene:'pair'})),2),undefined);
  // The median alone misses the closed 32.5% line around the second observation.
  const two=examine(samplesFor(normalizeStudy({scene:'pair'})),2,true);
  assert.equal(two.level,32.5);
  assert.equal(two.peak.id,'S2');
  const cells=new Float64Array(9);cells[4]=2;
  assert.ok(enclosed(cells,2,4,1,true));
  cells[0]=2;
  assert.equal(enclosed(cells,2,4,1,true),false);
});
import { bandReadings, ndviEvidence } from '../src/agent/gis-primitives/math/band-evidence.ts';
test('spectral focus is independent of RGB, uses percentage points and rejects undefined NDVI',()=>{
  const s=captureSpectrum('one','card',1,{targets:['healthy_veg','dry_soil'],observedBand:'red',redChannel:'nir'});
  assert.equal(bandReadings(s.props,'nir').difference,21);
  assert.equal(bandReadings(s.props,'red').difference,19);
  assert.equal(decide(s,'这里差多少').band,'red');
  assert.equal(restored(s,'one').props.redChannel,'nir');
  assert.ok(Math.abs(ndviEvidence(.05,.52)-47/57)<1e-12);
  assert.equal(ndviEvidence(0,0),undefined);
  assert.equal(ndviEvidence(1,0),-1);
});
import { upsertSidebarSession, loadSidebarHistory, deleteSidebarSession } from '../src/agent/history-store.ts';
test('deduplication, recovery, denied storage and erasure are scoped to one session',()=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  let saved;
  const fake={getItem:()=>saved,setItem:(_,v)=>{saved=v}};
  Object.defineProperty(globalThis,'localStorage',{value:fake,configurable:true});
  try{
    const snap=captureIdw('one','a',9,{...pair(),selectedSample:'S2'});
    assert.equal(decide(snap,'这个点权重多少').point,'S2');
    const items=[{id:'a',kind:'widget',text:'',live:snap},{id:'u',kind:'user',text:'权重',asked:snap}];
    const list=upsertSidebarSession([],'one',items);
    assert.equal(JSON.parse(saved)[0].experiments.length,1);
    const copy=loadSidebarHistory()[0].items;
    assert.deepEqual(copy[1].asked,snap);
    assert.deepEqual(copy[0].live,snap);
    const ok=fake.setItem;
    fake.setItem=()=>{throw Error('quota')};
    let status;
    upsertSidebarSession(list,'two',items,v=>status=v);
    assert.equal(status,false);
    assert.equal(loadSidebarHistory().length,1);
    fake.setItem=ok;
    deleteSidebarSession(list,'one');
    assert.deepEqual(loadSidebarHistory(),[]);
  }finally{
    if(previous)Object.defineProperty(globalThis,'localStorage',previous);
    else delete globalThis.localStorage;
  }
});

