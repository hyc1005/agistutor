import { useId, useMemo } from 'react';
import type { Geometry, Position } from 'geojson';
import type { Bounds, FeatureRef, LessonScene, SceneLayer } from './scene-types';
import { bboxOfLayers, labelAnchor, layerColor, refKey, resolveRef } from './scene-data';
import { COLORS } from './scene-style';

type Props = {
  layers: SceneLayer[];
  scene: LessonScene;
  bounds: Bounds | null;
  selected: FeatureRef | null;
  lineOpacity?: Record<string, number>;
  attribution: string;
};

const WIDTH = 640;
const HEIGHT = 440;

function mercator(lat: number) {
  return Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
}

function projector(bounds: Bounds) {
  const [[west, south], [east, north]] = bounds;
  const spanX = Math.max(1e-9, east - west);
  const spanY = Math.max(1e-9, mercator(north) - mercator(south));
  const scale = Math.min(WIDTH / spanX, HEIGHT / spanY);
  const offsetX = (WIDTH - spanX * scale) / 2;
  const offsetY = (HEIGHT - spanY * scale) / 2;
  const top = mercator(north);
  return (position: Position): [number, number] => [
    offsetX + (position[0] - west) * scale,
    offsetY + (top - mercator(position[1])) * scale,
  ];
}

