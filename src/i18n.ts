import { useSyncExternalStore } from 'react';

export type Locale = 'zh' | 'en';

export const LOCALE_KEY = 'agistutor:locale';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function getSafeStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function readStoredLocale(storage: StorageLike | null = getSafeStorage()): Locale {
  if (!storage) return 'zh';
  try {
    return storage.getItem(LOCALE_KEY) === 'en' ? 'en' : 'zh';
  } catch {
    return 'zh';
  }
}

let currentLocale: Locale = readStoredLocale();
const listeners = new Set<() => void>();

function applyDocumentLocale(locale: Locale) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = locale === 'en' ? 'en' : 'zh-CN';
  document.title = locale === 'en' ? 'AGISTutor · Interactive GIS Learning' : 'AGISTutor · GIS 交互学习';
}

applyDocumentLocale(currentLocale);

export function getLocale(): Locale {
  return currentLocale;
}

export function setLocale(next: Locale, storage: StorageLike | null = getSafeStorage()): Locale {
  const normalized: Locale = next === 'en' ? 'en' : 'zh';
  currentLocale = normalized;
  try {
    storage?.setItem(LOCALE_KEY, normalized);
  } catch {
    /* Ignore storage quota or private mode errors */
  }
  applyDocumentLocale(normalized);
  for (const listener of listeners) listener();
  return normalized;
}

export function toggleLocale(storage: StorageLike | null = getSafeStorage()): Locale {
  return setLocale(currentLocale === 'zh' ? 'en' : 'zh', storage);
}

export function subscribeLocale(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useLocale(): [Locale, (next: Locale) => void] {
  const locale = useSyncExternalStore(subscribeLocale, getLocale);
  return [locale, (next: Locale) => { setLocale(next); }];
}

export function pickText(locale: Locale, zh: string, en: string): string {
  return locale === 'en' ? en : zh;
}
