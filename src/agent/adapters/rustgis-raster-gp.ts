/**
 * High-level semantic tools & helpers for Raster/DEM cartography and Geoprocessing
 * over the same-origin RustGIS bridge. Strictly isolated from existing vector tools.
 */

import type { CommandBudget } from './command-budget.ts';
import type { RasterLayerMeta, RawProjectSnapshot, RustGisBridge } from './rustgis-bridge.ts';
import {
  activeLayersOf,
  checkGpOutput,
  checkGpPreconditions,
  isRasterLayer,
  searchGpTools,
  validateGpRun,
  type SilentGisFinding,
  type SnapshotLayer,
} from './rustgis-gp-registry.ts';

export interface RasterSummary {
  fileName?: string;
  width?: number;
  height?: number;
  bands?: number;
  renderer?: string;
  band?: number;
  ramp?: unknown;
  invert?: boolean;
  stretch?: unknown;
  dra?: boolean;
  resampling?: string;
  brightness?: number;
  contrast?: number;
  gamma?: number;
  blend?: string;
}

/**
 * Extract compact, LLM-safe raster metadata from a snapshot layer.
 * NEVER touches or forwards `layer.raster.embedded` raw base64 payloads.
 */
export function rasterStyleSummary(
  layer: SnapshotLayer,
  meta?: RasterLayerMeta,
): RasterSummary | undefined {
  if (!layer.raster) return undefined;
  const style = layer.raster.style;
  const rendererObj = style?.renderer;
  const rendererType = rendererObj && typeof rendererObj === 'object' ? Object.keys(rendererObj)[0] : undefined;
  const inner =
    rendererType && rendererObj
      ? (rendererObj[rendererType] as Record<string, unknown> | undefined)
      : undefined;

  return {
    ...(layer.raster.file_name ? { fileName: layer.raster.file_name } : {}),
    ...(meta?.width !== undefined ? { width: meta.width } : {}),
    ...(meta?.height !== undefined ? { height: meta.height } : {}),
    ...(meta?.bands !== undefined ? { bands: meta.bands } : {}),
    ...(rendererType ? { renderer: rendererType } : {}),
    ...(typeof inner?.band === 'number' ? { band: inner.band } : {}),
    ...(inner?.ramp !== undefined ? { ramp: inner.ramp } : {}),
    ...(typeof inner?.invert === 'boolean' ? { invert: inner.invert } : {}),
    ...(style?.stretch !== undefined ? { stretch: style.stretch } : {}),
    ...(typeof style?.dra === 'boolean' ? { dra: style.dra } : {}),
    ...(typeof style?.resampling === 'string' ? { resampling: style.resampling } : {}),
    ...(typeof style?.brightness === 'number' && style.brightness !== 0 ? { brightness: style.brightness } : {}),
    ...(typeof style?.contrast === 'number' && style.contrast !== 0 ? { contrast: style.contrast } : {}),
    ...(typeof style?.gamma === 'number' && style.gamma !== 1 ? { gamma: style.gamma } : {}),
    ...(typeof layer.blend === 'string' ? { blend: layer.blend } : {}),
  };
}

/** Extract newly created layer IDs from `gp.run` replies (`{ layer: id }` or `{ layers: [id] }`). */
export function extractGpCreatedLayerIds(reply: unknown): number[] {
  if (!reply || typeof reply !== 'object') return [];
  const obj = reply as { layer?: unknown; layers?: unknown };
  const ids: number[] = [];
  if (typeof obj.layer === 'number' && Number.isFinite(obj.layer)) {
    ids.push(obj.layer);
  }
  if (Array.isArray(obj.layers)) {
    for (const id of obj.layers) {
      if (typeof id === 'number' && Number.isFinite(id) && !ids.includes(id)) {
        ids.push(id);
      }
    }
  }
  return ids;
}

