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
  widgetAnchor?: WidgetAnchor;
}

export interface StudioHandoffPayload {
  items: SharedChatItem[];
  pendingPrompt?: string;
  openPanel?: string;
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
  };
}

export function consumeStudioHandoff(): StudioHandoffPayload | null {
  const value = handoff;
  handoff = null;
  return value;
}
