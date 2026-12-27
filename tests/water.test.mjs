import {links} from '../src/agent/gis-diagrams/water.ts';
import {CoursePageAdapter} from '../src/agent/adapters/course-page-adapter.ts';
import {currentHard} from '../src/agent/gis-diagrams/water.ts';
import {budget} from '../src/agent/gis-diagrams/rain-budget.ts';
import assert from 'node:assert/strict';
test('D4 independent hand calculations and event balance',()=>{
  for(const [hard,r,i,s] of [[0,8,20,2],[20,12.2,16,1.8],[60,20.6,8,1.4],[100,29,0,1]]){
    const b=budget(hard);
    assert.deepEqual([b.runoff,b.infiltration,b.storage].map(v=>+v.toFixed(2)),[r,i,s]);
  }
  for(let h=0;h<=100;h++){
    const b=budget(h);
    assert.ok(Math.abs(b.runoff+b.infiltration+b.storage-30)<1e-9);
    assert.ok(Object.values(b).every(n=>n>=0));
    assert.equal(budget(h,0).runoff,0);
    if(h)assert.ok(b.runoff>budget(h-1).runoff&&b.infiltration<budget(h-1).infiltration);
  }
  for(const bad of [NaN,-1,101,Infinity,1.2,'50',null])assert.throws(()=>budget(bad));
});
import test from 'node:test';
import {resolveWaterTurn} from '../src/agent/visual-plan.ts';
test('five different questions change the generated geometry, explicit routes win',()=>{
  const distinct=new Set();
  for(const [focus,question] of Object.entries({cycle:'水循环',cloud:'水蒸气',river:'地下水',cover:'植被减少',urban:'城市硬化'})){
    const result=render(resolveWaterTurn({subject:'cycle'},{question}));
    assert.equal(result.data.water.focus,focus);
    distinct.add([...result.data.html.matchAll(/<path d="([^"]+)"/g)].map(m=>m[1]).join());
  }
  assert.equal(distinct.size,5);
  const free={mode:'free',html:'<p>示意</p>'};
  assert.equal(resolveWaterTurn(free,{question:'地下水'}),free);
});
import {recipe,readScene,exchanges,validExchange} from '../src/agent/gis-diagrams/water.ts';

test('D1 surface runoff follows the terrain downhill from rainfall to sea level',()=>{
  const html=render({mode:'scene',scene:recipe('cycle')}).data.html;
  const [,terrain]=html.match(/d="(M92 178L118 [^"]+)V211H92Z"/);
  const [,flow]=html.match(/d="(M222 109L[^"]+)"/);
  const points=path=>path.slice(1).split('L');
  assert.match(html,/d="M222 58V109"/);
  assert.deepEqual(points(flow).reverse(),points(terrain).slice(0,6));
  const y=points(flow).map(p=>Number(p.split(' ')[1]));
  assert.ok(y.every((v,i)=>!i||v>y[i-1]));
  assert.equal(y.at(-1),178);
});

