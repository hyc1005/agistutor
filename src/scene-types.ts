import type { Geometry } from 'geojson';

/** [[west, south], [east, north]] in WGS84 degrees. */
export type Bounds = [[number, number], [number, number]];

export type FeatureRef = { layerId: string; featureId: string | number };

export type SceneLayerRef = { id: string; visible: boolean };

export type SceneLabel = { feature: FeatureRef; field: string };

export type ScenePendingField = { name: string; label: string };

export type SceneTable = {
  layerId: string;
  featureIds: (string | number)[];
  fields: string[];
  pendingFields?: ScenePendingField[];
};

/**
 * One teaching step. Stored in the course JSON exactly as specified in the
 * plan; the renderer derives everything else from it.
 */
export type LessonScene = {
  id: string;
  label: string;
  title: string;
  body: string;
  question?: string;
  observation?: string;
  map: {
    bounds?: Bounds;
    layers: SceneLayerRef[];
    focus?: FeatureRef[];
    labels?: SceneLabel[];
    fillPattern?: 'solid' | 'hatch';
  };
  table?: SceneTable;
  transition?: 'smooth' | 'instant';
};

export type GeometryKind = 'Point' | 'Polyline' | 'Polygon';

export type SceneField = { name: string; type: 'Text' | 'Double' };

/** Normalized GeoJSON feature: an id always exists and keeps its original type. */
export type SceneFeature = {
  id: string | number;
  kind: GeometryKind;
  geometry: Geometry;
  properties: Record<string, unknown>;
};

export type SavedFeature = {
  type: 'Feature';
  id: string | number;
  properties: Record<string, unknown>;
  geometry: Geometry;
};

export type SavedData = { type: 'FeatureCollection'; features: SavedFeature[] };

/** Persisted layer. Only this shape is written to localStorage. */
export type SavedLayer = { id: string; name: string; data: SavedData; colorSlot?: number };

/** Render-time layer: normalized features, field list and optional base colors. */
export type SceneLayer = {
  id: string;
  name: string;
  geometry: GeometryKind;
  fields: SceneField[];
  features: SceneFeature[];
  color?: { fill: string; stroke?: string };
  opacity?: number;
  outline?: { width: number; dasharray?: number[] };
};

export type SceneCamera =
  | { kind: 'bounds'; bounds: Bounds }
  | { kind: 'view'; center: [number, number]; zoom: number };

export type LegendTone =
  | 'polygon'
  | 'line'
  | 'point'
  | 'focus'
  | 'hatch'
  | 'buffer'
  | 'clip'
  | 'selection';

export type LegendItem = { tone: LegendTone; label: string; color?: string };

export type SceneTableColumn = { key: string; label: string; pending: boolean };

export type SceneTableRow = {
  ref: FeatureRef;
  title: string;
  values: Record<string, string>;
};

export type SceneTableModel = { columns: SceneTableColumn[]; rows: SceneTableRow[] };

export type SceneMapHandle = {
  getViewBounds(): Bounds | null;
  getZoom(): number;
  getCenter(): [number, number] | null;
  resetView(): void;
};

export type SceneMapVariant = 'campus' | 'custom';
