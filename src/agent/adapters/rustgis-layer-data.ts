import {bounds} from './rustgis-viewport.ts';
import type {RawProjectSnapshot} from './rustgis-bridge';
import type {CommandBudget} from './command-budget';

type Layer = NonNullable<NonNullable<RawProjectSnapshot['maps']>[number]['layers']>[number];
type Args = Record<string, unknown>;
type SymbolStyle = {fill?: number[]};
type Unique = {class_labels?:Record<string,string>;other_label?:string;field:string; classes:[string,SymbolStyle][]; other?:SymbolStyle};
type GraduatedClass = {label?:string;min?:number;max?:number;style?:SymbolStyle} | [unknown, SymbolStyle];
type Graduated = {field?:string;classes?:GraduatedClass[]|number;ramp?:string;breaks?:number[];colors?:unknown[]};
type Proportional = {field?:string;style?:SymbolStyle;base_style?:SymbolStyle};
type Renderer = {Single?:SymbolStyle; Unique?:Unique; Graduated?:Graduated; Proportional?:Proportional};
type Labels = {enabled?:boolean; where?:string; field?:string; classes?:unknown[]};

export function rendererSummary(layer:Layer) {
  const renderer = layer.renderer as Renderer | undefined;
  const unique = renderer?.Unique;
  const graduated = renderer?.Graduated;
  const proportional = renderer?.Proportional;
  const uniqueClasses = Array.isArray(unique?.classes) ? unique.classes : undefined;
  const gradClasses = Array.isArray(graduated?.classes) ? graduated.classes : undefined;
  const gradBreaks = Array.isArray(graduated?.breaks) ? graduated.breaks : undefined;
  const colors = uniqueClasses
    ? uniqueClasses.slice(0, 8).map(([,style]) => style?.fill)
    : gradClasses
      ? gradClasses.slice(0, 8).map(c => Array.isArray(c) ? c[1]?.fill : c?.style?.fill)
      : Array.isArray(graduated?.colors)
        ? graduated.colors.slice(0, 8)
        : proportional
          ? [proportional.style?.fill ?? proportional.base_style?.fill].filter((f): f is number[] => Array.isArray(f))
          : undefined;
  const classCount = uniqueClasses?.length
    ?? gradClasses?.length
    ?? (typeof graduated?.classes === 'number' ? graduated.classes : gradBreaks?.length);
  return {
    type: Object.keys(renderer ?? {})[0],
    field: unique?.field ?? graduated?.field ?? proportional?.field,
    classCount,
    ...(graduated?.ramp ? {ramp: graduated.ramp} : {}),
    // Do not forward arbitrary class names from imported datasets.
    colors: colors?.length ? colors : undefined,
    other: unique?.other?.fill,
  };
}

function attribute(feature:unknown, index:number) {
  const v = (feature as {attrs?:Args[]})?.attrs?.[index];
  if (!v || typeof v !== 'object') return null;
  const value = v.Text ?? v.Int ?? v.Float;
  return typeof value === 'string' || typeof value === 'number' ? value : null;
}

function column(layer:Layer, field:unknown) {
  const fields = layer.dataset?.fields ?? [];
  const index = fields.findIndex(f => f.name === field);
  if (typeof field !== 'string' || index < 0 || fields.filter(f=>f.name===field).length !== 1)
    throw Error('请指定唯一的已有字段');
  return {index, type:fields[index].ty};
}

