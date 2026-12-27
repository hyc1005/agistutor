import { SpectrumEvidence } from './SpectrumEvidence';
import { SPECTRAL_BANDS } from '../gis-primitives/math/spectral';
import { useLayoutEffect, useRef } from 'react';
import type { Snapshot } from '../experiment-memory';
import { decide } from '../continuation';
import { IdwEvidence } from './IdwEvidence';
import './experiment-lens.css';

export type FocusRequest={snapshot:Snapshot;question:string;trigger:HTMLElement};
export function Lens({request,close}:{request:FocusRequest;close:()=>void}){
  const ref=useRef<HTMLDivElement>(null);
  const {snapshot:s,question,trigger}=request;
  const a=decide(s,question);
  useLayoutEffect(()=>{
    const node=ref.current;
    if(!node)return;
    node.focus({preventScroll:true});
    node.scrollIntoView({block:'nearest'});
  },[request]);
  function back(){
    close();
    requestAnimationFrame(()=>{trigger.focus({preventScroll:true});trigger.scrollIntoView({block:'nearest'})});
  }
  if(a.mode!=='emphasize'&&a.mode!=='switch')return null;
  return <div className={s.kind==='spectral'?'experiment-lens gis-prim-body':'experiment-lens'} tabIndex={-1} ref={ref}
      onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();back()}}}>
    <button type="button" onClick={back}>返回回答</button>
    {s.kind==='spectral'&&<>
      {a.band&&<strong>{SPECTRAL_BANDS.find(b=>b.id===a.band)?.label} · {SPECTRAL_BANDS.find(b=>b.id===a.band)?.centerUm} μm</strong>}
      <SpectrumEvidence value={s.props} band={a.band??'nir'} index={a.view==='index'}/>
    </>}
    {s.kind==='idw'&&<IdwEvidence s={s} surface={a.view==='surface'} point={a.point}/>}
  </div>
}
