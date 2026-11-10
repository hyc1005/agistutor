import { useEffect, useRef, useState } from 'react';
import buffer from '@turf/buffer';
import { Map, ScaleControl, setWorkerUrl, type StyleSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import type { FeatureCollection, LineString, Position } from 'geojson';
import 'maplibre-gl/dist/maplibre-gl.css';
import { CampusPreview, defaultLayers } from './CampusPreview';
import { AED, ATTRIBUTION, BOUNDS, CENTER, RADIUS, type Campus } from './campus';

const color = { building: '#b4bcb1', path: '#65726b', aed: '#a9352d', buffer: '#ae7128', clipped: '#17634e' };
const MIN_ZOOM = 14;
const MAX_ZOOM = 18.5;
const layerOptions = [['aed', '点 · AED'], ['paths', '线 · 步道'], ['buildings', '面 · 建筑']] as const;
setWorkerUrl(workerUrl);

function pathsInBuffer(campus: Campus): FeatureCollection<LineString> {
  const yMetres = 111195;
  const xMetres = yMetres * Math.cos(CENTER[1] * Math.PI / 180);
  const segments: FeatureCollection<LineString> = { type: 'FeatureCollection', features: [] };
  const pointAt = (start: Position, end: Position, t: number) => [start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t];
  for (const { geometry } of campus.features) {
    if (geometry.type !== 'LineString') continue;
    for (let i = 1; i < geometry.coordinates.length; i++) {
      const start = geometry.coordinates[i - 1], end = geometry.coordinates[i];
      const x = (start[0] - CENTER[0]) * xMetres, y = (start[1] - CENTER[1]) * yMetres;
      const dx = (end[0] - start[0]) * xMetres, dy = (end[1] - start[1]) * yMetres;
      const lengthSquared = dx * dx + dy * dy;
      if (!lengthSquared) continue;
      const closest = -(x * dx + y * dy) / lengthSquared;
      const remaining = RADIUS ** 2 - (x + closest * dx) ** 2 - (y + closest * dy) ** 2;
      if (remaining <= 0) continue;
      const half = Math.sqrt(remaining / lengthSquared);
      const enter = Math.max(0, closest - half), leave = Math.min(1, closest + half);
      if (enter < leave) segments.features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [pointAt(start, end, enter), pointAt(start, end, leave)] } });
    }
  }
  return segments;
}

function mapStyle(campus: Campus): StyleSpecification {
  const source = { type: 'geojson' as const, data: campus, attribution: ATTRIBUTION };
  return {
    version: 8,
    transition: { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420, delay: 0 },
    sources: {
      campus: source,
      aed: { type: 'geojson', data: AED },
      buffer: { type: 'geojson', data: buffer(AED, RADIUS, { units: 'meters', steps: 32 })! },
      clipped: { type: 'geojson', data: pathsInBuffer(campus) },
    },
    layers: [
      { id: 'base', type: 'background', paint: { 'background-color': '#f1f2ea' } },
      { id: 'buildings', type: 'fill', source: 'campus', filter: ['==', ['get', 'kind'], 'building'], paint: { 'fill-color': color.building, 'fill-outline-color': '#879487' } },
      { id: 'buffer', type: 'fill', source: 'buffer', paint: { 'fill-color': color.buffer, 'fill-opacity': 0 } },
      { id: 'buffer-line', type: 'line', source: 'buffer', paint: { 'line-color': color.buffer, 'line-width': 2, 'line-dasharray': [2, 1.5], 'line-opacity': 0 } },
      { id: 'paths', type: 'line', source: 'campus', filter: ['==', ['get', 'kind'], 'path'], paint: { 'line-color': color.path, 'line-width': 1.8, 'line-opacity': 0.55 } },
      { id: 'clipped', type: 'line', source: 'clipped', layout: { 'line-cap': 'round' }, paint: { 'line-color': color.clipped, 'line-width': 3, 'line-opacity': 0 } },
      { id: 'aed', type: 'circle', source: 'aed', paint: { 'circle-radius': 6, 'circle-color': color.aed, 'circle-stroke-color': 'white', 'circle-stroke-width': 2, 'circle-opacity': 0, 'circle-stroke-opacity': 0 } },
    ],
  };
}