/** Keep raw geometry and computed coordinates inside the local bridge. */
export function focusExtent(layer:Layer, target:Args) {
  if(layer.visible===false || (layer.transparency??0)>=100 || (layer as {definition_query?:string}).definition_query)
    throw Error('定位图层已隐藏或有过滤条件，请先核对可见范围');
  const {index,type}=column(layer,target.field);
  const value=target.value;
  if(!(typeof value==='string' && value.trim()) && !(typeof value==='number' && Number.isFinite(value)))
    throw Error('请提供有效定位值');
  const key=type==='Text'?String(value):value;
  const matched=layer.dataset?.features?.filter(f=>attribute(f,index)===key)??[];
  if(!matched.length) throw Error('定位值未匹配，请用 inspect_layer_data 核对');
  const box=bounds(matched);
  if(!box) throw Error('目标范围无法可靠计算，请提供明确 extent');
  const {left,right,bottom,top}=box;
  const x=(left+right)/2, y=(bottom+top)/2;
  // Local ground distances. The native layout fits this window to the projected frame.
  const cos=Math.cos(y*Math.PI/180);
  const width=(right-left)*cos,height=top-bottom;
  const span=Math.max(width,height);
  if(!span) throw Error('单点目标缺少比例信息，请提供明确 extent');
  // Keep every island in the union. Reduce padding for narrow corridors;
  // a distant outlier must never be silently dropped to enlarge the core.
  const aspect=Math.min(width,height)/span;
  const halfY=span*(1.1+0.5*Math.min(1,aspect*2)),halfX=halfY*1.25/cos;
  if(Math.abs(x)+halfX>180 || Math.abs(y)+halfY>85 || halfX>90)
    throw Error('目标靠近日期线、极区或范围过大，请指定 extent');
  return [x-halfX,y-halfY,x+halfX,y+halfY];
}

const SENSITIVE_FIELD = /(?:email|phone|mobile|tel|ssn|passport|id_?card|password|secret|token|address|home|street|owner|person|customer|client|patient|salary|income|account|card|private|center|coord|geom|wkt|lat|lon|globalid)/i;
const NUMERIC_TYPE = /(int|float|double|number|numeric|real|long|decimal|^[ifu]\d+)/i;

