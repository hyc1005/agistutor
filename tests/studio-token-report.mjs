import {readFile,readdir,writeFile} from 'node:fs/promises';
import {metrics} from './studio-score.mjs';

// Local, read-only aggregation of numeric telemetry. Never replay a request.
const root='.verification';
const runs=[];
for(const batch of (await readdir(root)).filter(d=>/^eval-(?:r\d+-)?\d+$/.test(d)).sort()){
  let entries=[];
  try{entries=await readdir(root+'/'+batch,{withFileTypes:true})}catch{continue}
  for(const entry of entries.filter(e=>e.isDirectory())){
    const id=entry.name;
    let log;
    try{log=JSON.parse(await readFile(root+'/'+batch+'/'+id+'/result.json','utf8'))}
    catch(e){if(e.code==='ENOENT')continue;throw e}
    if(!log.paid)continue;
    const {tokens,modelMs,total}=metrics(log);
    const [input,output,cached]=tokens;
    const hitRate=input>0&&Number.isFinite(cached)?(100*cached/input).toFixed(1)+'%':'—';
    const requests=log.requests;
    const peak=key=>Math.max(...requests.map(r=>r.bytes?.[key]??0),0);
    runs.push({
      batch,id,model:log.model??'unknown',mode:log.mode??'standard',purpose:log.purpose??'presentation',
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
  const key=`${r.model} | v${r.prompt} | ${r.mode} | ${r.purpose}`;
  const g=byGroup.get(key)??{group:key,cases:0,delivered:0,requests:0,input:0,output:0,cached:0,uncached:0,repeatedCalls:0,peakToolBytes:0};
  g.cases++;
  if(r.status==='delivered')g.delivered++;
  g.requests+=r.requests;
  g.input+=r.input??0;
  g.output+=r.output??0;
  g.cached+=r.cached??0;
  g.uncached+=r.uncached??0;
  g.repeatedCalls+=r.repeatedCalls??0;
  g.peakToolBytes=Math.max(g.peakToolBytes,r.peakToolBytes??0);
  byGroup.set(key,g);
}
const groups=[...byGroup.values()].map(g=>({
  ...g,
  hitRate:g.input>0?(100*g.cached/g.input).toFixed(1)+'%':'—',
}));

console.table(runs.map(({batch,schemaBytes,systemBytes,peakToolBytes,firstInput,lastInput,model,mode,purpose,...stats})=>stats));
console.log('Grouped by model | promptVersion | mode | purpose:');
console.table(groups);
const sum=k=>runs.every(r=>Number.isFinite(r[k]))?runs.reduce((s,r)=>s+r[k],0):null;
const totals=Object.fromEntries(['requests','input','output','cached','uncached'].map(k=>[k,sum(k)]));
console.log(totals);
await writeFile(root+'/studio-token-report.json',JSON.stringify({totals,groups,runs},null,2));
