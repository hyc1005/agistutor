import type {RustGisBridge,RawProjectSnapshot} from './rustgis-bridge';
import {actionLabel} from '../studio-policy.ts';

type Params=Record<string,unknown>;
export function targetLayer(project:RawProjectSnapshot|null, layer:unknown){
  const layers=project?.maps?.[project.active_map??0]?.layers??[];
  const matches=layer==null ? layers : layers.filter(l=>l.name===layer);
  return matches.length===1?matches[0]:undefined;
}

function satisfied(project:RawProjectSnapshot|null,command:string,p:Params){
  if(command==='map.basemap' && p.name==='blank' && typeof p.color==='string' &&
      Object.keys(p).every(k=>k==='color'||k==='name')){
    const map=project?.maps?.[project.active_map??0];
    return map?.basemap==='Blank' && !!map.paper && map.paper.length>=3 &&
      '#'+map.paper.slice(0,3).map(n=>n.toString(16).padStart(2,'0')).join('')===p.color.toLowerCase();
  }
  const layer=targetLayer(project,p.layer);
  if(!layer || Object.keys(p).some(k=>!['layer','visible','color','width'].includes(k)))return false;
  if(command==='layer.visibility')return typeof p.visible==='boolean' && p.visible===layer.visible;
  const style=(layer.renderer as {Single?:{fill?:number[],stroke?:number[],stroke_width?:number}})?.Single;
  if(!style)return false;
  const rgb=command==='layer.color'?style.fill:command==='layer.outline'?style.stroke:undefined;
  if(!rgb || typeof p.color!=='string' || !/^#[\da-f]{6}$/i.test(p.color))return false;
  if(command==='layer.outline' && p.width!==style.stroke_width)return false;
  return rgb.length>=3 && rgb.slice(0,3).every((v,i)=>v===parseInt(String(p.color).slice(1+2*i,3+2*i),16));
}

export class CommandBudget {
  private bridge:RustGisBridge;
  private signal?:AbortSignal;
  private limit=Infinity;
  private samples:number[]=[];
  private required=0;
  estimateSeconds(steps:number){
    if(this.samples.length<2)return undefined;
    return Math.max(steps,this.required)*this.samples.reduce((s,n)=>s+n,0)/this.samples.length/1000;
  }
  private dirtySnapshot:RawProjectSnapshot|null=null;
  commands:string[]=[];
  completed:string[]=[];
  blocked='';
  recovered=0;
  constructor(bridge:RustGisBridge){this.bridge=bridge;}
  start(limit:number,signal?:AbortSignal){
    this.signal=signal;
    this.limit=limit;
    this.required=0;
    this.commands=[];
    this.completed=[];
    this.blocked='';
    this.recovered=0;
  }
  hasBudget(count=1){
    return this.commands.length+count<=this.limit;
  }
  reserve(count:number){
    if(this.commands.length+count>this.limit){
      this.required=count;
      this.blocked='本轮命令预算不足';
      throw Error(this.blocked);
    }
  }
  async confirm(matches:(project:RawProjectSnapshot)=>boolean, timeoutMs?: number) {
    try {
      await this.bridge.waitForProject(matches,this.signal,timeoutMs);
    } catch (err) {
      this.blocked=err instanceof Error ? err.message : '工程状态未确认';
      throw err;
    }
  }
  async runCommand(command:string,params:Params):Promise<unknown>{
    if(this.signal?.aborted)throw Error('已停止');
    const project=this.bridge.getProjectSnapshot().project;
    // A project notification can arrive later than the command acknowledgement.
    if(project && project!==this.dirtySnapshot && satisfied(project,command,params)){
      return {unchanged:true};
    }
    this.reserve(1);
    this.commands.push(command);
    this.dirtySnapshot=project;
    try{
      const start=Date.now();
      const result=await this.bridge.runCommand(command,params);
      this.samples.push(Math.max(1,Date.now()-start));
      if(this.samples.length>30)this.samples.shift();
      this.completed.push(actionLabel(command));
      // Only wait for observable effects. Reads and no-ops need no fresh notification.
      if (this.bridge.getProjectSnapshot().revision !== undefined) {
        if (command==='layer.addDataText'||command==='layer.addDataBytes'||command==='layer.addSample') {
          const before=project?.maps?.[project.active_map??0]?.layers?.length??0;
          await this.confirm(p=>(p.maps?.[p.active_map??0]?.layers?.length??0)>before, command==='layer.addDataBytes'?8000:undefined);
        } else if (command==='gp.run') {
          const created = result && typeof result === 'object'
            ? [
                ...(typeof (result as {layer?:unknown}).layer === 'number' ? [(result as {layer:number}).layer] : []),
                ...(Array.isArray((result as {layers?:unknown}).layers) ? ((result as {layers:unknown[]}).layers.filter((id): id is number => typeof id === 'number')) : []),
              ]
            : [];
          if (created.length > 0) {
            await this.confirm(
              p => created.every(id => (p.maps?.[p.active_map??0]?.layers ?? []).some(l => l.id === id)),
              8000,
            );
          }
        } else if (command==='layer.blend' && typeof params.mode==='string' && targetLayer(project,params.layer)) {
          const expected = params.mode.toLowerCase();
          await this.confirm(p => String(targetLayer(p, params.layer)?.blend ?? '').toLowerCase() === expected);
        } else if (command==='select.clear') {
          await this.confirm(p=>(p.maps?.[p.active_map??0]?.layers??[]).every(l=>!Array.isArray(l.selection)||l.selection.length===0));
        } else if (command==='layer.move'&&typeof params.layer==='string'&&typeof params.index==='number') {
          const targetIdx=Math.max(0,Math.floor(params.index));
          await this.confirm(p=>{
            const list=p.maps?.[p.active_map??0]?.layers??[];
            const idx=list.findIndex(l=>l.name===params.layer);
            return idx===Math.min(targetIdx,Math.max(0,list.length-1));
          });
        } else if (command==='labels.enable'&&typeof params.on==='boolean'&&targetLayer(project,params.layer)) {
          await this.confirm(p=>(targetLayer(p,params.layer)?.labels as {enabled?:boolean})?.enabled===params.on);
        } else if (command==='layer.symbology'&&typeof params.type==='string'&&targetLayer(project,params.layer)) {
          const expected=params.type.toLowerCase();
          const expectedField=typeof params.field==='string'?params.field:undefined;
          await this.confirm(p=>{
            const r=targetLayer(p,params.layer)?.renderer as Record<string,{field?:string}>|undefined;
            const key=r?Object.keys(r)[0]:undefined;
            if(!key||key.toLowerCase()!==expected)return false;
            return !expectedField || r?.[key]?.field===expectedField;
          });
        } else if (['layer.visibility','map.basemap','layer.color','layer.outline'].includes(command) &&
          (command==='map.basemap' ? params.name==='blank' && !!params.color :
            command==='layer.visibility' ? typeof params.visible==='boolean' && !!targetLayer(project,params.layer) :
            !!(targetLayer(project,params.layer)?.renderer as {Single?:unknown})?.Single &&
            typeof params.color==='string' && /^#[a-f0-9]{6}$/i.test(params.color) &&
            (command!=='layer.outline'||params.width!==undefined)) && !Object.keys(params).some(k=>!['name','layer','visible','color','width'].includes(k))) {
          await this.confirm(p=>satisfied(p,command,params));
        }
      }
      return result;
    }catch(error){
      if(/超时|timeout/i.test(String(error))){
        this.blocked='命令结果尚未确认，请检查画布';
      }else if(command==='layout.activate' && !this.signal?.aborted && this.commands.length<this.limit){
        // Activating the same named layout is idempotent. Never replay layout.new.
        this.commands.push(command);
        const value=await this.bridge.runCommand(command,params);
        this.recovered++;
        this.completed.push(actionLabel(command));
        return value;
      }
      throw error;
    }
  }
}
