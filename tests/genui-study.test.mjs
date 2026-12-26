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
import { GIS_WIDGET_REGISTRY, buildWidgetAnchor } from '../src/agent/gis-widgets/registry.ts';
import { GIS_PRIMITIVE_REGISTRY } from '../src/agent/gis-primitives/registry.ts';
import { analysisFor } from '../src/agent/gis-widgets/experiment.ts';
import { estimateIDW } from '../src/geostat-math.ts';

test('study range, anchor and curve agree without importing dimensionless sill', () => {
  const spec = GIS_WIDGET_REGISTRY.variogram_curve;
  for (const manual of [undefined, { range: 145 }]) {
    const props = spec.validateAndNormalize({ study: {manual}, range: 80, nugget: 0.2 });
    const expected = manual?.range ?? 80;
    assert.equal(props.study.manual.range, expected);
    assert.equal(props.study.manual.nugget, 12);
    const anchor = buildWidgetAnchor('test', 'variogram_curve', props);
    assert.match(anchor.label, new RegExp(expected+' m'));
    assert.match(anchor.truth, new RegExp('变程 '+expected+' m'));
    assert.equal(analysisFor(props.study).bins, analysisFor({...props.study,group:2}).bins);
  }
});

test('equal distance and exact hits take precedence over generic IDW advice', () => {
  const spec = GIS_WIDGET_REGISTRY.idw_surface;
  for (const power of [1,2,4]) {
    const s = spec.validateAndNormalize(teachingProps('idw_surface',{goal:'calculate', power}));
    assert.deepEqual(estimateIDW(50,50,samplesFor(s.study),power),{value:25,weights:[.25,.25,.25,.25]});
    assert.match(spec.computeGroundTruthSummary(s),/等距/);
    assert.doesNotMatch(spec.computeGroundTruthSummary(s),/主导样点/);
    assert.match(spec.computeGroundTruthSummary({...s,probeX:20}),/命中 S1/);
  }
});

test('unobservable GNSS geometry never reports placeholder precision', () => {
  const spec = GIS_PRIMITIVE_REGISTRY.survey_gnss_geometry;
  for (const satAngles of [[0,0,0],[0,1,2,3]]) {
    const summary = spec.computeGroundTruthSummary(spec.validateAndNormalize({mode:'gnss_trilateration_dop',satAngles}));
    assert.match(summary,/无法可靠/);
    assert.doesNotMatch(summary,/30\.00 m|15\.00/);
  }
});

import { resolveIdwTurn, idwSignature } from '../src/agent/visual-plan.ts';
import { idwLesson } from '../src/agent/gis-widgets/idw-lesson.ts';
import { CoursePageAdapter } from '../src/agent/adapters/course-page-adapter.ts';

const lesson = props => GIS_WIDGET_REGISTRY.idw_surface.validateAndNormalize(teachingProps('idw_surface',props));

test('IDW plans separate distance, power, mean, local extremes and group share', () => {
  const distance = lesson({focus:'distance'});
  const d = idwLesson(distance,distance.study);
  assert.deepEqual(d.rows.map(r=>r.distance),[10,20]);
  // Normalizing 1/100 and 1/400 can round the result by one binary ULP.
  assert.ok(Math.abs(d.rows[0].weight - 0.8) <= Number.EPSILON);
  assert.ok(Math.abs(d.value - 16) <= 16 * Number.EPSILON);
  const power = lesson({focus:'power',power:4});
  assert.ok(Math.abs(idwLesson(power,power.study).nearest.weight-16/17)<1e-12);
  const hand = lesson({focus:'hand'});
  assert.equal(hand.study.scene,'symmetric');
  const cluster = lesson({focus:'density'});
  assert.equal(idwLesson(cluster,cluster.study).share,0.75);
  const sparse = normalizeStudy({...cluster.study,reduced:true});
  assert.equal(idwLesson(cluster,sparse).share,0.5);
  const peak = lesson({focus:'bullseye'});
  assert.ok(idwLesson(peak,peak.study).value>10);
  const reduced = normalizeStudy({...peak.study,reduced:true,edits:{S5:77}});
  assert.ok(Math.abs(idwLesson(peak,reduced).value-10)<1e-10);
  assert.equal(samplesFor(normalizeStudy({...reduced,reduced:false}))[4].z,77);
  assert.equal(lesson({focus:'__proto__'}).focus,undefined);
  assert.equal(lesson({focus:'distance',study:{scene:'random',count:20}}).study.count,20);
});