export function inspectLayer(layer:Layer, args:Args) {
  const {field, search = '', limit = 10} = args;
  const {index, type} = column(layer, field);
  if (typeof search !== 'string' || search.length > 64 || !Number.isInteger(limit) || Number(limit)<1 || Number(limit)>10)
    throw Error('搜索词最多 64 字，样本数为 1–10');
  const features = layer.dataset?.features ?? [];
  const counts = new Map<string|number,number>();
  const distinct = new Set<string|number>();
  let missing = 0, matched = 0, exactMatches = 0, truncated = false;
  let min = Infinity, max = -Infinity, numericCount = 0;
  const fieldName = String(field);
  const sensitive = SENSITIVE_FIELD.test(fieldName);
  const isNumeric = NUMERIC_TYPE.test(String(type));
  // Allow bounded safe sampling on any non-sensitive field; numeric fields also return aggregate stats.
  const publicField = !sensitive;
  for (const feature of features) {
    const v = attribute(feature,index);
    if (v == null) {missing++; continue;}
    distinct.add(v);
    if (isNumeric && typeof v === 'number' && Number.isFinite(v)) {
      if (v < min) min = v;
      if (v > max) max = v;
      numericCount++;
    }
    const str = String(v);
    if (!str.includes(search)) continue;
    matched++;
    if(search && str===search)exactMatches++;
    if (!publicField || /@|\d{11,}/.test(str) || !/^[\p{L}\p{N} ·.,'()\/&-]{1,40}$/u.test(str)) continue;
    if (!counts.has(v) && counts.size >= Number(limit)) {truncated=true;continue;}
    counts.set(v,(counts.get(v)??0)+1);
  }
  const stats = !sensitive && isNumeric && numericCount > 0 ? { min, max, distinctCount: distinct.size } : undefined;
  return {field,type,total:features.length,matched,missing,truncated,
    ...(stats?{stats}:{}),
    ...(search?{exactMatches}:{}),
    ...(!publicField&&!stats?{samplePolicy:'样本受保护。matched 为包含匹配，exactMatches 为精确匹配。只用已知全称搜索，精确命中后直接使用该值，不要重复枚举或绕过保护。'}:{}),
    samples:[...counts].map(([value,count])=>({value,count}))};
}

function rgba(color:unknown, transparency:unknown, previous?:number[]) {
  const hex = typeof color === 'string' ? color : color === undefined && previous
    ? '#'+previous.slice(0,3).map(n=>n.toString(16).padStart(2,'0')).join('') : '';
  if (!/^#[a-f\d]{6}$/i.test(hex)) throw Error('需要 #RRGGBB 颜色');
  if (transparency !== undefined && (typeof transparency !== 'number' || !Number.isFinite(transparency) || transparency<0 || transparency>100))
    throw Error('透明度应为 0–100');
  const alpha = transparency === undefined ? previous?.[3] ?? 255 : Math.round(255*(100-Number(transparency))/100);
  return hex + alpha.toString(16).padStart(2,'0');
}

export async function highlight(layer:Layer, args:Args, budget:CommandBudget) {
  const {field,value,color,otherColor,otherTransparency,labelField} = args;
  const {index,type} = column(layer,field);
  if (typeof field !== 'string' || !/^[\p{L}_][\p{L}\p{N}_ .-]{0,63}$/u.test(field) ||
      !(typeof value==='string' || typeof value==='number') || !String(value).trim() || String(value).length>80)
    throw Error('请指定有效的字段和属性值');
  const key = type==='Text' ? String(value) : value;
  const count = layer.dataset?.features?.filter(f=>attribute(f,index)===key).length;
  if (!count) throw Error('没有精确匹配，请用 inspect_layer_data 核对类型和值');
  if ((layer as {definition_query?:string}).definition_query) throw Error('图层已有定义查询，请先核对过滤范围');
  const renderer = layer.renderer as Renderer;
  const unique = renderer?.Unique;
  if (!renderer?.Single && (!unique || unique.field!==field || unique.classes.length!==1 || unique.classes[0][0]!==String(key)))
    throw Error('已有其他专题分类，不能直接覆盖');
  if (!unique && (color===undefined || otherColor===undefined)) throw Error('首次突出需同时指定 color 和 otherColor');
  const commands: [string,Args][] = [];
  const focus = color!==undefined ? rgba(color,undefined,unique?.classes[0][1].fill) : undefined;
  const other = otherColor!==undefined || otherTransparency!==undefined ? rgba(otherColor,otherTransparency,unique?.other?.fill) : undefined;
  const equals = (hex:string|undefined,fill?:number[])=>!hex || hex.toLowerCase()==='#'+fill?.map(n=>n.toString(16).padStart(2,'0')).join('');
  const {label,otherLabel}=args;
  for (const text of [label,otherLabel]) {
    if (text!==undefined && (typeof text!=='string'|| !text.trim() || text.length>80)) throw Error('图例文字应为 1–80 字');
  }
  if ((label && label!==(unique?.class_labels?.[String(key)]??String(key))) || (focus && !equals(focus,unique?.classes[0][1].fill))) commands.push(['layer.classStyle',{field,value:key,create:true,color:focus,label}]);
  if ((otherLabel && otherLabel!==unique?.other_label) || (other && !equals(other,unique?.other?.fill))) commands.push(['layer.classStyle',{other:true,color:other,label:otherLabel}]);
  const sqlField = /^[\p{L}_][\p{L}\p{N}_]*$/u.test(field) ? field : '"' + field.replaceAll('"', '""') + '"';
  const where = sqlField+' = '+(typeof key==='string' ? "'"+key.replaceAll("'","''")+"'" : String(key));
  if (labelField!==undefined) {
    column(layer,labelField);
    const labels = layer.labels as Labels;
    if (labels?.classes?.length || (labels?.where && labels.where!==where) || (labels?.enabled && labels.where!==where))
      throw Error('已有其他标注规则，请先确认');
    if (labels?.where!==where) commands.push(['labels.class.update',{where}]);
    if (labels?.field!==labelField) commands.push(['labels.field',{field:labelField}]);
    if (!labels?.enabled) commands.push(['labels.enable',{on:true}]);
  }
  if (!focus && !other && !label && !otherLabel && labelField===undefined) throw Error('未指定要调整的属性');
  budget.reserve(commands.length);
  for (const [command,params] of commands) await budget.runCommand(command,{layer:layer.name,...params});
  await budget.confirm(project=>{
    const current = project.maps?.[project.active_map??0]?.layers?.find(l=>l.id===layer.id && l.name===layer.name);
    const result = (current?.renderer as Renderer)?.Unique;
    const labels = current?.labels as Labels;
    return result?.field===field && result.classes.length===1 && result.classes[0][0]===String(key) &&
      (label===undefined || (result.class_labels?.[String(key)]??String(key))===label) &&
      (otherLabel===undefined || result.other_label===otherLabel) &&
      equals(focus,result.classes[0][1].fill) && equals(other,result.other?.fill) &&
      (labelField===undefined || (labels?.enabled===true && labels.field===labelField && labels.where===where));
  });
  return {matched:count,layer:layer.name,field,value:key,verified:true,unchanged:!commands.length};
}
