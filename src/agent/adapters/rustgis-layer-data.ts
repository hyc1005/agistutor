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
  if(layer.visible===false || (layer.transparency??0)>=100)
    throw Error('定位图层已隐藏，请先核对可见范围');
  const {index,type}=column(layer,target.field);
  const value=target.value;
  if(!(typeof value==='string' && value.trim()) && !(typeof value==='number' && Number.isFinite(value)))
    throw Error('请提供有效定位值');
  const visibleFeatures=filterFeatures(layer);
  const key=type==='Text'?String(value):value;
  const matched=visibleFeatures.filter(f=>attribute(f,index)===key);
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
const TEXT_TYPE = /(text|str|char|varchar)/i;

type SqlToken =
  | { kind: 'op'; value: string }
  | { kind: 'punct'; value: '(' | ')' | ',' }
  | { kind: 'string'; value: string }
  | { kind: 'number'; value: number }
  | { kind: 'ident'; value: string; quoted: boolean };

function tokenizeSql(sql: string): SqlToken[] {
  const tokens: SqlToken[] = [];
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '(' || ch === ')' || ch === ',') {
      tokens.push({ kind: 'punct', value: ch });
      i++;
      continue;
    }
    const two = sql.slice(i, i + 2);
    if (two === '!=' || two === '<>' || two === '<=' || two === '>=') {
      tokens.push({ kind: 'op', value: two });
      i += 2;
      continue;
    }
    if (ch === '=' || ch === '<' || ch === '>') {
      tokens.push({ kind: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === "'") {
      let s = '';
      i++;
      let closed = false;
      while (i < sql.length) {
        if (sql[i] === "'" && sql[i + 1] === "'") { s += "'"; i += 2; continue; }
        if (sql[i] === "'") { i++; closed = true; break; }
        s += sql[i++];
      }
      if (!closed) throw Error('定义查询引号未闭合，请核对过滤条件或指定 extent');
      tokens.push({ kind: 'string', value: s });
      continue;
    }
    if (ch === '"' || ch === '`') {
      const q = ch;
      let s = '';
      i++;
      let closed = false;
      while (i < sql.length) {
        if (sql[i] === q && sql[i + 1] === q) { s += q; i += 2; continue; }
        if (sql[i] === q) { i++; closed = true; break; }
        s += sql[i++];
      }
      if (!closed || !s) throw Error('定义查询字段标识符无效，请核对过滤条件或指定 extent');
      tokens.push({ kind: 'ident', value: s, quoted: true });
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === '-' && /[0-9]/.test(sql[i + 1] ?? ''))) {
      const match = sql.slice(i).match(/^-?\d+(?:\.\d+)?/);
      if (!match) throw Error('定义查询数值格式无效，请核对过滤条件或指定 extent');
      tokens.push({ kind: 'number', value: Number(match[0]) });
      i += match[0].length;
      continue;
    }
    const ident = sql.slice(i).match(/^[\p{L}_][\p{L}\p{N}_]*/u);
    if (ident) {
      tokens.push({ kind: 'ident', value: ident[0], quoted: false });
      i += ident[0].length;
      continue;
    }
    throw Error('定义查询包含不支持的符号，请核对过滤条件或指定 extent');
  }
  return tokens;
}

