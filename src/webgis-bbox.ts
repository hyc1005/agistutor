import type { FeatureCollection, LineString, Polygon } from 'geojson';

/** Exact Liang-Barsky test: does segment [a, b] intersect axis-aligned box [minX, minY, maxX, maxY]? */
export function segmentIntersectsBbox(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  let t0 = 0;
  let t1 = 1;
  const checks: [number, number][] = [
    [-dx, ax - minX],
    [dx, maxX - ax],
    [-dy, ay - minY],
    [dy, maxY - ay],
  ];
  for (const [p, q] of checks) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const t = q / p;
      if (p < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return t0 <= t1;
}

/** Ray-casting point-in-ring test for when a zoomed-in BBOX lies completely inside a large polygon. */
export function pointInRing(px: number, py: number, ring: readonly (readonly number[])[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** Filter GeoJSON features intersecting a WGS84 bounding box (handles crossing edges & containing polygons). */
export function filterFeaturesByBbox<P extends Record<string, unknown>>(
  collection: FeatureCollection<Polygon | LineString, P>,
  bbox: [number, number, number, number],
): FeatureCollection<Polygon | LineString, P> {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  const features = collection.features.filter((feature) => {
    const geom = feature.geometry;
    const coords = geom.type === 'Polygon' ? geom.coordinates[0] ?? [] : geom.coordinates;
    if (coords.length === 0) return false;
    let fMinX = Infinity, fMaxX = -Infinity, fMinY = Infinity, fMaxY = -Infinity;
    for (const [lng, lat] of coords) {
      if (lng < fMinX) fMinX = lng;
      if (lng > fMaxX) fMaxX = lng;
      if (lat < fMinY) fMinY = lat;
      if (lat > fMaxY) fMaxY = lat;
    }
    if (fMaxX < minLng || fMinX > maxLng || fMaxY < minLat || fMinY > maxLat) return false;
    if (coords.some(([lng, lat]) => lng >= minLng && lng <= maxLng && lat >= minLat && lat <= maxLat)) return true;
    for (let i = 0; i < coords.length - 1; i++) {
      if (segmentIntersectsBbox(coords[i][0], coords[i][1], coords[i + 1][0], coords[i + 1][1], minLng, minLat, maxLng, maxLat)) {
        return true;
      }
    }
    if (geom.type === 'Polygon' && pointInRing((minLng + maxLng) / 2, (minLat + maxLat) / 2, coords)) {
      return true;
    }
    return false;
  });
  return { type: 'FeatureCollection', features };
}