function summarizeCreatedLayer(layer: SnapshotLayer, meta?: RasterLayerMeta) {
  if (isRasterLayer(layer)) {
    return {
      id: layer.id,
      name: layer.name,
      kind: 'raster' as const,
      raster: rasterStyleSummary(layer, meta),
    };
  }
  return {
    id: layer.id,
    name: layer.name,
    kind: 'vector' as const,
    geometryType: layer.dataset?.geometry_type ?? 'unknown',
    featureCount: layer.dataset?.features?.length ?? 0,
    fields: (layer.dataset?.fields ?? []).map((f) => `${f.name ?? '?'}:${f.ty ?? '?'}`),
  };
}

async function ensureGpToolsLoaded(bridge: RustGisBridge) {
  if (Array.isArray(bridge.gpTools) && bridge.gpTools.length > 0) return bridge.gpTools;
  try {
    const fetched = await bridge.runCommand('gp.tools', {}, 8000);
    if (Array.isArray(fetched)) {
      bridge.gpTools = fetched;
      if (bridge.capabilities) bridge.capabilities.gp = true;
    }
  } catch {
    /* keep empty if engine does not expose gp.tools */
  }
  return bridge.gpTools ?? [];
}

export async function executeDiscoverGpTools(
  bridge: RustGisBridge,
  args: Record<string, unknown>,
) {
  const tools = await ensureGpToolsLoaded(bridge);
  const project = bridge.getProjectSnapshot().project;
  const result = searchGpTools(
    tools,
    {
      toolId: typeof args.toolId === 'string' ? args.toolId : undefined,
      query: typeof args.query === 'string' ? args.query : undefined,
      toolbox: typeof args.toolbox === 'string' ? args.toolbox : undefined,
      limit: typeof args.limit === 'number' ? args.limit : undefined,
    },
    project,
  );
  return {
    ok: result.found,
    content: JSON.stringify({
      ...result,
      capabilities: bridge.capabilities,
      ...(bridge.gpLimits ? { limits: bridge.gpLimits } : {}),
    }),
    data: result,
  };
}

export async function executeRunGeoprocessing(
  bridge: RustGisBridge,
  budget: CommandBudget,
  args: Record<string, unknown>,
) {
  const rawTool = typeof args.tool === 'string' ? args.tool.trim() : '';
  if (!rawTool) throw new Error('run_geoprocessing 缺少必填参数 tool');
  if (args.params !== undefined && (!args.params || typeof args.params !== 'object' || Array.isArray(args.params))) {
    throw new Error('run_geoprocessing 的 params 必须为对象');
  }
  const tools = await ensureGpToolsLoaded(bridge);
  const beforeSnap = bridge.getProjectSnapshot().project;
  const validated = validateGpRun(
    rawTool,
    (args.params as Record<string, unknown> | undefined) ?? {},
    tools,
    beforeSnap,
    { geolibreAvailable: bridge.capabilities?.geolibre },
  );

  const preFindings = checkGpPreconditions(validated.tool, validated.params, beforeSnap);
  const blocking = preFindings.find((f) => f.level === 'error');
  if (blocking) {
    throw new Error(`[${blocking.code}] ${blocking.message} 建议：${blocking.fix}`);
  }

  const reply = await budget.runCommand('gp.run', {
    tool: validated.tool,
    params: validated.params,
  });

  const createdIds = extractGpCreatedLayerIds(reply);
  const afterSnap = bridge.getProjectSnapshot().project;
  const afterLayers = activeLayersOf(afterSnap);
  const createdLayers = createdIds
    .map((id) => afterLayers.find((l) => l.id === id))
    .filter((l): l is SnapshotLayer => Boolean(l));

  const postFindings = checkGpOutput(validated.tool, createdLayers);
  const findings: SilentGisFinding[] = [...preFindings, ...postFindings];

  const payload = {
    ok: true,
    tool: validated.tool,
    params: validated.params,
    value: reply,
    createdLayers: createdLayers.map((l) =>
      summarizeCreatedLayer(l, typeof l.id === 'number' ? bridge.rasterMeta?.get(l.id) : undefined),
    ),
    ...(findings.length ? { findings } : {}),
  };
  return {
    ok: true,
    content: JSON.stringify(payload),
    data: payload,
  };
}