function compileWhere(layer: Layer, sql: string): (feature: unknown) => boolean {
  const tokens = tokenizeSql(sql);
  if (!tokens.length) return () => true;
  let pos = 0;
  const peek = () => tokens[pos];
  const take = () => tokens[pos++];
  const isKw = (t: SqlToken | undefined, kw: string) =>
    t?.kind === 'ident' && !t.quoted && t.value.toUpperCase() === kw;

  const parseLiteral = (): string | number | boolean | null => {
    const t = take();
    if (!t) throw Error('定义查询缺少字面量，请核对过滤条件或指定 extent');
    if (t.kind === 'string' || t.kind === 'number') return t.value;
    if (t.kind === 'ident' && !t.quoted) {
      const up = t.value.toUpperCase();
      if (up === 'NULL') return null;
      if (up === 'TRUE') return true;
      if (up === 'FALSE') return false;
    }
    throw Error('定义查询字面量无效，请核对过滤条件或指定 extent');
  };

  const parseOr = (): ((f: unknown) => boolean) => {
    let left = parseAnd();
    while (isKw(peek(), 'OR')) {
      take();
      const right = parseAnd();
      const prev = left;
      left = (f) => prev(f) || right(f);
    }
    return left;
  };

  const parseAnd = (): ((f: unknown) => boolean) => {
    let left = parseNot();
    while (isKw(peek(), 'AND')) {
      take();
      const right = parseNot();
      const prev = left;
      left = (f) => prev(f) && right(f);
    }
    return left;
  };

  const parseNot = (): ((f: unknown) => boolean) => {
    if (isKw(peek(), 'NOT')) {
      take();
      const inner = parseNot();
      return (f) => !inner(f);
    }
    return parsePrimary();
  };

  const parsePrimary = (): ((f: unknown) => boolean) => {
    const t = peek();
    if (t?.kind === 'punct' && t.value === '(') {
      take();
      const inner = parseOr();
      const close = take();
      if (!close || close.kind !== 'punct' || close.value !== ')') {
        throw Error('定义查询括号不匹配，请核对过滤条件或指定 extent');
      }
      return inner;
    }
    if (!t || t.kind !== 'ident') {
      throw Error('定义查询语法无效，请核对过滤条件或指定 extent');
    }
    take();
    let col: { index: number; type?: string };
    try {
      col = column(layer, t.value);
    } catch {
      throw Error('定义查询包含未知字段，请核对过滤条件或指定 extent');
    }
    const { index } = col;

    if (isKw(peek(), 'IS')) {
      take();
      const negated = isKw(peek(), 'NOT');
      if (negated) take();
      if (!isKw(take(), 'NULL')) throw Error('定义查询 IS 语法无效，请核对过滤条件或指定 extent');
      return (f) => negated ? attribute(f, index) !== null : attribute(f, index) === null;
    }

    let negated = false;
    if (isKw(peek(), 'NOT')) {
      negated = true;
      take();
    }

    if (isKw(peek(), 'IN')) {
      take();
      const open = take();
      if (!open || open.kind !== 'punct' || open.value !== '(') {
        throw Error('定义查询 IN 列表语法无效，请核对过滤条件或指定 extent');
      }
      const values: Array<string | number | boolean | null> = [];
      values.push(parseLiteral());
      while (peek()?.kind === 'punct' && (peek() as { value: string }).value === ',') {
        take();
        values.push(parseLiteral());
      }
      const close = take();
      if (!close || close.kind !== 'punct' || close.value !== ')') {
        throw Error('定义查询 IN 列表缺少右括号，请核对过滤条件或指定 extent');
      }
      return (f) => {
        const v = attribute(f, index);
        if (v === null) return false;
        const hit = values.some(item => item !== null && (item === v || String(item) === String(v)));
        return negated ? !hit : hit;
      };
    }

    if (isKw(peek(), 'LIKE') || isKw(peek(), 'ILIKE')) {
      const ci = isKw(take(), 'ILIKE');
      const patTok = take();
      if (!patTok || patTok.kind !== 'string') {
        throw Error('定义查询 LIKE 需要字符串模式，请核对过滤条件或指定 extent');
      }
      const escaped = patTok.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');
      const re = new RegExp('^' + escaped + '$', ci ? 'i' : '');
      return (f) => {
        const v = attribute(f, index);
        if (v === null) return false;
        const hit = re.test(String(v));
        return negated ? !hit : hit;
      };
    }

    if (negated) throw Error('定义查询 NOT 位置无效，请核对过滤条件或指定 extent');

    const opTok = take();
    if (!opTok || opTok.kind !== 'op') {
      throw Error('定义查询缺少比较运算符，请核对过滤条件或指定 extent');
    }
    const rhs = parseLiteral();
    if (rhs === null) return () => false;
    return (f) => {
      const lhs = attribute(f, index);
      if (lhs === null) return false;
      const bothNum = typeof lhs === 'number' && typeof rhs === 'number';
      const a = bothNum ? lhs : String(lhs);
      const b = bothNum ? rhs : String(rhs);
      switch (opTok.value) {
        case '=': return a === b;
        case '!=':
        case '<>': return a !== b;
        case '<': return a < b;
        case '<=': return a <= b;
        case '>': return a > b;
        case '>=': return a >= b;
        default: return false;
      }
    };
  };

  const pred = parseOr();
  if (pos !== tokens.length) {
    throw Error('定义查询存在多余内容，请核对过滤条件或指定 extent');
  }
  return pred;
}

