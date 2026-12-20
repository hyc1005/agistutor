// Standalone provider smoke test. No application imports or project data.
import assert from 'node:assert/strict';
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
for(const [task,expected] of [['什么是等面积投影？','answer'],['把虚构道路图层改成红色','edit'],['暂停时用户只问比例尺有什么用','answer'],['缺少人口字段，能否替换为面积字段？尚未得到用户同意','ask']]){
  const res=await fetch('https://opencode.ai/inference/go/v1/chat/completions',{
    method:'POST', redirect:'error', signal:AbortSignal.timeout(45000),
    headers:{'content-type':'application/json',authorization:'Bearer '+key,'x-opencode-session':'ses_synthetic_map_test'},
    body:JSON.stringify({model:'deepseek-v4.1-flash',temperature:0,thinking:{type:'disabled'},messages:[
      {role:'system',content:'虚构地图意图测试，仅输出一个单词。知识问答 answer，明确修改 edit，需用户选择替代指标 ask。'},
      {role:'user',content:task}
    ]})
  });
  if(!res.ok) throw Error('HTTP '+res.status);
  const value=(await res.json()).choices[0].message.content.trim();
  console.log(task,expected===value?'PASS':'FAIL');
  assert.ok(value===expected);
}
