import { useEffect, useState } from 'react';
import type { Feature, FeatureCollection, LineString, Polygon } from 'geojson';
import { loadCampus, type Campus } from './campus';

export type LabelDir = 'left' | 'right' | 'top';

export interface ProjectedLandmark {
  id: string;
  name: string;
  shortName: string;
  labelDir: LabelDir;
  x: number;
  y: number;
  lng: number;
  lat: number;
  feature: Feature<Polygon, { kind: 'building' | 'path' | 'aed'; name: string }>;
}

export interface RealCampusWebgis {
  raw: Campus;
  buildingsPath: string;
  pathsPath: string;
  landmarks: ProjectedLandmark[];
  buildingCount: number;
  pathCount: number;
  totalFeatures: number;
  /** [minLng, minLat, maxLng, maxLat] */
  bounds: [number, number, number, number];
  /** Convert 0..400 SVG viewport rect into real WGS84 [minLng, minLat, maxLng, maxLat]. */
  svgRectToBbox: (x: number, y: number, w: number, h: number) => [number, number, number, number];
}

const FEATURED_LANDMARKS: readonly { match: string; shortName: string; labelDir: LabelDir }[] = [
  { match: 'Walker Hall', shortName: 'Walker Hall', labelDir: 'right' },
  { match: 'Olson Hall', shortName: 'Olson Hall', labelDir: 'left' },
  { match: 'Wellman Hall', shortName: 'Wellman Hall', labelDir: 'top' },
  { match: 'Sproul Hall', shortName: 'Sproul Hall', labelDir: 'right' },
  { match: 'Everson Hall', shortName: 'Everson Hall', labelDir: 'right' },
  { match: 'Veihmeyer Hall', shortName: 'Veihmeyer Hall', labelDir: 'right' },
];

let cachedPromise: Promise<RealCampusWebgis> | null = null;

/** Standard EPSG:3857 Web Mercator forward & inverse math (immune to RFC 7946 winding order). */
const toMercX = (lng: number) => (lng * Math.PI) / 180;
const toMercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const fromMercX = (mx: number) => (mx * 180) / Math.PI;
const fromMercY = (my: number) => ((2 * Math.atan(Math.exp(my)) - Math.PI / 2) * 180) / Math.PI;

function polygonCentroidLngLat(poly: Polygon): [number, number] {
  const ring = poly.coordinates[0] ?? [];
  if (!ring.length) return [-121.7484, 38.54025];
  let sumLng = 0;
  let sumLat = 0;
  for (const [lng, lat] of ring) {
    sumLng += lng;
    sumLat += lat;
  }
  return [sumLng / ring.length, sumLat / ring.length];
}

