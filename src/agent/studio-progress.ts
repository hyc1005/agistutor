import type {AgentMessage,HostContext,ToolCall,ToolResult} from './types';
import {sqlWhereEquals} from './adapters/rustgis-layer-data.ts';

const reads=new Set(['discover_gp_tools','inspect_project','inspect_layer_data','inspect_layout','list_engine_commands','list_workspace_panels','render_gis_widget','render_gis_primitive','get_gis_primitive_guide','render_gis_diagram','get_gis_diagram_guide']);
const exportsMap=new Set(['layout.export','share.exportMap']);
const nativeReadCommands=new Set(['map.projections','ui.theme','ui.language','gp.tools','gp.env','gp.geolibre','raster.info']);

type ExportFormat='png'|'svg'|'pdf';
type LayerFillState={single?:string;classes?:string;other?:string;rendererMeta?:string;rasterStyle?:string};

function parse(value:string){
  try{return JSON.parse(value)}catch{return null}
}

function extractLayers(ctx:HostContext){
  const state=(ctx.state.panelContext??ctx.state) as {
    layers?:{name?:string;kind?:string;blend?:string;style?:{fill?:unknown};raster?:{renderer?:unknown;ramp?:unknown;invert?:unknown;stretch?:unknown};renderer?:{type?:string;field?:string;ramp?:unknown;colors?:unknown;other?:unknown}}[];
  };
  return Array.isArray(state?.layers)?state.layers:undefined;
}

// Only use the already public host summary. Never consult raw feature data here.
function layerFills(ctx:HostContext):Map<string,LayerFillState>|undefined{
  const layers=extractLayers(ctx);
  if(!layers)return undefined;
  const map=new Map<string,LayerFillState>();
  for(const l of layers){
    const key=typeof l.name==='string'&&l.name?l.name:'__unnamed__';
    const meta=l.renderer?JSON.stringify([l.renderer.type??null,l.renderer.field??null,l.renderer.ramp??null]):undefined;
    const rasterStyle=l.raster?JSON.stringify([l.raster.renderer??null,l.raster.ramp??null,l.raster.invert??null,l.raster.stretch??null,l.blend??null]):undefined;
    map.set(key,{
      single:l.style?.fill===undefined?undefined:JSON.stringify(l.style.fill),
      classes:l.renderer?.colors===undefined?undefined:JSON.stringify(l.renderer.colors),
      other:l.renderer?.other===undefined?undefined:JSON.stringify(l.renderer.other),
      rendererMeta:meta,
      rasterStyle,
    });
  }
  return map;
}

function inferExportFormat(path:unknown):ExportFormat{
  if(typeof path==='string'){
    const m=/\.(png|svg|pdf)$/i.exec(path.trim());
    if(m)return m[1].toLowerCase() as ExportFormat;
  }
  return 'png';
}

