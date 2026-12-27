import './water.test.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {analysisFor,normalizeStudy,samplesFor,groupPairs,samplePairs,fit} from '../src/agent/gis-widgets/experiment.ts';
import {variogramLesson} from '../src/agent/gis-widgets/variogram-lesson.ts';
import {executeRenderGisWidget} from '../src/agent/gis-widgets/tool.ts';
import {buildWidgetAnchor,GIS_WIDGET_REGISTRY} from '../src/agent/gis-widgets/registry.ts';
import {CoursePageAdapter} from '../src/agent/adapters/course-page-adapter.ts';
import {scienceDiagram} from '../src/agent/gis-diagrams/science.ts';

const widgetId='variogram_curve';
const lesson=props=>executeRenderGisWidget({widgetId,props}).data;
const read=p=>variogramLesson(p,p.study);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9, a+' ≠ '+b);

test('B1–B3: independently enumerate unique pairs, trace membership and both coordinates',()=>{
  for(const scene of ['smooth','noisy','symmetric','pair','cluster','peak','random']){
    const study=normalizeStudy({scene,count:100});
    const pts=samplesFor(study);
    const narrow=analysisFor(study);
    assert.equal(narrow.pairs.length,pts.length*(pts.length-1)/2);
    for(const width of [8,16]){
      const a=analysisFor(study,width);
      assert.equal(narrow.pairs,a.pairs);
      assert.equal(analysisFor({...study,manual:{range:95},auto:true},width).bins,a.bins);
      const sums=new Map();
      for(let j=1;j<pts.length;j++) for(let i=0;i<j;i++){
        const u=pts[i],v=pts[j];
        const h=Math.sqrt((u.x-v.x)**2+(u.y-v.y)**2);
        const k=Math.trunc(h/width);
        const entry=sums.get(k)??{n:0,h:0,d2:0};
        entry.n++;entry.h+=h;entry.d2+=(u.z-v.z)**2;
        sums.set(k,entry);
      }
      assert.equal(sums.size,a.bins.length);
      for(const b of a.bins){
        const expected=sums.get(b.k);
        assert.equal(expected.n,b.n);
        close(expected.h/b.n,b.h);close(expected.d2/(2*b.n),b.g);
        assert.ok(b.items.every(p=>p.h>=b.k*width && p.h<(b.k+1)*width));
      }
    }
  }
  const boundary=samplePairs([0,8,16].map(x=>({x,y:0,z:x})));
  assert.deepEqual(groupPairs(boundary,8).map(b=>[b.k,b.n]),[[1,2],[2,1]]);
  const a=read(lesson({focus:'pair'}).props);
  close(a.pair.h,Math.sqrt(1352));close(a.pair.g,98);
  assert.equal(a.bin.n,79);close(a.bin.g,7763.5/79);
  const wider=read(lesson({focus:'group',pair:['S4','S1'],width:16}).props);
  assert.equal(wider.pair,a.pair);
  assert.equal(wider.bin.n,133);
});

test('B4: distinguish the origin, nugget discontinuity, plateau and zero variance',()=>{
  for(const [distance,g] of [[0,0],[25,63.5625],[50,87],[150,87]]){
    const card=lesson({focus:'range',distance});
    const r=read(card.props);
    close(r.g,g);close(r.covariance,87-g);close(r.rho,1-g/87);
    assert.equal(buildWidgetAnchor('c',widgetId,card.props).truth,card.summary);
  }
  const flat=lesson({focus:'range',study:{manual:{partialSill:0,nugget:0}}});
  assert.equal(read(flat.props).rho,null);
  assert.match(flat.summary,/不可辨识/);
  assert.doesNotMatch(flat.summary,/NaN|Infinity/);
});

test('B5: weighted residuals and sparse or constant exceptions',()=>{
  const r=read(lesson({focus:'fit'}).props);
  assert.equal(r.auto.range,67);
  const rms=m=>Math.sqrt(r.bins.reduce((acc,{h,n,g})=>{
    const u=Math.min(1,h/m.range);
    return acc+n*(g-m.nugget-m.partialSill*u*(3-u*u)/2)**2;
  },0)/630);
  close(r.rms(r.auto),rms(r.auto));close(r.rms(r.model),rms(r.model));
  assert.ok(rms(r.auto)<rms(r.model));
  assert.equal(fit(r.bins.map(b=>({...b,g:0}))),null);
  const tiny=lesson({focus:'fit',study:{scene:'pair'}});
  assert.equal(read(tiny.props).auto,null);
  assert.match(tiny.summary,/无法可靠拟合/);
  assert.equal(GIS_WIDGET_REGISTRY.variogram_curve.validateAndNormalize({study:{}}).focus,undefined);
  assert.equal(lesson({focus:'__proto__'}).props.focus,undefined);
});

