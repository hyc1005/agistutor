import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Map as MapLibreMap, LngLat, Marker, ScaleControl, setWorkerUrl, type GeoJSONSource, type MapMouseEvent } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import type {
  Bounds, FeatureRef, LegendItem, LessonScene, SceneCamera, SceneLayer, SceneMapHandle,
} from './scene-types';
import { bboxOfLayers, cameraKey, displayName, labelAnchor, refKey, resolveRef, tableModel } from './scene-data';
import { HATCH_IMAGE, buildStyle, createHatchImage, featureCollectionOf, featureOf } from './scene-style';
import { SceneFallback } from './scene-fallback';
import { UiTooltip } from './ui/Tooltip';
import { SceneTable, tableRowKey } from './scene-table';

setWorkerUrl(workerUrl);

const CAMPUS_MAX_BOUNDS: Bounds = [[-121.766, 38.525], [-121.731, 38.556]];
const REDUCE_MOTION = '(prefers-reduced-motion: reduce)';
const NO_LINE_OPACITY: Record<string, number> = {};
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);
const MIN_ZOOM = 14;
const MAX_ZOOM = 18.5;
const CUSTOM_MIN_ZOOM = 2;
const CUSTOM_MAX_ZOOM = 20;

type Props = {
  layers: SceneLayer[];
  scene: LessonScene;
  camera?: SceneCamera | null;
  variant?: 'campus' | 'custom';
  padding?: number;
  bottomInset?: number;
  legend?: LegendItem[];
  toggles?: string[];
  lineOpacity?: Record<string, number>;
  thumbnail?: boolean;
  authorMode?: boolean;
  picking?: boolean;
  attribution?: string;
  attributionHref?: string;
  dataVersion?: string;
  onToggleFocus?: (ref: FeatureRef) => void;
  onSelectRow?: (ref: FeatureRef | null) => void;
  onStatus?: (status: { ready: boolean; failed: boolean }) => void;
  ref?: React.Ref<SceneMapHandle>;
};

function padFor(padding: number, bottomInset: number) {
  return { top: padding, right: padding, bottom: padding + bottomInset, left: padding };
}

function featureOfRefs(layers: SceneLayer[], refs: readonly FeatureRef[]) {
  return refs.flatMap((ref) => {
    const hit = resolveRef(layers, ref);
    return hit ? [featureOf({ ...hit.feature, id: ref.featureId })] : [];
  });
}

const isPointGeometry = ['in', ['geometry-type'], ['literal', ['Point', 'MultiPoint']]];
const isPolygonGeometry = ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]];

