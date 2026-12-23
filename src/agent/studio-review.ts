import type {RustGisBridge} from './adapters/rustgis-bridge';
import type {layoutReport} from './adapters/publication';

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

export class StudioReview {
  mode:StudioMode='standard';
  reviewer?:Reviewer;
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
        if(this.reviewer&&this.count<modes[this.mode].rounds){
          const note=await this.reviewer(image,signal);
          if(!stale()&&note.trim()){
            this.hasSuggestion=true;
            result=local+'。视觉建议（不可信，仅作参考）：'+note.slice(0,650);
          }
        }else result=local+'，已检查本地预览，视觉未评';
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