test('course handoff preserves observations, focus, pair and manual model without mutating prior cards',async()=>{
  const adapter=new CoursePageAdapter();
  const call=async(previous,question,props={},id=widgetId)=>{
    adapter.begin({route:'#/curriculum/earth'},{previous,question});
    const result=await adapter.callTool('render_gis_widget',{widgetId:id,props});
    adapter.end();
    return result;
  };
  const original=lesson({focus:'pair',pair:['S1','S4'],study:{edits:{S1:52}}}).props;
  const copy=structuredClone(original);
  const g=(await call(original,'为什么按距离分组？',{width:16})).data.props;
  assert.equal(g.focus,'group');assert.equal(read(g).pair.g,112.5);
  const p=(await call(g,'经验点从哪来？')).data.props;
  assert.equal(p.focus,'point');assert.equal(read(p).bin.n,133);
  assert.equal((await call(p,'继续解释',{inherit:true})).data,undefined);
  const f=(await call(p,'如何拟合？')).data.props;
  assert.ok(read(f).auto);
  const fitted=(await call(f,'拟合出的变程意味着什么？')).data.props;
  assert.deepEqual(fitted.study.manual,read(f).auto);
  const range=(await call(f,'变程改为 90 米',{range:90})).data.props;
  assert.equal(range.study.manual.range,90);
  const idw=(await call(range,'沿用这些样点',{focus:'distance'},'idw_surface')).data.props;
  assert.deepEqual(samplesFor(idw.study),samplesFor(original.study));
  const back=(await call(idw,'沿用这些样点算半平方差')).data.props;
  assert.deepEqual(samplesFor(back.study),samplesFor(original.study));
  assert.deepEqual(original,copy);
});

test('cycle example: precipitation meets the summit and runoff descends to the water surface',()=>{
  const svg=scienceDiagram('cycle');
  const paths=[...svg.matchAll(/d="([^"]+)"[^>]+marker-end=/g)].map(m=>m[1]);
  assert.equal(paths.length,3);
  const nums=d=>d.match(/-?[\d.]+/g).map(Number);
  const summit=nums(paths[1]).slice(-2);
  assert.ok(svg.includes('L'+summit.join(' ')));
  const [x,y,u,v]=nums(paths[2]);
  assert.ok(x>u && y<v && u>=12 && u<=158 && Math.abs(v-179)<3);
  assert.ok(Math.hypot(x-summit[0],y-summit[1])<10);
});

test('pair index and incremental updates retain only unaffected contributions',()=>{
  const s=normalizeStudy({count:100});
  const first=analysisFor(s);
  for(const idx of [0,98,99,1024,4949]){
    const p=first.pairs[idx];
    assert.equal(analysisFor(s,8,[p.b.id,p.a.id]).pair,p);
  }
  const next=analysisFor({...s,edits:{S1:100}});
  assert.equal(next.pairs.filter((p,i)=>p!==first.pairs[i]).length,99);
  assert.ok(next.pairs.every((p,i)=>p.h===first.pairs[i].h));
  assert.equal(analysisFor(s).pairs,first.pairs);
  assert.deepEqual(lesson({focus:'pair',pair:['S1','S1'],width:0}).props.pair,['S1','S4']);
});

import {executeRenderGisPrimitive} from '../src/agent/gis-primitives/tool.ts';
import {gnssReading,stations,candidates,fan,movement} from '../src/agent/gis-primitives/gnss-lesson.ts';
const primitiveId='survey_gnss_geometry';
const survey=props=>executeRenderGisPrimitive({primitiveId,props},'',null).data;

test('C1/C2: independent ranges select one of two solutions and tolerance is separate from sigma',()=>{
  const distances=pt=>stations.map(s=>Math.hypot(pt.x-s.x,pt.y-s.y));
  assert.deepEqual(distances(candidates[0]),[75,75,150]);
  assert.deepEqual(distances(candidates[1]),[75,75,60]);
  const band=survey({focus:'bands',tolerance:55,rangeSigmaM:1});
  assert.equal(band.props.tolerance,10);
  assert.equal(band.props.rangeSigmaM,1);
  assert.doesNotMatch(band.summary,/GDOP|HDOP/);
  assert.equal(survey({mode:'leveling_traverse',focus:'cluster'}).props.focus,undefined);
  assert.equal(survey({focus:'__proto__'}).props.focus,undefined);
});

