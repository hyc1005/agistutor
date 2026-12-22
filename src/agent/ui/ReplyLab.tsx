import {useEffect, useRef, useState, type CSSProperties} from 'react';
import {createPortal} from 'react-dom';
import {AgentMarkdown} from './AgentMarkdown';
import './reply-lab.css';

const examples = {
  '概念解释': '## 空间分辨率 · Spatial resolution\n\n**10 米分辨率**表示影像中一个像元对应地面约 10 m × 10 m 的范围。\n\n一块 100 m × 100 m 的方形农田，在理想对齐的情况下约占 100 个像元。\n\n> **读图提示**　放大屏幕上的影像不会增加原始影像的空间细节。',
  '操作步骤': '## 核对图层坐标系\n\n先确认两个图层的坐标参考系，再决定是否需要重投影。\n\n1. 打开图层属性，查看坐标参考系。\n2. 对照两个图层的 EPSG 编号与坐标单位。\n3. 需要统一坐标系时，另存一份重投影结果。\n\n> **检查**　选一处道路交叉口，确认两层在该位置对齐。',
  '数据分析': '**东区的样本面积最大**，比西区多 25.5 公顷。\n\n## 分区面积\n\n| 分区 | 面积（公顷） | 样本数 |\n| --- | --- | --- |\n| 东区 | 1,025.50 | 87 |\n| 西区 | 1,000.00 | 63 |\n\n> **范围**　结果仅覆盖这两组样本，不能推断全市总量。',
  '方案比较': '比较各地区单位面积的人口数量，建议用**分级设色图**。\n\n| 表达方法 | 适合回答 | 需要留意 |\n| --- | --- | --- |\n| 分级设色 | 哪里人口更密集？ | 分级断点会影响观感 |\n| 比例符号 | 哪个地区人口更多？ | 密集区的符号可能遮挡 |\n\n若同时比较不同年份，先统一统计口径与分级断点。',
  '制图交付': '**已生成一张 A4 横版地图。** 本次保留了原图层范围。\n\n### 关键参数\n\n- 统计指标为人口密度，单位为人/km²。\n- 使用 5 级分位数，图例位于右侧栏。\n\n> **尚未导出**　当前只有版面，未生成 PNG 文件。',
  '排错与代码': '**面积计算未完成。** 输入图层采用 `EPSG:4326`，坐标单位是度。\n\n### 处理方法\n\n选择适合研究区的米制等面积投影，再计算面积。已有平方米数值时，可以这样换算为公顷。\n\n```js\nconst hectares = areaM2 / 10000;\n```\n\n> **检查**　10,000 m² 应换算为 1 ha。',
};
const controls = {
  speed: ['模拟来字', 10, 240, 5, '字/秒', 55],
  size: ['正文字号', 13, 21, 0.5, 'px', 16],
  leading: ['行高', 1.35, 2.2, 0.05, '', 1.8],
  fade: ['正文淡入', 0, 600, 10, 'ms', 190],
  blur: ['初始模糊', 0, 4, 0.1, 'px', 0.9],
  rise: ['标题上移', 0, 10, 0.5, 'px', 2],
  heading: ['标题入场', 0, 600, 10, 'ms', 240],
} as const;
type Key = keyof typeof controls;
type Settings = Record<Key,number>;
const keys = Object.keys(controls) as Key[];
const defaults = Object.fromEntries(keys.map(k=>[k,controls[k][5]])) as Settings;
const storageKey = 'agis.dev.reply.v1';

function readSettings(): Settings {
  const values = {...defaults};
  try {
    const stored = JSON.parse(sessionStorage.getItem(storageKey) ?? '{}');
    for (const k of keys) {
      const [,min,max] = controls[k];
      if (Number.isFinite(stored[k]) && stored[k]>=min && stored[k]<=max) values[k]=stored[k];
    }
  } catch { /* Storage is optional. */ }
  return values;
}

function variables(s:Settings) {
  return {
    '--reply-size':s.size+'px', '--reply-leading':String(s.leading),
    '--reply-fade':s.fade+'ms', '--reply-blur':s.blur+'px',
    '--reply-rise':s.rise+'px', '--reply-heading':s.heading+'ms',
  };
}

function applySettings(s:Settings) {
  for (const [key,value] of Object.entries(variables(s))) document.documentElement.style.setProperty(key,value);
  try { sessionStorage.setItem(storageKey,JSON.stringify(s)); } catch { /* Keep in memory. */ }
}

