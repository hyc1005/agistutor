import type { StyleSpecification } from 'maplibre-gl';
import type { SceneFeature, SceneLayer } from './scene-types';
import { layerColor } from './scene-data';

export const COLORS = {
  paper: '#f1f2ea',
  building: '#b4bcb1',
  buildingOutline: '#879487',
  path: '#65726b',
  aed: '#a9352d',
  buffer: '#ae7128',
  clipped: '#17634e',
  focusFill: '#dbc785',
  focusOutline: '#765820',
  selection: '#b03a2e',
};

export const HATCH_IMAGE = 'agistutor-hatch';

export function createHatchImage() {
  const size = 12;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const color = (x + y) % size < 2 ? [138, 106, 47, 255] : [219, 199, 133, 255];
      data.set(color, (y * size + x) * 4);
    }
  }
  return { width: size, height: size, data };
}

const FOCUS_SOURCE = '__focus';
const SELECTION_SOURCE = '__selection';

export function featureCollectionOf(layer: SceneLayer) {
  return {
    type: 'FeatureCollection' as const,
    features: layer.features.map((feature) => featureOf(feature)),
  };
}

export function featureOf(feature: SceneFeature) {
  return {
    type: 'Feature' as const,
    ...(typeof feature.id === 'number' ? { id: feature.id } : {}),
    properties: { ...feature.properties, __ref: String(feature.id), __refType: typeof feature.id },
    geometry: feature.geometry,
  };
}

export function emptyCollection() {
  return { type: 'FeatureCollection' as const, features: [] as unknown[] };
}

export function buildStyle(layers: readonly SceneLayer[], attribution: string): StyleSpecification {
  const sources: Record<string, unknown> = {
    [FOCUS_SOURCE]: { type: 'geojson', data: emptyCollection() },
    [SELECTION_SOURCE]: { type: 'geojson', data: emptyCollection() },
  };
  const out: Record<string, unknown>[] = [
    { id: 'paper', type: 'background', paint: { 'background-color': COLORS.paper } },
  ];

  layers.forEach((layer, index) => {
    const color = layerColor(layer, index);
    const source = `src.${layer.id}`;
    sources[source] = { type: 'geojson', data: featureCollectionOf(layer), attribution };
    if (layer.geometry === 'Polygon') {
      out.push({
        id: `base.${layer.id}.fill`, type: 'fill', source,
        paint: { 'fill-color': color.fill, 'fill-outline-color': color.stroke ?? color.fill, 'fill-opacity': layer.opacity ?? 1 },
      });
      if (layer.outline) {
        out.push({
          id: `base.${layer.id}.outline`, type: 'line', source,
          paint: {
            'line-color': color.stroke ?? color.fill,
            'line-width': layer.outline.width,
            ...(layer.outline.dasharray ? { 'line-dasharray': layer.outline.dasharray } : {}),
          },
        });
      }
    } else if (layer.geometry === 'Polyline') {
      out.push({
        id: `base.${layer.id}.line`, type: 'line', source,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': color.fill, 'line-width': 1.8, 'line-opacity': 0.55 },
      });
    } else {
      out.push({
        id: `base.${layer.id}.circle`, type: 'circle', source,
        paint: {
          'circle-radius': 6, 'circle-color': color.fill,
          'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2,
        },
      });
    }
  });

  out.push(
    { id: 'focus.fill', type: 'fill', source: FOCUS_SOURCE, filter: ['==', ['geometry-type'], 'Polygon'], layout: { visibility: 'none' }, paint: { 'fill-color': COLORS.focusFill, 'fill-opacity': 1 } },
    { id: 'focus.pattern', type: 'fill', source: FOCUS_SOURCE, filter: ['==', ['geometry-type'], 'Polygon'], layout: { visibility: 'none' }, paint: { 'fill-pattern': HATCH_IMAGE } },
    { id: 'focus.line', type: 'line', source: FOCUS_SOURCE, layout: { visibility: 'none', 'line-join': 'round' }, paint: { 'line-color': COLORS.focusOutline, 'line-width': 2 } },
    { id: 'focus.circle', type: 'circle', source: FOCUS_SOURCE, filter: ['==', ['geometry-type'], 'Point'], layout: { visibility: 'none' }, paint: { 'circle-radius': 8, 'circle-color': COLORS.focusFill, 'circle-stroke-color': COLORS.focusOutline, 'circle-stroke-width': 2 } },
    { id: 'selection.line', type: 'line', source: SELECTION_SOURCE, layout: { 'line-join': 'round' }, paint: { 'line-color': COLORS.selection, 'line-width': 3.2 } },
    { id: 'selection.circle', type: 'circle', source: SELECTION_SOURCE, filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 10, 'circle-color': '#ffffff', 'circle-stroke-color': COLORS.selection, 'circle-stroke-width': 3 } },
  );

  return {
    version: 8,
    transition: { duration: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 250, delay: 0 },
    sources,
    layers: out,
  } as unknown as StyleSpecification;
}