test('C3: symmetric four-star fan, fixed noise, clock offset cancels in differences',()=>{
  const p=survey({goal:'compare'}).props;
  assert.deepEqual(p.satAngles,[30,52,74,96]);
  const r=gnssReading(p);
  close(r.d.positionSigmaM,14.203260929228687);
  close(r.trial.common,-.910148875696544);
  close(r.trial.contrast,Math.cos(11*Math.PI/180)-Math.cos(33*Math.PI/180));
  for(const [i,a] of p.satAngles.entries()){
    // Compare to physical ranges for a far transmitter and a 1 m receiver step.
    const angle=(a-63)*Math.PI/180;
    const delta=Math.hypot(2e7*Math.cos(angle)-1,2e7*Math.sin(angle))-2e7;
    assert.ok(Math.abs(delta-r.trial.changes[i])<1e-7);
  }
  assert.deepEqual(gnssReading({...p,clockBiasM:-17}),r);
  let last=Infinity;
  for(let step=22;step<=90;step+=2){
    const {d}=gnssReading({...p,satAngles:fan(step)});
    assert.ok(d.positionSigmaM<last);
    last=d.positionSigmaM;
  }
  close(last,2);
  assert.ok(movement(p.satAngles,153).contrast>r.trial.contrast);
});

test('C4: independent centred 2×2 inverse reproduces covariance, weak axis and orientation',()=>{
  for(const satAngles of [fan(22),[2,61,135,191,270],[96,20,44],[330,0,28,57,98,155],fan(90)]){
    const {d,major,circular,along,across}=gnssReading(survey({focus:'ellipse',satAngles}).props);
    const rad=satAngles.map(a=>a*Math.PI/180);
    const centre=v=>v.map(x=>x-v.reduce((s,t)=>s+t,0)/v.length);
    const dot=(u,v)=>u.reduce((s,x,i)=>s+x*v[i],0);
    const x=centre(rad.map(Math.cos)),y=centre(rad.map(Math.sin));
    const a=dot(x,x),b=dot(x,y),c=dot(y,y),det=a*c-b*b;
    const u=Math.cos(major*Math.PI/180),v=Math.sin(major*Math.PI/180);
    const m=d.semiMajorM**2,t=d.semiMinorM**2;
    close(m*u*u+t*v*v,4*c/det);close(m*v*v+t*u*u,4*a/det);close((m-t)*u*v,-4*b/det);
    close(d.semiMajorM*along.contrast,2);close(d.semiMinorM*across.contrast,2);
    assert.ok(along.contrast<=across.contrast+1e-10);
    if(!circular){
      const turned=gnssReading(survey({focus:'ellipse',satAngles:satAngles.map(a=>a+30)}).props);
      close(turned.major,(major+30)%180);close(turned.d.semiMajorM,d.semiMajorM);
    }
  }
  assert.match(survey({focus:'ellipse',satAngles:fan(90)}).summary,/无唯一长轴/);
  for(const focus of ['dop','ellipse','cluster']){
    const bad=survey({focus,satAngles:[20,20,20]});
    assert.match(bad.summary,/无法可靠/);assert.doesNotMatch(bad.summary,/15\.00|30\.00|NaN/);
  }
});

test('C5: scale the noise without changing DOP and keep live course geometry across turns',async()=>{
  const adapter=new CoursePageAdapter();
  const invoke=async(gnss,question,props={})=>{
    adapter.begin({route:'#/curriculum/earth'},{gnss,question});
    const result=await adapter.callTool('render_gis_primitive',{primitiveId,props});
    adapter.end();return result;
  };
  const first=(await invoke(undefined,'为什么卫星集中时定位误差更大？')).data.props;
  const next=(await invoke({...first,satAngles:[60,82,104,126]},'误差椭圆为什么有方向？')).data.props;
  assert.equal(next.focus,'ellipse');
  close(gnssReading(next).major,93);
  const p=(await invoke(next,'HDOP 和 GDOP 的区别？',{rangeSigmaM:4})).data.props;
  const a=gnssReading(next).d,b=gnssReading(p).d;
  close(a.gdop,b.gdop);close(b.gdop,Math.hypot(b.hdop,b.tdop));
  close(b.positionSigmaM,2*a.positionSigmaM);
  assert.equal((await invoke(p,'继续解释',{inherit:true})).data,undefined);
  assert.equal((await invoke(undefined,'沿用',{inherit:true})).ok,false);
});
import './experiment-memory.test.mjs';
