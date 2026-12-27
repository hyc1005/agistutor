import type { EvidenceTier } from '../gis-blocks/types';

export const GIS_WIDGET_IDS = [
  'projection_earth',
  'projection_area_study',
  'idw_surface',
  'variogram_curve',
] as const;

export type GisWidgetId = (typeof GIS_WIDGET_IDS)[number];

export type ProjectionName = 'mercator' | 'equal_earth' | 'orthographic';

export interface ProjectionEarthProps {
  projection: ProjectionName;
  lat: number;
  lon: number;
}

export interface ProjectionAreaStudyProps {
  mode: 'side_by_side' | 'overlay';
  showMercatorScale: boolean;
}

export interface IdwSurfaceProps {
  selectedSample?: string;
  focus?: import('../visual-plan').IdwFocus;
  referencePower?: number;
  study?: import('./experiment').Study;
  power: number;
  probeX: number;
  probeY: number;
  showWeights: boolean;
}

export interface VariogramCurveProps {
  focus?: import('../visual-plan').VariogramFocus;
  width?: import('./experiment').BinWidth;
  pair?: [string,string];
  study?: import('./experiment').Study;
  range: number;
  nugget: number;
  sill: number;
  distance: number;
  showParams: boolean;
}

export interface GisWidgetPropsMap {
  projection_earth: ProjectionEarthProps;
  projection_area_study: ProjectionAreaStudyProps;
  idw_surface: IdwSurfaceProps;
  variogram_curve: VariogramCurveProps;
}

export interface WidgetPropAdjustment {
  field: string;
  from: unknown;
  to: unknown;
  hint: string;
}

export interface WidgetAnchor<T extends GisWidgetId = GisWidgetId> {
  callId: string;
  widgetId: T;
  title: string;
  label: string;
  props: GisWidgetPropsMap[T];
  truth: string;
}

export interface GisWidgetInstance<T extends GisWidgetId = GisWidgetId> {
  callId: string;
  widgetId: T;
  title: string;
  props: GisWidgetPropsMap[T];
  caption?: string;
  summary: string;
  initialHeight: number;
  evidenceTier: Extract<EvidenceTier, 'local-authoritative'>;
}

export interface GisWidgetSpec<T extends GisWidgetId = GisWidgetId> {
  id: T;
  title: string;
  initialHeight: number;
  propHints: Record<string, string>;
  validateAndNormalize(raw: Record<string, unknown> | undefined): GisWidgetPropsMap[T];
  computeGroundTruthSummary(props: GisWidgetPropsMap[T]): string;
}

const VALID_WIDGET_IDS = new Set<string>(GIS_WIDGET_IDS);

export function isGisWidgetId(value: unknown): value is GisWidgetId {
  return typeof value === 'string' && VALID_WIDGET_IDS.has(value);
}

export function isGisWidgetInstance(value: unknown): value is GisWidgetInstance {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    isGisWidgetId(v.widgetId) &&
    typeof v.title === 'string' &&
    typeof v.summary === 'string' &&
    typeof v.initialHeight === 'number' &&
    v.evidenceTier === 'local-authoritative' &&
    typeof v.props === 'object' &&
    v.props !== null &&
    !Array.isArray(v.props)
  );
}
