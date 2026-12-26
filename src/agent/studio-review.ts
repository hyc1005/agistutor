import type {RawProjectSnapshot, RustGisBridge} from './adapters/rustgis-bridge';
import {auditPublicationState, type layoutReport} from './adapters/publication.ts';

export interface SelfCheckFix {
  kind: 'clear_selection' | 'move_locator_below';
  command: string;
  params: Record<string, unknown>;
  reason: string;
}

export interface PublicationSelfCheck {
  warnings: string[];
  fixes: SelfCheckFix[];
  notes: string[];
}

export interface PreviewCoverageMetrics {
  subjectRatio: number;
  warning?: string;
}

/**
 * Lightweight deterministic pixel-coverage check on the rendered 960px preview.
 * Detects nearly-empty map subjects (<4%) or over-saturated marginless frames (>96%)
 * without requiring an external vision LLM.
 */
export function analyzePreviewCoverage(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): PreviewCoverageMetrics {
  if (!rgba.length || width <= 4 || height <= 4) return { subjectRatio: 0 };
  const sampleAt = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return [rgba[i] ?? 255, rgba[i + 1] ?? 255, rgba[i + 2] ?? 255];
  };
  const corners = [
    sampleAt(2, 2),
    sampleAt(width - 3, 2),
    sampleAt(2, height - 3),
    sampleAt(width - 3, height - 3),
  ];
  const bgR = Math.round(corners.reduce((s, c) => s + c[0], 0) / 4);
  const bgG = Math.round(corners.reduce((s, c) => s + c[1], 0) / 4);
  const bgB = Math.round(corners.reduce((s, c) => s + c[2], 0) / 4);

  const x0 = Math.floor(width * 0.15);
  const x1 = Math.ceil(width * 0.85);
  const y0 = Math.floor(height * 0.15);
  const y1 = Math.ceil(height * 0.85);
  const step = Math.max(1, Math.floor(Math.min(width, height) / 120));
  let total = 0;
  let subject = 0;
  for (let y = y0; y < y1; y += step) {
    for (let x = x0; x < x1; x += step) {
      const i = (y * width + x) * 4;
      const dr = Math.abs((rgba[i] ?? bgR) - bgR);
      const dg = Math.abs((rgba[i + 1] ?? bgG) - bgG);
      const db = Math.abs((rgba[i + 2] ?? bgB) - bgB);
      total++;
      if (dr + dg + db > 28) subject++;
    }
  }
  const subjectRatio = total > 0 ? Number((subject / total).toFixed(4)) : 0;
  if (subjectRatio < 0.04) {
    return { subjectRatio, warning: '主图有效要素占比偏低（<4%），建议核对缩放范围或图层可见性' };
  }
  if (subjectRatio > 0.96) {
    return { subjectRatio, warning: '主图画幅几乎满屏无留白，建议适当缩小比例尺' };
  }
  return { subjectRatio };
}

/**
 * Deterministic post-publication audit & bounded non-destructive auto-repair plan.
 * Bridges `auditPublicationState` into `StudioReview` without mutating projection or palette.
 */
export function planPublicationSelfCheck(
  layout: NonNullable<RawProjectSnapshot['layouts']>[number] | undefined,
  layers: NonNullable<NonNullable<RawProjectSnapshot['maps']>[number]['layers']> = [],
  opts: { english?: boolean } = {},
): PublicationSelfCheck {
  const stateAudit = auditPublicationState(
    layout,
    layers as Parameters<typeof auditPublicationState>[1],
    opts,
  );
  const fixes: SelfCheckFix[] = [];
  const notes: string[] = [];

  if (stateAudit.activeSelectionLayers.length > 0) {
    fixes.push({
      kind: 'clear_selection',
      command: 'select.clear',
      params: {},
      reason: `清除残留选择高亮（${stateAudit.activeSelectionLayers.join('、')}），避免污染出版成图`,
    });
  }
  if (stateAudit.locatorOverThematic && stateAudit.locatorLayerName) {
    const bottomIndex = Math.max(0, layers.length - 1);
    fixes.push({
      kind: 'move_locator_below',
      command: 'layer.move',
      params: { layer: stateAudit.locatorLayerName, index: bottomIndex },
      reason: `将定位图层「${stateAudit.locatorLayerName}」移至专题层下方以防遮挡`,
    });
  }
  if (stateAudit.rawFieldNamesInLegend.length > 0) {
    notes.push(`图例包含原始字段名（${stateAudit.rawFieldNamesInLegend.join('、')}），建议替换为可读中文名称`);
  }
  if (stateAudit.duplicateLegendLabels.length > 0) {
    notes.push(`图例存在重复项（${stateAudit.duplicateLegendLabels.join('、')}）`);
  }
  if (stateAudit.hasEnglishDefaultOtherLabel) {
    notes.push('图例残留英文默认 <all other values>，建议设为中文「其他」');
  }
  if (stateAudit.insetWiderThanMain === false) {
    notes.push('定位副图视野未宽于主图，建议调大副图比例尺分母');
  }
  if (stateAudit.locatorLabelLeakRisk) {
    notes.push('定位副图可能继承主图要素标注，建议通过 labels.scaleRange 限制标注比例尺');
  }

  return {
    warnings: stateAudit.warnings,
    fixes,
    notes,
  };
}

