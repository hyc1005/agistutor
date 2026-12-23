import test from 'node:test';
import assert from 'node:assert/strict';
import {samples,field,contours,levels,lo,hi} from '../src/agent/ui/visual-lab/surface-model.ts';
import {estimateIDW,sphericalSemivariogram} from '../src/geostat-math.ts';

test('IDW recovers samples and keeps the same geographic orientation at both resolutions',()=>{
  for(const p of [1,2,3,4]){
    for(const s of samples) assert.equal(estimateIDW(s.x,s.y,samples,p).value,s.z);
    const {weights,value}=estimateIDW(30,65,samples,p);
    assert.ok(Math.abs(weights.reduce((a,b)=>a+b)-1)<1e-10);
    for(const n of [120,240]){
      const g=field(p,n);
      assert.equal(g.data[(n+1)*n*.35+n*.3],value);
      assert.ok(g.data.every(x=>x>=lo&&x<=hi));
      const {paths:lines}=contours(g);
      assert.equal(lines.length,levels.length);
      assert.ok(lines.every(d=>d.startsWith('M')&&!/NaN|Infinity/.test(d)));
    }
  }
});
test('spherical curve has a jump at the origin and plateaus exactly at range',()=>{
  const f=h=>sphericalSemivariogram(h,{nugget:.2,partialSill:.8,range:50});
  assert.deepEqual([0,25,50,100].map(f),[0,.75,1,1]);
  assert.ok(Math.abs(f(1e-8)-.2)<1e-8);
});
