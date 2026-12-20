import { useSyncExternalStore } from 'react';

const key = 'agistutor:studio:preferences';
export const defaults = {
  enter: true,
  dark: false,
  detail: false,
  preserve: true,
  history: true,
};
export type Preference = keyof typeof defaults;

function read() {
  const value = { ...defaults };
  try {
    value.dark = localStorage.getItem('agistutor:theme') === 'dark';
    const stored = JSON.parse(localStorage.getItem(key) ?? '{}');
    for (const name of Object.keys(defaults) as Preference[]) {
      if (name !== 'dark' && typeof stored?.[name] === 'boolean') value[name] = stored[name];
    }
  } catch { /* Private browsing or outdated data */ }

  return value;
}

let current = read();
const listeners = new Set<() => void>();
if (typeof window!=='undefined') {
  window.addEventListener('storage',event=>{
    if (event.key!==null && event.key!==key && event.key!=='agistutor:theme') return;
    current=read();
    document.documentElement.dataset.theme=current.dark?'dark':'light';
    listeners.forEach(fn=>fn());
  });
}
export const preferences = () => current;
export function usePreferences() {
  return useSyncExternalStore(listener => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, preferences);
}

export function configure(patch: Partial<typeof defaults>) {
  current = { ...current, ...patch };
  if (patch.dark !== undefined) document.documentElement.dataset.theme = patch.dark ? 'dark' : 'light';
  listeners.forEach(fn => fn());
  try {
    localStorage.setItem(key, JSON.stringify(current));
    if (patch.dark !== undefined) localStorage.setItem('agistutor:theme', patch.dark ? 'dark' : 'light');
    return true;
  } catch {
    return false;
  }
}