export default function ConceptMap({ campus, scene, replay = 0, thumbnail = false }: { campus: Campus; scene: number; replay?: number; thumbnail?: boolean }) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<Map | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [layerVisibility, setLayerVisibility] = useState(defaultLayers);
  const layers = scene === 1 ? layerVisibility : defaultLayers;

  useEffect(() => {
    if (!ready || failed) return;
    for (const [id] of layerOptions) {
      map.current?.setLayoutProperty(id, 'visibility', layers[id] ? 'visible' : 'none');
    }
  }, [ready, failed, layers]);

  useEffect(() => {
    try {
      const instance = new Map({
        container: element.current!, style: mapStyle(campus), bounds: BOUNDS, fitBoundsOptions: { padding: 32 },
        minZoom: MIN_ZOOM, maxZoom: MAX_ZOOM, maxBounds: [[-121.766, 38.525], [-121.731, 38.556]],
        attributionControl: false, dragRotate: false, pitchWithRotate: false,
      });
      instance.touchZoomRotate.disableRotation();
      instance.addControl(new ScaleControl({ unit: 'metric', maxWidth: 95 }), 'bottom-left');
      instance.on('zoom', () => setZoom(instance.getZoom()));
      map.current = instance;
      instance.once('load', () => setReady(true));
      instance.on('error', () => setFailed(true));
      return () => { instance.remove(); map.current = null; };
    } catch { setFailed(true); }
  }, [campus]);

  const [reset, setReset] = useState(0);
  useEffect(() => {
    const instance = map.current;
    if (!instance || !ready || failed) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    instance.setPaintProperty('buffer', 'fill-opacity', scene >= 2 ? 0.18 : 0);
    instance.setPaintProperty('buffer-line', 'line-opacity', scene >= 2 ? 0.9 : 0);
    instance.setPaintProperty('aed', 'circle-opacity', scene >= 1 ? 1 : 0);
    instance.setPaintProperty('aed', 'circle-stroke-opacity', scene >= 1 ? 1 : 0);
    instance.setPaintProperty('paths', 'line-opacity', [0.55, 0.9, 0.45, 0.28][scene]);
    instance.setPaintProperty('clipped', 'line-opacity', scene === 3 ? 1 : 0);
    const camera = instance.cameraForBounds(BOUNDS, { padding: thumbnail ? 28 : 40 });
    if (camera?.zoom === undefined) return;
    instance.easeTo({ center: scene ? CENTER : camera.center, zoom: camera.zoom + [0, 0.6, -0.08, -0.08][scene], duration: reduced ? 0 : 950, easing: t => t * t * (3 - 2 * t) });
  }, [ready, failed, scene, replay, reset, thumbnail]);

  return <div className={`map-visual${thumbnail ? ' map-thumbnail' : ''}`} aria-label={thumbnail ? '样课地图预览' : '概念讲解地图'} role="region">
    <div className="map-canvas" ref={element} />
    {(!ready || failed) && <div className="map-fallback"><CampusPreview campus={campus} scene={scene} layers={layers} /></div>}
    <div className="map-location">UC Davis <span>美国加州戴维斯 · 中央教学区</span></div>
    {ready && !failed && <div className="map-tools" aria-label="地图缩放">
      <button aria-label="放大地图" disabled={zoom >= MAX_ZOOM - 0.01} onClick={() => map.current?.zoomIn()}>+</button>
      <button aria-label="缩小地图" disabled={zoom <= MIN_ZOOM + 0.01} onClick={() => map.current?.zoomOut()}>−</button>
      <button aria-label="回到当前视图" onClick={() => setReset(value => value + 1)}>⌖</button>
    </div>}
    {scene > 0 && <div className="map-guide">
      {scene === 1 && <fieldset className="layer-controls"><legend>图层显示</legend>
        {layerOptions.map(([id, label]) => <label key={id}>
          <input type="checkbox" checked={layers[id]} onChange={event => setLayerVisibility({ ...layers, [id]: event.currentTarget.checked })} />{label}
        </label>)}
      </fieldset>}
      <ul className="map-key">
        <li><i className="key-aed" />教学假设 AED</li>
        {scene === 1 && <><li><i className="key-path" />步道</li><li><i className="key-building" />建筑轮廓</li></>}
        {scene >= 2 && <li><i className="key-buffer" />300 米缓冲区</li>}
        {scene === 3 && <li><i className="key-clip" />裁剪后保留的步道</li>}
      </ul>
    </div>}
    <a className="map-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">{ATTRIBUTION}</a>
  </div>;
}