test('course IDW preserves edited data, keeps prior snapshots immutable and suppresses exact repeats', async () => {
  const adapter = new CoursePageAdapter();
  const previous = lesson({goal:'calculate',study:{edits:{S1:30}}});
  const saved = structuredClone(previous);
  const call = props => adapter.callTool('render_gis_widget',{widgetId:'idw_surface',props});
  adapter.begin({route:'#/curriculum/earth'}, {previous,question:'刚才的幂次增大到4呢？'});
  const next = await call({power:4});
  assert.equal(next.data.props.focus,'power');
  assert.equal(next.data.props.referencePower,2);
  assert.deepEqual(next.data.props.study,previous.study);
  assert.match(next.data.summary,/30.00%/);
  assert.deepEqual(previous,saved);
  assert.notEqual(idwSignature(previous),idwSignature(next.data.props));
  adapter.begin({route:'#/curriculum/earth'}, {previous:next.data.props,question:'继续解释'});
  const repeated = await call({inherit:true});
  assert.ok(repeated.ok);
  assert.equal(repeated.data,undefined);
  assert.match(repeated.content,/沿用已有/);
  const changed = await call({study:{scene:'random',seed:23}});
  assert.deepEqual(changed.data.props.study.edits,{});
  const reseed = resolveIdwTurn({props:{study:{seed:91},inherit:true}},{
    previous:lesson({focus:'distance',study:{scene:'random',seed:17,count:23,edits:{S3:60}}}),
    question:'保留数量，换一个种子',
  });
  assert.equal(reseed.props.study.scene,'random');
  assert.equal(reseed.props.study.count,23);
  assert.deepEqual(reseed.props.study.edits,{});
  adapter.end();
  adapter.begin({route:'#/curriculum/earth'}, {question:'继续'});
  assert.equal((await call({inherit:true})).ok,false);
  assert.equal(resolveIdwTurn({props:[]},{question:'手算'}).props.length,0);
});

import { field, contours } from '../src/agent/ui/visual-lab/surface-model.ts';
import { computeGnssDop, UNIFORM_FOUR } from '../src/agent/gis-primitives/math/survey-gnss.ts';

test('bullseye follows normalized weights and closed isolines, including a cold centre', () => {
  const p=lesson({focus:'bullseye'});
  const points=samplesFor(p.study);
  // At (65,50) squared distances divided by 225 are 9,1,5,5,1.
  const weight=1/(1/9+1+2/5+1);
  const current=idwLesson(p,p.study);
  assert.ok(Math.abs(current.rows[4].weight-weight)<1e-12);
  assert.ok(Math.abs(current.value-(10+50*weight))<1e-12);
  assert.match(idwLesson({...p,probeX:100},p.study).reason,/外推/);
  assert.doesNotMatch(idwLesson({...p,probeX:80},p.study).reason,/外推/);
  for(const power of [1,2,4]){
    const hot=field(power,100,points);
    const cold=field(power,100,points.map(pt=>({...pt,z:70-pt.z})));
    for(const [i,v] of hot.data.entries()){
      assert.ok(v>=10-1e-12 && v<=60+1e-12);
      assert.ok(Math.abs(v+cold.data[i]-70)<1e-10);
    }
    for(const pt of points)assert.equal(hot.data[(100-pt.y)*101+pt.x],pt.z);
    for(const grid of [hot,cold]){
      for(const [k,d] of contours(grid,[25,35,45]).paths.entries()){
        const vertices=new Map();
        for(const match of d.matchAll(/[ML]([0-9.]+) ([0-9.]+)/g)){
          const x=Number(match[1])/3.6, y=100-Number(match[2])/3.6;
          const z=estimateIDW(x,y,points,power).value;
          // 1 m mesh: check the interpolated line against the analytic surface.
          assert.ok(Math.abs((grid===hot?z:70-z)-[25,35,45][k])<0.25);
          const key=match[1]+','+match[2];
          vertices.set(key,(vertices.get(key)??0)+1);
        }
        assert.ok(vertices.size>10);
        assert.ok([...vertices.values()].every(n=>n%2===0),'no loose ends');
      }
    }
  }
});

test('GNSS uniform reference, rotation, scale and finite poor geometry',()=>{
  const spec=GIS_PRIMITIVE_REGISTRY.survey_gnss_geometry;
  assert.deepEqual(spec.validateAndNormalize({}).satAngles,UNIFORM_FOUR);
  const ref=computeGnssDop(UNIFORM_FOUR,2);
  assert.ok(Math.abs(ref.hdop-1)<1e-12);
  assert.ok(Math.abs(ref.gdop-Math.sqrt(1.25))<1e-12);
  assert.ok(Math.abs(ref.semiMajorM-ref.semiMinorM)<1e-12);
  const narrow=computeGnssDop([0,10,20,30],2);
  const turned=computeGnssDop([30,40,50,60],4);
  assert.ok(narrow.gdop>12 && !narrow.illConditioned);
  assert.ok(Math.abs(turned.ellipseAngleDeg-45)<1e-8);
  assert.ok(Math.abs(turned.positionSigmaM-2*narrow.positionSigmaM)<1e-7);
  assert.ok(Math.abs(Math.hypot(turned.semiMajorM,turned.semiMinorM)-turned.positionSigmaM)<1e-9);
});