export const modes={
  quick:{rounds:0,prompt:'快速模式，直接完成需求，仅本地检查，不发预览。'},
  standard:{rounds:1,prompt:'标准模式，出版后检查版面，最多一次局部修订。'},
  refine:{rounds:2,prompt:'精修模式，修订后用 inspect_layout 复核，最多两次局部修订。'}
};
export type StudioMode=keyof typeof modes;
type Report=ReturnType<typeof layoutReport>;
type Snapshot=ReturnType<RustGisBridge['getProjectSnapshot']>;
type Reviewer=(image:string,signal:AbortSignal)=>Promise<string>;

export function patchBox(report:Report,params:Record<string,unknown>){
  const box=report.boxes.find(b=>b.id===params.element);
  if(box?.kind==='MapFrame'){
    const keys=Object.keys(params).filter(k=>!['layout','element'].includes(k));
    if(!keys.length||keys.some(k=>!['center','scale'].includes(k)))
      throw Error('主图框审校仅支持 center 或 scale 视野微调，不可移动或缩放图框尺寸');
    if(params.center!==undefined){
      const c=params.center;
      if(!Array.isArray(c)||c.length!==2||!c.every(v=>typeof v==='number'&&Number.isFinite(v))||Math.abs(c[0])>180||Math.abs(c[1])>85)
        throw Error('center 必须为有效经纬度 [lon, lat]');
    }
    if(params.scale!==undefined&&(typeof params.scale!=='number'||!Number.isFinite(params.scale)||params.scale<=0))
      throw Error('scale 必须为正数比例尺分母');
    return {x:box.x,y:box.y,w:box.w,h:box.h,...(params.center!==undefined?{center:params.center}:{}),...(params.scale!==undefined?{scale:params.scale}:{})};
  }
  if(!box||!['Legend','Text','DynamicText','ScaleBar','NorthArrow'].includes(box.kind))throw Error('仅可微调文字、图例、比例尺、指北针或主图视野');
  if(Object.keys(params).some(k=>!['layout','element','x','y','w','h'].includes(k)))throw Error('审校仅支持位置与尺寸');
  const {x,y,w,h}={...box,...params};
  if(![x,y,w,h].every(Number.isFinite)||x<0||y<0||w<=0||h<=0||x+w>(report.width??0)||y+h>(report.height??0))
    throw Error('版面元素超出纸张');
  for(const b of report.boxes){
    if(b.id===box.id||!['MapFrame','Legend','Text','DynamicText','ScaleBar','NorthArrow','Table','Chart'].includes(b.kind))continue;
    if(x<b.x+b.w&&x+w>b.x&&y<b.y+b.h&&y+h>b.y)throw Error('修改会遮挡地图框或已有整饰');
  }
  return {x,y,w,h};
}

export async function decodeAndAnalyzePreview(
  dataUrl: string,
): Promise<PreviewCoverageMetrics | null> {
  if (
    typeof document === 'undefined' ||
    typeof Image === 'undefined' ||
    typeof dataUrl !== 'string' ||
    !dataUrl.startsWith('data:image/')
  ) {
    return null;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, 480 / Math.max(1, img.naturalWidth || img.width));
        const w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, w, h);
        const { data } = ctx.getImageData(0, 0, w, h);
        resolve(analyzePreviewCoverage(data, w, h));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