export const RASTER_RELIEF_PRESETS = [
  'classic',
  'alpine',
  'plain',
  'softPrint',
  'rollingHills',
  'coastalEscarpment',
] as const;

export type RasterReliefPreset = (typeof RASTER_RELIEF_PRESETS)[number];

export const RASTER_STRETCH_TYPES = [
  'none',
  'minMax',
  'percentClip',
  'stdDev',
  'standardDeviation',
  'histogramEqualize',
] as const;

/** Compress `raster.info` into a compact, LLM-friendly metadata & band-stats summary. */
export function compactRasterInfo(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const r = raw as Record<string, unknown>;
  const bands = Array.isArray(r.bands)
    ? r.bands.map((b) => {
        if (!b || typeof b !== 'object') return b;
        const o = b as Record<string, unknown>;
        return {
          ...(o.name !== undefined ? { name: o.name } : {}),
          ...(typeof o.min === 'number' ? { min: Number(o.min.toFixed(4)) } : {}),
          ...(typeof o.max === 'number' ? { max: Number(o.max.toFixed(4)) } : {}),
          ...(typeof o.mean === 'number' ? { mean: Number(o.mean.toFixed(4)) } : {}),
          ...(typeof o.stdDev === 'number' ? { stdDev: Number(o.stdDev.toFixed(4)) } : {}),
          ...(typeof o.validPixels === 'number' ? { validPixels: o.validPixels } : {}),
          ...(typeof o.distinctValues === 'number' ? { distinctValues: o.distinctValues } : {}),
        };
      })
    : undefined;
  return {
    ...(r.name !== undefined ? { name: r.name } : {}),
    ...(r.crs !== undefined ? { crs: r.crs } : {}),
    ...(r.dataType !== undefined ? { dataType: r.dataType } : {}),
    ...(r.width !== undefined ? { width: r.width } : {}),
    ...(r.height !== undefined ? { height: r.height } : {}),
    ...(r.cellSizeText !== undefined ? { cellSizeText: r.cellSizeText } : {}),
    ...(r.extent !== undefined ? { extent: r.extent } : {}),
    ...(r.noData !== undefined ? { noData: r.noData } : {}),
    ...(r.renderer !== undefined ? { renderer: r.renderer } : {}),
    ...(r.stretchSettings !== undefined ? { stretchSettings: r.stretchSettings } : {}),
    ...(bands ? { bands } : {}),
  };
}

/**
 * Compress `analysis.lineOfSight` (which returns ~100 profile points) into a compact summary
 * plus at most 8 evenly sampled key profile points to protect multi-turn context budgets.
 */
export function compactLineOfSight(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const r = raw as { layer?: unknown; visible?: unknown; profile?: unknown };
  if (!Array.isArray(r.profile)) return raw;
  const pts = r.profile.filter(
    (p): p is { distance: number; elevation: number; visible?: boolean } =>
      Boolean(p && typeof p === 'object' && typeof (p as { distance?: unknown }).distance === 'number' && typeof (p as { elevation?: unknown }).elevation === 'number'),
  );
  if (!pts.length) {
    return { layer: r.layer, visible: r.visible, pointCount: 0, sampledProfile: [] };
  }
  let minElev = Infinity;
  let maxElev = -Infinity;
  let firstBlockedDistance: number | null = null;
  let visibleCount = 0;
  for (const p of pts) {
    if (p.elevation < minElev) minElev = p.elevation;
    if (p.elevation > maxElev) maxElev = p.elevation;
    if (p.visible === false) {
      if (firstBlockedDistance === null) firstBlockedDistance = p.distance;
    } else if (p.visible === true) {
      visibleCount++;
    }
  }
  const maxSamples = 8;
  const sampledProfile =
    pts.length <= maxSamples
      ? pts.map((p) => ({
          distance: Math.round(p.distance),
          elevation: Number(p.elevation.toFixed(1)),
          visible: p.visible,
        }))
      : Array.from({ length: maxSamples }, (_, i) => {
          const idx = Math.round((i * (pts.length - 1)) / (maxSamples - 1));
          const p = pts[idx];
          return {
            distance: Math.round(p.distance),
            elevation: Number(p.elevation.toFixed(1)),
            visible: p.visible,
          };
        });
  return {
    layer: r.layer,
    visible: r.visible,
    pointCount: pts.length,
    visiblePoints: visibleCount,
    totalDistance: Math.round(pts[pts.length - 1].distance),
    firstBlockedDistance: firstBlockedDistance === null ? null : Math.round(firstBlockedDistance),
    elevation: {
      min: Number(minElev.toFixed(1)),
      max: Number(maxElev.toFixed(1)),
      start: Number(pts[0].elevation.toFixed(1)),
      end: Number(pts[pts.length - 1].elevation.toFixed(1)),
    },
    sampledProfile,
  };
}

