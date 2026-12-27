import type { SharedChatItem } from './session-store.ts';
import type { SpectralBandLabProps } from './gis-primitives/types.ts';
import { SPECTRAL_TARGETS } from './gis-primitives/math/spectral.ts';
import { getGisPrimitiveSpec } from './gis-primitives/registry.ts';

import type { IdwSurfaceProps } from './gis-widgets/types.ts';
import { samplesFor } from './gis-widgets/experiment.ts';
import { getGisWidgetSpec } from './gis-widgets/registry.ts';
import type { SamplePoint } from '../geostat-math.ts';
import { estimateIDW, DEFAULT_GEOSTAT_SAMPLES } from '../geostat-math.ts';

type Origin = { version:1; session:string; card:string; revision:number };
export type IdwSnapshot = Origin & { kind:'idw'; props:IdwSurfaceProps; points:SamplePoint[] };

export function captureIdw(session:string,card:string,revision:number,input:IdwSurfaceProps):IdwSnapshot {
  const props=getGisWidgetSpec('idw_surface').validateAndNormalize({...input});
  return {version:1, session, card, revision, kind:'idw', props,
    points:props.study?samplesFor(props.study):structuredClone([...DEFAULT_GEOSTAT_SAMPLES])};
}

// Rebuild the bounded canonical form before trusting anything from browser storage.
// Never silently reinterpret an old dataset using a different generator.
export function restored(raw:Snapshot|undefined,session:string):Snapshot|undefined {
  if(!raw || raw.version!==1 || raw.session!==session || !raw.card || typeof raw.card!=='string'
    || !Number.isSafeInteger(raw.revision)||raw.revision<0)return;
  try {
    if(raw.kind==='spectral'){
      const next=captureSpectrum(session,raw.card,raw.revision,raw.props);
      return JSON.stringify(next)===JSON.stringify(raw)?next:undefined;
    }
    if(raw.kind!=='idw')return;
    const next=captureIdw(session,raw.card,raw.revision,raw.props);
    if(JSON.stringify(next)===JSON.stringify(raw))return next;
  } catch { return; }
}
export function weights(s:IdwSnapshot){
  const p=s.props;
  return estimateIDW(p.probeX,p.probeY,s.points,p.power);
}

export type Spectrum=Origin & {kind:'spectral';props:SpectralBandLabProps; curves:number[][]};
export type Snapshot=IdwSnapshot|Spectrum;

export function captureSpectrum(session:string,card:string,revision:number,input:SpectralBandLabProps):Spectrum{
  const props=getGisPrimitiveSpec('spectral_band_lab').validateAndNormalize({...input});
  return {version:1,session,card,revision,kind:'spectral',props,
    curves:props.targets.map(t=>[...SPECTRAL_TARGETS[t].curve])};
}

export function fromCard(i:SharedChatItem,session:string):Snapshot|undefined{
  if(i.live){
    const s=restored(i.live,session);
    if(s?.card!==i.id)return;
    if(s.kind==='idw'?i.widget?.widgetId==='idw_surface':i.primitive?.primitiveId==='spectral_band_lab')return s;
    return;
  }
  if(i.widget?.widgetId==='idw_surface' && 'power' in i.widget.props)
    return captureIdw(session,i.id,0,i.widget.props);
  if(i.primitive?.primitiveId==='spectral_band_lab' && 'targets' in i.primitive.props)
    return captureSpectrum(session,i.id,0,i.primitive.props);
}

export function describe(s:Snapshot){
  return s.kind==='idw' ? 'IDW · 幂指数 '+s.props.power+' · 探针 ('+s.props.probeX+', '+s.props.probeY+')'
    : '光谱 · '+s.props.targets.map(t=>SPECTRAL_TARGETS[t].label).join('、');
}

export function candidates(items:SharedChatItem[],session:string,q:string):Snapshot[]{
  // A standalone concept question starts a labelled example. Deictic questions keep the data.
  if(/新实验|重新采样|换数据/.test(q) ||
    (/牛眼|靶心/.test(q)&& !/这|那|上图|当前|刚才|原来|这里|继续|沿用|上面|该图/.test(q)))return [];
  if(/半变异|克里金|GNSS|卫星|水循环|降水|投影/i.test(q)&&!/IDW|光谱/i.test(q))return [];
  const topic=/光谱|波段|近红外|红光|反射率|NDVI|地物|裸土/i.test(q)?'spectral':
    /IDW|幂指数|幂次|牛眼|等值线|插值面|探针|反距离|权重/i.test(q)?'idw':undefined;
  const cards=items.filter(i=>i.widget||i.primitive||i.diagram).reverse();
  if(!topic){
    if(!/这张图|这个|刚才|这些|这里|上图|该图|继续解释|再调|换成|调到|改成|增大|降低/.test(q)||!cards.length)return [];
    const last=fromCard(cards[0],session);
    return last?[last]:[];
  }
  const relevant=cards.filter(i=>topic==='idw'?i.widget?.widgetId==='idw_surface':i.primitive?.primitiveId==='spectral_band_lab');
  if(!relevant.length)return [];
  if(relevant[0].live&&!fromCard(relevant[0],session))return [];
  const ordered=relevant.map(i=>fromCard(i,session)).filter((s):s is Snapshot=>!!s).sort((a,b)=>b.revision-a.revision);
  if(/这张图|当前图|上图|最新一张/.test(q)){
    const last=fromCard(relevant[0],session);
    return last?[last]:[];
  }
  if(/第一张|最早/.test(q)){
    const first=fromCard(relevant[relevant.length-1],session);
    return first?[first]:[];
  }
  if(/之前那张|其中一张|前面那张|另一张/.test(q)&&ordered.length>1)return ordered;
  return ordered.slice(0,1);
}
