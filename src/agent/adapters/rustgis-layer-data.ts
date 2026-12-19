import type {RawProjectSnapshot} from './rustgis-bridge';
import type {CommandBudget} from './command-budget';

type Layer = NonNullable<NonNullable<RawProjectSnapshot['maps']>[number]['layers']>[number];
type Args = Record<string, unknown>;
type SymbolStyle = {fill?: number[]};
type Unique = {field:string; classes:[string,SymbolStyle][]; other?:SymbolStyle};
type Renderer = {Single?:SymbolStyle; Unique?:Unique; Graduated?:{field?:string;classes?:unknown[]}};
type Labels = {enabled?:boolean; where?:string; field?:string; classes?:unknown[]};

export function rendererSummary(layer:Layer) {
  const renderer = layer.renderer as Renderer | undefined;
  const unique = renderer?.Unique;
  const graduated = renderer?.Graduated;
  return {
    type: Object.keys(renderer ?? {})[0],
    field: unique?.field ?? graduated?.field,
    classCount: unique?.classes?.length ?? graduated?.classes?.length,
    // Do not forward arbitrary class names from imported datasets.
    colors: unique?.classes?.slice(0, 8).map(([,style]) => style.fill),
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

export function inspectLayer(layer:Layer, args:Args) {
  const {field, search = '', limit = 10} = args;
  const {index, type} = column(layer, field);
  if (typeof search !== 'string' || search.length > 64 || !Number.isInteger(limit) || Number(limit)<1 || Number(limit)>10)
    throw Error('搜索词最多 64 字，样本数为 1–10');
  const features = layer.dataset?.features ?? [];
  const counts = new Map<string|number,number>();
  let missing = 0, matched = 0, truncated = false;
  // Only release short administrative names and codes. Other fields stay local.
  const code = layer.dataset?.fields?.findIndex(x=>x.name==='adcode') ?? -1;
  const publicField = /^(name|adcode|省名|省份|行政区划代码|行政区名称)$/i.test(String(field))
    && features.some(f => {
      return code >= 0 && /^\d{6}$/.test(String(attribute(f,code)));
    });
  for (const feature of features) {
    const v = attribute(feature,index);
    if (v == null) {missing++; continue;}
    if (!String(v).includes(search)) continue;
    matched++;
    if (!publicField || !/^[\p{L}\p{N} ·-]{1,40}$/u.test(String(v))) continue;
    if (!counts.has(v) && counts.size >= Number(limit)) {truncated=true;continue;}
    counts.set(v,(counts.get(v)??0)+1);
  }
  return {field,type,total:features.length,matched,missing,truncated,samples:[...counts].map(([value,count])=>({value,count}))};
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
  if (typeof field !== 'string' || !/^[\p{L}_][\p{L}\p{N}_]*$/u.test(field) ||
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
  if (focus && !equals(focus,unique?.classes[0][1].fill)) commands.push(['layer.classStyle',{field,value:key,create:true,color:focus}]);
  if (other && !equals(other,unique?.other?.fill)) commands.push(['layer.classStyle',{other:true,color:other}]);
  const where = field+' = '+(typeof key==='string' ? "'"+key.replaceAll("'","''")+"'" : String(key));
  if (labelField!==undefined) {
    column(layer,labelField);
    const labels = layer.labels as Labels;
    if (labels?.classes?.length || (labels?.where && labels.where!==where) || (labels?.enabled && labels.where!==where))
      throw Error('已有其他标注规则，请先确认');
    if (labels?.where!==where) commands.push(['labels.class.update',{where}]);
    if (labels?.field!==labelField) commands.push(['labels.field',{field:labelField}]);
    if (!labels?.enabled) commands.push(['labels.enable',{on:true}]);
  }
  if (!focus && !other && labelField===undefined) throw Error('未指定要调整的属性');
  budget.reserve(commands.length);
  for (const [command,params] of commands) await budget.runCommand(command,{layer:layer.name,...params});
  await budget.confirm(project=>{
    const current = project.maps?.[project.active_map??0]?.layers?.find(l=>l.id===layer.id && l.name===layer.name);
    const result = (current?.renderer as Renderer)?.Unique;
    const labels = current?.labels as Labels;
    return result?.field===field && result.classes.length===1 && result.classes[0][0]===String(key) &&
      equals(focus,result.classes[0][1].fill) && equals(other,result.other?.fill) &&
      (labelField===undefined || (labels?.enabled===true && labels.field===labelField && labels.where===where));
  });
  return {matched:count,layer:layer.name,field,value:key,verified:true,unchanged:!commands.length};
}
