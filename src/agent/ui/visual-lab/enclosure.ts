import type { SamplePoint } from '../../../geostat-math.ts';
import {field, contours} from './surface-model.ts';

// Triangles use the NW–SE diagonal in surface-model. Test connectivity with
// exactly those six neighbours, not a visual guess from a non-empty SVG path.
export function enclosed(data:Float64Array,n:number,start:number,level:number,high:boolean){
  const stride=n+1;
  const inside=(k:number)=>high?data[k]>=level:data[k]<level;
  if(!inside(start))return false;
  const queue=new Set([start]);
  for(const k of queue){
    if(k<stride||k>=n*stride||k%stride===0||k%stride===n)return false;
    for(const d of [-1,1,-stride,stride,-stride-1,stride+1]){
      if(!queue.has(k+d)&&inside(k+d))queue.add(k+d);
    }
  }
  return true;
}

export function examine(points:SamplePoint[],power:number,allShown=false){
  const grid=field(power,100,points);
  for(const sign of [1,-1]){
    const sorted=points.slice().sort((a,b)=>sign*(b.z-a.z));
    const [peak,next]=sorted;
    if(!next||peak.z===next.z)continue;
    const x=Math.round(peak.x),y=Math.round(100-peak.y);
    const values=points.map(p=>p.z);
    const lo=Math.min(...values),hi=Math.max(...values);
    const levels=[(peak.z+next.z)/2];
    if(allShown)levels.push(...shownLevels(lo,hi));
    for(const level of new Set(levels)){
      if(!enclosed(grid.data,100,y*101+x,level,sign>0))continue;
      const path=contours(grid,[level]).paths[0];
      if(!path)continue;
      const row=grid.data.slice(y*101,(y+1)*101);
      return {peak,level,path,y:100-y,row};
    }
  }
}

export function shownLevels(lo:number,hi:number){
  return [.25,.5,.75].map(fraction=>lo+fraction*(hi-lo));
}
