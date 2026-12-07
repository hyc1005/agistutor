import type { RustProject } from './custom-course';

export type ProjectionKind = 'mercator' | 'equal-earth' | 'lonlat' | 'other' | 'empty';

export type ProjectionDescriptor = {
  kind: ProjectionKind;
  label: string;
  rawText: string;
};

/**
 * Parse RustGIS `map.projection` serde output.
 * RustGIS serializes default WebMercator as the string `"WebMercator"`,
 * while non-default projections serialize as tagged objects such as:
 *   - `{ "Epsg": 8857 }` or `{ "Epsg": "EPSG:8857" }`
 *   - `{ "Proj": "+proj=eqearth +lon_0=0 +x_0=0 +y_0=0 +datum=WGS84 +units=m +no_defs" }`
 *   - `{ "LonLat": ... }` or `"LonLat"`
 */
export function describeProjection(raw: unknown): ProjectionDescriptor {
  if (raw === null || raw === undefined) {
    return { kind: 'empty', label: 'Web 墨卡托 (默认)', rawText: '' };
  }

  let text = '';
  if (typeof raw === 'string') {
    text = raw.trim();
  } else if (typeof raw === 'number') {
    text = `EPSG:${raw}`;
  } else if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if ('Epsg' in obj) {
      text = `EPSG:${String(obj.Epsg)}`;
    } else if ('Proj' in obj) {
      text = String(obj.Proj ?? '');
    } else if ('LonLat' in obj) {
      text = 'LonLat (EPSG:4326)';
    } else {
      try {
        text = JSON.stringify(raw);
      } catch {
        text = String(raw);
      }
    }
  } else {
    text = String(raw);
  }

  if (!text) {
    return { kind: 'empty', label: 'Web 墨卡托 (默认)', rawText: '' };
  }

  // Equal Earth: EPSG:8857, +proj=eqearth, EqualEarth, "Equal Earth"
  if (/\b8857\b|eqearth|equal[\s_-]*earth/i.test(text)) {
    return { kind: 'equal-earth', label: 'Equal Earth 等积投影 (EPSG:8857)', rawText: text };
  }

  // Web Mercator: WebMercator, EPSG:3857 / 900913 / 102100, +proj=merc
  if (/mercator|\+proj=merc\b|\b(3857|900913|102100|102113)\b/i.test(text)) {
    return { kind: 'mercator', label: 'Web 墨卡托 (EPSG:3857)', rawText: text };
  }

  // Geographic WGS84 / Plate Carree
  if (/lonlat|equirectangular|\+proj=eqc\b|\b4326\b/i.test(text)) {
    return { kind: 'lonlat', label: '经纬度 WGS84 (EPSG:4326)', rawText: text };
  }

  if (/robinson|\+proj=robin\b/i.test(text)) {
    return { kind: 'other', label: 'Robinson 投影', rawText: text };
  }
  if (/mollweide|\+proj=moll\b/i.test(text)) {
    return { kind: 'other', label: 'Mollweide 投影', rawText: text };
  }
  if (/albers|\+proj=aea\b/i.test(text)) {
    return { kind: 'other', label: 'Albers 等面积圆锥投影', rawText: text };
  }
  if (/eckert|\+proj=eck4\b/i.test(text)) {
    return { kind: 'other', label: 'Eckert IV 投影', rawText: text };
  }

  return { kind: 'other', label: text.length > 42 ? `${text.slice(0, 42)}…` : text, rawText: text };
}

export function checkProjectionStep(_step: number, project: RustProject | null): string | null {
  if (!project || !Array.isArray(project.maps) || project.maps.length === 0) {
    return '尚未收到 RustGIS 工程快照，请稍等地图加载完成后再点击检查。';
  }
  const activeIdx = typeof project.active_map === 'number' && project.maps[project.active_map] ? project.active_map : 0;
  const map = project.maps[activeIdx] as { projection?: unknown } | undefined;
  const info = describeProjection(map?.projection);

  if (info.kind === 'equal-earth') {
    return null;
  }
  if (info.kind === 'empty' || info.kind === 'mercator') {
    return '当前地图仍为 Web 墨卡托投影。请点击底部坐标系名称，选择“Equal Earth 等积投影”并点击“应用”，再点击检查。';
  }
  return `当前识别到的投影为「${info.label}」，请切换为“Equal Earth 等积投影”并点击“应用”后再检查。`;
}