export async function executeInspectRasterLayer(
  bridge: RustGisBridge,
  args: Record<string, unknown>,
) {
  const layerName = typeof args.layer === 'string' ? args.layer.trim() : '';
  if (!layerName) throw new Error('inspect_layer_data 缺少必填参数 layer（栅格图层名）');

  const project = bridge.getProjectSnapshot().project;
  const layers = activeLayersOf(project);
  const target = layers.find((l) => l.name === layerName);
  if (!target) {
    const rasters = layers.filter(isRasterLayer).map((l) => l.name).filter(Boolean);
    throw new Error(
      `找不到图层「${layerName}」${rasters.length ? `，当前栅格图层：${rasters.join('、')}` : '，当前画布暂无栅格图层'}`,
    );
  }
  if (!isRasterLayer(target)) {
    throw new Error(`「${layerName}」是矢量图层，请指定 field 参数进行矢量属性核查。`);
  }

  const meta = typeof target.id === 'number' ? bridge.rasterMeta?.get(target.id) : undefined;
  const summary = rasterStyleSummary(target, meta);

  if (bridge.capabilities?.raster) {
    const rawInfo = await bridge.runCommand('raster.info', { layer: layerName }, 8000);
    const payload = {
      ok: true,
      kind: 'raster' as const,
      source: 'native' as const,
      layer: layerName,
      info: compactRasterInfo(rawInfo),
      style: summary,
    };
    return {
      ok: true,
      content: JSON.stringify(payload),
      data: payload,
    };
  }

  const payload = {
    ok: true,
    kind: 'raster' as const,
    source: 'snapshot' as const,
    layer: layerName,
    style: summary,
    note: '当前 WASM 未开放 raster.info，仅返回工程快照摘要（不含逐波段像元统计）。',
  };
  return {
    ok: true,
    content: JSON.stringify(payload),
    data: payload,
  };
}

