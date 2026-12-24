import {actionLabel} from '../studio-policy.ts';
import { isGisWidgetInstance } from '../gis-widgets/types.ts';
import type { SharedChatItem } from '../session-store';
import type { AgentEvent } from '../types';

export interface ChatTimelineState {
  items: SharedChatItem[];
  liveStatus: string | null;
  activeAssistantId: string | null;
}

export const INITIAL_CHAT_TIMELINE: ChatTimelineState = {
  items: [],
  liveStatus: null,
  activeAssistantId: null,
};

/**
 * 100% pure reducer applying an `AgentEvent` to the rendered chat timeline.
 * Safe under React StrictMode double-invocation (zero external ref mutation).
 */
export function reduceAgentEvent(
  state: ChatTimelineState,
  event: AgentEvent,
  now = Date.now(),
): ChatTimelineState {
  if (event.type === 'turn_start') {
    return {
      items: state.items,
      liveStatus: '正在思考…',
      activeAssistantId: null,
    };
  }

  if (event.type === 'assistant_delta') {
    const textDelta = event.textDelta ?? '';
    const reasoningDelta = event.reasoningDelta ?? '';
    if (!textDelta && !reasoningDelta) {
      return state;
    }

    if (!state.activeAssistantId) {
      const id = `stream_${event.step}_${state.items.length}`;
      return {
        items: [
          ...state.items,
          {
            id,
            kind: 'assistant',
            text: textDelta,
            reasoning: reasoningDelta || undefined,
            reasoningStart: reasoningDelta ? now : undefined,
            reasoningEnd: reasoningDelta && textDelta ? now : undefined,
            streaming: true,
          },
        ],
        liveStatus: reasoningDelta && !textDelta ? '正在推理…' : null,
        activeAssistantId: id,
      };
    }

    const targetId = state.activeAssistantId;
    return {
      items: state.items.map((item) =>
        item.id === targetId
          ? {
              ...item,
              text: item.text + textDelta,
              reasoningStart: item.reasoningStart ?? (reasoningDelta ? now : undefined),
              reasoningEnd: item.reasoningEnd ?? (textDelta && item.reasoning ? now : undefined),
              reasoning: reasoningDelta ? (item.reasoning ?? '') + reasoningDelta : item.reasoning,
              streaming: true,
            }
          : item,
      ),
      liveStatus: textDelta ? null : state.liveStatus,
      activeAssistantId: targetId,
    };
  }

  if (event.type === 'assistant_message') {
    const targetId = state.activeAssistantId;
    const finalContent = event.message.content;
    const finalReasoning = event.message.reasoning;
    const hasVisible = Boolean(finalContent.trim() || finalReasoning?.trim());
    if(!hasVisible){
      const user=state.items.findLastIndex(item=>item.kind==='user');
      const usage=event.usage;
      const items=state.items.map((item,i)=>i===user&&usage
        ?{...item,silentUsage:[...(item.silentUsage??[]),usage]}:item);
      return {...state,items:targetId?items.filter(item=>item.id!==targetId):items,activeAssistantId:null};
    }

    if (targetId) {
      return {
        items: state.items.map((item) =>
          item.id === targetId
            ? {
                ...item,
                id: event.message.id,
                streamKey: item.id,
                text: finalContent,
                reasoningEnd: item.reasoningEnd ?? (item.reasoning ? now : undefined),
                reasoning: finalReasoning ?? item.reasoning,
                usage: event.usage ?? item.usage,
                streaming: false,
              }
            : item,
        ),
        liveStatus: null,
        activeAssistantId: null,
      };
    }

    return {
      items: [
        ...state.items,
        {
          id: event.message.id,
          kind: 'assistant',
          text: finalContent,
          reasoning: finalReasoning,
          usage: event.usage,
          streaming: false,
        },
      ],
      liveStatus: null,
      activeAssistantId: null,
    };
  }

  if (event.type === 'tool_start') {
    return {
      items: [
        ...state.items,
        {
          id: `tool_${event.call.id}`,
          kind: 'tool',
          text: `执行 ${event.call.name}`,
          toolTrace: {
            callId: event.call.id,
            name: event.call.name,
            args: event.call.args,
            status: 'running',
            startedAt: now,
          },
        },
      ],
      liveStatus: `正在${actionLabel(event.call.name,event.call.args)}…`,
      activeAssistantId: state.activeAssistantId,
    };
  }

  if (event.type === 'tool_end') {
    const itemId = `tool_${event.result.callId}`;
    if (event.result.ok && isGisWidgetInstance(event.result.data)) {
      const widgetData = event.result.data.callId
        ? event.result.data
        : { ...event.result.data, callId: event.result.callId };
      const widgetItem: SharedChatItem = {
        id: `widget_${event.result.callId}`,
        kind: 'widget',
        text: widgetData.summary,
        widget: widgetData,
      };
      const exists = state.items.some((item) => item.id === itemId);
      const items = exists
        ? state.items.map((item) => (item.id === itemId ? widgetItem : item))
        : [...state.items, widgetItem];
      return {
        items,
        liveStatus: '正在整理结果…',
        activeAssistantId: state.activeAssistantId,
      };
    }
    const resultText = event.result.ok
      ? event.result.content
      : event.result.error ?? event.result.content;
    const exists = state.items.some((item) => item.id === itemId);
    const items = exists
      ? state.items.map((item) =>
          item.id === itemId && item.toolTrace
            ? {
                ...item,
                isError: !event.result.ok&&!event.result.waiting,
                toolTrace: {
                  ...item.toolTrace,
                  status: event.result.ok ? ('ok' as const) : ('error' as const),
                  resultText,
                  commands:event.result.commands,
                  waiting:event.result.waiting,
                  recovered:event.result.recovered,
                  finishedAt: now,
                },
              }
            : item,
        )
      : [
          ...state.items,
          {
            id: `${event.result.callId}_res`,
            kind: 'tool' as const,
            text: resultText,
            isError: !event.result.ok,
          },
        ];
    return {
      items,
      liveStatus: event.result.waiting?null:event.result.ok?'正在整理结果…':'操作未完成，正在检查…',
      activeAssistantId: state.activeAssistantId,
    };
  }

  if (event.type === 'done' || event.type === 'paused') {
    return {
      items: state.items.map(item=>item.toolTrace?.status==='running'?
        {...item,isError:true,toolTrace:{...item.toolTrace,status:'error',finishedAt:now,resultText:'已停止，结果未确认'}}:
        item.streaming?{...item,streaming:false}:item),
      liveStatus: null,
      activeAssistantId: null,
    };
  }

  return state;
}

