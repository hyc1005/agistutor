// Explicitly invoked paid design benchmark. Never run by the unit test suite.
import {appendFile,mkdir,writeFile} from 'node:fs/promises';
const model='deepseek-v4.1-flash';
const canonical='deepseek/deepseek-v4.1-flash-1214';
const base='https://opencode.ai/inference/go/v1/';
const until='2026-12-25T12:43:00+08:00';
if(Date.now()>=Date.parse(until))throw Error('Five-day benchmark preference expired');
const catalog=await fetch(base+'models',{redirect:'error',signal:AbortSignal.timeout(20000)});
if(!catalog.ok || !(await catalog.json()).data.some(m=>m.id===model && m.canonical_id===canonical && !/fast/i.test(m.name)))
  throw Error('1214 standard not available');
let key=process.env.OPENCODE_GO_KEY;
if(!key && process.stdin.isTTY){
  process.stdin.setRawMode(true);
  console.log('Temporary API key (hidden)');
  key=await new Promise(resolve=>{
    let value='';
    function read(chunk){
      value+=chunk;
      if(/[\r\n]/.test(value)){
        process.stdin.off('data',read);
        process.stdin.setRawMode(false);
        process.stdin.pause();
        resolve(value.trim());
      }
    }
    process.stdin.on('data',read);
  });
}
if(!key) throw Error('Missing OPENCODE_GO_KEY');

const dir='.verification/design-1214';
await mkdir(dir,{recursive:true});
const start=performance.now();
const entry={at:new Date().toISOString(),model,canonical,task:'beijing-design-v1',ok:false};
try{
  const res=await fetch(base+'chat/completions',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),
    headers:{'content-type':'application/json',authorization:'Bearer '+key,'x-opencode-session':'ses_agistutor_design_'+Date.now()},
    body:JSON.stringify({model,temperature:0,max_tokens:800,thinking:{type:'disabled'},messages:[
      {role:'system',content:'你是GIS制图师。仅输出JSON，格式 {"color":"#RRGGBB","otherColor":"#RRGGBB","paper":"#RRGGBB","placement":"inside或outside","reason":"中文一句话"}。不得使用markdown。'},
      {role:'user',content:'设计北京市区位图。省级面图层有name和adcode，突出北京，其余省份稍淡。保留当前投影。主图北京居中，京津冀陆地占据大部分，右下方有部分渤海。右侧有全国定位图、图例和低调的来源说明。请设计适合纸面阅读的配色与指北针和比例尺的组合放置方式，可放在主图内空白处或右侧栏。'}
    ]})
  });
  entry.status=res.status;
  if(!res.ok)throw Error('HTTP '+res.status);
  const json=await res.json();
  entry.modelMs=Math.round(performance.now()-start);
  entry.inputTokens=json.usage?.prompt_tokens;
  entry.outputTokens=json.usage?.completion_tokens;
  const value=JSON.parse(json.choices[0].message.content);
  const {color,otherColor,paper,placement,reason}=value;
  if(![color,otherColor,paper].every(v=>typeof v==='string' && /^#[0-9a-f]{6}$/i.test(v)) ||
     !['inside','outside'].includes(placement) || typeof reason!=='string' || reason.length>300)throw Error('Invalid design');
  const design={color,otherColor,paper,placement,reason};
  await writeFile(dir+'/design.json',JSON.stringify(design,null,2));
  entry.ok=true;
  console.log(design);
}finally{
  entry.modelMs??=Math.round(performance.now()-start);
  await appendFile(dir+'/timing.jsonl',JSON.stringify(entry)+'\n');
  console.log(entry);
}