export async function executeStyleDemRelief(
  bridge: RustGisBridge,
  budget: CommandBudget,
  args: Record<string, unknown>,
) {
  const layerName = typeof args.layer === 'string' ? args.layer.trim() : '';
  if (!layerName) throw new Error('style_dem_relief 缺少必填参数 layer（DEM 栅格图层名）');

  const project = bridge.getProjectSnapshot().project;
  const layers = activeLayersOf(project);
  const target = layers.find((l) => l.name === layerName);
  if (!target) {
    const rasters = layers.filter(isRasterLayer).map((l) => l.name).filter(Boolean);
    throw new Error(
      `找不到图层「${layerName}」${rasters.length ? `，当前栅格图层：${rasters.join('、')}` : '，当前画布暂无栅格图层'}`,
    );
  }
  if (!isRasterLayer(target)) {
    throw new Error(`「${layerName}」是矢量图层，style_dem_relief 仅适用于 DEM/栅格图层。`);
  }

  const ramp = typeof args.ramp === 'string' && args.ramp.trim() ? args.ramp.trim() : 'Terrain';
  const invert = typeof args.invert === 'boolean' ? args.invert : undefined;
  const shading =
    args.shading === 'none' || args.shading === 'native' || args.shading === 'texture'
      ? args.shading
      : 'texture';
  const requestedPreset = typeof args.reliefPreset === 'string' ? args.reliefPreset.trim() : '';
  if (
    requestedPreset &&
    !(RASTER_RELIEF_PRESETS as readonly string[]).includes(requestedPreset)
  ) {
    throw new Error(
      `未知地形晕渲预设「${requestedPreset}」，可选值：${RASTER_RELIEF_PRESETS.join(' / ')}`,
    );
  }
  const reliefPreset: RasterReliefPreset =
    (requestedPreset as RasterReliefPreset) || 'classic';
  const stretch =
    args.stretch && typeof args.stretch === 'object' && !Array.isArray(args.stretch)
      ? (args.stretch as { type?: unknown; low?: unknown; high?: unknown })
      : undefined;
  if (stretch) {
    const stType = typeof stretch.type === 'string' ? stretch.type.trim() : '';
    if (!(RASTER_STRETCH_TYPES as readonly string[]).includes(stType)) {
      throw new Error(
        `未知拉伸类型「${stType}」，可选值：${RASTER_STRETCH_TYPES.join(' / ')}`,
      );
    }
  }
  const shadingAlpha =
    typeof args.shadingAlpha === 'number' && Number.isFinite(args.shadingAlpha)
      ? Math.max(0.1, Math.min(1.5, args.shadingAlpha))
      : 0.65;
  const shadingBlend =
    typeof args.shadingBlend === 'string' && args.shadingBlend.trim() ? args.shadingBlend.trim() : 'multiply';
  const shadingTransparency =
    typeof args.shadingTransparency === 'number' && Number.isFinite(args.shadingTransparency)
      ? Math.max(0, Math.min(95, args.shadingTransparency))
      : 35;
  const contours =
    args.contours && typeof args.contours === 'object' && !Array.isArray(args.contours)
      ? (args.contours as { interval?: unknown; outputType?: unknown; base?: unknown })
      : undefined;
  const terrain3d = args.terrain3d === true;

  if (contours && (typeof contours.interval !== 'number' || !Number.isFinite(contours.interval) || contours.interval <= 0)) {
    throw new Error('contours.interval 必须为正数等高距');
  }

  const canUseNativeRaster = Boolean(bridge.capabilities?.raster);
  const useNativeShading = shading === 'native' && canUseNativeRaster;
  const plannedSteps =
    1 +
    (invert !== undefined ? 1 : 0) +
    (stretch && canUseNativeRaster ? 1 : 0) +
    (useNativeShading ? 1 : shading !== 'none' ? 3 : 0) +
    (contours ? 1 : 0) +
    (terrain3d ? 1 : 0);
  budget.reserve(plannedSteps);

  const applied: string[] = [];
  const createdLayerNames: string[] = [];
  let reliefWarnings: unknown[] | undefined;

  // 1. Apply hypsometric color ramp
  await budget.runCommand('layer.ramp', { layer: layerName, ramp });
  applied.push(`layer.ramp(${ramp})`);

  // 2. Toggle invert only when requested and differing from current state
  if (invert !== undefined) {
    const currentInvert = Boolean(rasterStyleSummary(target)?.invert);
    if (currentInvert !== invert) {
      await budget.runCommand('layer.invertRamp', { layer: layerName });
      applied.push(`layer.invertRamp(${invert})`);
    }
  }

  // 3. Optional native raster stretch
  if (stretch && canUseNativeRaster && typeof stretch.type === 'string') {
    const stretchParams: Record<string, unknown> = { layer: layerName, type: stretch.type.trim() };
    if (typeof stretch.low === 'number' && Number.isFinite(stretch.low)) stretchParams.low = stretch.low;
    if (typeof stretch.high === 'number' && Number.isFinite(stretch.high)) stretchParams.high = stretch.high;
    await budget.runCommand('raster.stretch', stretchParams);
    applied.push(`raster.stretch(${stretch.type.trim()})`);
  }

  // 4. Apply shaded relief (native raster.reliefPreset if exposed, else GP textureShading + Multiply blend)
  let shadingMode: 'native' | 'texture' | 'none' = 'none';
  if (useNativeShading) {
    const presetReply = await budget.runCommand('raster.reliefPreset', {
      layer: layerName,
      preset: reliefPreset,
    });
    if (presetReply && typeof presetReply === 'object' && Array.isArray((presetReply as { warnings?: unknown[] }).warnings)) {
      reliefWarnings = (presetReply as { warnings: unknown[] }).warnings;
    }
    applied.push(`raster.reliefPreset(${reliefPreset})`);
    shadingMode = 'native';
  } else if (shading !== 'none') {
    const reliefName = `${layerName}_relief`;
    const reply = await budget.runCommand('gp.run', {
      tool: 'textureShading',
      params: { input: layerName, alpha: shadingAlpha, output: reliefName },
    });
    const ids = extractGpCreatedLayerIds(reply);
    const snap = bridge.getProjectSnapshot().project;
    const actualName =
      (ids[0] !== undefined ? activeLayersOf(snap).find((l) => l.id === ids[0])?.name : undefined) ?? reliefName;
    createdLayerNames.push(actualName);
    await budget.runCommand('layer.blend', { layer: actualName, mode: shadingBlend });
    await budget.runCommand('layer.transparency', { layer: actualName, value: shadingTransparency });
    applied.push(`textureShading(${actualName})`, `layer.blend(${shadingBlend})`, `layer.transparency(${shadingTransparency})`);
    shadingMode = 'texture';
  }

  // 5. Optional contour lines or elevation bands
  if (contours && typeof contours.interval === 'number') {
    const outputType = contours.outputType === 'Polygons' ? 'Polygons' : 'Lines';
    const contourName = `${layerName}_${outputType === 'Polygons' ? 'elev_bands' : 'contours'}`;
    const contourParams: Record<string, unknown> = {
      input: layerName,
      interval: contours.interval,
      outputType,
      output: contourName,
    };
    if (typeof contours.base === 'number' && Number.isFinite(contours.base)) {
      contourParams.base = contours.base;
    }
    const cReply = await budget.runCommand('gp.run', { tool: 'contour', params: contourParams });
    const cIds = extractGpCreatedLayerIds(cReply);
    const snap = bridge.getProjectSnapshot().project;
    const actualContour =
      (cIds[0] !== undefined ? activeLayersOf(snap).find((l) => l.id === cIds[0])?.name : undefined) ?? contourName;
    createdLayerNames.push(actualContour);
    applied.push(`contour(${actualContour}, interval=${contours.interval})`);
  }

  // 6. Optional 3D terrain elevation binding
  if (terrain3d) {
    await budget.runCommand('map.terrain', { layer: layerName, on: true });
    applied.push('map.terrain(on)');
  }

  const payload = {
    ok: true,
    layer: layerName,
    ramp,
    shadingMode,
    ...(useNativeShading ? { reliefPreset } : {}),
    ...(reliefWarnings?.length ? { warnings: reliefWarnings } : {}),
    createdLayers: createdLayerNames,
    applied,
    ...(shading === 'native' && !canUseNativeRaster
      ? { note: '当前 WASM 未开放 raster.reliefPreset，已自动降级为原生 textureShading + Multiply 正片叠底晕渲。' }
      : {}),
    ...(stretch && !canUseNativeRaster
      ? { stretchNote: '当前 WASM 未开放 raster.stretch，已跳过拉伸设置。' }
      : {}),
  };
  return {
    ok: true,
    content: JSON.stringify(payload),
    data: payload,
  };
}