export type TracePhase =
  | { kind: 'thought'; text: string; active: boolean; startedAt?: number; finishedAt?: number }
  | { kind: 'tools'; items: SharedChatItem[] };

export interface ExecutionChain {
  kind: 'chain';
  id: string;
  phases: TracePhase[];
  active: boolean;
  elapsedMs?: number;
  status?: NonNullable<SharedChatItem['timing']>['status'];
}

type TimelineEntry = ExecutionChain | { kind: 'single'; item: SharedChatItem };

// Keep persisted messages untouched. Only prose preceding another tool is a progress note.
export function groupTimelineItems(items: SharedChatItem[], running = false): TimelineEntry[] {
  const result: TimelineEntry[] = [];
  let start = 0;
  while (start < items.length) {
    const user = items[start].kind === 'user' ? items[start++] : undefined;
    if (user) result.push({kind:'single', item:user});
    const insert = result.length;
    let end = start;
    let lastTool = -1;
    while (end < items.length && items[end].kind !== 'user') {
      if (items[end].toolTrace) lastTool = end;
      end++;
    }
    const phases: TracePhase[] = [];
    const active = running && end === items.length;
    const chain: ExecutionChain = {
      kind:'chain', id:'chain_' + (user ?? items[start]).id, phases, active,
      elapsedMs:user?.timing?.elapsedMs ?? user?.elapsedMs, status:user?.timing?.status,
    };
    for (let i = start; i < end; i++) {
      const item = items[i];
      const prev = phases.at(-1);
      if (item.toolTrace) {
        if (prev?.kind === 'tools') prev.items.push(item);
        else phases.push({kind:'tools',items:[item]});
        continue;
      }
      const progress = item.kind === 'assistant' && i < lastTool && !item.citations?.length;
      const text = [item.reasoning, progress && item.text].filter(Boolean).join('\n\n').trim();
      if (text) {
        const thought: TracePhase = {
          kind:'thought', text, active:active && !!item.streaming && !item.text,
          startedAt:item.reasoningStart, finishedAt:item.reasoningEnd,
        };
        if (prev?.kind === 'thought') {
          thought.text = prev.text + '\n\n' + text;
          thought.startedAt = prev.startedAt;
          phases.pop();
        }
        phases.push(thought);
      }
      if (!progress && (item.kind === 'widget' || item.text.trim() || item.citations?.length || item.isError)) {
        result.push({kind:'single',item});
      }
    }
    if (phases.length) result.splice(insert,0,chain);
    start = end;
  }
  return result;
}
