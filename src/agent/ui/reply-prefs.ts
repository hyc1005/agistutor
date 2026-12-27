import { useSyncExternalStore } from 'react';

export const REPLY_PREF_STORAGE_KEY = 'agistutor:reply:preferences:v1';
export const REPLY_PREF_VERSION = 1;

export interface ReplyPreferences {
  motion: boolean;
  gisBlocks: boolean;
  speed: number;
  size: number;
  leading: number;
  fade: number;
  blur: number;
  rise: number;
  heading: number;
}

export type NumericReplyPrefKey = Exclude<keyof ReplyPreferences, 'motion' | 'gisBlocks'>;

export const REPLY_PREF_DEFAULTS: Readonly<ReplyPreferences> = {
  motion: true,
  gisBlocks: true,
  speed: 80,
  size: 15,
  leading: 1.45,
  fade: 190,
  blur: 1.2,
  rise: 5.5,
  heading: 240,
};

export const REPLY_PREF_BOUNDS: Record<
  NumericReplyPrefKey,
  { min: number; max: number; step: number; unit: string }
> = {
  speed: { min: 10, max: 240, step: 5, unit: '字/秒' },
  size: { min: 13, max: 21, step: 0.5, unit: 'px' },
  leading: { min: 1.35, max: 2.2, step: 0.05, unit: '' },
  fade: { min: 0, max: 600, step: 10, unit: 'ms' },
  blur: { min: 0, max: 4, step: 0.1, unit: 'px' },
  rise: { min: 0, max: 10, step: 0.5, unit: 'px' },
  heading: { min: 0, max: 600, step: 10, unit: 'ms' },
};

const NUMERIC_KEYS = Object.keys(REPLY_PREF_BOUNDS) as NumericReplyPrefKey[];

export function sanitizeReplyPreferences(raw: unknown): ReplyPreferences {
  const result: ReplyPreferences = { ...REPLY_PREF_DEFAULTS };
  if (!raw || typeof raw !== 'object') return result;
  const obj = raw as Record<string, unknown>;
  if ('version' in obj && obj.version !== REPLY_PREF_VERSION) return result;
  if (typeof obj.motion === 'boolean') result.motion = obj.motion;
  if (typeof obj.gisBlocks === 'boolean') result.gisBlocks = obj.gisBlocks;
  for (const k of NUMERIC_KEYS) {
    const val = obj[k];
    const { min, max } = REPLY_PREF_BOUNDS[k];
    if (typeof val === 'number' && Number.isFinite(val) && val >= min && val <= max) {
      result[k] = val;
    }
  }
  return result;
}

function readStored(): ReplyPreferences {
  if (typeof localStorage === 'undefined') return { ...REPLY_PREF_DEFAULTS };
  try {
    const raw = localStorage.getItem(REPLY_PREF_STORAGE_KEY);
    if (!raw) return { ...REPLY_PREF_DEFAULTS };
    return sanitizeReplyPreferences(JSON.parse(raw));
  } catch {
    return { ...REPLY_PREF_DEFAULTS };
  }
}

let formalPrefs: ReplyPreferences = readStored();
let devOverride: Partial<ReplyPreferences> | null = null;
let effectiveSnapshot: ReplyPreferences = formalPrefs;
const listeners = new Set<() => void>();

function recomputeSnapshot() {
  effectiveSnapshot = devOverride ? { ...formalPrefs, ...devOverride } : formalPrefs;
}

export function replyCssVariables(s: Omit<ReplyPreferences, 'motion' | 'gisBlocks'>): Record<string, string> {
  return {
    '--reply-size': `${s.size}px`,
    '--reply-leading': String(s.leading),
    '--reply-fade': `${s.fade}ms`,
    '--reply-blur': `${s.blur}px`,
    '--reply-rise': `${s.rise}px`,
    '--reply-heading': `${s.heading}ms`,
  };
}

export function applyReplyCssToDocument(prefs: ReplyPreferences = effectiveSnapshot) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  for (const [k, v] of Object.entries(replyCssVariables(prefs))) {
    root.style.setProperty(k, v);
  }
  root.dataset.replyMotion = prefs.motion ? 'on' : 'off';
}

function notify() {
  recomputeSnapshot();
  applyReplyCssToDocument(effectiveSnapshot);
  listeners.forEach((fn) => fn());
}

function stripLegacyReplyLabParam() {
  if (typeof window === 'undefined' || !window.location?.search) return;
  const params = new URLSearchParams(window.location.search);
  if (!params.has('replyLab')) return;
  params.delete('replyLab');
  const nextSearch = params.toString();
  const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
  try {
    window.history.replaceState(window.history.state, '', nextUrl);
  } catch {
    /* Ignore history restrictions. */
  }
}

export function initReplyPreferences() {
  stripLegacyReplyLabParam();
  formalPrefs = readStored();
  recomputeSnapshot();
  applyReplyCssToDocument(effectiveSnapshot);
}

if (typeof window !== 'undefined') {
  applyReplyCssToDocument(effectiveSnapshot);
  window.addEventListener('storage', (event) => {
    if (event.key !== null && event.key !== REPLY_PREF_STORAGE_KEY) return;
    formalPrefs = readStored();
    notify();
  });
}

export function getFormalReplyPreferences(): ReplyPreferences {
  return formalPrefs;
}

export function getEffectiveReplyPreferences(): ReplyPreferences {
  return effectiveSnapshot;
}

export function updateReplyPreferences(patch: Partial<ReplyPreferences>): boolean {
  const next = sanitizeReplyPreferences({ ...formalPrefs, ...patch, version: REPLY_PREF_VERSION });
  formalPrefs = next;
  notify();
  try {
    localStorage.setItem(
      REPLY_PREF_STORAGE_KEY,
      JSON.stringify({ version: REPLY_PREF_VERSION, ...next }),
    );
    return true;
  } catch {
    return false;
  }
}

export function resetReplyPreferences(): boolean {
  formalPrefs = { ...REPLY_PREF_DEFAULTS };
  notify();
  try {
    localStorage.setItem(
      REPLY_PREF_STORAGE_KEY,
      JSON.stringify({ version: REPLY_PREF_VERSION, ...formalPrefs }),
    );
    return true;
  } catch {
    return false;
  }
}

/** Dev-only session override (never persisted to formal localStorage preferences). */
export function setDevReplyOverride(override: Partial<ReplyPreferences> | null) {
  devOverride = override ? { ...override } : null;
  notify();
}

export function useReplyPreferences(): ReplyPreferences {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getEffectiveReplyPreferences,
    () => REPLY_PREF_DEFAULTS,
  );
}

export function useFormalReplyPreferences(): ReplyPreferences {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getFormalReplyPreferences,
    () => REPLY_PREF_DEFAULTS,
  );
}

export function systemPrefersReducedMotion(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