// Simulate uneven transport batches. The renderer still runs its normal playback clock.
function Replay({source,speed,instant}:{source:string;speed:number;instant:boolean}) {
  const [length,setLength] = useState(0);
  useEffect(()=>{
    if (instant || !source) return;
    const parts = Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(source),p=>p.index);
    const start = performance.now();
    let batch = 0;
    let timer:number;
    function tick() {
      const count = Math.floor((performance.now()-start)*speed/1000);
      setLength(parts[count] ?? source.length);
      if (count<parts.length) timer=window.setTimeout(tick,[80,160,50,230][batch++%4]);
    }
    tick();
    return ()=>clearTimeout(timer);
  },[source,speed,instant]);
  return <AgentMarkdown streaming={!instant && length<source.length} content={instant?source:source.slice(0,length)}/>;
}

export default function ReplyLab({compact}:{compact:boolean}) {
  const [open,setOpen] = useState(()=>new URLSearchParams(location.search).has('replyLab'));
  const [settings,setSettings] = useState(readSettings);
  const [sample,setSample] = useState('概念解释');
  const [custom,setCustom] = useState('');
  const [narrow,setNarrow] = useState(compact);
  const [instant,setInstant] = useState(false);
  const [run,setRun] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const source = sample==='自定义' ? custom : examples[sample as keyof typeof examples];
  const replay = () => { setInstant(false); setRun(n=>n+1); };
  useEffect(()=>{
    if (open) dialog.current?.showModal();
  },[open]);
  useEffect(()=>{
    if (open) preview.current?.scrollTo(0,0);
  },[run,sample,open]);
  useEffect(()=>{
    applySettings(readSettings());
  },[]);

  return <>
    <button type="button" className="agent-ghost-btn reply-lab-trigger" title="回复动效调试" aria-label="回复动效调试"
      onClick={()=>{setSettings(readSettings());setOpen(true);replay();}}>{compact?'调试':'动效调试'}</button>
    {open && createPortal(<dialog className="reply-lab" ref={dialog} aria-labelledby="reply-lab-heading" onClose={()=>setOpen(false)}>
      <header>
        <div><small>AGISTutor · DEV</small><h2 id="reply-lab-heading">回复动效调试</h2></div>
        <button onClick={()=>dialog.current?.close()}>关闭</button>
      </header>
      <div className="reply-lab-grid">
        <section className="reply-lab-stage">
          <div className="reply-lab-row">
            <select aria-label="示例内容" value={sample} onChange={e=>{setSample(e.target.value);replay()}}>
              {[...Object.keys(examples),'自定义'].map(label=><option key={label}>{label}</option>)}
            </select>
            <button aria-pressed={narrow} onClick={()=>{setNarrow(!narrow);replay()}}>{narrow?'侧栏宽度':'工作台宽度'}</button>
            <button onClick={replay}>重播</button>
            <button onClick={()=>setInstant(true)}>看全文</button>
          </div>
          {sample==='自定义' && <textarea aria-label="自定义 Markdown" maxLength={10000} value={custom}
            placeholder="粘贴 Markdown，最多 10,000 字。只在本页预览。" onChange={e=>{setCustom(e.target.value);replay()}}/>}
          <div className="reply-lab-preview agent-scroll" ref={preview}>
            <div className="studio-msg" style={{...variables({...settings,size:settings.size-(narrow?1:0)}),maxWidth:narrow?366:760} as CSSProperties}>
              <Replay key={String(instant)+run} source={source} speed={settings.speed} instant={instant}/>
            </div>
          </div>
          <small>本地模拟 · 示例数据仅用于排版，不会执行工具或发送请求。</small>
          <small className="reply-reduced">系统已开启减少动态效果，当前跳过淡入与位移。</small>
        </section>
        <section className="reply-lab-controls">
          {keys.map(k=>{
            const [label,min,max,step,unit,initial] = controls[k];
            return <label key={k}>
              <span>{label} <small>默认 {initial}</small></span><output>{settings[k]} {unit}</output>
              <input type="range" aria-label={label} min={min} max={max} step={step} value={settings[k]}
                onChange={e=>{setSettings({...settings,[k]:e.target.valueAsNumber});replay()}}/>
            </label>;
          })}
          <small>应用后仅本标签页的开发环境生效。模拟来字速度只影响预览。侧栏正文自动减小 1 px。</small>
          <div className="reply-lab-row">
            <button onClick={()=>{setSettings({...defaults});replay()}}>重置</button>
            <button className="reply-apply" onClick={()=>{applySettings(settings);dialog.current?.close()}}>应用到本页</button>
          </div>
        </section>
      </div>
    </dialog>,document.body)}
  </>;
}
