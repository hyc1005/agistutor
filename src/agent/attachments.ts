import type { AgentAttachment } from './types';

export interface SpatialUploadRecord {
  fileName: string;
  layerKey: string;
  fingerprint: string;
}

/** Fast deterministic FNV-1a 32-bit hex hash for duplicate detection. */
export function fastContentHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function buildFileFingerprint(name: string, size: number, contentSample: string): string {
  return `${name.toLowerCase()}|${size}|${fastContentHash(contentSample.slice(0, 65536))}`;
}

export function normalizeLayerKey(name: string): string {
  return name
    .trim()
    .replace(/\.(geo)?json$|\.(kml|gpx|csv|wkt|topojson|tiff?|asc|dem)$/i, '')
    .toLowerCase();
}

export function isBinaryRasterFile(fileName: string): boolean {
  return /\.(tiff?)$/i.test(fileName.trim());
}

export function isTextRasterFile(fileName: string): boolean {
  return /\.(asc|dem)$/i.test(fileName.trim());
}

export function isRasterFile(fileName: string): boolean {
  return isBinaryRasterFile(fileName) || isTextRasterFile(fileName);
}

/**
 * Determine whether an uploaded file belongs on the RustGIS map canvas
 * (spatial vector/raster data) vs. the Agent conversation context (docs/images).
 */
export function isSpatialFile(fileName: string, textContent?: string): boolean {
  const lower = fileName.trim().toLowerCase();
  if (/\.(geojson|kml|gpx|wkt|topojson|tiff?|asc|dem)$/.test(lower)) {
    return true;
  }
  if (lower.endsWith('.json') && textContent) {
    try {
      const parsed = JSON.parse(textContent) as { type?: unknown };
      if (
        parsed &&
        typeof parsed.type === 'string' &&
        [
          'FeatureCollection',
          'Feature',
          'Point',
          'MultiPoint',
          'LineString',
          'MultiLineString',
          'Polygon',
          'MultiPolygon',
          'GeometryCollection',
          'Topology',
        ].includes(parsed.type)
      ) {
        return true;
      }
    } catch {
      return false;
    }
  }
  if (lower.endsWith('.csv') && textContent) {
    const firstLine = textContent.split(/\r?\n/, 1)[0]?.toLowerCase() ?? '';
    const hasLon = /(^|,|\s)(lon|lng|longitude|x|经度)(,|\s|$)/.test(firstLine);
    const hasLat = /(^|,|\s)(lat|latitude|y|纬度)(,|\s|$)/.test(firstLine);
    return hasLon && hasLat;
  }
  return false;
}

/**
 * Prevent duplicate imports into RustGIS by checking both:
 * 1) Current RustGIS project layer names (including layers uploaded directly inside RustGIS UI)
 * 2) Previously imported file fingerprints in this session
 */
export function findDuplicateRustGisLayer(
  fileName: string,
  fingerprint: string,
  existingLayerNames: string[],
  uploadedRecords: SpatialUploadRecord[],
): string | null {
  const targetKey = normalizeLayerKey(fileName);
  const byFingerprint = uploadedRecords.find((r) => r.fingerprint === fingerprint);
  if (byFingerprint) {
    const stillExists = existingLayerNames.some(
      (n) => normalizeLayerKey(n) === byFingerprint.layerKey,
    );
    if (stillExists) return byFingerprint.fileName;
  }
  const byName = existingLayerNames.find((n) => normalizeLayerKey(n) === targetKey);
  return byName ?? null;
}

export function findDuplicateAttachment(
  fingerprint: string,
  existing: AgentAttachment[],
): AgentAttachment | undefined {
  return existing.find((a) => a.fingerprint === fingerprint);
}