export function executionGoals(input:string){
  const imperative=/帮我|请执行|直接操作|并将/.test(input);
  const advisory=!imperative&&/怎么|怎样|如何|为什么|解释|建议|能否|可以吗|先问|只要方案|不要执行|[?？]\s*$|^(?:how|what|why)\b/i.test(input);
  const clauses=advisory?[]:input.split(/[，。；,;\n]/).filter(c=>!/不要|不必|暂不|无需|别再|禁止|先不|不需要|不用|不想|不导出|不改色|如果|除非|do not|don't/i.test(c));
  const formats=new Set<ExportFormat>();
  let file=false;
  for(const c of clauses){
    const asksExport=/导出|下载|另存为|保存为.{0,10}(?:png|svg|pdf|图片)|交付.{0,10}(?:png|svg|pdf)|\bexport\b/i.test(c)
      && !/(?:导出|下载|保存为|另存为).{0,6}(?:工程|项目|数据表|属性表|geojson|csv)/i.test(c);
    if(asksExport){
      file=true;
      for(const m of c.matchAll(/\b(png|svg|pdf)\b/gi)){
        formats.add(m[1].toLowerCase() as ExportFormat);
      }
    }
  }
  const color=clauses.some(c=>{
    const asksColor=/换色|改色|(?:换|改|调整|更换|修改|设为|染成|着色为).{0,18}(?:颜色|填充色|配色|红|蓝|绿|黄|紫|青|橙|棕|灰|黑|白|深|浅|色)|(?:颜色|填充色|配色).{0,8}(?:改|换|调整)|recolou?r|change.{0,24}colou?r/i.test(c);
    if(!asksColor)return false;
    const onlyNonFill=/^(?:[^，。；,;]*?)(?:背景|边框|底图|文字|轮廓|描边|线色|标注|标题)/.test(c)
      && !/填充色|目标.{0,6}(?:色|颜色)/.test(c);
    return !onlyNonFill;
  });
  return {file,formats,color};
}

export function diffCanvasState(prev:Record<string,unknown>|undefined,next:Record<string,unknown>):Record<string,unknown>{
  if(!prev)return next;
  const out:Record<string,unknown>={};
  for(const key of Object.keys(next)){
    const a=prev[key],b=next[key];
    if(JSON.stringify(a)===JSON.stringify(b))continue;
    if(key==='panelContext'&&a&&b&&typeof a==='object'&&typeof b==='object'&&!Array.isArray(a)&&!Array.isArray(b)){
      out[key]=diffCanvasState(a as Record<string,unknown>,b as Record<string,unknown>);
    }else if(key==='layers'&&Array.isArray(a)&&Array.isArray(b)&&a.length===b.length){
      const changed=b.filter((layer,idx)=>JSON.stringify(layer)!==JSON.stringify(a[idx]));
      out[key]=changed.length<b.length?changed:b;
    }else{
      out[key]=b;
    }
  }
  return out;
}

export class StudioProgress {
  goals:ReturnType<typeof executionGoals>;
  private initialFills?:Map<string,LayerFillState>;
  private targetLayerHint?:string;
  private mutationSeq=0;
  private colorWrites=new Set<string>();
  private exportedFormats=new Map<ExportFormat,number>();
  private seen=new Set<string>();
  private gained=false;
  private readsOnly=true;
  private inspected=0;
  private stagnant=0;
  private focused=false;
  private published=false;
  private feedback='';
  private retried=false;
  private facts=new Set<string>();
  private errors:string[]=[];

  constructor(input:string,ctx:HostContext){
    this.goals=executionGoals(input);
    this.initialFills=layerFills(ctx);
    const layers=extractLayers(ctx)??[];
    const mentioned=layers.map(l=>l.name).filter((n):n is string=>typeof n==='string'&&n.length>0&&input.includes(n));
    if(mentioned.length===1)this.targetLayerHint=mentioned[0];
  }
  get guarded(){return this.goals.file||this.goals.color}
  get stalled(){return this.stagnant>=3}
  get receipt(){
    const parts=[...this.facts].slice(-8);
    if(this.errors.length)parts.push('失败记录：'+this.errors.slice(-3).join('；'));
    return parts.join('；');
  }
  private get hasFreshExport(){
    if(!this.exportedFormats.size)return false;
    if(this.goals.formats.size){
      return [...this.goals.formats].every(fmt=>(this.exportedFormats.get(fmt)??-1)>=this.mutationSeq);
    }
    return [...this.exportedFormats.values()].some(seq=>seq>=this.mutationSeq);
  }

  observe(call:ToolCall,result:ToolResult,version:string){
    const {name,args}=call;
    if(!result.ok){
      this.readsOnly=false;
      if(name==='list_engine_commands')this.readsOnly=true;
      const err=String(result.error??result.content??'').slice(0,120);
      if(err)this.errors.push(`${name}: ${err}`);
      return;
    }
    const value=parse(result.content);
    const commands=result.commands??[];
    if(reads.has(name)||value?.unchanged||value?.value?.unchanged){
      const key=JSON.stringify([version,name,Object.entries(args).sort(([a],[b])=>a.localeCompare(b)),result.content]);
      if(this.seen.has(key))return '相同状态下已返回相同结果，沿用上文证据。';
      this.seen.add(key);
      if(reads.has(name)){
        const emptyInspect=name==='inspect_layer_data'&&value&&!value.exactMatches&&(!Array.isArray(value.samples)||value.samples.length===0);
        const emptyCatalog=name==='list_engine_commands'&&value&&value.commands&&Object.keys(value.commands).length===0;
        if(!emptyInspect&&!emptyCatalog)this.gained=true;
      }
      if(name==='inspect_layer_data'&&value?.exactMatches>0)this.focused=true;
      return;
    }
    this.readsOnly=false;
    if(name==='highlight_features'&&value?.verified){
      this.facts.add('已核实分类 '+JSON.stringify([args.layer,args.field,args.value]).slice(0,200));
      this.focused=true;
    }
    if(name==='publish_map'&&value?.report){
      this.published=true;
      this.facts.add('版面 '+JSON.stringify(value.report.name));
    }

    // Track explicit exports vs state-mutating writes with a monotonic sequence number.
    const stepList=name==='run_rustgis_batch'&&Array.isArray(args.steps)
      ?args.steps as {command?:string;params?:Record<string,unknown>}[]
      :name==='run_rustgis_command'?[{command:args.command as string|undefined,params:args.params as Record<string,unknown>|undefined}]:[];

    let hadMutation=false;
    if(['highlight_features','edit_layer_style','apply_thematic_map','style_dem_relief','run_geoprocessing','publish_map','apply_publication_layout','load_sample_or_geojson','undo_redo'].includes(name)){
      hadMutation=true;
      const target=typeof args.layer==='string'?args.layer:'*';
      if(name==='highlight_features'&&args.color!==undefined&&commands.includes('layer.classStyle')){
        this.colorWrites.add(target);
      }else if(name==='edit_layer_style'&&args.color!==undefined&&commands.includes('layer.color')){
        this.colorWrites.add(target);
      }else if(name==='apply_thematic_map'&&commands.includes('layer.symbology')){
        this.colorWrites.add(target);
      }else if(name==='style_dem_relief'){
        this.colorWrites.add(target);
      }
    }

    for(const step of stepList){
      const cmd=step?.command;
      if(!cmd||!commands.includes(cmd))continue;
      const params=step.params??{};
      if(exportsMap.has(cmd)){
        const fmt=inferExportFormat(params.path);
        this.exportedFormats.set(fmt,this.mutationSeq);
        this.facts.add('导出命令已确认('+fmt+')');
      }else if(!nativeReadCommands.has(cmd)){
        hadMutation=true;
        const target=typeof params.layer==='string'?params.layer:'*';
        if(cmd==='layer.color'||cmd==='layer.symbology'||cmd==='layer.ramp'||cmd==='layer.invertRamp'||cmd==='raster.symbology'||cmd==='raster.reliefPreset'){
          this.colorWrites.add(target);
        }else if(cmd==='layer.classStyle'&&!params.other&&params.color!==undefined){
          this.colorWrites.add(target);
        }
      }
    }

    if(hadMutation)this.mutationSeq++;
  }

  finishStep(){
    this.stagnant=this.readsOnly&&!this.gained?this.stagnant+1:0;
    this.inspected=this.readsOnly?this.inspected+1:0;
    this.readsOnly=true;
    this.gained=false;
  }

  private targetColorChanged(ctx:HostContext){
    if(!this.colorWrites.size||!this.initialFills)return false;
    const current=layerFills(ctx);
    if(!current)return false;
    const names=this.targetLayerHint?[this.targetLayerHint]:[...current.keys()];
    return names.some(name=>{
      if(this.targetLayerHint&&!this.colorWrites.has(name)&&!this.colorWrites.has('*'))return false;
      if(!this.targetLayerHint&&!this.colorWrites.has(name)&&!this.colorWrites.has('*'))return false;
      const before=this.initialFills!.get(name);
      const after=current.get(name);
      if(!before||!after)return false;
      return before.single!==after.single||before.classes!==after.classes||before.rendererMeta!==after.rendererMeta||before.rasterStyle!==after.rasterStyle;
    });
  }

  missing(ctx:HostContext){
    const gaps=[];
    if(this.goals.color&&!this.targetColorChanged(ctx))gaps.push('填充颜色变化');
    if(this.goals.file&&!this.hasFreshExport)gaps.push('文件导出回执');
    return gaps;
  }

  // A correction is a single extra decision within the original request budget.
  // Never replay writes, retry a failed export or override a genuine blocker.
  correct(ctx:HostContext,reply:string,canRetry:boolean){
    const missing=this.missing(ctx);
    if(!missing.length)return;
    const claimsSuccess=/已(?:经)?(?:完成|成功|修改|更换|改为|导出|保存)|已将|已把|exported|changed/i.test(reply);
    const dataBlocker=/缺少|不含|没有.{0,12}(?:字段|图层|数据)|未提供.{0,8}(?:字段|图层|数据)|找不到.{0,8}(?:字段|图层|数据)|请.{0,8}(?:上传|补充|指定图层)|权限|missing|not found/i.test(reply);
    const asksColorChoice=missing.includes('填充颜色变化')&&/颜色|色值|配色|色系|哪种色|什么色|colou?r/i.test(reply)&&!dataBlocker;
    const blocker=!asksColorChoice&&(/缺少|不含|没有.{0,12}(?:字段|图层|数据)|未提供|多个|不确定|找不到|请.{0,8}(?:上传|补充|确认|指定图层)|无法|失败|权限|未能|missing|unable|not found/i.test(reply));
    if(blocker&&!claimsSuccess)return;
    if(!asksColorChoice&&/(?:哪一|哪个|哪张|哪层|哪种要素|含义|歧义|未找到|需授权|请先选择|ambiguous|which layer)/i.test(reply)&&!claimsSuccess)return;
    const hadColorWrite=this.colorWrites.size>0;
    if(canRetry&&!this.retried&&!(this.goals.color&&hadColorWrite&&missing.includes('填充颜色变化'))){
      this.retried=true;
      this.feedback='尚缺'+missing.join('、')+'。只完成缺项，不重复已确认操作。配色未指定时自主决定。遇到数据缺口或歧义请具体说明。';
      return 'retry';
    }
    return '本轮未确认'+missing.join('、')+'。请核对当前工程和下载记录。';
  }

  guide(remaining:number){
    const hints=[];
    if(this.feedback){hints.push(this.feedback);this.feedback=''}
    if(this.stagnant||this.inspected>=2)hints.push('已连续读取，复用现有证据。仅查缺项，不重复试探。信息不足时说明具体缺口。');
    if(this.focused&&this.inspected)hints.push('已有精确命中，可直接复用该条件执行目标操作。');
    if(this.goals.file&&this.published&&!this.hasFreshExport)hints.push('已有版面，按现有检查结果完成导出。');
    if(this.goals.file&&this.hasFreshExport)hints.push('导出命令已确认，无剩余要求就收尾，不重复导出。');
    if(remaining<=4 && remaining>1){
      if(this.goals.file && !this.published){
        hints.push('剩余决策次数 '+remaining+'，请立即停止细节微调，先调用 publish_map 生成版面，再完成导出。');
      } else if(this.goals.file && !this.hasFreshExport){
        hints.push('剩余决策次数 '+remaining+'，版面已就绪，请立即调用 layout.export 导出 PNG。');
      } else {
        hints.push('剩余决策次数 '+remaining+'，优先完成核心交付并收尾。');
      }
    } else if(remaining<=1){
      hints.push('剩余决策次数 '+remaining+'，最后一次仅汇报已确认与未完成项。');
    }
    return hints.join('');
  }
}

// Rebuild only the model view. Keep recent turns append-only for KV prefix cache
// stability; only archive oldest completed turns once total bytes exceed threshold.
export function modelHistory(
  messages:AgentMessage[],
  summaries:Map<string,AgentMessage[]>,
  archived:Set<string>=new Set(),
){
  const view:AgentMessage[]=[];
  let skipping=false;
  for(const m of messages){
    if(m.role==='user'){
      const pair=archived.has(m.id)?summaries.get(m.id):undefined;
      skipping=!!pair;
      if(pair)view.push(...pair);
    }
    if(!skipping)view.push(m);
  }
  return view;
}

export type SpatialStepKind = 'data' | 'filter' | 'symbology' | 'process' | 'view' | 'layout' | 'inspect';

export interface SpatialStepCommand {
  command: string;
  paramsSummary: string;
}

export interface SpatialStepRecord {
  id: string;
  index: number;
  kind: SpatialStepKind;
  title: string;
  summary?: string;
  status: 'running' | 'ok' | 'error' | 'waiting';
  durationMs?: number;
  sqlWhere?: string;
  commands: SpatialStepCommand[];
  teachingNote?: string;
  toolName: string;
  rawArgs: Record<string, unknown>;
  resultText?: string;
  finishedAt?: number;
}

interface TraceLike {
  callId: string;
  name: string;
  args: Record<string, unknown>;
  status: 'running' | 'ok' | 'error';
  waiting?: boolean;
  commands?: string[];
  resultText?: string;
  startedAt: number;
  finishedAt?: number;
}

interface TraceCarrier {
  id: string;
  toolTrace?: TraceLike;
}

const CLASSIFICATION_METHOD_LABELS: Record<string, string> = {
  naturalBreaks: '自然断点法（Jenks）',
  quantile: '分位数法',
  equalInterval: '等间隔法',
};

function compactParamSummary(params: Record<string, unknown>): string {
  const keys = Object.keys(params).filter((k) => params[k] !== undefined && params[k] !== '');
  if (!keys.length) return '';
  return keys
    .slice(0, 4)
    .map((k) => {
      const v = params[k];
      const s = typeof v === 'string' ? v : JSON.stringify(v) ?? '';
      return `${k}=${s.length > 28 ? `${s.slice(0, 28)}…` : s}`;
    })
    .join(' · ');
}

function extractSqlFromTrace(name: string, args: Record<string, unknown>): string | undefined {
  if (name === 'run_rustgis_command') {
    const p = (args.params ?? {}) as Record<string, unknown>;
    const w = p.where ?? p.filter ?? p.sql;
    if (typeof w === 'string' && w.trim()) return w.trim();
  }
  if (name === 'run_rustgis_batch' && Array.isArray(args.steps)) {
    const clauses: string[] = [];
    for (const step of args.steps as Array<{ command?: string; params?: Record<string, unknown> }>) {
      const w = step?.params?.where ?? step?.params?.filter ?? step?.params?.sql;
      if (typeof w === 'string' && w.trim()) clauses.push(w.trim());
    }
    if (clauses.length) return clauses.join(' AND ');
  }
  if (name === 'highlight_features' && typeof args.field === 'string' && (typeof args.value === 'string' || typeof args.value === 'number')) {
    return sqlWhereEquals(args.field, args.value);
  }
  return undefined;
}

function describeSpatialStep(trace: TraceLike): Omit<SpatialStepRecord, 'id' | 'index' | 'status' | 'durationMs' | 'toolName' | 'rawArgs' | 'resultText' | 'finishedAt'> {
  const { name, args } = trace;
  const sqlWhere = extractSqlFromTrace(name, args);
  const commands: SpatialStepCommand[] = [];

  if (name === 'run_rustgis_batch' && Array.isArray(args.steps)) {
    for (const s of args.steps as Array<{ command?: string; params?: Record<string, unknown> }>) {
      if (typeof s?.command === 'string') {
        commands.push({ command: s.command, paramsSummary: compactParamSummary(s.params ?? {}) });
      }
    }
  } else if (name === 'run_rustgis_command' && typeof args.command === 'string') {
    commands.push({
      command: args.command,
      paramsSummary: compactParamSummary((args.params as Record<string, unknown>) ?? {}),
    });
  } else if (Array.isArray(trace.commands) && trace.commands.length > 0) {
    for (const cmd of trace.commands) {
      commands.push({ command: cmd, paramsSummary: compactParamSummary(args) });
    }
  } else {
    commands.push({ command: name, paramsSummary: compactParamSummary(args) });
  }

  if (name === 'open_workspace_panel') {
    return {
      kind: 'view',
      title: '打开 RustGIS 制图画布',
      summary: '挂载同源本地引擎，准备空间操作',
      commands,
    };
  }
  if (name === 'load_sample_or_geojson') {
    const target = typeof args.name === 'string' && args.name
      ? args.name
      : typeof args.fileName === 'string' && args.fileName
        ? args.fileName
        : '空间数据';
    return {
      kind: 'data',
      title: `加载图层「${target}」`,
      summary: args.kind === 'geojson' ? '导入本地 GeoJSON 矢量数据' : '载入内置标准地理示例数据集',
      commands,
    };
  }
  if (name === 'apply_thematic_map') {
    const layer = typeof args.layer === 'string' ? args.layer : '当前图层';
    const field = typeof args.field === 'string' ? args.field : '统计字段';
    const classes = typeof args.classes === 'number' ? args.classes : 5;
    const methodKey = typeof args.method === 'string' ? args.method : 'naturalBreaks';
    const methodLabel = CLASSIFICATION_METHOD_LABELS[methodKey] ?? methodKey;
    const ramp = typeof args.ramp === 'string' ? args.ramp : 'YlGnBu';
    return {
      kind: 'symbology',
      title: `按 ${field} 分 ${classes} 级设色`,
      summary: `图层 ${layer} · ${methodLabel} · 色带 ${ramp}`,
      commands,
      teachingNote: methodKey === 'naturalBreaks'
        ? '自然断点法（Jenks）寻找数值分布的自然聚簇边界，使类内差异最小、类间差异最大。'
        : methodKey === 'quantile'
          ? '分位数法让每个分级包含相近数量的要素，适合对比相对位次，但可能拉大跨度。'
          : '等间隔法按固定数值步长划分，直观反映绝对数量梯度，适合均匀分布指标。',
    };
  }
  if (name === 'highlight_features') {
    const value = args.value !== undefined ? String(args.value) : '目标要素';
    const layer = typeof args.layer === 'string' ? args.layer : '图层';
    return {
      kind: 'symbology',
      title: `突出目标区域「${value}」`,
      summary: `在 ${layer} 中单类高亮并弱化背景要素`,
      sqlWhere,
      commands,
      teachingNote: '制图中的视觉层级（Figure–Ground）通过高饱和目标色 + 低对比背景色建立空间焦点。',
    };
  }
  if (name === 'edit_layer_style') {
    const layer = typeof args.layer === 'string' ? args.layer : '图层';
    const parts = [
      typeof args.color === 'string' ? `填充 ${args.color}` : '',
      typeof args.outline === 'string' ? `轮廓 ${args.outline}` : '',
      typeof args.width === 'number' ? `线宽 ${args.width}` : '',
    ].filter(Boolean);
    return {
      kind: 'symbology',
      title: `调整「${layer}」图层样式`,
      summary: parts.join(' · ') || '更新图层配色与线宽',
      commands,
    };
  }
  if (name === 'publish_map' || name === 'apply_publication_layout') {
    const title = typeof args.title === 'string' && args.title ? args.title : '出版专题图';
    const style = typeof args.style === 'string' ? args.style : 'aligned';
    return {
      kind: 'layout',
      title: `编排出版版面「${title}」`,
      summary: `A4 横版 · ${style === 'minimal' ? '极简悬浮图例' : '右栏规范整饰'}`,
      commands,
      teachingNote: '完整出版地图需协调主图、图例、比例尺与指北针的纸面留白，避免要素互遮。',
    };
  }
  if (name === 'discover_gp_tools') {
    const q = typeof args.toolId === 'string' ? args.toolId : typeof args.query === 'string' ? args.query : '全部工具';
    return {
      kind: 'inspect',
      title: `查询空间处理工具（${q}）`,
      summary: '自省 RustGIS 原生 GP 参数定义与可匹配图层',
      commands,
    };
  }
  if (name === 'run_geoprocessing') {
    const tool = typeof args.tool === 'string' ? args.tool : '空间处理';
    return {
      kind: 'process',
      title: `执行空间处理「${tool}」`,
      summary: compactParamSummary((args.params as Record<string, unknown>) ?? {}) || '运行本地 WASM 地理处理算法',
      commands,
      teachingNote:
        tool === 'contour'
          ? '等高线通过 Marching Squares 从栅格高程像元中心提取等值线或分层高程带，等高距决定地形表达精细度。'
          : tool === 'textureShading'
            ? '纹理晕渲（Leland Brown 分数阶拉普拉斯）不依赖单一光源方向，可同步突出各尺度山脊与山谷纹理。'
            : tool === 'zonalStats'
              ? '分区统计汇总每个面状要素覆盖的栅格像元统计量，需核查像元数是否充足（避免小区域代表性失真）。'
              : undefined,
    };
  }
  if (name === 'style_dem_relief') {
    const layer = typeof args.layer === 'string' ? args.layer : 'DEM';
    const ramp = typeof args.ramp === 'string' ? args.ramp : 'Terrain';
    const shadingText =
      args.shading === 'none'
        ? ''
        : args.shading === 'native'
          ? ` · 原生晕渲预设(${typeof args.reliefPreset === 'string' ? args.reliefPreset : 'classic'})`
          : ' · 纹理晕渲正片叠底';
    return {
      kind: 'symbology',
      title: `配置「${layer}」地形晕渲与色带`,
      summary: `色带 ${ramp}${shadingText}${args.contours ? ' · 叠加等高线' : ''}`,
      commands,
      teachingNote: '地形晕渲图将高程分层色带与正片叠底（Multiply）阴影叠加，兼顾绝对高程读数与三维地貌立体感。',
    };
  }
  if (name === 'inspect_layer_data') {
    const layer = typeof args.layer === 'string' ? args.layer : '图层';
    const field = typeof args.field === 'string' && args.field ? args.field : '';
    if (!field) {
      return {
        kind: 'inspect',
        title: `核查栅格图层「${layer}」`,
        summary: '读取栅格元数据、空间参考与逐波段统计',
        commands,
      };
    }
    const search = typeof args.search === 'string' && args.search ? ` · 检索「${args.search}」` : '';
    return {
      kind: 'inspect',
      title: `核对 ${layer}.${field} 字段值`,
      summary: `本地脱敏探查字段统计与样本${search}`,
      commands,
    };
  }
  if (name === 'inspect_project') {
    return {
      kind: 'inspect',
      title: '读取工程与图层摘要',
      summary: '核对投影、可见图层、字段结构与视野状态',
      commands,
    };
  }
  if (name === 'inspect_layout') {
    const layout = typeof args.layout === 'string' ? args.layout : '当前版面';
    return {
      kind: 'layout',
      title: `检查版面「${layout}」排版`,
      summary: '校验元素越界、重叠与视觉审校建议',
      commands,
    };
  }
  if (name === 'undo_redo') {
    return {
      kind: 'view',
      title: args.action === 'redo' ? '重做工程编辑' : '撤销上一步编辑',
      commands,
    };
  }
  if (name === 'run_rustgis_command' && typeof args.command === 'string') {
    const cmd = args.command;
    const params = (args.params as Record<string, unknown>) ?? {};
    if (cmd === 'layer.definitionQuery') {
      return {
        kind: 'filter',
        title: sqlWhere ? '按属性条件过滤图层' : '清除图层过滤条件',
        summary: typeof params.layer === 'string' ? `图层 ${params.layer}` : undefined,
        sqlWhere,
        commands,
        teachingNote: '定义查询（Definition Query）在不改动原始数据的前提下，仅渲染满足 SQL 条件的要素。',
      };
    }
    if (cmd === 'select.byAttributes') {
      return {
        kind: 'filter',
        title: '按属性表达式选择要素',
        summary: typeof params.layer === 'string' ? `图层 ${params.layer}` : undefined,
        sqlWhere,
        commands,
      };
    }
    if (cmd === 'map.projection') {
      const proj = String(params.type ?? '新投影');
      return {
        kind: 'view',
        title: `切换地图投影为 ${proj}`,
        summary: '重投影画布坐标系并同步视图范围',
        commands,
        teachingNote: '专题分布图优先选择等积投影（如 Equal Earth），避免高纬度面积夸大误导读图。',
      };
    }
    if (cmd === 'map.zoomFull' || cmd === 'map.zoomToExtent') {
      return {
        kind: 'view',
        title: cmd === 'map.zoomFull' ? '缩放到全图范围' : '定位到目标空间范围',
        commands,
      };
    }
    if (cmd === 'layer.diagram') {
      return {
        kind: 'symbology',
        title: params.kind === 'pie' ? '叠加要素饼图专题' : '叠加要素柱状图专题',
        summary: typeof params.layer === 'string' ? `图层 ${params.layer}` : undefined,
        commands,
      };
    }
    if (cmd === 'layout.export' || cmd === 'share.exportMap') {
      return {
        kind: 'layout',
        title: `导出地图成图（${String(params.path ?? 'PNG')}）`,
        commands,
      };
    }
    return {
      kind: cmd.startsWith('layout.') ? 'layout' : cmd.startsWith('map.') ? 'view' : 'symbology',
      title: `执行引擎指令 ${cmd}`,
      summary: compactParamSummary(params) || undefined,
      sqlWhere,
      commands,
    };
  }
  if (name === 'run_rustgis_batch') {
    const count = commands.length;
    const hasFilter = commands.some(c => c.command === 'layer.definitionQuery' || c.command === 'select.byAttributes');
    const hasLayout = commands.some(c => c.command.startsWith('layout.'));
    const head = commands.slice(0, 4).map(c => c.command).join(' → ');
    return {
      kind: hasFilter ? 'filter' : hasLayout ? 'layout' : 'symbology',
      title: `批量执行 ${count} 步空间操作`,
      summary: count > 4 ? `${head} 等 ${count} 步` : head,
      sqlWhere,
      commands,
    };
  }
  return {
    kind: 'inspect',
    title: `执行 ${name}`,
    summary: compactParamSummary(args) || undefined,
    sqlWhere,
    commands,
  };
}

/**
 * Convert raw tool traces in a turn into Felt-style transparent spatial steps
 * (human-readable title + summary + collapsible exact commands / SQL WHERE / teaching note).
 */
export function buildSpatialSteps(items: TraceCarrier[]): SpatialStepRecord[] {
  const steps: SpatialStepRecord[] = [];
  for (const item of items) {
    const trace = item.toolTrace;
    if (!trace) continue;
    const desc = describeSpatialStep(trace);
    const status: SpatialStepRecord['status'] = trace.waiting
      ? 'waiting'
      : trace.status === 'running'
        ? 'running'
        : trace.status === 'error'
          ? 'error'
          : 'ok';
    const durationMs = trace.finishedAt && trace.startedAt
      ? Math.max(1, trace.finishedAt - trace.startedAt)
      : undefined;
    steps.push({
      id: item.id,
      index: steps.length + 1,
      ...desc,
      status,
      durationMs,
      toolName: trace.name,
      rawArgs: trace.args,
      resultText: trace.resultText,
      finishedAt: trace.finishedAt,
    });
  }
  return steps;
}

export function summarizeSpatialChain(steps: SpatialStepRecord[]): string {
  if (!steps.length) return '';
  const visible = steps.filter(s => s.kind !== 'inspect' || steps.length <= 2);
  const picked = (visible.length ? visible : steps).slice(0, 3);
  const chain = picked.map(s => s.title).join(' → ');
  return picked.length < steps.length ? `${chain} 等 ${steps.length} 步` : chain;
}
