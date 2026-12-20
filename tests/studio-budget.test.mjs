import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {ledger,checkGrant,paidCompletion,model} from './studio-budget.mjs';
import {cases} from './studio-cases.mjs';

test('restart, parallel reservations, ambiguous attempts and all roles share one quota',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'studio-budget-'));

  const path=join(dir,'test.db');
  let db=ledger(path);
  for(const id of Object.keys(cases))db.claim(id,'one');
  db.reserve('edit','one','main');
  db.close();
  db=ledger(path);
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true})});
  assert.throws(()=>db.claim('edit','two'));
  assert.throws(()=>db.reserve('edit','two','main'));
  assert.equal(db.used(),1);
  await Promise.all(Array.from({length:4},()=>new Promise((resolve,reject)=>{
    const source=`import {ledger} from '${new URL('./studio-budget.mjs',import.meta.url)}';
      const db=ledger(${JSON.stringify(path)});
      for(let i=0;i<8;i++)try{db.reserve('edit','one',i%2?'retry':'vision')}catch(e){if(!/budget/.test(e.message))throw e}
      db.close();`;
    const w=new Worker(new URL('data:text/javascript,'+encodeURIComponent(source)));
    w.on('error',reject).on('exit',code=>code?reject(Error(String(code))):resolve());
  })));
  assert.equal(db.used(),15);
  assert.equal(db.remaining('edit'),0);
  assert.equal(db.remaining('beijing'),15);
  assert.throws(()=>db.reserve('edit','one','retry'));
  for(const id of ['beijing','hainan','missing'])for(let i=0;i<15;i++)db.reserve(id,'one','main');
  assert.equal(db.used(),60);
  assert.equal(db.remaining('missing'),0);
  assert.throws(()=>db.reserve('missing','one','vision'));
});
test('reject expired grant, fast, media and raw geometry before reservation',async()=>{
  assert.throws(()=>checkGrant(Date.parse('2026-12-25T12:43:00+08:00')));
  for(const payload of [{model:model+'-fast'},...['data:image/png',[], '{"coordinates":[1]}'].map(content=>({model,messages:[{content}]}))])
    await assert.rejects(paidCompletion(payload,()=>assert.fail()),/unapproved/);
});
