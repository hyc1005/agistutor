import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

// The scene and its controls share local state, but occupy separate deck panes.
export const CanvasTarget = createContext<HTMLDivElement | null>(null);
export function EarthCanvas({children}: {children: ReactNode}) {
  const target = useContext(CanvasTarget);
  return target ? createPortal(children, target) : null;
}