export class StudioReview {
  mode:StudioMode='standard';
  reviewer?:Reviewer;
  coverageAnalyzer:(image:string)=>Promise<PreviewCoverageMetrics|null>=decodeAndAnalyzePreview;
  signal?:AbortSignal;
  draft='';
  elapsedMs=0;
  status: (message:string)=>void=()=>{};
  private last?:{raw:string;epoch:number;layout?:string;result:string};
  private count=0;
  private hasSuggestion=false;
  private pending?:AbortController;
  begin(mode:StudioMode,signal:AbortSignal,reviewer?:Reviewer){
    this.cancel();
    this.mode=mode;
    this.signal=signal;
    this.reviewer=reviewer;
    this.elapsedMs=0;
    this.count=0;
    this.hasSuggestion=false;
    this.last=undefined;
  }
  cancel(){
    this.reviewer=undefined;
    this.pending?.abort();
    this.hasSuggestion=false;
    this.last=undefined;
  }
  get reviewing(){return this.mode!=='quick'&&!!this.last&&this.hasSuggestion}
  validatePatch(snapshot:Snapshot,report:Report,params:Record<string,unknown>){
    if(!this.last||snapshot.raw!==this.last.raw||snapshot.epoch!==this.last.epoch||report.name!==this.last.layout)
      throw Error('版面已变化，请重新检查');
    if(this.count>=modes[this.mode].rounds)throw Error('本轮审校修订已达上限');
    return patchBox(report,params);
  }
  commitPatch(snapshot:Snapshot){
    if(!this.count)this.draft=snapshot.raw;
    this.count++;
  }
  checkPatch(snapshot:Snapshot,report:Report,params:Record<string,unknown>){
    const box=this.validatePatch(snapshot,report,params);
    this.commitPatch(snapshot);
    return box;
  }
  async inspect(report:Report,snapshot:()=>Snapshot,render:()=>Promise<string>){
    const start=performance.now();
    try{return await this.audit(report,snapshot,render)}
    finally{this.elapsedMs+=Math.round(performance.now()-start)}
  }
  private async audit(report:Report,snapshot:()=>Snapshot,render:()=>Promise<string>){
    const {raw,epoch,confirmed}=snapshot();
    if(!raw||!confirmed||!report.boxes.some(b=>b.kind==='MapFrame'))return '图框未确认，视觉未评';
    if(this.last?.raw===raw&&this.last.epoch===epoch&&this.last.layout===report.name)return this.last.result;
    const local=report.outside.length||report.review.length?'请检查越界或重叠':'纸面边界检查通过';
    let result=local+'，视觉未评';
    const controller=this.pending=new AbortController();
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(45000),...(this.signal?[this.signal]:[])]);
    const stale=()=>snapshot().epoch!==epoch||snapshot().raw!==raw||signal.aborted;
    if(this.mode!=='quick'){
      try{
        const image=await render();
        if(stale())return '预览失效，视觉未评';
        const coverage=await this.coverageAnalyzer(image).catch(()=>null);
        const coverageNote=coverage?.warning?`本地像素复核：${coverage.warning}`:'';
        if(coverageNote)this.hasSuggestion=true;
        if(this.reviewer&&this.count<modes[this.mode].rounds){
          const note=await this.reviewer(image,signal);
          if(!stale()&&note.trim()){
            this.hasSuggestion=true;
            result=local+(coverageNote?'；'+coverageNote:'')+'。视觉建议（不可信，仅作参考）：'+note.slice(0,650);
          }else if(!stale()&&coverageNote){
            result=local+'；'+coverageNote+'，视觉未评';
          }
        }else result=local+(coverageNote?'；'+coverageNote:'，已检查本地预览')+'，视觉未评';
      }catch{result=local+'，预览或审校不可用，视觉未评'}
    }
    if(stale()){
      this.status('审校已取消、超时或版本变化，视觉未评');
      return '审校失效，视觉未评';
    }
    this.last={raw,epoch,layout:report.name,result};
    this.status(result.includes('视觉未评')?result:'视觉建议已返回');
    return result;
  }
}
