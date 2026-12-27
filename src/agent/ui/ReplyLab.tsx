import {examples} from './reply-examples';
import {lazy, Suspense, useEffect, useRef, useState, type CSSProperties} from 'react';
import {createPortal} from 'react-dom';
import {AgentMarkdown} from './AgentMarkdown';
import {CustomSelect} from './CustomSelect';
import {TactileSlider} from '../../ui/TactileSlider';
import {AgentStatus, type AgentCurveStyle} from './AgentStatus';
import {
  REPLY_PREF_BOUNDS,
  REPLY_PREF_DEFAULTS,
  replyCssVariables,
  setDevReplyOverride,
  type NumericReplyPrefKey,
} from './reply-prefs';
import './reply-lab.css';

const exampleOptions = [...Object.keys(examples),'自定义'].map(label=>({label,value:label}));
const labels: Record<NumericReplyPrefKey, string> = {
  speed: '显示速度',
  size: '正文字号',
  leading: '行高',
  fade: '正文淡入',
  blur: '初始模糊',
  rise: '标题上移',
  heading: '标题入场',
};
type Key = NumericReplyPrefKey;
type Settings = Record<Key,number>;
const keys = Object.keys(labels) as Key[];
const defaults = Object.fromEntries(keys.map(k=>[k,REPLY_PREF_DEFAULTS[k]])) as Settings;
const storageKey = 'agis.dev.reply.v2';

function readSettings(): Settings {
  const values = {...defaults};
  try {
    const stored = JSON.parse(sessionStorage.getItem(storageKey) ?? '{}');
    for (const k of keys) {
      const {min,max} = REPLY_PREF_BOUNDS[k];
      if (Number.isFinite(stored[k]) && stored[k]>=min && stored[k]<=max) values[k]=stored[k];
    }
  } catch { /* Storage is optional. */ }
  return values;
}

function applySettings(s:Settings) {
  setDevReplyOverride(s);
  try { sessionStorage.setItem(storageKey,JSON.stringify(s)); } catch { /* Keep in memory. */ }
}

function stripLegacyReplyLabParam() {
  if (typeof window === 'undefined' || !location.search) return;
  const params = new URLSearchParams(location.search);
  if (!params.has('replyLab')) return;
  params.delete('replyLab');
  const nextSearch = params.toString();
  const nextUrl = `${location.pathname}${nextSearch ? `?${nextSearch}` : ''}${location.hash}`;
  try { history.replaceState(history.state, '', nextUrl); } catch { /* Ignore history restrictions. */ }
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
  return <AgentMarkdown streaming={!instant && length<source.length} streamSpeed={speed} content={instant?source:source.slice(0,length)}/>;
}

const VisualLab = lazy(() => import('./visual-lab/VisualLab'));

