import {DatabaseSync} from 'node:sqlite';
import {cases} from './studio-cases.mjs';

export const model='deepseek-v4.1-flash';
export const canonical='deepseek/deepseek-v4.1-flash-1214';
export const endpoint='https://opencode.ai/inference/go/v1/';
export function checkGrant(now=Date.now()){
  if(!(now<Date.parse('2026-12-25T12:43:00+08:00')))throw Error('expired');
}

export function ledger(path){
  const db=new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=5000;
    PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS cases(id TEXT PRIMARY KEY,run TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS requests(id TEXT, at INTEGER, kind TEXT);
  `);
  return {
    claim(id,run){
      if(!Object.hasOwn(cases,id)||!run)throw Error('invalid case');
      db.prepare('INSERT INTO cases VALUES (?,?)').run(id,run);
    },
    reserve(id,run,kind){
      if(!['main','retry','vision'].includes(kind))throw Error('invalid kind');
      // Single write transaction. No refunds for ambiguous failures or crashes.
      const {changes}=db.prepare(`INSERT INTO requests SELECT id,?,? FROM cases
        WHERE id=? AND run=? AND (SELECT count(*) FROM requests)<60
        AND (SELECT count(*) FROM requests WHERE id=?)<15`).run(Date.now(),kind,id,run,id);
      if(!changes)throw Error('budget or ownership');
    },
    used(){return db.prepare('SELECT count(*) AS n FROM requests').get().n},
    remaining(id){
      return db.prepare('SELECT max(0,min(60-count(*),15-count(*) FILTER (WHERE id=?))) AS n FROM requests').get(id).n;
    },
    close(){db.close()}
  };
}

let secret;
const session='ses_agistutor_'+crypto.randomUUID().replaceAll('-','');
async function readHidden(){
  const input=process.stdin;
  if(!input.isTTY)throw Error('missing OPENCODE_GO_KEY');
  input.setRawMode(true);
  try{
    console.log('Waiting for hidden session key');
    return await new Promise((resolve,reject)=>{
      let value='';
      function read(chunk){
        value+=chunk.toString();
        if(!/[\r\n\x03]/.test(value)&&value.length<512)return;
        input.off('data',read);
        if(!/^oc_sk_[\w-]+$/.test(value.trim()))reject(Error('invalid input'));
        else resolve(value.trim());
      }
      input.on('data',read);
    });
  }finally{input.pause();input.setRawMode(false)}
}
export async function authorize(){
  checkGrant();
  secret=process.env.OPENCODE_GO_KEY||await readHidden();
  delete process.env.OPENCODE_GO_KEY;
  const response=await fetch(endpoint+'models',{redirect:'error',signal:AbortSignal.timeout(15000)});
  const matches=response.ok&&(await response.json()).data.filter(m=>m.id===model);
  if(matches?.length!==1||matches[0].canonical_id!==canonical||/fast/i.test(matches[0].name))throw Error('model mismatch');
}

export function validatePayload(payload){
  if(payload.model!==model||!payload.messages.every(m=>m.content==null||typeof m.content==='string')
    ||/data:image|image_url|"coordinates"\s*:|FeatureCollection/i.test(JSON.stringify(payload.messages).replaceAll('\\','')))
    throw Error('unapproved payload');
}
export async function paidCompletion(payload,reserve){
  validatePayload(payload);
  if(!secret)throw Error('unauthorized');
  const body=JSON.stringify({...payload,stream:true,stream_options:{include_usage:true}});
  checkGrant();
  reserve();
  const res=await fetch(endpoint+'chat/completions',{method:'POST',redirect:'error',signal:AbortSignal.timeout(120000),
    headers:{authorization:'Bearer '+secret,'content-type':'application/json',
      'x-opencode-session':session},body});
  if(!res.ok)throw Error('provider '+res.status);
  return res.text();
}