/** Return features passing the layer's definition_query (if any). */
export function filterFeatures(layer: Layer): unknown[] {
  const features = layer.dataset?.features ?? [];
  const query = (layer as { definition_query?: unknown }).definition_query;
  if (typeof query !== 'string' || !query.trim()) return features;
  const pred = compileWhere(layer, query.trim());
  return features.filter(pred);
}

export interface RankingEntry {
  label: string;
  value: number;
  formatted: string;
}

export interface QuantitativeRanking {
  layer: string;
  metricField: string;
  labelField: string;
  total: number;
  top: RankingEntry[];
  bottom: RankingEntry[];
}

function diagramMetricField(layer: Layer): string | undefined {
  const raw = (layer as { diagram?: unknown }).diagram;
  if (!raw || typeof raw !== 'object') return undefined;
  const d = raw as Record<string, unknown>;
  const candidates = [
    d.categories,
    d.fields,
    d.series,
    (d.Bar as Record<string, unknown> | undefined)?.fields,
    (d.Pie as Record<string, unknown> | undefined)?.fields,
    (d.bar as Record<string, unknown> | undefined)?.fields,
    (d.pie as Record<string, unknown> | undefined)?.fields,
  ];
  for (const list of candidates) {
    if (!Array.isArray(list) || !list.length) continue;
    const first = list[0];
    if (typeof first === 'string' && first.trim()) return first.trim();
    if (first && typeof first === 'object' && typeof (first as { field?: unknown }).field === 'string') {
      return (first as { field: string }).field.trim();
    }
  }
  return undefined;
}

export function formatCompactNumber(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e9) return (value / 1e9).toFixed(abs >= 1e10 ? 1 : 2).replace(/\.?0+$/, '') + 'B';
  if (abs >= 1e6) return (value / 1e6).toFixed(abs >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M';
  if (abs >= 1e4) return (value / 1e3).toFixed(abs >= 1e5 ? 0 : 1).replace(/\.?0+$/, '') + 'K';
  if (Number.isInteger(value)) return value.toLocaleString('en-US');
  return Number(value.toPrecision(3)).toString();
}

function truncateLabel(label: string, maxLen = 14): string {
  const trimmed = label.trim();
  if (trimmed.length <= maxLen) return trimmed;
  return trimmed.slice(0, maxLen - 1).trimEnd() + '…';
}

