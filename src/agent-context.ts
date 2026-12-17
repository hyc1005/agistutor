import { useSyncExternalStore } from 'react';
import { toast } from 'sonner';

export type AgentMediaContext = {
  id: string;
  kind: 'specimen' | 'plate' | 'diagram';
  title: string;
  subtitle?: string;
  tag?: string;
  src: string;
  caption: string;
  facts?: readonly { label: string; value: string }[];
  zoomed: boolean;
};

export type AgentPageContext = {
  route: string;
  courseId?: string;
  chapterId?: string;
  chapterCode?: string;
  chapterTitle?: string;
  activityState?: Record<string, string | number | boolean>;
  activeMedia: AgentMediaContext | null;
  updatedAt: number;
};

export type AgentAssistRequest = {
  intent: 'inspect-media' | 'explain-chapter' | 'general';
  prompt?: string;
  context: AgentPageContext;
};

declare global {
  interface Window {
    __AGIS_AGENT_CONTEXT__?: AgentPageContext;
    __AGIS_AGENT_MOUNTED__?: boolean;
  }
}

let state: AgentPageContext = {
  route: typeof window !== 'undefined' ? window.location.hash || '#/' : '#/',
  activeMedia: null,
  updatedAt: Date.now(),
};

const listeners = new Set<() => void>();

function syncGlobal() {
  if (typeof window !== 'undefined') {
    window.__AGIS_AGENT_CONTEXT__ = state;
  }
}

function emit() {
  syncGlobal();
  listeners.forEach((fn) => fn());
}

syncGlobal();

export function getAgentContext(): AgentPageContext {
  return state;
}

export function subscribeAgentContext(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAgentContext(): AgentPageContext {
  return useSyncExternalStore(subscribeAgentContext, getAgentContext, getAgentContext);
}

export function updateAgentContext(patch: Partial<Omit<AgentPageContext, 'updatedAt'>>) {
  const route = typeof window !== 'undefined' ? window.location.hash || '#/' : state.route;
  state = {
    ...state,
    route,
    ...patch,
    updatedAt: Date.now(),
  };
  emit();
}

export function setAgentActivity(
  courseId: string,
  activityState: Record<string, string | number | boolean>,
) {
  updateAgentContext({ courseId, activityState });
}

export function setAgentActiveMedia(activeMedia: AgentMediaContext | null) {
  updateAgentContext({ activeMedia });
}

/**
 * Dispatches a structured `agis:agent-assist` event so the Stage 2 Push Split-Pane
 * Agent can intercept and answer with full page & specimen awareness.
 */
export function requestAgentAssist(
  partial: Omit<AgentAssistRequest, 'context'>,
): AgentAssistRequest {
  const detail: AgentAssistRequest = {
    ...partial,
    context: getAgentContext(),
  };

  if (typeof window !== 'undefined') {
    const evt = new CustomEvent<AgentAssistRequest>('agis:agent-assist', {
      detail,
      cancelable: true,
    });
    window.dispatchEvent(evt);

    // Non-blocking placeholder notice before Stage 2 Split-Pane Agent is mounted
    if (!window.__AGIS_AGENT_MOUNTED__ && !evt.defaultPrevented) {
      const target = detail.context.activeMedia?.title ?? detail.context.chapterTitle ?? '当前内容';
      toast.info('AI 地理助教暂未接入，敬请期待', {
        description: `后续将支持围绕「${target}」直接提问与讲解。`,
      });
    }
  }

  return detail;
}
