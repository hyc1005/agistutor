import type { SamplePoint } from '../../geostat-math.ts';

export const scenes = { smooth:'平滑起伏', hotspot:'局部热点', trend:'长程变化', noisy:'测量噪声', random:'随机观测', symmetric:'等距四点', pair:'两点测距', peak:'孤立高值', cluster:'单侧聚集' };
export type Scene = keyof typeof scenes;
export type Study = {
  reduced?:boolean; group?:number; manual?: Model; auto?: boolean; version: 1; scene: Scene; seed: number; count: number; scale: number; noise: number;
  edits: Record<string, number>;
};
const bound = (x: unknown, fallback: number, min: number, max: number) =>
  typeof x === 'number' && Number.isFinite(x) ? Math.max(min, Math.min(max,x)) : fallback;

// Each row is [east, north, moisture]. Paired comparisons retain the same leading IDs.
const layouts: Partial<Record<Scene, number[][]>> = {
  pair: [[20,50,10],[50,50,40]],
  peak: [[20,50,10],[80,50,10],[50,20,10],[50,80,10],[50,50,60]],
  cluster: [[20,50,10],[80,50,40],[74,32,40],[74,68,40]],
};

export function normalizeStudy(raw: unknown): Study {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<Study>;
  const scene = typeof o.scene==="string" && Object.hasOwn(scenes,o.scene) ? o.scene : 'smooth';
  const capacity = layouts[scene]?.length ?? (scene === 'symmetric' ? 4 : Math.round(bound(o.count,36,16,100)));
  const reduced = o.reduced === true && (scene === 'peak' || scene === 'cluster');
  const count = reduced ? (scene === 'peak' ? 4 : 2) : capacity;
  const edits: Record<string,number> = {};
  for(let i=1;i<=capacity;i++) {
    const z = o.edits?.['S'+i];
    if(typeof z==='number' && Number.isFinite(z)) edits['S'+i]=bound(z,0,0,100);
  }
  return {...(reduced ? {reduced} : {}),group:Math.round(bound(o.group,-1,-1,17)),auto:o.auto===true,manual:{range:bound(o.manual?.range,50,1,150),nugget:bound(o.manual?.nugget,12,0,5000),partialSill:bound(o.manual?.partialSill,75,0,5000)},version:1,scene,count, seed:Math.round(bound(o.seed,37,1,2147483646)),
    scale:bound(o.scale,scene==='trend'?60:18,10,80),noise:bound(o.noise,scene==='noisy'?16:1,0,25),edits};
}

// Distances in metres. Values are simulated moisture percentages.
export function samplesFor(s:Study):SamplePoint[] {
  const layout = layouts[s.scene];
  if (layout) return layout.slice(0, s.count).map(([x,y,z], i) => {
    const id = 'S' + (i+1);
    return { id, label:'模拟', x, y, z:s.edits[id] ?? z };
  });
  let state = s.seed;
  const rand = () => (state=state*16807%2147483647)/2147483647;
  const side = Math.ceil(Math.sqrt(s.count));
  const cells = Array.from({length:side*side},(_,i)=>i);
  for(let i=cells.length-1;i>0;i--) {
    const j = Math.floor(rand()*(i+1));
    [cells[i],cells[j]]=[cells[j],cells[i]];
  }
  return cells.slice(0,s.count).map((cell,i)=>{
    const sym=s.scene==='symmetric';
    const x=sym ? [20,80,50,50][i] : Math.round((cell%side+.18+.64*rand())*100/side);
    const y=sym ? [50,50,20,80][i] : Math.round((Math.floor(cell/side)+.18+.64*rand())*100/side);
    const z=sym ? (i+1)*10 : s.scene==='random'? 10+40*rand() :
      (s.scene==='hotspot'? 15+40*Math.exp(-((x-48)**2+(y-54)**2)/(s.scale**2)) :
       32+11*Math.sin((x+y*.4-45)/s.scale)+8*Math.cos((y-x*.3)/s.scale)) + s.noise*(2*rand()-1);
    const id='S'+(i+1);
    return {id,label:'模拟',x,y,z:s.edits[id]??Math.round(bound(z,0,0,100))};
  });
}

export function samplePairs(points:SamplePoint[]) {
  return points.flatMap((a,i)=>points.slice(i+1).flatMap(b=>{
    const h=Math.hypot(a.x-b.x,a.y-b.y);
    return h>0?[{a,b,h,g:(a.z-b.z)**2/2}]:[];
  }));
}

