import {readFile,readdir,writeFile} from 'node:fs/promises';
import {metrics} from './studio-score.mjs';

// Local, read-only aggregation of numeric telemetry. Never replay a request.
const root='.verification';
const runs=[];
for(const batch of (await readdir(root)).filter(d=>/^eval-(?:(?:r\d+|vision)-)?\d+$/.test(d)).sort()){
  let entries=[];
  try{entries=await readdir(root+'/'+batch,{withFileTypes:true})}catch{continue}
  for(const entry of entries.filter(e=>e.isDirectory())){
    const id=entry.name;
    let log;
    try{log=JSON.parse(await readFile(root+'/'+batch+'/'+id+'/result.json','utf8'))}
    catch(e){if(e.code==='ENOENT')continue;throw e}
    if(!log.paid||!log.requests?.length)continue;
    const {tokens,modelMs,total}=metrics(log);
    const [input,output,cached]=tokens;
    const hitRate=input>0&&Number.isFinite(cached)?(100*cached/input).toFixed(1)+'%':'—';
    const requests=log.requests;
    const peak=key=>Math.max(...requests.map(r=>r.bytes?.[key]??0),0);
    runs.push({
      batch,id,model:log.model??'unknown',mode:log.mode??'standard',purpose:log.purpose??'presentation',
      vision:log.vision??'unassessed',visionPasses:log.visionReviews?.length??0,reviewMs:log.reviewMs??0,
      prompt:log.promptVersion,status:log.stop,requests:requests.length,
      input,output,cached,hitRate,uncached:Number.isFinite(cached)&&Number.isFinite(input)?input-cached:null,
      modelMs,totalMs:total,schemaBytes:peak('schema'),systemBytes:peak('system'),peakToolBytes:peak('tool'),
      repeatedCalls:requests.every(r=>Number.isInteger(r.repeatedCalls))?requests.reduce((n,r)=>n+r.repeatedCalls,0):null,
      toolHistoryBytes:requests.reduce((n,r)=>n+(r.bytes?.tool??0),0),
      firstInput:requests[0]?.usage?.[0],lastInput:requests.at(-1)?.usage?.[0],
    });
  }
}

const byGroup=new Map();
for(const r of runs){
  const key=`${r.model} | v${r.prompt} | ${r.mode} | ${r.vision}`;
  const g=byGroup.get(key)??{group:key,cases:0,delivered:0,requests:0,input:0,output:0,cached:0,uncached:0,totalMs:0,reviewMs:0,visionPasses:0,repeatedCalls:0,peakToolBytes:0};
  g.cases++;
  if(r.status==='delivered')g.delivered++;
  g.requests+=r.requests;
  g.input+=Number.isFinite(r.input)?r.input:0;
  g.output+=Number.isFinite(r.output)?r.output:0;
  g.cached+=Number.isFinite(r.cached)?r.cached:0;
  g.uncached+=Number.isFinite(r.uncached)?r.uncached:0;
  g.totalMs+=Number.isFinite(r.totalMs)?r.totalMs:0;
  g.reviewMs+=Number.isFinite(r.reviewMs)?r.reviewMs:0;
  g.visionPasses+=r.visionPasses??0;
  g.repeatedCalls+=Number.isFinite(r.repeatedCalls)?r.repeatedCalls:0;
  g.peakToolBytes=Math.max(g.peakToolBytes,r.peakToolBytes??0);
  byGroup.set(key,g);
}
const groups=[...byGroup.values()].map(g=>({
  group:g.group,
  cases:g.cases,
  deliveryRate:g.cases>0?`${g.delivered}/${g.cases} (${Math.round(100*g.delivered/g.cases)}%)`:'—',
  requests:g.requests,
  visionPasses:g.visionPasses,
  input:g.input,
  output:g.output,
  cached:g.cached,
  uncached:g.uncached,
  hitRate:g.input>0?(100*g.cached/g.input).toFixed(1)+'%':'—',
  avgSec:g.cases>0?Number((g.totalMs/1000/g.cases).toFixed(1)):0,
  avgReviewSec:g.visionPasses>0?Number((g.reviewMs/1000/g.cases).toFixed(1)):0,
  repeatedCalls:g.repeatedCalls,
}));

console.table(runs.map(({batch,schemaBytes,systemBytes,peakToolBytes,firstInput,lastInput,model,mode,purpose,reviewMs,...stats})=>stats));
console.log('Grouped by model | promptVersion | mode | vision:');
console.table(groups);
const sum=k=>runs.every(r=>Number.isFinite(r[k]))?runs.reduce((s,r)=>s+r[k],0):null;
const totals=Object.fromEntries(['requests','input','output','cached','uncached'].map(k=>[k,sum(k)]));
console.log(totals);
await writeFile(root+'/studio-token-report.json',JSON.stringify({totals,groups,runs},null,2));
