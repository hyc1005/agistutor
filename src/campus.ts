import type { Feature, FeatureCollection, LineString, Point, Polygon, Position } from 'geojson';

export const AED_CARTOGRAPHY_PROJECT_KEY = 'agistutor:cartography-aed-v1:project';
export const AED_PROJECT_KEY = 'agistutor:uc-davis-central-v1:project';

type CampusProperties = { kind: 'building' | 'path' | 'aed'; name: string };
export type Campus = FeatureCollection<Polygon | LineString, CampusProperties>;
export const CENTER: [number, number] = [-121.7484, 38.54025];
export const BOUNDS: [[number, number], [number, number]] = [[-121.752, 38.5374], [-121.745, 38.543]];
export const RADIUS = 300;
export type BuiltinLesson = 'aed' | 'building-area';
export const BUILDINGS = ['Walker Hall', 'Olson Hall'] as const;
export const ATTRIBUTION = '© OpenStreetMap contributors';
export const LAYERS = { buildings: 'Campus Buildings', paths: 'Campus Paths', aed: 'Training AED', buffer: 'AED 300 m', clip: 'Paths in Buffer' };
export const AED: Feature<Point, CampusProperties> = {
  type: 'Feature', id: 'training-aed-1', properties: { kind: 'aed', name: '教学假设 AED' },
  geometry: { type: 'Point', coordinates: CENTER },
};

export async function loadCampus(): Promise<Campus> {
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  const response = await fetch(`${base.endsWith('/') ? base : `${base}/`}data/uc-davis.geojson`);
  if (!response.ok) throw new Error('校园地图暂时无法载入。');
  return response.json();
}

export type RustLayer = {
  id: number; name: string; visible: boolean;
  selection?: number[];
  dataset: { geometry_type: string; fields?: { name: string; ty?: string }[]; features: unknown[] };
};
type Run = { tool: string; ok: boolean; params?: Record<string, unknown>; outputs?: string[] };
export type RustProject = {
  format: number; name: string; active_map: number;
  maps: { layers: RustLayer[] }[];
  gp_history: Run[];
};

const coord = ([x, y]: Position) => ({ x, y });

function layer(id: number, name: string, features: (Campus['features'][number] | typeof AED)[], type: string, color: number[], visible: boolean) {
  return {
    id, name, visible, transparency: 0, selection: [],
    dataset: {
      name, geometry_type: type, fields: [{ name: 'name', ty: 'Text' }],
      features: features.map(({ geometry, properties }, index) => ({
        id: index + 1,
        geometry: geometry.type === 'Point' ? { Point: coord(geometry.coordinates) }
          : geometry.type === 'Polygon' ? { Polygon: [geometry.coordinates.map(ring => ring.map(coord))] }
          : { Line: [geometry.coordinates.map(coord)] },
        attrs: [{ Text: properties.name }],
      })),
    },
    renderer: { Single: { fill: color, stroke: type === 'Polyline' ? color : [86, 99, 127, 255], stroke_width: type === 'Polyline' ? 2 : 1, size: type === 'Point' ? 10 : 0, marker: 'Circle' } },
    labels: { enabled: false, field: 'name', size: 12, color: [48, 44, 80, 255], halo: true, bold: false },
  };
}

export function seedProject(campus: Campus, lesson: BuiltinLesson = 'aed'): RustProject {
  const [lon, lat] = CENTER.map(value => value * Math.PI / 180);
  const map = {
    name: 'UC Davis', basemap: 'Paper',
    camera: { center: { x: lon * 6378137, y: Math.log(Math.tan(Math.PI / 4 + lat / 2)) * 6378137 }, res: 1.4, bearing: 0, pitch: 0 },
    graticule: false, next_layer_id: 4,
    layers: [
      ...(lesson === 'aed' ? [layer(3, LAYERS.aed, [AED], 'Point', [194, 55, 83, 255], false)] : []),
      layer(2, LAYERS.paths, campus.features.filter(f => f.properties.kind === 'path'), 'Polyline', [87, 115, 193, 255], lesson === 'building-area'),
      layer(1, LAYERS.buildings, campus.features.filter(f => f.properties.kind === 'building'), 'Polygon', [192, 204, 223, 255], true),
    ],
  };
  return { format: 1, name: lesson === 'building-area' ? 'AGISTutor · Building Area' : 'AGISTutor · UC Davis', maps: [map], active_map: 0, gp_history: [] };
}

export function parseProject(raw: string): RustProject | null {
  try {
    const data = JSON.parse(raw);
    if ((data?.format === 1 || data?.format === 2) && Array.isArray(data.maps?.[data.active_map]?.layers) && Array.isArray(data.gp_history)) return data;
  } catch { /* An unreadable snapshot is skipped. */ }
  return null;
}

export function buildingAreaEvidence(project: RustProject | null) {
  const buildings = project?.maps[project.active_map]?.layers.find(item => item.name === LAYERS.buildings && item.dataset.geometry_type === 'Polygon');
  const fields = buildings?.dataset.fields ?? [];
  const nameIndex = fields.findIndex(field => field.name === 'name');
  const areaIndex = fields.findIndex(field => field.name === 'area_km2');
  type Attributes = { attrs?: { Text?: unknown; Float?: unknown }[] };
  const areas = BUILDINGS.map(name => {
    const feature = buildings?.dataset.features.find(raw => (raw as Attributes)?.attrs?.[nameIndex]?.Text === name) as Attributes | undefined;
    const value = feature?.attrs?.[areaIndex]?.Float;
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
  });
  const selection = buildings?.selection ?? [];
  // RustGIS stores selected row indices, independently of feature IDs.
  const selectedNames = selection.flatMap(index => {
    if (!Number.isInteger(index) || index < 0) return [];
    const feature = buildings?.dataset.features[index] as Attributes | undefined;
    const name = feature?.attrs?.[nameIndex]?.Text;
    return typeof name === 'string' ? [name] : [];
  });
  return {
    walker: areas[0], olson: areas[1], complete: areas.every(value => value !== null),
    selectionComplete: selection.length === 2 && BUILDINGS.every(name => selectedNames.includes(name)),
  };
}

export function lessonEvidence(project: RustProject | null) {
  const layers = project?.maps[project.active_map]?.layers ?? [];
  const history = project?.gp_history ?? [];
  const output = (run: Run | undefined, type: string) =>
    run?.outputs?.find(name => layers.some(item => item.name === name && item.dataset.geometry_type === type && item.dataset.features.length > 0));
  const bufferIndex = history.findLastIndex(run => run.ok && run.tool === 'Buffer'
    && run.params?.input === LAYERS.aed && run.params.distance === RADIUS
    && run.params.units === 'Meters' && !!output(run, 'Polygon'));
  const buffer = output(history[bufferIndex], 'Polygon');
  const clipOutput = buffer ? output(history.slice(bufferIndex + 1).findLast(run => run.ok && run.tool === 'Clip'
    && run.params?.input === LAYERS.paths && run.params.clip === buffer && !!output(run, 'Polyline')), 'Polyline') : undefined;
  return {
    layers: [LAYERS.buildings, LAYERS.paths, LAYERS.aed].filter(name => layers.some(item => item.name === name && item.visible)),
    buffer, clip: !!clipOutput, clipOutput,
  };
}