function buildRealCampusWebgis(campus: Campus): RealCampusWebgis {
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;

  for (const feature of campus.features) {
    const geom = feature.geometry;
    const rings = geom.type === 'Polygon' ? geom.coordinates : [geom.coordinates];
    for (const ring of rings) {
      for (const [lng, lat] of ring) {
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
    }
  }

  const minMx = toMercX(minLng);
  const maxMx = toMercX(maxLng);
  const minMy = toMercY(minLat);
  const maxMy = toMercY(maxLat);

  const pad = 16;
  const span = 400 - pad * 2;
  const mercW = maxMx - minMx || 1;
  const mercH = maxMy - minMy || 1;
  const scale = Math.min(span / mercW, span / mercH);
  const offsetX = pad + (span - mercW * scale) / 2;
  const offsetY = pad + (span - mercH * scale) / 2;

  const project = (lng: number, lat: number): [number, number] => [
    offsetX + (toMercX(lng) - minMx) * scale,
    offsetY + (maxMy - toMercY(lat)) * scale,
  ];

  const invert = (x: number, y: number): [number, number] => [
    fromMercX(minMx + (x - offsetX) / scale),
    fromMercY(maxMy - (y - offsetY) / scale),
  ];

  const buildingParts: string[] = [];
  const pathParts: string[] = [];
  let buildingCount = 0;
  let pathCount = 0;

  const landmarks: ProjectedLandmark[] = [];
  const seenNames = new Set<string>();

  for (const feature of campus.features) {
    const geom = feature.geometry;
    if (geom.type === 'Polygon') {
      buildingCount++;
      for (const ring of geom.coordinates) {
        if (ring.length < 3) continue;
        const pts = ring.map(([lng, lat]) => {
          const [px, py] = project(lng, lat);
          return `${px.toFixed(1)},${py.toFixed(1)}`;
        });
        buildingParts.push(`M${pts[0]}L${pts.slice(1).join('L')}Z`);
      }

      const name = feature.properties?.name ?? '';
      const spec = FEATURED_LANDMARKS.find((item) => item.match === name);
      if (spec && !seenNames.has(name)) {
        seenNames.add(name);
        const [lng, lat] = polygonCentroidLngLat(geom);
        const [px, py] = project(lng, lat);
        landmarks.push({
          id: String(feature.id ?? name),
          name,
          shortName: spec.shortName,
          labelDir: spec.labelDir,
          x: px,
          y: py,
          lng,
          lat,
          feature: feature as Feature<Polygon, { kind: 'building' | 'path' | 'aed'; name: string }>,
        });
      }
    } else if (geom.type === 'LineString') {
      pathCount++;
      if (geom.coordinates.length >= 2) {
        const pts = geom.coordinates.map(([lng, lat]) => {
          const [px, py] = project(lng, lat);
          return `${px.toFixed(1)},${py.toFixed(1)}`;
        });
        pathParts.push(`M${pts[0]}L${pts.slice(1).join('L')}`);
      }
    }
  }

  const svgRectToBbox = (x: number, y: number, w: number, h: number): [number, number, number, number] => {
    const [nwLng, nwLat] = invert(x, y);
    const [seLng, seLat] = invert(x + w, y + h);
    return [
      Math.min(nwLng, seLng),
      Math.min(nwLat, seLat),
      Math.max(nwLng, seLng),
      Math.max(nwLat, seLat),
    ];
  };

  return {
    raw: campus,
    buildingsPath: buildingParts.join(' '),
    pathsPath: pathParts.join(' '),
    landmarks,
    buildingCount,
    pathCount,
    totalFeatures: campus.features.length,
    bounds: [minLng, minLat, maxLng, maxLat],
    svgRectToBbox,
  };
}

export function loadRealCampusWebgis(): Promise<RealCampusWebgis> {
  if (!cachedPromise) {
    cachedPromise = loadCampus().then(buildRealCampusWebgis);
  }
  return cachedPromise;
}

export function useRealCampusWebgis() {
  const [data, setData] = useState<RealCampusWebgis | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadRealCampusWebgis()
      .then((result) => {
        if (active) setData(result);
      })
      .catch(() => {
        if (active) setError('真实校园 GeoJSON 暂时无法载入。');
      });
    return () => {
      active = false;
    };
  }, []);

  return { data, error };
}

/** Filter real GeoJSON features intersecting a WGS84 bounding box. */
export function filterCampusByBbox(
  campus: Campus,
  bbox: [number, number, number, number],
): FeatureCollection<Polygon | LineString, { kind: 'building' | 'path' | 'aed'; name: string }> {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  const features = campus.features.filter((feature) => {
    const geom = feature.geometry;
    const coords = geom.type === 'Polygon' ? geom.coordinates[0] ?? [] : geom.coordinates;
    return coords.some(([lng, lat]) => lng >= minLng && lng <= maxLng && lat >= minLat && lat <= maxLat);
  });
  return { type: 'FeatureCollection', features };
}

/** Trigger a real .geojson file download in the browser. */
export function downloadGeoJson(collection: FeatureCollection, filename: string) {
  const blob = new Blob([JSON.stringify(collection, null, 2)], { type: 'application/geo+json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