export function groupPairs(pairs:ReturnType<typeof samplePairs>,width=8) {
  const bins = new Map<number,typeof pairs>();
  for(const pair of pairs) {
    const k=Math.floor(pair.h/width);
    if(!bins.has(k)) bins.set(k,[]);
    bins.get(k)!.push(pair);
  }
  return [...bins].sort(([a],[b])=>a-b).map(([k,items])=>({
    k,items,n:items.length,h:items.reduce((v,p)=>v+p.h,0)/items.length,
    g:items.reduce((v,p)=>v+p.g,0)/items.length,
  }));
}
export type Bins=ReturnType<typeof groupPairs>;
export type Model={range:number;nugget:number;partialSill:number};
export const shape=(h:number,a:number)=>h>=a?1:1.5*h/a-.5*(h/a)**3;
export const gamma=(h:number,m:Model)=>h<=0?0:m.nugget+m.partialSill*shape(h,m.range);
export const loss=(bins:Bins,m:Model)=>bins.reduce((v,b)=>v+b.n*(gamma(b.h,m)-b.g)**2,0);

// At each integer range solve weighted NNLS: interior and both boundary rays.
export function fit(bins:Bins) {
  if(bins.length<4 || bins.every(b=>b.g===0)) return null;
  let best:Model|null=null, min=Infinity;
  for(let range=1;range<=150;range++) {
    let w=0,x=0,y=0,xx=0,xy=0;
    for(const b of bins) {
      const u=shape(b.h,range);
      w+=b.n; x+=b.n*u; y+=b.n*b.g; xx+=b.n*u*u; xy+=b.n*u*b.g;
    }
    const det=w*xx-x*x;
    const candidates=[[0,xy/xx],[y/w,0]];
    if(det>1e-8*w*w) candidates.push([(y*xx-x*xy)/det,(w*xy-x*y)/det]);
    for(const [nugget,partialSill] of candidates) {
      if(nugget<0||partialSill<0) continue;
      const m={range,nugget,partialSill}, err=loss(bins,m);
      if(err<min){min=err;best=m;}
    }
  }
  return best;
}

// Shared by the live card and its normalized follow-up anchor. Four entries keep
// active cards hot without retaining every historical slider position.
export type BinWidth = 8 | 16;
type Grouping = {bins:Bins; model?:Model|null};
type Analysis = {geometry:string; points:SamplePoint[]; pairs:ReturnType<typeof samplePairs>; groups:Map<BinWidth,Grouping>};
const recent = new Map<string, Analysis>();
export function analysisFor(s:Study, width:BinWidth=8, ids?:readonly string[]) {
  const geometry=JSON.stringify([s.version,s.scene,s.count,s.seed,s.scale,s.noise]);
  const key=geometry+JSON.stringify(s.edits);
  let a=recent.get(key);
  if(!a){
    const points=samplesFor(s);
    // Changing an observation preserves all distances and unaffected contributions.
    const prior=[...recent.values()].reverse().find(entry=>entry.geometry===geometry);
    const byId=new Map(points.map(p=>[p.id,p]));
    const pairs=prior?prior.pairs.map(pair=>{
      const a=byId.get(pair.a.id)!, b=byId.get(pair.b.id)!;
      return a.z===pair.a.z && b.z===pair.b.z ? pair : {a,b,h:pair.h,g:(a.z-b.z)**2/2};
    }):samplePairs(points);
    a={geometry,points,pairs,groups:new Map()};
    if(recent.size>=4) recent.delete(recent.keys().next().value!);
    recent.set(key,a);
  }
  let grouping=a.groups.get(width);
  if(!grouping){
    grouping={bins:groupPairs(a.pairs,width)};
    a.groups.set(width,grouping);
  }
  const {bins}=grouping;
  if(s.auto && grouping.model===undefined) grouping.model=fit(bins);
  // samplesFor emits distinct locations S1…Sn in index order. Each row of the
  // upper triangle stores (i,i+1)…(i,n-1), so selecting a pair is constant time.
  let chosen:typeof a.pairs[number]|undefined;
  if(ids?.length===2 && ids.every(id=>typeof id==='string' && /^S[1-9]\d{0,2}$/.test(id))){
    const [i,j]=ids.map(id=>Number(id.slice(1))-1).sort((u,v)=>u-v);
    const n=a.points.length;
    if(i<j && j<n) chosen=a.pairs[i*(2*n-i-1)/2+j-i-1];
  }
  const k=chosen ? Math.floor(chosen.h/width) : s.group;
  const bin=bins.find(b=>b.k===k)??bins.reduce((p,q)=>p.n>=q.n?p:q);
  return {points:a.points,pairs:a.pairs,bins,bin,pair:chosen??bin.items[0],auto:s.auto?grouping.model:null};
}