test('D2 magnification keeps droplets inside the lens in every frame',()=>{
  const html=render({mode:'scene',scene:recipe('cloud')}).data.html;
  const frames=html.split('<g data-frame=').slice(1);
  assert.equal(frames.length,3);
  for(const frame of frames){
    const [,cx,cy,r]=frame.match(/<circle cx="(\d+)" cy="(\d+)" r="(\d+)"/);
    const drops=[...frame.matchAll(/translate\((\d+) (\d+)\) scale\((\d+)\)">\s*<circle r="1"/g)];
    assert.ok(drops.length>1);
    for(const [,x,y,size] of drops)assert.ok(Math.hypot(x-cx,y-cy)+Number(size)<Number(r));
  }
});

test('D5 identical incident rain tracks, more direct throughfall under sparse cover',()=>{
  const html=render({mode:'scene',scene:recipe('cover')}).data.html;
  const tracks=[...html.matchAll(/d="M(\d+) 26V(\d+)"/g)];
  assert.equal(tracks.length,10);
  const dense=tracks.slice(0,5), sparse=tracks.slice(5);
  assert.deepEqual(dense.map(t=>t[1]),sparse.map(t=>t[1]));
  const ground=plot=>plot.filter(t=>t[2]==='162').map(t=>Number(t[1]));
  assert.deepEqual(ground(dense),[12,148]);
  assert.deepEqual(ground(sparse),[12,42,118,148]);
});

test('D3 connected river exchanges reverse with head and vanish at equilibrium',()=>{
  const s=recipe('river');
  for(const head of ['higher','lower','equal']){
    const edges=exchanges(head);
    assert.ok(validExchange(head,edges));
    assert.equal(edges.length,head==='equal'?0:2);
    for(const [a,,b] of edges)assert.equal(Math.abs(a-160)>Math.abs(b-160),head==='higher');
    assert.ok(render({mode:'scene',scene:{...s,head}}).ok);
  }
  assert.ok(!validExchange('lower',exchanges('higher')));
  assert.ok(!validExchange('higher',[[40,201,149,119],[280,143,171,119]]));
  for(const bad of [{objects:['river']},{objects:['river','river']},{head:'bad'},{relations:['wrong']},{version:2},{html:'bad'}])
    assert.equal(readScene({...s,...bad}),undefined);
  const extra=recipe('river',['aquifer-river','rain-soil','soil-aquifer']);
  assert.match(render({mode:'scene',scene:extra}).data.html,/降雨/);
});
import {executeRenderGisDiagram} from '../src/agent/gis-diagrams/tool.ts';
import {subjects} from '../src/agent/gis-diagrams/science.ts';

const render = args => executeRenderGisDiagram({title:'追踪水流',summary:'观察方向',...args});
test('unseen connected paths use precisely the requested edges',()=>{
  for(const edges of [links,['soil-aquifer','aquifer-river'],['cloud-slope','slope-river','river-air']]){
    const r=render({mode:'scene',scene:recipe('paths',edges)});
    assert.equal(r.data.html.match(/marker-end=/g).length,edges.length);
  }
  for(const edges of [['cloud-slope','tree-soil'],['river-slope'],['slope-river','slope-river'],[]])
    assert.equal(readScene(recipe('paths',edges)),undefined);
});
test('snapshot continuity, corrupted history, holdout and rejected relation bypass',async()=>{
  const adapter=new CoursePageAdapter();
  const scene=recipe('urban');
  const call=args=>adapter.callTool('render_gis_diagram',{title:'水循环',summary:'机理',...args});
  assert.equal(currentHard({water:scene,lastHard:999}),20);
  assert.equal(currentHard({water:{...scene,version:3},lastHard:42}),undefined);
  adapter.begin({route:'#/'},{hard:60,question:'再画一次'});
  const next=await call({mode:'scene',scene});
  assert.equal(next.data.water.hard,60);
  assert.equal(scene.hard,undefined);
  assert.equal((await call({mode:'scene',scene:{...scene,hard:200}})).ok,false);
  const spring={mode:'free',html:'<svg><text>坡脚泉水出露示意</text></svg>'};
  assert.equal((await call(spring)).ok,false);
  adapter.begin({route:'#/'},{question:'坡脚泉水如何出露？'});
  assert.equal((await call(spring)).data.html,spring.html);
});
test('legacy and explicit routes preserve the security preflight',()=>{
  const html='<p>自由图</p>';
  for(const subject of subjects){
    const old=render({subject,html});
    assert.ok(old.ok);
    assert.deepEqual(render({mode:'preset',subject}),old);
    assert.equal(render({mode:'preset',subject,html}).ok,false);
    assert.equal(render({mode:'free',subject,html}).ok,false);
  }
  assert.ok(render({mode:'free',html}).ok);
  assert.deepEqual(render({mode:'free',html}),render({html}));
  for(const args of [{mode:'other',html},{mode:'preset',subject:'bad'},{mode:'free',html:'<iframe src="https://example.org"></iframe>'},{scene:{},html}])
    assert.equal(render(args).ok,false);
});
