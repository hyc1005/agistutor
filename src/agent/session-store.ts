import type { AgentUsageStats } from './types';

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
  kind: 'user' | 'assistant' | 'tool';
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

let handoff: StudioHandoffPayload | null = null;

export function setStudioHandoff(payload: StudioHandoffPayload): void {
  handoff = {
    items: payload.items.map((item) => ({
      ...item,
      citations: item.citations ? [...item.citations] : undefined,
      attachmentNames: item.attachmentNames ? [...item.attachmentNames] : undefined,
      usage: item.usage ? { ...item.usage } : undefined,
      toolTrace: item.toolTrace ? { ...item.toolTrace } : undefined,
    })),
    pendingPrompt: payload.pendingPrompt,
    openPanel: payload.openPanel,
    mapSpec: payload.mapSpec ? { ...payload.mapSpec } : undefined,
  };
}

export function consumeStudioHandoff(): StudioHandoffPayload | null {
  const value = handoff;
  handoff = null;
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
  const combined = `${userPrompt}\n${assistantReply}`;
  const isMapIntent =
    /(?:分级设色|专题图|人口密度|GDP|等积投影|Equal Earth|自然断点|分位数|色带|制图方案|RustGIS)/i.test(
      combined,
    );
  if (!isMapIntent) return null;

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
