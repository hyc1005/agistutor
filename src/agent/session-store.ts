import type { AgentUsageStats } from './types';
import type { GisDiagramInstance } from './gis-diagrams/types';
import type { GisPrimitiveInstance } from './gis-primitives/types';
import type { GisWidgetInstance, WidgetAnchor } from './gis-widgets/types';

export interface ToolTraceEntry {
  waiting?: boolean;
  recovered?: number;
  commands?: string[];
  callId: string;
  name: string;
  args: Record<string, unknown>;
  status: 'running' | 'ok' | 'error';
  resultText?: string;
  startedAt: number;
  finishedAt?: number;
}

export interface SharedChatItem {
  id: string;
  kind: 'user' | 'assistant' | 'tool' | 'widget' | 'primitive' | 'diagram';
  text: string;
  reasoning?: string;
  streamKey?: string;
  reasoningStart?: number;
  reasoningEnd?: number;
  elapsedMs?: number;
  streaming?: boolean;
  isError?: boolean;
  errorDetail?: string;
  source?: 'local_kb' | 'main_agent';
  citations?: string[];
  attachmentNames?: string[];
  timing?: {mode?:'quick'|'standard'|'refine'; reviewMs?:number; model:string; elapsedMs:number; status:'done'|'paused'|'error'|'stopped'};
  usage?: AgentUsageStats;
  /** Model decisions without visible text, attached to the user's turn. */
  silentUsage?: AgentUsageStats[];
  toolTrace?: ToolTraceEntry;
  widget?: GisWidgetInstance;
  primitive?: GisPrimitiveInstance;
  diagram?: GisDiagramInstance;
  asked?: import('./experiment-memory').Snapshot;
  live?: import('./experiment-memory').Snapshot;
  widgetAnchor?: WidgetAnchor;
}

export interface StudioMapHandoffSpec {
  title: string;
  subtitle?: string;
  sampleName?: string;
  metricField?: string;
  classes?: number;
  method?: 'naturalBreaks' | 'quantile' | 'equalInterval';
  ramp?: string;
  where?: string;
  activeWidget?: 'ranking' | 'compare' | 'inspector';
  legendStops?: Array<{ color: string; label: string }>;
  highlights?: Array<{ label: string; value: string }>;
}

export interface StudioHandoffPayload {
  items: SharedChatItem[];
  pendingPrompt?: string;
  openPanel?: string;
  mapSpec?: StudioMapHandoffSpec;
}

const HANDOFF_STORAGE_KEY = 'agistutor:studio-handoff:v1';
export const STUDIO_HANDOFF_EVENT = 'agistutor:studio-handoff';
let handoff: StudioHandoffPayload | null = null;

function canUseSessionStorage(): boolean {
  try {
    return typeof sessionStorage !== 'undefined' && typeof sessionStorage.getItem === 'function';
  } catch {
    return false;
  }
}

export function setStudioHandoff(payload: StudioHandoffPayload): void {
  const cloned: StudioHandoffPayload = {
    items: payload.items.map((item) => ({
      ...item,
      citations: item.citations ? [...item.citations] : undefined,
      attachmentNames: item.attachmentNames ? [...item.attachmentNames] : undefined,
      usage: item.usage ? { ...item.usage } : undefined,
      toolTrace: item.toolTrace ? { ...item.toolTrace } : undefined,
      widget: item.widget ? { ...item.widget, props: { ...item.widget.props } } : undefined,
      primitive: item.primitive
        ? {
            ...item.primitive,
            props: structuredClone(item.primitive.props),
            groundedTerms: item.primitive.groundedTerms ? [...item.primitive.groundedTerms] : undefined,
          }
        : undefined,
      diagram: item.diagram
        ? {
            ...item.diagram,
            groundedTerms: item.diagram.groundedTerms ? [...item.diagram.groundedTerms] : undefined,
          }
        : undefined,
      widgetAnchor: item.widgetAnchor
        ? { ...item.widgetAnchor, props: { ...item.widgetAnchor.props } }
        : undefined,
    })),
    pendingPrompt: payload.pendingPrompt,
    openPanel: payload.openPanel,
    mapSpec: payload.mapSpec ? { ...payload.mapSpec } : undefined,
  };
  handoff = cloned;
  if (canUseSessionStorage()) {
    try {
      sessionStorage.setItem(HANDOFF_STORAGE_KEY, JSON.stringify(cloned));
    } catch { /* ignore quota */ }
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(STUDIO_HANDOFF_EVENT));
  }
}

