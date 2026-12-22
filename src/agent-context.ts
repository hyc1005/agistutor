import { readLesson } from './agent/teaching-reading.ts';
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
  /** Compact pre-authored visual description of the built-in image (saves vision tokens). */
  visualCues?: string;
  facts?: readonly { label: string; value: string }[];
  zoomed: boolean;
};

export interface LabSummary {
  title: string;
  step: number;
  total: number;
  status: 'loading' | 'ready' | 'error' | 'complete';
  task?: string;
  feedback?: string;
  query?: string;
  hint?: string;
  result?: string;
}

export type AgentPageContext = {
  route: string;
  courseId?: string;
  chapterId?: string;
  chapterCode?: string;
  chapterTitle?: string;
  lab?: LabSummary;
  reading?: ReturnType<typeof readLesson>;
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

function refreshRoute() {
  if (typeof window === 'undefined') return;
  const route = window.location.hash || '#/';
  if (state.route !== route) {
    state = { route, activeMedia: null, updatedAt: Date.now() };
    emit();
  }
}

if (typeof window !== 'undefined') window.addEventListener('hashchange', refreshRoute);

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
  refreshRoute();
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

/** Capture the teaching surface before the drawer or preview can change it. */
export function requestAgentAssist(
  partial: Omit<AgentAssistRequest, 'context'>,
): AgentAssistRequest {
  const detail: AgentAssistRequest = {
    ...partial,
    context: { ...getAgentContext(), reading: readLesson(partial.prompt ?? '') },
  };

  if (typeof window !== 'undefined') {
    const evt = new CustomEvent<AgentAssistRequest>('agis:agent-assist', {
      detail,
      cancelable: true,
    });
    window.dispatchEvent(evt);

    if (!window.__AGIS_AGENT_MOUNTED__ && !evt.defaultPrevented) {
      const target = detail.context.activeMedia?.title ?? detail.context.chapterTitle ?? '当前内容';
      toast.info('助教尚未加载完成', {
        description: `请稍后重新询问「${target}」。`,
      });
    }
  }

  return detail;
}
