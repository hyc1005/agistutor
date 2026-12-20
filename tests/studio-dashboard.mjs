import {readFile,writeFile} from 'node:fs/promises';
import {cases} from './studio-cases.mjs';
import {score,metrics} from './studio-score.mjs';
const rows=[];
const traces=[];
const html=value=>String(value??'—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
async function optional(path){
  try{return JSON.parse(await readFile(path,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
}
for(const dir of process.argv.slice(2)){
  for(const id of Object.keys(cases)){
    const path=dir+'/'+id;
    const run=await optional(path+'/result.json');
    if(!run)continue;
    const ratings=await optional(path+'/ratings.json')??{};
    const {total,first,modelMs,tokens}=metrics(run);
    if(run.paid){
      const peak=Math.max(1,...run.requests.map(r=>r.usage?.[0]??0));
      const breakdown=run.requests.map((r,i)=>{
        const [input,output,cached]=r.usage??[];
        const fraction=input&&Number.isFinite(cached)?(cached/input*100).toFixed(1)+'%':'—';
        const bar=Number.isFinite(input)?'<meter min="0" max="'+peak+'" value="'+input+'"></meter>':'';
        const values=[i+1,r.turn+1,input,cached,fraction,output,r.reasoning,r.ms,r.bytes?.tool,(r.tools??[]).join(', ')||'—',r.stages?.join(', ')||'—',r.repeatedCalls];
        return '<tr>'+values.map((v,k)=>'<td>'+(k===2?bar:'')+html(v)+'</td>').join('')+'</tr>';
      });
      traces.push('<details><summary>'+html(id)+' · '+run.requests.length+' 次请求</summary><div><table><tr>'+
        ['请求','轮次','输入','缓存','命中率','输出','其中推理','毫秒','工具历史字节','本次调用','调用类别','同参数重复'].map(t=>'<th>'+t+'</th>').join('')+
        '</tr>'+breakdown.join('')+'</table></div></details>');
    }
    const purpose=run.purpose;
    const grade=sheet=>{
      if(run.stop!=='delivered')return '—';
      const result=score(purpose,sheet);
      return [result.grade,result.points??result.failed?.join(',')??('已评 '+result.assessed+'%')].join(' ');
    };
    rows.push([dir.split(/[\\/]/).at(-1),id,run.version+' / '+(run.promptVersion??'—'),run.model,run.mode,purpose,run.failure??run.stop,
      grade(ratings.draft),grade(ratings.final),first,total,modelMs,run.reviewMs,run.requests.length,tokens.join(' / '),
      run.toolErrors,run.layout?[run.layout.outside,run.layout.review,run.layout.overMap].join(' / '):'—',
      run.localPreview?'已检查':'—',run.vision,run.artifacts.map(a=>a.file).join(', ')]);
  }
}
if(!rows.length)throw Error('Pass one or more .verification/eval-* directories');
const heads=['批次','案例','版本','模型','模式','用途','结束原因','首稿','终稿','首图','交付','模型往返','审校','请求','输入 / 输出 / 缓存','工具错误','越界 / 重叠 / 入图','本地预览','视觉','本地文件'];
const maxMs=Math.max(...rows.map(r=>r[10]),1);
const table=(values,tag)=>'<tr>'+values.map((v,i)=>{
  let cell=html(v);
  if(tag==='td'&&i===10&&Number.isFinite(v))
    cell='<meter min="0" max="'+maxMs+'" value="'+v+'"></meter> '+cell;
  if(tag==='td'&&i===heads.length-1&&/^eval-\d+$/.test(values[0])&&/^\d+\.png$/.test(v))
    cell='<a href="./'+values[0]+'/'+values[1]+'/'+v+'">查看成图</a>';
  return '<'+tag+'>'+cell+'</'+tag+'>';
}).join('')+'</tr>';
const filters=[1,3,4,5].map(i=>'<label>'+heads[i]+' <select data-index="'+i+'"><option value="">全部</option>'+
  [...new Set(rows.map(row=>row[i]))].map(v=>'<option>'+html(v)+'</option>').join('')+'</select></label>').join('');
const report=`<!doctype html><html lang="zh"><meta charset="utf-8"><title>Studio 制图评测</title>
<style>body{font:14px system-ui;margin:32px;color:#193038;background:#f5f8f9}h1{font-size:26px}
table{background:white;border-collapse:collapse;white-space:nowrap}td,th{padding:12px;text-align:right;border-bottom:1px solid #dae4e6}
th{background:#174654;color:white}tr:hover{background:#e2f5ef}div{overflow:auto}td:nth-child(2){font-weight:bold;position:sticky;left:0;background:#eff6f7}
select{padding:6px 10px;border:1px solid #acc4cc;border-radius:5px;margin:0 18px 16px 0}
summary{cursor:pointer;padding:12px 0;font-weight:bold}details{border-bottom:1px solid #c4d8db}
meter{accent-color:#00796b}a{color:#146475}output{font-weight:bold}th{cursor:pointer}</style>
<h1>Studio 制图评测 · ${rows.length} 条记录</h1><p>每行一个案例，时间单位为毫秒。模拟与付费分列记录，缺失用量留空。仅比较同数据、同需求、同用途的结果。</p>
${filters}<output></output>
<div><table><thead>${table(heads,'th')}</thead><tbody>${rows.map(row=>table(row,'td')).join('')}</tbody></table></div>
${traces.length?'<h2>逐请求 Token 与工具调用</h2><p>条形按各案最大输入量缩放。工具历史按 JSON 字节计量，不能直接换算为 Token。缓存计入输入。</p>'+traces.join(''):''}
<script>
const selectors=[...document.querySelectorAll('select')],body=document.querySelector('tbody');
const records=[...body.rows];
function filter(){
  for(const row of records)row.hidden=selectors.some(s=>s.value&&row.cells[s.dataset.index].textContent!==s.value);
  document.querySelector('output').textContent='样本数 '+records.filter(r=>!r.hidden).length;
}
selectors.forEach(s=>s.onchange=filter);
document.querySelectorAll('thead th').forEach((th,i)=>{
  let order=1;
  th.onclick=()=>{
    records.sort((a,b)=>order*a.cells[i].textContent.localeCompare(b.cells[i].textContent,'zh',{numeric:true}));
    body.append(...records);order*=-1;
  };
});
filter();
</script>
<p>首图为首份可解码文件。交付含连续编辑各轮，不计轮间等待。缺字段案例以有效答复收尾。待评项目不折算分数。</p></html>`;
await writeFile(rows.every(row=>row[3]!=='simulated')?'.verification/studio-paid.html':'.verification/studio-dashboard.html',report);
console.log(rows.length,'records');