function ringPath(ring: Position[], project: (position: Position) => [number, number]) {
  return ring.map((point, index) => {
    const [x, y] = project(point);
    return `${index ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ') + 'Z';
}

function geometryPath(geometry: Geometry, project: (position: Position) => [number, number]) {
  switch (geometry.type) {
    case 'Polygon': return geometry.coordinates.map((ring) => ringPath(ring, project)).join(' ');
    case 'MultiPolygon': return geometry.coordinates.flatMap((polygon) => polygon.map((ring) => ringPath(ring, project))).join(' ');
    case 'LineString': return geometry.coordinates.map((point, index) => {
      const [x, y] = project(point);
      return `${index ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    case 'MultiLineString': return geometry.coordinates.map((line) => line.map((point, index) => {
      const [x, y] = project(point);
      return `${index ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ')).join(' ');
    default: return '';
  }
}

function geometryKind(geometry: Geometry) {
  return geometry.type === 'Point' || geometry.type === 'MultiPoint' ? 'point'
    : geometry.type === 'Polygon' || geometry.type === 'MultiPolygon' ? 'polygon' : 'line';
}

/**
 * Vector fallback drawn from the same scene configuration. It follows the
 * current scene bounds and layer visibility, so it is not a fixed campus view.
 */
export function SceneFallback({ layers, scene, bounds, selected, lineOpacity = {}, attribution }: Props) {
  const hatch = useId();
  const paper = useId();

  const frame = useMemo(() => {
    const fallback = bounds ?? bboxOfLayers(layers);
    if (!fallback) return null;
    const [[west, south], [east, north]] = fallback;
    if (!(east > west) || !(north > south)) return null;
    return { bounds: fallback, project: projector(fallback) };
  }, [bounds, layers]);

  const visibility = new Map(scene.map.layers.map((ref) => [ref.id, ref.visible]));
  const focusRefs = scene.map.focus ?? [];
  const focusKeys = new Set(focusRefs.map((ref) => refKey(ref)));
  const selectedKey = selected ? refKey(selected) : '';
  const hasFocus = focusRefs.length > 0;
  const pattern = scene.map.fillPattern === 'hatch';

  if (!frame) {
    return <div className="map-fallback"><p className="scene-placeholder">当前数据没有可绘制的范围。</p></div>;
  }

  const drawable = layers.filter((layer) => visibility.get(layer.id));
  const selectedHit = selected ? resolveRef(layers, selected) : null;

  return <div className="map-fallback">
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`${scene.title}（备用地图）`}>
      <defs>
        <pattern id={hatch} patternUnits="userSpaceOnUse" width="12" height="12">
          <rect width="12" height="12" fill={COLORS.focusFill} />
          <path d="M-3 3L3 -3M0 12L12 0M9 15L15 9" stroke="#8a6a2f" strokeWidth="1.7" fill="none" />
        </pattern>
        <clipPath id={paper}><rect width={WIDTH} height={HEIGHT} /></clipPath>
      </defs>
      <rect width={WIDTH} height={HEIGHT} fill={COLORS.paper} />
      <g clipPath={`url(#${paper})`}>
        {drawable.map((layer) => layer.features.map((feature) => {
          const color = layerColor(layer, layers.indexOf(layer));
          const kind = geometryKind(feature.geometry);
          const dim = (hasFocus && !focusKeys.has(refKey({ layerId: layer.id, featureId: feature.id }))) ? 0.4 : 1;
          if (kind === 'polygon') {
            return <path key={`${layer.id}:${String(feature.id)}`} d={geometryPath(feature.geometry, frame.project)}
              fill={color.fill} stroke={color.stroke ?? color.fill}
              strokeWidth={layer.outline?.width ?? 0.8} strokeDasharray={layer.outline?.dasharray?.join(' ')} fillRule="evenodd" fillOpacity={dim * (layer.opacity ?? 1)} />;
          }
          if (kind === 'line') {
            return <path key={`${layer.id}:${String(feature.id)}`} d={geometryPath(feature.geometry, frame.project)}
              fill="none" stroke={color.fill} strokeWidth="1.6" strokeOpacity={dim * (lineOpacity[layer.id] ?? 0.75)} />;
          }
          const anchor = labelAnchor(feature);
          if (!anchor) return null;
          const [x, y] = frame.project(anchor);
          return <circle key={`${layer.id}:${String(feature.id)}`} cx={x} cy={y} r="5.5" fill={color.fill} stroke="#ffffff" strokeWidth="2" opacity={dim} />;
        }))}

        {focusRefs.map((ref) => {
          const hit = resolveRef(layers, ref);
          if (!hit || !visibility.get(hit.layer.id)) return null;
          const kind = geometryKind(hit.feature.geometry);
          if (kind === 'point') {
            const anchor = labelAnchor(hit.feature);
            if (!anchor) return null;
            const [x, y] = frame.project(anchor);
            return <circle key={`focus:${refKey(ref)}`} cx={x} cy={y} r="8" fill={COLORS.focusFill} stroke={COLORS.focusOutline} strokeWidth="2" />;
          }
          return <path key={`focus:${refKey(ref)}`} d={geometryPath(hit.feature.geometry, frame.project)}
            fill={kind === 'polygon' ? (pattern ? `url(#${hatch})` : COLORS.focusFill) : 'none'}
            stroke={COLORS.focusOutline} strokeWidth="2.4" fillRule="evenodd" />;
        })}

        {selectedHit && visibility.get(selectedHit.layer.id) && (() => {
          const kind = geometryKind(selectedHit.feature.geometry);
          if (kind === 'point') {
            const anchor = labelAnchor(selectedHit.feature);
            if (!anchor) return null;
            const [x, y] = frame.project(anchor);
            return <circle cx={x} cy={y} r="10" fill="#ffffff" stroke={COLORS.selection} strokeWidth="3" />;
          }
          return <path d={geometryPath(selectedHit.feature.geometry, frame.project)} fill={kind === 'polygon' ? 'none' : 'none'}
            stroke={COLORS.selection} strokeWidth="3.2" fillRule="evenodd" />;
        })()}
      </g>

      {(scene.map.labels ?? []).map((item) => {
        const hit = resolveRef(layers, item.feature);
        if (!hit || !visibility.get(hit.layer.id)) return null;
        const anchor = labelAnchor(hit.feature);
        if (!anchor) return null;
        const [x, y] = frame.project(anchor);
        const text = String(hit.feature.properties[item.field] ?? hit.feature.id);
        const width = Math.min(220, text.length * 7.4 + 14);
        return <g key={`label:${refKey(item.feature)}`}>
          <line x1={x} y1={y} x2={x} y2={y - 10} stroke={COLORS.focusOutline} />
          <rect x={x - width / 2} y={y - 32} width={width} height="23" rx="3" fill="#fffffff5" stroke={COLORS.focusOutline} />
          <text x={x} y={y - 16} textAnchor="middle" fill="#443619" fontFamily="system-ui, sans-serif" fontSize="12" fontWeight="700">{text}</text>
        </g>;
      })}
    </svg>
    <span className="map-fallback-badge">备用地图 · 交互地图不可用</span>
    <span className="map-credit">{attribution}</span>
  </div>;
}