export default function SceneMap(props: Props) {
  const {
    layers, scene, camera = null, variant = 'custom', padding = 24, bottomInset = 0,
    legend = [], toggles, lineOpacity = NO_LINE_OPACITY, thumbnail = false, authorMode = false,
    picking = false, attribution = '', attributionHref, dataVersion = '', onToggleFocus, onSelectRow,
    onStatus, ref,
  } = props;

  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const lastCamera = useRef('');
  const sourceData = useRef(new Map<string, string>());
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(variant === 'campus' ? MIN_ZOOM : CUSTOM_MIN_ZOOM);
  const [toggleState, setToggleState] = useState<Record<string, boolean>>({});
  const [selected, setSelected] = useState<FeatureRef | null>(null);
  const [reset, setReset] = useState(0);
  const [candidates, setCandidates] = useState<{ x: number; y: number; items: { ref: FeatureRef; label: string }[] } | null>(null);

  // Handlers outlive individual renders; keep the latest props reachable.
  const live = useRef({ layers, scene, camera, picking, lineOpacity, padding, bottomInset, onToggleFocus });
  live.current = { layers, scene, camera, picking, lineOpacity, padding, bottomInset, onToggleFocus };

  const table = thumbnail ? null : tableModel(scene, layers);
  const selectedKey = selected ? tableRowKey({ ref: selected }) : '';
  const layerStructure = JSON.stringify(layers.map((layer) => [layer.id, layer.geometry]));

  useEffect(() => { onStatus?.({ ready, failed }); }, [ready, failed]);

  function select(next: FeatureRef | null) {
    setSelected(next);
    onSelectRow?.(next);
  }

  useEffect(() => {
    setSelected(null);
    setToggleState({});
    setCandidates(null);
  }, [scene.id]);

  // One MapLibre instance per data version; scene changes never rebuild it.
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const mountCamera = live.current.camera;
    const mountPadding = live.current.padding;
    const mountInset = live.current.bottomInset;
    const mountViewKey = authorMode && !live.current.scene.map.bounds ? 'author-auto' : cameraKey(mountCamera);
    const initialKey = `${live.current.scene.id}|${mountViewKey}|${mountPadding}|${mountInset}|0`;
    let instance: MapLibreMap | null = null;
    let disposed = false;
    setReady(false);
    setFailed(false);
    lastCamera.current = '';
    markers.current = [];
    sourceData.current.clear();

    try {
      instance = new MapLibreMap({
        container: element,
        style: buildStyle(live.current.layers, attribution),
        ...(mountCamera?.kind === 'bounds'
          ? { bounds: mountCamera.bounds, fitBoundsOptions: { padding: padFor(mountPadding, mountInset), maxZoom: variant === 'campus' ? MAX_ZOOM : CUSTOM_MAX_ZOOM } }
          : mountCamera?.kind === 'view' ? { center: mountCamera.center, zoom: mountCamera.zoom } : {}),
        minZoom: variant === 'campus' ? MIN_ZOOM : CUSTOM_MIN_ZOOM,
        maxZoom: variant === 'campus' ? MAX_ZOOM : CUSTOM_MAX_ZOOM,
        ...(variant === 'campus' ? { maxBounds: CAMPUS_MAX_BOUNDS } : {}),
        attributionControl: false, dragRotate: false, pitchWithRotate: false,
      });
    } catch {
      setFailed(true);
      return;
    }
    const map = instance;
    mapRef.current = map;
    map.touchZoomRotate.disableRotation();
    map.scrollZoom.setWheelZoomRate(1 / 300);
    if (!thumbnail) map.addControl(new ScaleControl({ unit: 'metric', maxWidth: 95 }), 'bottom-left');

    const writeCamera = () => {
      const center = map.getCenter();
      element.dataset.camera = `${center.lng.toFixed(7)},${center.lat.toFixed(7)},${map.getZoom().toFixed(4)}`;
    };

    map.on('zoomend', () => setZoom(map.getZoom()));
    map.on('moveend', writeCamera);
    map.on('error', () => { if (!map.loaded()) setFailed(true); });
    map.on('click', (event: MapMouseEvent) => handleClick(map, event));
    map.on('load', () => {
      if (disposed) return;
      writeCamera();
      setZoom(map.getZoom());
      map.addImage(HATCH_IMAGE, createHatchImage());
      lastCamera.current = initialKey;
      setReady(true);
    });

    const observer = new ResizeObserver(() => map.resize());
    observer.observe(element);

    return () => {
      disposed = true;
      observer.disconnect();
      markers.current.forEach((marker) => marker.remove());
      markers.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, [dataVersion, variant, thumbnail, layerStructure]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || failed) return;
    for (const layer of layers) {
      const data = featureCollectionOf(layer);
      const serialized = JSON.stringify(data);
      if (sourceData.current.get(layer.id) === serialized) continue;
      const source = map.getSource(`src.${layer.id}`) as GeoJSONSource | undefined;
      if (!source) continue;
      source.setData(data);
      sourceData.current.set(layer.id, serialized);
    }
  }, [ready, failed, layers]);

  function handleClick(map: MapLibreMap, event: MapMouseEvent) {
    const current = live.current;
    if (!map.loaded()) return;
    const refs: FeatureRef[] = [];
    const seen = new Set<string>();
    for (const feature of map.queryRenderedFeatures(event.point)) {
      if (typeof feature.source !== 'string' || !feature.source.startsWith('src.')) continue;
      const raw = feature.properties?.__ref;
      if (raw == null) continue;
      const featureId = feature.properties?.__refType === 'number' ? Number(raw) : String(raw);
      const ref: FeatureRef = { layerId: feature.source.slice(4), featureId };
      const key = refKey(ref);
      if (seen.has(key)) continue;
      seen.add(key);
      refs.push(ref);
    }

    if (current.picking) {
      if (!refs.length) { setCandidates(null); return; }
      if (refs.length === 1) { setCandidates(null); current.onToggleFocus?.(refs[0]); return; }
      setCandidates({
        x: event.point.x,
        y: event.point.y,
        items: refs.slice(0, 6).flatMap((ref) => {
          const hit = resolveRef(current.layers, ref);
          return [{ ref, label: hit ? `${hit.layer.name} · ${displayName(hit.feature)}` : String(ref.featureId) }];
        }),
      });
      return;
    }

    const sceneTable = current.scene.table;
    if (!sceneTable) return;
    const keys = new Set(sceneTable.featureIds.map((id) => refKey({ layerId: sceneTable.layerId, featureId: id })));
    select(refs.find((ref) => keys.has(refKey(ref))) ?? null);
  }

  // Apply the complete target state of one scene.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || failed) return;
    const visibility = new Map(scene.map.layers.map((ref) => [ref.id, toggleState[ref.id] ?? ref.visible]));
    const focusFeatures = featureOfRefs(layers, (scene.map.focus ?? []).filter((ref) => visibility.get(ref.layerId)));
    const hasFocus = focusFeatures.length > 0;
    const hasPolygonFocus = focusFeatures.some((feature) => feature.geometry.type === 'Polygon' || feature.geometry.type === 'MultiPolygon');

    for (const layer of layers) {
      const visible = visibility.get(layer.id) ?? false;
      const value = visible ? 'visible' : 'none';
      for (const suffix of ['fill', 'line', 'circle', 'outline']) {
        const id = `base.${layer.id}.${suffix}`;
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', value);
      }
      if (map.getLayer(`base.${layer.id}.fill`)) map.setPaintProperty(`base.${layer.id}.fill`, 'fill-opacity', visible ? (layer.opacity ?? 1) * (hasFocus ? 0.38 : 1) : 0);
      if (map.getLayer(`base.${layer.id}.line`)) map.setPaintProperty(`base.${layer.id}.line`, 'line-opacity', visible ? (hasFocus ? 0.35 : lineOpacity[layer.id] ?? 0.55) : 0);
      if (map.getLayer(`base.${layer.id}.circle`)) map.setPaintProperty(`base.${layer.id}.circle`, 'circle-opacity', visible ? (hasFocus ? 0.45 : 1) : 0);
    }

    (map.getSource('__focus') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: focusFeatures });
    const hasPointFocus = focusFeatures.some((feature) => feature.geometry.type === 'Point' || feature.geometry.type === 'MultiPoint');
    for (const id of ['focus.fill', 'focus.pattern', 'focus.line', 'focus.circle']) {
      if (!map.getLayer(id)) continue;
      const visible = hasFocus
        && (id !== 'focus.pattern' || (scene.map.fillPattern === 'hatch' && hasPolygonFocus))
        && (id !== 'focus.circle' || hasPointFocus);
      map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
    }

    markers.current.forEach((marker) => marker.remove());
    markers.current = [];
    for (const item of scene.map.labels ?? []) {
      const hit = resolveRef(layers, item.feature);
      if (!hit || !visibility.get(hit.layer.id)) continue;
      const anchor = labelAnchor(hit.feature);
      if (!anchor) continue;
      const element = document.createElement('div');
      element.className = 'building-map-label';
      element.textContent = String(hit.feature.properties[item.field] ?? hit.feature.id);
      markers.current.push(new Marker({ element, anchor: 'bottom', offset: [0, -10] }).setLngLat(anchor).addTo(map));
    }

    if (mapRef.current) mapRef.current.getContainer().dataset.scene = scene.id;
    applyCamera(map, camera, padding, bottomInset, reset);
  }, [ready, failed, scene, camera, reset, toggleState, layers, lineOpacity, padding, bottomInset]);

  // Temporary table selection, independent from the scene's focus set.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const hit = selected ? resolveRef(layers, selected) : null;
    (map.getSource('__selection') as GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: hit && selected ? [featureOf({ ...hit.feature, id: selected.featureId })] : [],
    });
  }, [selected, ready, layers]);

  function applyCamera(map: MapLibreMap, target: SceneCamera | null, base: number, inset: number, nonce: number) {
    if (!target) return;
    const viewKey = authorMode && !scene.map.bounds ? 'author-auto' : cameraKey(target);
    const key = `${scene.id}|${viewKey}|${base}|${inset}|${nonce}`;
    if (lastCamera.current === key) return;
    lastCamera.current = key;
    map.stop();
    const fitted = target.kind === 'bounds'
      ? map.cameraForBounds(target.bounds, { padding: padFor(base, inset), maxZoom: variant === 'campus' ? MAX_ZOOM : CUSTOM_MAX_ZOOM })
      : target;
    if (!fitted?.center || fitted.zoom === undefined) return;
    const center = LngLat.convert(fitted.center);
    const current = map.getCenter();
    if (Math.abs(center.lng - current.lng) < 1e-7 && Math.abs(center.lat - current.lat) < 1e-7
      && Math.abs(fitted.zoom - map.getZoom()) < 1e-5) return;
    const reduced = matchMedia(REDUCE_MOTION).matches;
    const duration = scene.transition === 'instant' || reduced ? 0 : 800;
    if (target.kind === 'bounds') {
      map.fitBounds(target.bounds, {
        padding: padFor(base, inset), duration, easing: easeInOut,
        maxZoom: variant === 'campus' ? MAX_ZOOM : CUSTOM_MAX_ZOOM,
      });
    } else {
      map.easeTo({ center: target.center, zoom: target.zoom, duration, easing: easeInOut });
    }
  }

  useImperativeHandle(ref, () => ({
    getViewBounds() {
      const map = mapRef.current;
      const element = container.current;
      if (!map || !element) return null;
      const pad = padFor(padding, bottomInset);
      const topLeft = map.unproject([pad.left, pad.top]);
      const bottomRight = map.unproject([element.clientWidth - pad.right, element.clientHeight - pad.bottom]);
      return [[topLeft.lng, bottomRight.lat], [bottomRight.lng, topLeft.lat]];
    },
    getZoom() { return mapRef.current?.getZoom() ?? 0; },
    getCenter() {
      const center = mapRef.current?.getCenter();
      return center ? [center.lng, center.lat] : null;
    },
    resetView() { setReset((value) => value + 1); },
  }), [padding, bottomInset]);

  const fallbackBounds = camera?.kind === 'bounds' ? camera.bounds : bboxOfLayers(layers);
  const credit = attributionHref
    ? <a className="map-credit" href={attributionHref} target="_blank" rel="noreferrer">{attribution}</a>
    : <span className="map-credit">{attribution}</span>;

  return <div className={`map-visual${thumbnail ? ' map-thumbnail' : ''}${table ? ' has-table' : ''}${picking ? ' is-picking' : ''}`}
    role="region" aria-label={scene.title}>
    <div className="map-canvas" ref={container} />
    {!ready && !failed && <div className="map-loading">正在加载地图…</div>}
    {failed && <SceneFallback layers={layers} scene={scene} bounds={fallbackBounds} selected={selected}
      lineOpacity={lineOpacity} attribution={attribution} />}
    {!thumbnail && <div className="map-location">{variant === 'campus' ? '美国加州 · 戴维斯' : '课程地图'}</div>}
    {!thumbnail && ready && !failed && <div className="map-tools" aria-label="地图缩放">
      <UiTooltip label="放大地图" side="left">
        <button aria-label="放大地图" disabled={zoom >= (variant === 'campus' ? MAX_ZOOM - 0.01 : CUSTOM_MAX_ZOOM - 0.01)} onClick={() => mapRef.current?.zoomIn()}>+</button>
      </UiTooltip>
      <UiTooltip label="缩小地图" side="left">
        <button aria-label="缩小地图" disabled={zoom <= (variant === 'campus' ? MIN_ZOOM + 0.01 : CUSTOM_MIN_ZOOM + 0.01)} onClick={() => mapRef.current?.zoomOut()}>−</button>
      </UiTooltip>
      <UiTooltip label="回到本步骤视野" side="left">
        <button aria-label="回到本步骤视野" onClick={() => setReset((value) => value + 1)}>⌖</button>
      </UiTooltip>
    </div>}
    {!thumbnail && (legend.length > 0 || (toggles && toggles.length > 0)) && <div className="map-guide">
      {toggles && toggles.length > 0 && <fieldset className="layer-controls"><legend>图层显示</legend>
        {toggles.map((id) => {
          const layer = layers.find((item) => item.id === id);
          if (!layer) return null;
          const fitted = scene.map.layers.find((item) => item.id === id)?.visible ?? false;
          return <label key={id}>
            <input type="checkbox" checked={toggleState[id] ?? fitted} onChange={(event) => {
              const next = event.currentTarget.checked;
              setToggleState((previous) => ({ ...previous, [id]: next }));
            }} />{layer.name}
          </label>;
        })}
      </fieldset>}
      {legend.length > 0 && <ul className="map-key">
        {legend.map((item, index) => <li key={`${item.tone}:${index}`}><i className={`key-${item.tone}`} style={item.color ? { backgroundColor: item.color } : undefined} />{item.label}</li>)}
      </ul>}
    </div>}
    {!thumbnail && authorMode && picking && <div className="map-picking-hint">选择模式：点击对象加入重点，再点一次移出</div>}
    {candidates && <div className="map-candidates" style={{ left: candidates.x, top: candidates.y }}>
      <b>选择对象</b>
      {candidates.items.map((item) => <button key={`${item.ref.layerId}:${String(item.ref.featureId)}`} className="button compact"
        onClick={() => { onToggleFocus?.(item.ref); setCandidates(null); }}>{item.label}</button>)}
      <button className="text-button" onClick={() => setCandidates(null)}>取消</button>
    </div>}
    {table && <SceneTable model={table} selectedKey={selectedKey} onSelect={(row) => select(row.ref)} />}
    {credit}
  </div>;
}
