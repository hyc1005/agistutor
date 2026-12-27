import { memo } from 'react';
import { fromCard } from '../experiment-memory';
import { decide } from '../continuation';
import type { FocusRequest } from './ExperimentLens';
import type { SharedChatItem } from '../session-store';
import { describe, restored, weights, type Snapshot } from '../experiment-memory';
import { SPECTRAL_TARGETS } from '../gis-primitives/math/spectral';

export const ExperimentRecall=memo(function ExperimentRecall({asked,session,question,onFollow,current,show}:{
  current?:SharedChatItem;show:(r:FocusRequest)=>void;
  asked:Snapshot;session:string;question:string;onFollow:(s:Snapshot)=>void;
}){
  const s=restored(asked,session);
  if(!s)return <small>实验记录不可用，请重新引用原图。</small>;
  const label=question.slice(0,80);
  const result=s.kind==='idw'?weights(s):undefined;
  const a=decide(s,question);
  const live=current&&fromCard(current,session);
  const unchanged=live&&live.card===s.card&&JSON.stringify(live.props)===JSON.stringify(s.props);
  return <>
  {unchanged && (a.mode==='emphasize'||a.mode==='switch') &&
    <button type="button" className="experiment-link" onClick={e=>show({snapshot:s,question,trigger:e.currentTarget})}>在原图查看{({surface:'等值线',weights:'权重',band:'波段差异',index:'NDVI'})[a.view]}</button>}
  <details className="teaching-sources experiment-recall" onKeyDown={e=>{
    if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus();}
  }}>
    <summary title={label}>{unchanged?'回看':'回看提问时'} · {describe(s)}</summary>
    {s.kind==='spectral'?s.curves.map((c,i)=><p key={i}>{SPECTRAL_TARGETS[s.props.targets[i]].label} · 红光 {(100*c[3]).toFixed(1)}% · 近红外 {(100*c[6]).toFixed(1)}%</p>):
      result && <>
      <p>只读 · 提问时估值 {result.value.toFixed(2)}{s.props.study?'%':''}</p>
      {s.points.map((p,i)=><div key={p.id}>{p.id} · 观测 {p.z}{s.props.study?'%':''} · 权重 {(100*result.weights[i]).toFixed(1)}%
        <div aria-hidden style={{height:5,background:'currentColor',width:result.weights[i]*100+'%'}}/></div>)}
      </>}
    <button type="button" className="compact-agent-inline-btn" onClick={()=>onFollow(s)}>基于此快照追问</button>
  </details></>;
});