export default function ReplyLab({compact}:{compact:boolean}) {
  const [visual,setVisual] = useState(false);
  const [open,setOpen] = useState(false);
  const [settings,setSettings] = useState(readSettings);
  const [sample,setSample] = useState('概念解释');
  const [custom,setCustom] = useState('');
  const [narrow,setNarrow] = useState(compact);
  const [focusPreview,setFocusPreview] = useState(false);
  const [curve,setCurve] = useState<AgentCurveStyle>('precession');
  const [instant,setInstant] = useState(false);
  const [run,setRun] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const source = sample==='自定义' ? custom : examples[sample as keyof typeof examples];
  const replay = () => { setInstant(false); setRun(n=>n+1); };
  useEffect(()=>{
    stripLegacyReplyLabParam();
  },[]);
  useEffect(()=>{
    if (open) dialog.current?.showModal();
  },[open]);
  useEffect(()=>{
    if (open) preview.current?.scrollTo(0,0);
  },[run,sample,open]);

  return <>
    <button ref={trigger} type="button" className="agent-ghost-btn reply-lab-trigger" title="回复动效调试" aria-label="回复动效调试"
      onClick={()=>{setSettings(readSettings());setOpen(true);replay();}}>{compact?'调试':'动效调试'}</button>
    {open && createPortal(<dialog className="reply-lab" ref={dialog} aria-labelledby="reply-lab-heading" onClose={()=>{
      setOpen(false);
      requestAnimationFrame(()=>trigger.current?.focus());
    }}>
      <header>
        <div><small>AGISTutor · DEV</small><h2 id="reply-lab-heading">{visual?'视觉原型实验室':'回复动效调试'}</h2></div>
        <button type="button" style={{marginLeft:'auto'}} onClick={()=>setVisual(v=>!v)}>{visual?'返回动效调试':'视觉原型实验室'}</button>
        <button type="button" onClick={()=>dialog.current?.close()}>关闭</button>
      </header>
      {visual ? <Suspense fallback={<p>正在载入视觉实验…</p>}><VisualLab compact={compact}/></Suspense> :
      <div className={`reply-lab-grid${focusPreview ? ' is-focus' : ''}`}>
        <section className="reply-lab-stage">
          <div className="reply-lab-row">
            <CustomSelect ariaLabel="示例内容" options={exampleOptions} value={sample}
              onChange={next=>{setSample(next);replay()}}/>
            <button type="button" aria-pressed={narrow} onClick={()=>{setNarrow(!narrow);replay()}}>{narrow?'侧栏宽度':'工作台宽度'}</button>
            <button type="button" onClick={replay}>重播</button>
            <button type="button" onClick={()=>setInstant(true)}>看全文</button>
            <button type="button" aria-pressed={focusPreview} onClick={()=>setFocusPreview(v=>!v)}>{focusPreview?'显示调参':'专注预览'}</button>
            {!focusPreview && (
              <button type="button" onClick={()=>setCurve(c=>c==='precession'?'rose':'precession')}>
                等待曲线：{curve==='precession'?'轨道进动（候选）':'玫瑰线（对照）'}
              </button>
            )}
          </div>
          {!focusPreview && (
            <div className="reply-lab-row">
              <AgentStatus phase="thinking" label="思考态预览" curve={curve} delayMs={0}/>
              <AgentStatus phase="working" label="工作态预览" curve={curve} delayMs={0}/>
              <AgentStatus phase="waiting" label="等待确认预览" curve={curve} delayMs={0}/>
            </div>
          )}
          {sample==='自定义' && <textarea aria-label="自定义 Markdown" maxLength={10000} value={custom}
            placeholder="粘贴 Markdown，最多 10,000 字。只在本页预览。" onChange={e=>{setCustom(e.target.value);replay()}}/>}
          <div className="reply-lab-preview agent-scroll" ref={preview}>
            <div className="studio-msg" style={{...replyCssVariables(settings),maxWidth:narrow?366:760} as CSSProperties}>
              <Replay key={String(instant)+run} source={source} speed={settings.speed} instant={instant}/>
            </div>
          </div>
          <small>本地模拟 · 示例数据仅用于排版，不会执行工具或发送请求。</small>
          <small className="reply-reduced">系统已开启减少动态效果，当前跳过淡入与位移。</small>
        </section>
        {!focusPreview && (
        <section className="reply-lab-controls">
          {keys.map(k=>{
            const {min,max,step,unit} = REPLY_PREF_BOUNDS[k];
            const label = labels[k];
            const initial = defaults[k];
            return <div key={k} title={'默认 '+initial+unit}>
              <TactileSlider {...{label,min,max,step}} value={settings[k]} valueText={settings[k]+' '+unit}
                onChange={v=>{setSettings(prev=>({...prev,[k]:v}));replay()}}/>
            </div>;
          })}
          <small>应用后仅本标签页的开发环境生效，不会覆盖正式设置。两端默认正文字号均为 15 px。</small>
          <div className="reply-lab-row">
            <button type="button" onClick={()=>{setSettings({...defaults});setDevReplyOverride(null);try{sessionStorage.removeItem(storageKey);}catch{/* ignore */}replay()}}>重置</button>
            <button type="button" className="reply-apply" onClick={()=>{applySettings(settings);dialog.current?.close()}}>应用到本页</button>
          </div>
        </section>
        )}
      </div>}
    </dialog>,document.body)}
  </>;
}
