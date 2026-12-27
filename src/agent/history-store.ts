import type { SharedChatItem } from './session-store';

export interface SavedStudioSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  items: SharedChatItem[];
  totals: {
    promptTokens: number;
    completionTokens: number;
    cachedTokens: number;
  };
}

const HISTORY_STORAGE_KEY = 'agistutor:studio-history:v1';
const SIDEBAR_HISTORY_STORAGE_KEY = 'agistutor:sidebar-history:v1';
const MAX_SAVED_SESSIONS = 30;

export function deriveSessionTitle(items: SharedChatItem[]): string {
  const firstUser = items.find((i) => i.kind === 'user' && i.text.trim());
  if (!firstUser) return '未命名对话';
  const compact = firstUser.text.replace(/\s+/g, ' ').trim();
  return compact.length > 26 ? `${compact.slice(0, 26)}…` : compact;
}

export function aggregateSessionUsage(items: SharedChatItem[]) {
  let promptTokens = 0;
  let completionTokens = 0;
  let cachedTokens = 0;
  for (const item of items) {
    for (const usage of item.kind === 'assistant' && item.usage ? [item.usage] : (item.silentUsage ?? [])) {
      promptTokens += usage.promptTokens ?? 0;
      completionTokens += usage.completionTokens ?? 0;
      cachedTokens += usage.cachedTokens ?? 0;
    }
  }
  return { promptTokens, completionTokens, cachedTokens };
}

export function loadStudioHistory(): SavedStudioSession[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((s) => s && typeof s.id === 'string' && Array.isArray(s.items))
      .map((s) => ({
        id: s.id,
        title: typeof s.title === 'string' && s.title ? s.title : deriveSessionTitle(s.items),
        createdAt: typeof s.createdAt === 'number' ? s.createdAt : Date.now(),
        updatedAt: typeof s.updatedAt === 'number' ? s.updatedAt : Date.now(),
        items: s.items.map((item: SharedChatItem) => ({ ...item, streaming: false })),
        totals: s.totals ?? aggregateSessionUsage(s.items),
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_SAVED_SESSIONS);
  } catch {
    return [];
  }
}

export function saveStudioHistory(sessions: SavedStudioSession[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const trimmed = sessions.slice(0, MAX_SAVED_SESSIONS).map((s) => ({
      ...s,
      items: s.items.map((item) => ({ ...item, streaming: false })),
    }));
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore quota errors on very large histories.
  }
}

export function upsertStudioSession(
  sessions: SavedStudioSession[],
  sessionId: string,
  items: SharedChatItem[],
): SavedStudioSession[] {
  if (items.length === 0) return sessions;
  const now = Date.now();
  const existing = sessions.find((s) => s.id === sessionId);
  const nextEntry: SavedStudioSession = {
    id: sessionId,
    title: deriveSessionTitle(items),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    items: items.map((item) => ({ ...item, streaming: false })),
    totals: aggregateSessionUsage(items),
  };
  const rest = sessions.filter((s) => s.id !== sessionId);
  const next = [nextEntry, ...rest].slice(0, MAX_SAVED_SESSIONS);
  saveStudioHistory(next);
  return next;
}

export function deleteStudioSession(
  sessions: SavedStudioSession[],
  sessionId: string,
): SavedStudioSession[] {
  const next = sessions.filter((s) => s.id !== sessionId);
  saveStudioHistory(next);
  return next;
}

// Intern only immutable experiment versions within one session. Older records remain readable.
function packExperiments(items:SharedChatItem[]){
  const pool:string[]=[];
  const entries=items.map(({asked,live,...item})=>{
    const ref=(s:typeof asked)=>{
      if(!s)return undefined;
      const key=JSON.stringify(s);
      const index=pool.indexOf(key);
      return index<0?pool.push(key)-1:index;
    };
    return {...item,streaming:false,askedRef:ref(asked),liveRef:ref(live)};
  });
  return {items:entries,experiments:pool.map(v=>JSON.parse(v))};
}

export function loadSidebarHistory(): SavedStudioSession[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SIDEBAR_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((s) => s && typeof s.id === 'string' && Array.isArray(s.items))
      .map((s) => ({
        id: s.id,
        title: typeof s.title === 'string' && s.title ? s.title : deriveSessionTitle(s.items),
        createdAt: typeof s.createdAt === 'number' ? s.createdAt : Date.now(),
        updatedAt: typeof s.updatedAt === 'number' ? s.updatedAt : Date.now(),
        items: s.items.map(({askedRef,liveRef,...item}: SharedChatItem & {askedRef?:number;liveRef?:number}) => ({
          ...item,streaming:false,
          asked:askedRef===undefined?item.asked:s.experiments?.[askedRef],
          live:liveRef===undefined?item.live:s.experiments?.[liveRef],
        })),
        totals: s.totals ?? aggregateSessionUsage(s.items),
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_SAVED_SESSIONS);
  } catch {
    return [];
  }
}

export function saveSidebarHistory(sessions: SavedStudioSession[]): boolean {
  try {
    const trimmed = sessions.slice(0, MAX_SAVED_SESSIONS).map((s) => ({
      ...s,
      ...packExperiments(s.items),
    }));
    localStorage.setItem(SIDEBAR_HISTORY_STORAGE_KEY, JSON.stringify(trimmed));
    return true;
  } catch {
    return false;
  }
}

export function upsertSidebarSession(
  sessions: SavedStudioSession[],
  sessionId: string,
  items: SharedChatItem[],
  report?:(ok:boolean)=>void,
): SavedStudioSession[] {
  if (items.length === 0) return sessions;
  const now = Date.now();
  const existing = sessions.find((s) => s.id === sessionId);
  const nextEntry: SavedStudioSession = {
    id: sessionId,
    title: deriveSessionTitle(items),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    items: items.map((item) => ({ ...item, streaming: false })),
    totals: aggregateSessionUsage(items),
  };
  const rest = sessions.filter((s) => s.id !== sessionId);
  const next = [nextEntry, ...rest].slice(0, MAX_SAVED_SESSIONS);
  const saved=saveSidebarHistory(next);
  report?.(saved);
  return next;
}

export function deleteSidebarSession(
  sessions: SavedStudioSession[],
  sessionId: string,
): SavedStudioSession[] {
  const next = sessions.filter((s) => s.id !== sessionId);
  saveSidebarHistory(next);
  return next;
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
  const d = new Date(timestamp);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}
