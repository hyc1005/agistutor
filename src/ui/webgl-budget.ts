import { useSyncExternalStore } from 'react';

const activeSources = new Set<string>();
const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

/**
 * Reference-counted global suspension for main-page decorative/course WebGL scenes.
 * When the teaching side drawer or a dedicated GPU workspace opens, main-page 3D
 * canvases unmount and explicitly call forceContextLoss() so they never starve
 * Chromium's WebGL context limit or RustGIS.
 */
export function setWebglSuspended(source: string, suspended: boolean): void {
  const had = activeSources.has(source);
  if (suspended) {
    if (had) return;
    activeSources.add(source);
  } else {
    if (!had) return;
    activeSources.delete(source);
  }
  emit();
}

export function isWebglSuspended(): boolean {
  return activeSources.size > 0;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useWebglSuspended(): boolean {
  return useSyncExternalStore(subscribe, isWebglSuspended, () => false);
}