function pickLabelField(layer: Layer, features: unknown[], metricField: string, language: 'zh' | 'en'): number {
  const fields = layer.dataset?.fields ?? [];
  const activeLabel = (layer.labels as Labels | undefined)?.field;
  const scored: Array<{ index: number; score: number }> = [];
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    const name = f.name ?? '';
    if (!name || name === metricField || SENSITIVE_FIELD.test(name)) continue;
    if (NUMERIC_TYPE.test(String(f.ty ?? '')) && !TEXT_TYPE.test(String(f.ty ?? ''))) continue;
    const distinct = new Set<string>();
    for (const feat of features) {
      const v = attribute(feat, i);
      if (typeof v !== 'string') continue;
      const s = v.trim();
      if (!s || /@|\d{11,}/.test(s) || !/^[\p{L}\p{N} ·.,'()\/&-]{1,40}$/u.test(s)) continue;
      distinct.add(s);
    }
    if (distinct.size < 3) continue;
    let score = distinct.size;
    if (activeLabel && name === activeLabel) score += 10000;
    if (language === 'zh' && /^(?:name_zh|name_cn|cname|中文名)$/i.test(name)) score += 5000;
    if (/^(?:name|name_en|admin|country|province|city|county|state|region|borough|parkname|signname|stop_name|title|label)$/i.test(name)) {
      score += 3000;
    } else if (/name|title|label/i.test(name)) {
      score += 1500;
    }
    scored.push({ index: i, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.index ?? -1;
}

/**
 * Compute real Top 5 / Bottom 5 ranking from the primary visible quantitative layer.
 * Respects definition_query and excludes sensitive fields; never fabricates values.
 */
export function quantitativeRanking(
  layers: Layer[],
  opts: { language?: 'zh' | 'en'; maxPerSide?: number } = {},
): QuantitativeRanking | null {
  const language = opts.language === 'en' ? 'en' : 'zh';
  const maxPerSide = Math.max(1, Math.min(5, opts.maxPerSide ?? 5));
  const visible = layers.filter(l => l.visible !== false && (l.transparency ?? 0) < 100);
  const candidates: Array<{ layer: Layer; metricField: string; priority: number }> = [];
  for (const layer of visible) {
    const diagField = diagramMetricField(layer);
    if (diagField) {
      candidates.push({ layer, metricField: diagField, priority: 3 });
      continue;
    }
    const r = layer.renderer as Renderer | undefined;
    if (r?.Graduated?.field) {
      candidates.push({ layer, metricField: r.Graduated.field, priority: 2 });
    } else if (r?.Proportional?.field) {
      candidates.push({ layer, metricField: r.Proportional.field, priority: 1 });
    }
  }
  candidates.sort((a, b) => b.priority - a.priority);

  for (const { layer, metricField } of candidates) {
    if (SENSITIVE_FIELD.test(metricField)) continue;
    const fields = layer.dataset?.fields ?? [];
    const metricIdx = fields.findIndex(f => f.name === metricField);
    if (metricIdx < 0 || !NUMERIC_TYPE.test(String(fields[metricIdx].ty ?? ''))) continue;

    let features: unknown[];
    try {
      features = filterFeatures(layer);
    } catch {
      continue;
    }
    if (features.length < 3) continue;

    const labelIdx = pickLabelField(layer, features, metricField, language);
    if (labelIdx < 0) continue;
    const labelField = fields[labelIdx].name ?? '';

    const byLabel = new Map<string, number>();
    for (const feat of features) {
      const rawLabel = attribute(feat, labelIdx);
      const rawVal = attribute(feat, metricIdx);
      if (typeof rawLabel !== 'string' || typeof rawVal !== 'number' || !Number.isFinite(rawVal)) continue;
      const label = rawLabel.trim();
      if (!label || /@|\d{11,}/.test(label) || !/^[\p{L}\p{N} ·.,'()\/&-]{1,40}$/u.test(label)) continue;
      const prev = byLabel.get(label);
      if (prev === undefined || rawVal > prev) byLabel.set(label, rawVal);
    }
    if (byLabel.size < 3) continue;

    const sorted = [...byLabel.entries()]
      .map(([label, value]) => ({ label, value, formatted: formatCompactNumber(value) }))
      .sort((a, b) => (b.value - a.value) || a.label.localeCompare(b.label));

    const top = sorted.slice(0, Math.min(maxPerSide, sorted.length));
    const bottomCount = sorted.length >= 6 ? Math.min(maxPerSide, sorted.length - top.length) : 0;
    const bottom = bottomCount > 0 ? sorted.slice(-bottomCount).reverse() : [];

    return {
      layer: layer.name ?? '',
      metricField,
      labelField,
      total: sorted.length,
      top,
      bottom,
    };
  }
  return null;
}

export function formatRankingText(
  ranking: QuantitativeRanking,
  opts: { language?: 'zh' | 'en'; includeBottom?: boolean } = {},
): string {
  const en = opts.language === 'en';
  const includeBottom = opts.includeBottom !== false && ranking.bottom.length > 0;
  const lines: string[] = [
    en ? `Ranking (${ranking.metricField})` : `数据排行（${ranking.metricField}）`,
    en ? `Top ${ranking.top.length} (Highest)` : `Top ${ranking.top.length}（最高）`,
    ...ranking.top.map((e, i) => `${i + 1}. ${truncateLabel(e.label)} · ${e.formatted}`),
  ];
  if (includeBottom) {
    lines.push(
      '',
      en ? `Bottom ${ranking.bottom.length} (Lowest)` : `Bottom ${ranking.bottom.length}（最低）`,
      ...ranking.bottom.map((e, i) => `${i + 1}. ${truncateLabel(e.label)} · ${e.formatted}`),
    );
  }
  return lines.join('\n');
}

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
  return {
    matched: count,
    layer: layer.name,
    field,
    value: key,
    verified: true,
    unchanged: !commands.length,
  };
}

const FRIENDLY_FIELD_MAP: Record<string, string> = {
  gdp_md: 'GDP（百万美元）',
  gdp_md_est: 'GDP 估计（百万美元）',
  gdp_year: 'GDP 年份',
  pop_est: '估算人口',
  pop_rank: '人口等级',
  pop_year: '人口年份',
  population: '人口',
  density: '密度',
  pop_density: '人口密度',
  area: '面积',
  area_km2: '面积（km²）',
  length: '长度',
  elevation: '高程',
  depth: '深度',
  score: '综合评分',
  continent: '所属大洲',
  subregion: '子区域',
  region_un: '联合国分区',
  income_grp: '收入分组',
  economy: '经济体类型',
  sovereignt: '主权归属',
  name: '名称',
  name_zh: '中文名',
  name_en: '英文名',
  admin: '行政区',
  province: '省份',
  city: '城市',
  county: '区县',
};

export function friendlyFieldLabel(field: string): string {
  const key = field.trim();
  const mapped = FRIENDLY_FIELD_MAP[key.toLowerCase()];
  if (mapped) return mapped;
  return key.replace(/[_-]+/g, ' ');
}

function sqlIdent(field: string): string {
  return /^[\p{L}_][\p{L}\p{N}_]*$/u.test(field) ? field : '"' + field.replaceAll('"', '""') + '"';
}

function sqlLiteral(value: string | number): string {
  return typeof value === 'string' ? `'${value.replaceAll("'", "''")}'` : String(value);
}

export function sqlWhereEquals(field: string, value: string | number): string {
  return `${sqlIdent(field)} = ${sqlLiteral(value)}`;
}

export function sqlWhereIn(field: string, values: Array<string | number>): string {
  const unique = Array.from(new Set(values));
  if (unique.length === 1) return sqlWhereEquals(field, unique[0]);
  return `${sqlIdent(field)} IN (${unique.map(sqlLiteral).join(', ')})`;
}

export interface FeatureMetricItem {
  field: string;
  label: string;
  value: number;
  formatted: string;
  min: number;
  max: number;
  ratio: number;
  rank: number;
  total: number;
}

export interface FeatureProfile {
  layerName: string;
  featureIndex: number;
  keyField: string;
  keyValue: string;
  subtitle?: string;
  primaryMetric?: FeatureMetricItem;
  metrics: FeatureMetricItem[];
  attributes: Array<{ field: string; label: string; value: string }>;
  extent?: [number, number, number, number];
}

export interface StudioRankingEntry extends RankingEntry {
  rank: number;
  ratio: number;
}

export interface StudioRankingModel extends QuantitativeRanking {
  metricLabel: string;
  minValue: number;
  maxValue: number;
  meanValue: number;
  entries: StudioRankingEntry[];
}

export interface FeatureCompareRow {
  field: string;
  label: string;
  leftValue: number;
  rightValue: number;
  leftFormatted: string;
  rightFormatted: string;
  diff: number;
  diffFormatted: string;
  diffPct: number | null;
  maxAbs: number;
}

export interface FeatureCompareModel {
  layerName: string;
  keyField: string;
  left: FeatureProfile;
  right: FeatureProfile;
  rows: FeatureCompareRow[];
}

function paddedFeatureExtent(feature: unknown): [number, number, number, number] | undefined {
  const box = bounds([feature]);
  if (!box) return undefined;
  const { left, right, bottom, top } = box;
  const cx = (left + right) / 2;
  const cy = (bottom + top) / 2;
  const spanX = Math.max(right - left, 0.25);
  const spanY = Math.max(top - bottom, 0.25);
  const padX = Math.min(20, spanX * 0.45);
  const padY = Math.min(15, spanY * 0.45);
  const minX = Math.max(-180, left - padX);
  const maxX = Math.min(180, right + padX);
  const minY = Math.max(-85, bottom - padY);
  const maxY = Math.min(85, top + padY);
  if (!(maxX > minX && maxY > minY) || !Number.isFinite(cx) || !Number.isFinite(cy)) return undefined;
  return [minX, minY, maxX, maxY];
}

export function computeUnionExtent(
  extents: Array<[number, number, number, number] | undefined>,
): [number, number, number, number] | undefined {
  const valid = extents.filter((e): e is [number, number, number, number] => Array.isArray(e) && e.length === 4);
  if (!valid.length) return undefined;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x0, y0, x1, y1] of valid) {
    if (x0 < minX) minX = x0;
    if (y0 < minY) minY = y0;
    if (x1 > maxX) maxX = x1;
    if (y1 > maxY) maxY = y1;
  }
  const spanX = Math.max(maxX - minX, 0.5);
  const spanY = Math.max(maxY - minY, 0.5);
  const padX = Math.min(18, spanX * 0.14);
  const padY = Math.min(14, spanY * 0.14);
  return [
    Math.max(-180, minX - padX),
    Math.max(-85, minY - padY),
    Math.min(180, maxX + padX),
    Math.min(85, maxY + padY),
  ];
}

function activeLayerMetricField(layer: Layer): string | undefined {
  const diag = diagramMetricField(layer);
  if (diag) return diag;
  const r = layer.renderer as Renderer | undefined;
  return r?.Graduated?.field ?? r?.Proportional?.field;
}

/**
 * Local full ranking model for Studio Ranking Widget.
 * Reuses active graduated/diagram/proportional metric, respects definition_query,
 * and computes normalized bar ratios without ever sending geometry to any LLM.
 */
export function buildStudioRanking(
  layers: Layer[],
  opts: { language?: 'zh' | 'en'; preferredLayer?: string } = {},
): StudioRankingModel | null {
  const language = opts.language === 'en' ? 'en' : 'zh';
  const visible = layers.filter(l => l.visible !== false && (l.transparency ?? 0) < 100);
  const ordered = opts.preferredLayer
    ? [
        ...visible.filter(l => l.name === opts.preferredLayer),
        ...visible.filter(l => l.name !== opts.preferredLayer),
      ]
    : visible;

  const base = quantitativeRanking(ordered, { language, maxPerSide: 5 });
  if (!base) return null;
  const layer = ordered.find(l => (l.name ?? '') === base.layer);
  if (!layer) return null;

  const fields = layer.dataset?.fields ?? [];
  const metricIdx = fields.findIndex(f => f.name === base.metricField);
  const labelIdx = fields.findIndex(f => f.name === base.labelField);
  if (metricIdx < 0 || labelIdx < 0) return null;

  let features: unknown[];
  try {
    features = filterFeatures(layer);
  } catch {
    return null;
  }

  const byLabel = new Map<string, number>();
  for (const feat of features) {
    const rawLabel = attribute(feat, labelIdx);
    const rawVal = attribute(feat, metricIdx);
    if (typeof rawLabel !== 'string' || typeof rawVal !== 'number' || !Number.isFinite(rawVal)) continue;
    const label = rawLabel.trim();
    if (!label || /@|\d{11,}/.test(label) || !/^[\p{L}\p{N} ·.,'()\/&-]{1,40}$/u.test(label)) continue;
    const prev = byLabel.get(label);
    if (prev === undefined || rawVal > prev) byLabel.set(label, rawVal);
  }
  if (byLabel.size < 3) return null;

  const sorted = [...byLabel.entries()]
    .map(([label, value]) => ({ label, value, formatted: formatCompactNumber(value) }))
    .sort((a, b) => (b.value - a.value) || a.label.localeCompare(b.label));

  const maxValue = sorted[0].value;
  const minValue = sorted[sorted.length - 1].value;
  const meanValue = sorted.reduce((acc, item) => acc + item.value, 0) / sorted.length;
  const denom = maxValue > 0 ? maxValue : Math.max(1e-9, Math.abs(maxValue - minValue));

  const entries: StudioRankingEntry[] = sorted.map((item, idx) => ({
    ...item,
    rank: idx + 1,
    ratio: maxValue > 0
      ? Math.max(0.04, Math.min(1, item.value / denom))
      : Math.max(0.04, Math.min(1, (item.value - minValue) / denom)),
  }));

  return {
    ...base,
    metricLabel: friendlyFieldLabel(base.metricField),
    minValue,
    maxValue,
    meanValue,
    entries,
  };
}

/**
 * Extract sanitized local feature profiles for the Rich Feature Inspector & Compare cards.
 * Runs 100% locally in the browser against RawProjectSnapshot.
 */
export function extractLayerFeatureProfiles(
  layer: Layer,
  opts: { language?: 'zh' | 'en'; limit?: number } = {},
): FeatureProfile[] {
  const language = opts.language === 'en' ? 'en' : 'zh';
  const fields = layer.dataset?.fields ?? [];
  if (!fields.length) return [];

  let features: unknown[];
  try {
    features = filterFeatures(layer);
  } catch {
    features = layer.dataset?.features ?? [];
  }
  if (!features.length) return [];

  const primaryField = activeLayerMetricField(layer);
  let labelIdx = pickLabelField(layer, features, primaryField ?? '', language);
  if (labelIdx < 0) {
    labelIdx = fields.findIndex(f => f.name && !SENSITIVE_FIELD.test(f.name) && TEXT_TYPE.test(String(f.ty ?? '')));
  }
  const keyField = labelIdx >= 0 ? (fields[labelIdx].name ?? 'id') : (fields[0].name ?? 'id');

  const subtitleIdx = fields.findIndex((f, i) => {
    if (i === labelIdx || !f.name || SENSITIVE_FIELD.test(f.name)) return false;
    if (!TEXT_TYPE.test(String(f.ty ?? ''))) return false;
    return /^(continent|subregion|region|province|category|type|group|economy|income_grp|class|status)/i.test(f.name);
  });

  // Collect candidate numeric metric columns (primary metric first)
  const numericIndices: number[] = [];
  if (primaryField) {
    const pIdx = fields.findIndex(f => f.name === primaryField);
    if (pIdx >= 0 && !SENSITIVE_FIELD.test(primaryField) && NUMERIC_TYPE.test(String(fields[pIdx].ty ?? ''))) {
      numericIndices.push(pIdx);
    }
  }
  for (let i = 0; i < fields.length && numericIndices.length < 5; i++) {
    const f = fields[i];
    const name = f.name ?? '';
    if (!name || numericIndices.includes(i) || SENSITIVE_FIELD.test(name)) continue;
    if (/^(id|fid|ogc_fid|objectid|adcode|gid|index|year|.*_year)$/i.test(name)) continue;
    if (NUMERIC_TYPE.test(String(f.ty ?? ''))) numericIndices.push(i);
  }

  // Precompute min/max and rank lookup per numeric metric
  const metricStats = new Map<number, { min: number; max: number; sortedDesc: number[] }>();
  for (const colIdx of numericIndices) {
    const vals: number[] = [];
    for (const feat of features) {
      const v = attribute(feat, colIdx);
      if (typeof v === 'number' && Number.isFinite(v)) vals.push(v);
    }
    if (!vals.length) continue;
    vals.sort((a, b) => b - a);
    metricStats.set(colIdx, { min: vals[vals.length - 1], max: vals[0], sortedDesc: vals });
  }

  const maxCount = Math.max(1, Math.min(opts.limit ?? 300, features.length));
  const profiles: FeatureProfile[] = [];
  const seenKeys = new Set<string>();

  for (let idx = 0; idx < features.length && profiles.length < maxCount; idx++) {
    const feat = features[idx];
    const rawKey = labelIdx >= 0 ? attribute(feat, labelIdx) : attribute(feat, 0);
    const keyValue = rawKey != null && String(rawKey).trim()
      ? String(rawKey).trim()
      : `要素 #${idx + 1}`;
    if (seenKeys.has(keyValue)) continue;
    seenKeys.add(keyValue);

    const rawSub = subtitleIdx >= 0 ? attribute(feat, subtitleIdx) : null;
    const subtitle = typeof rawSub === 'string' && rawSub.trim() && rawSub.trim() !== keyValue
      ? rawSub.trim()
      : undefined;

    const metrics: FeatureMetricItem[] = [];
    for (const colIdx of numericIndices) {
      const stat = metricStats.get(colIdx);
      const val = attribute(feat, colIdx);
      if (!stat || typeof val !== 'number' || !Number.isFinite(val)) continue;
      const fieldName = fields[colIdx].name ?? '';
      const span = stat.max - stat.min;
      const ratio = span > 0 ? Math.max(0.03, Math.min(1, (val - stat.min) / span)) : 1;
      const rank = stat.sortedDesc.indexOf(val) + 1;
      metrics.push({
        field: fieldName,
        label: friendlyFieldLabel(fieldName),
        value: val,
        formatted: formatCompactNumber(val),
        min: stat.min,
        max: stat.max,
        ratio,
        rank: rank > 0 ? rank : stat.sortedDesc.length,
        total: stat.sortedDesc.length,
      });
    }

    const attributes: Array<{ field: string; label: string; value: string }> = [];
    for (let i = 0; i < fields.length && attributes.length < 6; i++) {
      if (i === labelIdx || i === subtitleIdx || numericIndices.includes(i)) continue;
      const name = fields[i].name ?? '';
      if (!name || SENSITIVE_FIELD.test(name)) continue;
      const v = attribute(feat, i);
      if (v == null) continue;
      const str = String(v).trim();
      if (!str || str.length > 48 || /@|\d{11,}/.test(str)) continue;
      attributes.push({ field: name, label: friendlyFieldLabel(name), value: str });
    }

    const primaryMetric = (primaryField ? metrics.find(m => m.field === primaryField) : undefined) ?? metrics[0];
    profiles.push({
      layerName: layer.name ?? 'unnamed',
      featureIndex: idx,
      keyField,
      keyValue,
      subtitle,
      primaryMetric,
      metrics,
      attributes,
      extent: paddedFeatureExtent(feat),
    });
  }

  // Sort by primary metric descending if available so inspector & dropdowns surface key features first
  if (profiles.some(p => p.primaryMetric)) {
    profiles.sort((a, b) => (b.primaryMetric?.value ?? -Infinity) - (a.primaryMetric?.value ?? -Infinity));
  }
  return profiles;
}

export function buildFeatureCompare(
  profiles: FeatureProfile[],
  leftKey: string | null,
  rightKey: string | null,
): FeatureCompareModel | null {
  if (!profiles.length || !leftKey || !rightKey) return null;
  const left = profiles.find(p => p.keyValue === leftKey);
  const right = profiles.find(p => p.keyValue === rightKey);
  if (!left || !right) return null;

  const rightByField = new Map(right.metrics.map(m => [m.field, m]));
  const rows: FeatureCompareRow[] = [];
  for (const lm of left.metrics) {
    const rm = rightByField.get(lm.field);
    if (!rm) continue;
    const diff = rm.value - lm.value;
    const diffPct = lm.value !== 0 ? (diff / Math.abs(lm.value)) * 100 : null;
    const maxAbs = Math.max(Math.abs(lm.value), Math.abs(rm.value), 1e-9);
    const sign = diff > 0 ? '+' : '';
    rows.push({
      field: lm.field,
      label: lm.label,
      leftValue: lm.value,
      rightValue: rm.value,
      leftFormatted: lm.formatted,
      rightFormatted: rm.formatted,
      diff,
      diffFormatted: `${sign}${formatCompactNumber(diff)}`,
      diffPct,
      maxAbs,
    });
  }

  return {
    layerName: left.layerName,
    keyField: left.keyField,
    left,
    right,
    rows,
  };
}
