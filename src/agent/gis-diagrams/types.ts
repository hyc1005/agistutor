export const GIS_DIAGRAM_MODULES = [
  'topology',
  'algorithm',
  'workflow',
  'concept',
] as const;

export type GisDiagramModule = (typeof GIS_DIAGRAM_MODULES)[number];

export interface GisDiagramInstance {
  water?: import('./water.ts').Scene;
  lastHard?: number;
  callId: string;
  title: string;
  summary: string;
  html: string;
  module?: GisDiagramModule;
  /** Reserved for Task 2 (dev-only local KB verified term badges; omitted when unavailable). */
  groundedTerms?: string[];
  evidenceTier: 'illustrative-diagram';
}

const VALID_MODULES = new Set<string>(GIS_DIAGRAM_MODULES);

export function isGisDiagramModule(value: unknown): value is GisDiagramModule {
  return typeof value === 'string' && VALID_MODULES.has(value);
}

export function isGisDiagramInstance(value: unknown): value is GisDiagramInstance {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.title === 'string' &&
    typeof v.summary === 'string' &&
    typeof v.html === 'string' &&
    v.evidenceTier === 'illustrative-diagram'
  );
}