export function consumeStudioHandoff(): StudioHandoffPayload | null {
  let value = handoff;
  handoff = null;
  if (canUseSessionStorage()) {
    try {
      const raw = sessionStorage.getItem(HANDOFF_STORAGE_KEY);
      sessionStorage.removeItem(HANDOFF_STORAGE_KEY);
      if (!value && raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && Array.isArray(parsed.items)) {
          value = parsed as StudioHandoffPayload;
        }
      }
    } catch { /* ignore */ }
  }
  return value;
}

const YLGNBU_STOPS = [
  { color: '#edf8b1', label: '低值' },
  { color: '#7fcdbb', label: '中低' },
  { color: '#41b6c4', label: '中等' },
  { color: '#2c7fb8', label: '中高' },
  { color: '#253494', label: '高值' },
];

const ORRD_STOPS = [
  { color: '#fef0d9', label: '低值' },
  { color: '#fdcc8a', label: '中低' },
  { color: '#fc8d59', label: '中等' },
  { color: '#e34a33', label: '中高' },
  { color: '#b30000', label: '高值' },
];

/**
 * Pure heuristic: detect when a teaching drawer turn discusses thematic mapping,
 * choropleth classification, or spatial comparison so we can attach a zero-WebGL
 * compact map result card with one-click `在工作台打开 →` handoff.
 */
export function inferMapCardFromTurn(
  userPrompt: string,
  assistantReply: string,
): StudioMapHandoffSpec | null {
  const prompt = userPrompt.trim();
  const reply = assistantReply.trim();
  if (reply.length < 24 || /^(?:请求失败|错误|无法连接|Error)/i.test(reply)) return null;

  // Avoid false positives on pure conceptual questions (e.g. "什么是分位数？", "等积投影为什么不能等角？")
  const explicitMapTask =
    /(?:分级设色|专题图|制图方案|人口密度图|出图方案|做一张.*图|制作.*(?:地图|专题)|绘制.*(?:地图|专题)|choropleth|thematic map)/i.test(
      prompt,
    ) ||
    (/(?:画|做|制|出|可视化).{0,8}(?:地图|专题|分布图|分级)/i.test(prompt) &&
      /(?:GDP|人口|密度|分级|色带|自然断点|分位数|Equal Earth|RustGIS)/i.test(reply));

  const replyProposesConcreteMap =
    /(?:分级设色|专题图|制图方案)/i.test(reply) &&
    /(?:自然断点|分位数|等间隔|Equal Earth|色带|YlGnBu|OrRd|RustGIS)/i.test(reply) &&
    !/(?:什么是|为什么|原理|区别|定义)[?？]?\s*$/.test(prompt);

  if (!explicitMapTask && !replyProposesConcreteMap) return null;

  const combined = `${prompt}\n${reply}`;
  const isPop = /人口|pop_est|密度/i.test(combined);
  const isAsia = /亚洲|Asia/i.test(combined);
  const isQuantile = /分位数|quantile/i.test(combined);
  const metricField = isPop ? 'pop_est' : 'gdp_md';
  const method = isQuantile ? 'quantile' : 'naturalBreaks';
  const ramp = isPop ? 'OrRd' : 'YlGnBu';

  return {
    title: isPop ? '全球人口分布分级专题图' : '全球各国 GDP 分级专题图',
    subtitle: `${isAsia ? '亚洲区域 · ' : ''}5 级${isQuantile ? '分位数' : '自然断点'} · ${ramp}`,
    sampleName: 'countries',
    metricField,
    classes: 5,
    method,
    ramp,
    ...(isAsia ? { where: "continent = 'Asia'" } : {}),
    activeWidget: 'ranking',
    legendStops: isPop ? ORRD_STOPS : YLGNBU_STOPS,
    highlights: isPop
      ? [
          { label: '投影建议', value: 'Equal Earth' },
          { label: '分级字段', value: 'pop_est' },
        ]
      : [
          { label: '投影建议', value: 'Equal Earth' },
          { label: '分级字段', value: 'gdp_md' },
        ],
  };
}
