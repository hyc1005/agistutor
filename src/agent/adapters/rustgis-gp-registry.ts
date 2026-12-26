/**
 * Dynamic Geoprocessing (gp.tools) registry, schema-driven preflight validator,
 * and TellGIS-inspired deterministic Silent GIS Mistake checker (0 LLM calls).
 */

import { bounds } from './rustgis-viewport.ts';
import type { RawGpToolParam, RawGpToolSpec, RawProjectSnapshot } from './rustgis-bridge';

export type SnapshotLayer = NonNullable<NonNullable<RawProjectSnapshot['maps']>[number]['layers']>[number];

export interface SilentGisFinding {
  code: 'GIS101' | 'GIS102' | 'GIS104' | 'GIS401' | 'GIS404' | 'GIS501' | 'GIS502';
  level: 'error' | 'warning';
  message: string;
  fix: string;
}

const NUMERIC_FIELD_RE = /(int|float|double|number|numeric|real|long|decimal|^[ifu]\d+)/i;

const GEOLIBRE_ONLY_HINT_RE = /^(hillshade|slope|aspect|curvature|watershed|fill_?depressions|d8|flow_?accumulation|clip_?raster|reclassify|viewshed)$/i;

const DISTANCE_AREA_SENSITIVE_TOOLS = new Set([
  'buffer',
  'near',
  'calculateGeometry',
  'kernelDensity',
  'idwInterpolation',
  'kriging',
]);

const TWO_LAYER_OVERLAY_TOOLS: Record<string, [string, string]> = {
  clip: ['input', 'clip'],
  intersect: ['input', 'overlay'],
  erase: ['input', 'erase'],
  identity: ['input', 'identity'],
  symmetricalDifference: ['input', 'overlay'],
  spatialJoin: ['target', 'join'],
  countPoints: ['polygons', 'points'],
  selectByLocation: ['input', 'selecting'],
};

export function isRasterLayer(layer: SnapshotLayer | undefined | null): boolean {
  return Boolean(layer && layer.raster);
}

export function activeLayersOf(project: RawProjectSnapshot | null | undefined): SnapshotLayer[] {
  if (!project) return [];
  return project.maps?.[project.active_map ?? 0]?.layers ?? [];
}

/** Parse `Choice(["Kilometers", "Meters"])` into its exact string options. */
export function parseChoiceKind(kind: string): string[] | null {
  const m = /^Choice\((.+)\)$/.exec(kind.trim());
  if (!m) return null;
  try {
    const parsed = JSON.parse(m[1]);
    return Array.isArray(parsed) && parsed.every((v) => typeof v === 'string') ? parsed : null;
  } catch {
    return null;
  }
}

function layerMatchesKind(layer: SnapshotLayer, kind: string): boolean {
  const k = kind.trim();
  if (k === 'RasterLayer') return isRasterLayer(layer);
  if (k === 'Layer') return true;
  if (isRasterLayer(layer)) return false;
  if (k === 'VectorLayer') return true;
  const geom = String(layer.dataset?.geometry_type ?? '').toLowerCase();
  if (!geom || geom === 'unknown') return true;
  if (k === 'PolygonLayer') return geom.includes('polygon');
  if (k === 'PointLayer') return geom.includes('point');
  if (k === 'LineLayer' || k === 'PolylineLayer') return geom.includes('line');
  return true;
}

export function candidateLayersForParam(layers: SnapshotLayer[], kind: string): string[] {
  return layers
    .filter((l) => typeof l.name === 'string' && l.name && layerMatchesKind(l, kind))
    .map((l) => l.name as string);
}

/**
 * Two-stage GP tool discovery:
 * - With `toolId`: returns full parameter schema + candidate layers from current project.
 * - Without `toolId`: returns compact matched tool list (`id`, `name`, `toolbox`, `summary`).
 */
export function searchGpTools(
  tools: readonly RawGpToolSpec[],
  options: { toolId?: string; query?: string; toolbox?: string; limit?: number },
  project?: RawProjectSnapshot | null,
) {
  const layers = activeLayersOf(project);
  const rawId = options.toolId?.trim();
  if (rawId) {
    const exact =
      tools.find((t) => t.id === rawId) ??
      tools.find((t) => t.id.toLowerCase() === rawId.toLowerCase()) ??
      tools.find((t) => t.name.toLowerCase() === rawId.toLowerCase());
    if (!exact) {
      const suggestions = tools
        .filter((t) =>
          `${t.id} ${t.name} ${t.toolbox} ${t.summary}`.toLowerCase().includes(rawId.toLowerCase()),
        )
        .slice(0, 6)
        .map((t) => `${t.id} (${t.name})`);
      return {
        found: false as const,
        toolId: rawId,
        suggestions,
        geolibreHint: GEOLIBRE_ONLY_HINT_RE.test(rawId)
          ? `「${rawId}」属于扩展 GeoLibre/Whitebox 工具链；当前原生地形可用 checkDem / contour / textureShading / flowpathCharacteristics / zonalStats。`
          : undefined,
      };
    }
    const params = exact.params.map((p) => {
      const choices = parseChoiceKind(p.kind);
      const isLayerKind = /(?:^|Raster|Vector|Polygon|Point|Line)Layer$/.test(p.kind);
      return {
        name: p.name,
        label: p.label,
        kind: p.kind,
        required: p.required,
        ...(choices ? { choices } : {}),
        ...(isLayerKind ? { candidateLayers: candidateLayersForParam(layers, p.kind) } : {}),
      };
    });
    return {
      found: true as const,
      tool: {
        id: exact.id,
        name: exact.name,
        toolbox: exact.toolbox,
        summary: exact.summary,
        params,
      },
      callExample: {
        tool: exact.id,
        params: Object.fromEntries(
          exact.params
            .filter((p) => p.required)
            .map((p) => {
              const cands = candidateLayersForParam(layers, p.kind);
              const choices = parseChoiceKind(p.kind);
              return [p.name, cands[0] ?? choices?.[0] ?? `<${p.kind}>`];
            }),
        ),
      },
    };
  }

  const toolboxFilter = options.toolbox?.trim().toLowerCase();
  const rawQuery = options.query?.trim().toLowerCase();
  const tokens = rawQuery ? rawQuery.split(/[\s,，、/]+/).filter(Boolean) : [];
  const limit = Math.max(1, Math.min(30, options.limit ?? 18));

  const GP_ZH_SYNONYMS: readonly [RegExp, readonly string[]][] = [
    [/等高线|等值线|高程带/, ['contour']],
    [/晕渲|纹理晕渲|山体阴影/, ['textureshading', 'terrain']],
    [/分区统计|区域统计|栅格统计/, ['zonalstats', 'tabulatearea']],
    [/面积统计|面积交叉/, ['tabulatearea', 'tabulateintersection']],
    [/高程检查|dem检查|地形体检/i, ['checkdem']],
    [/流路|汇流|水文/, ['flowpathcharacteristics']],
    [/缓冲|缓冲区/, ['buffer']],
    [/裁剪|裁切/, ['clip']],
    [/擦除/, ['erase']],
    [/相交|交集|叠加/, ['intersect', 'overlay']],
    [/合并|融合/, ['dissolve', 'merge', 'union']],
    [/插值|克里金|反距离/, ['idwinterpolation', 'kriging', 'interpolation']],
    [/核密度|热力|密度/, ['kerneldensity', 'density']],
    [/空间连接|属性连接/, ['spatialjoin', 'joinfield']],
    [/网络|服务区|可达性|路径/, ['servicearea', 'odcostmatrix', 'tracenetwork', 'network']],
    [/简化|抽稀/, ['simplify']],
    [/几何检查|修复几何/, ['checkgeometry', 'repairgeometry']],
    [/近邻|最近距离/, ['near']],
    [/点聚合|格网|六边形/, ['a5grid', 'a5aggregate', 'countpoints']],
    [/地形|高程|dem/i, ['terrain', 'dem']],
    [/栅格/, ['raster']],
  ];

  const expandGpToken = (tok: string): string[] => {
    const out = [tok];
    for (const [re, alts] of GP_ZH_SYNONYMS) {
      if (re.test(tok)) out.push(...alts);
    }
    return out;
  };

  const filtered = tools.filter((t) => {
    if (toolboxFilter && !t.toolbox.toLowerCase().includes(toolboxFilter)) return false;
    if (!tokens.length) return true;
    const hay = `${t.id} ${t.name} ${t.toolbox} ${t.summary} ${t.params.map((p) => `${p.name} ${p.kind}`).join(' ')}`.toLowerCase();
    return tokens.every((tok) => expandGpToken(tok).some((cand) => hay.includes(cand)));
  });

  const toolboxes = Array.from(new Set(tools.map((t) => t.toolbox)));
  return {
    found: filtered.length > 0,
    totalAvailable: tools.length,
    matchedCount: filtered.length,
    truncated: filtered.length > limit,
    toolboxes,
    tools: filtered.slice(0, limit).map((t) => ({
      id: t.id,
      name: t.name,
      toolbox: t.toolbox,
      summary: t.summary.length > 110 ? `${t.summary.slice(0, 109)}…` : t.summary,
    })),
  };
}

function findPrimaryInputLayer(
  toolSpec: RawGpToolSpec,
  params: Record<string, unknown>,
  layers: SnapshotLayer[],
): SnapshotLayer | undefined {
  for (const p of toolSpec.params) {
    if (/(?:^|Vector|Polygon|Point|Line)Layer$/.test(p.kind)) {
      const val = params[p.name];
      if (typeof val === 'string') {
        const hit = layers.find((l) => l.name === val);
        if (hit) return hit;
      }
    }
  }
  return undefined;
}

/**
 * Schema-driven preflight validation for `gp.run` using live `gp.tools` manifest and project layers.
 * Normalizes case-insensitive Choice values and throws actionable Chinese errors before touching WASM.
 */
export function validateGpRun(
  rawTool: string,
  rawParams: Record<string, unknown>,
  tools: readonly RawGpToolSpec[],
  project: RawProjectSnapshot | null,
  opts: { geolibreAvailable?: boolean } = {},
): { tool: string; params: Record<string, unknown>; spec?: RawGpToolSpec } {
  const toolId = rawTool.trim();
  if (!toolId) throw new Error('gp.run 缺少必填参数 tool');

  if (!tools.length) {
    return { tool: toolId, params: { ...rawParams } };
  }

  const spec =
    tools.find((t) => t.id === toolId) ??
    tools.find((t) => t.id.toLowerCase() === toolId.toLowerCase());

  if (!spec) {
    const similar = tools
      .filter((t) => `${t.id} ${t.name}`.toLowerCase().includes(toolId.toLowerCase()))
      .slice(0, 5)
      .map((t) => t.id);
    const geolibreNote =
      !opts.geolibreAvailable && GEOLIBRE_ONLY_HINT_RE.test(toolId)
        ? `当前浏览器 WASM 未加载外部 GeoLibre 工具包，暂不含「${toolId}」。原生地形可用 checkDem / contour / textureShading / zonalStats（或先调 discover_gp_tools 查询）。`
        : '';
    throw new Error(
      geolibreNote ||
        `未知地理处理工具「${toolId}」${similar.length ? `，相近工具：${similar.join(', ')}` : '，请先调用 discover_gp_tools 查询可用工具 ID'}。`,
    );
  }

  const layers = activeLayersOf(project);
  const params: Record<string, unknown> = { ...rawParams };
  const paramMap = new Map<string, RawGpToolParam>(spec.params.map((p) => [p.name, p]));

  // Check required parameters
  for (const p of spec.params) {
    if (p.required && (params[p.name] === undefined || params[p.name] === null || params[p.name] === '')) {
      const cands = /(?:^|Raster|Vector|Polygon|Point|Line)Layer$/.test(p.kind)
        ? candidateLayersForParam(layers, p.kind)
        : [];
      const hint = cands.length ? `（当前可选图层：${cands.join('、')}）` : '';
      throw new Error(`工具 ${spec.id} 缺少必填参数 "${p.name}"（${p.label}，类型 ${p.kind}）${hint}`);
    }
  }

  // Validate each provided parameter against manifest kind & live project layers
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    const def = paramMap.get(key);
    if (!def) continue;

    const kind = def.kind.trim();
    const choices = parseChoiceKind(kind);
    if (choices) {
      if (typeof value !== 'string') {
        throw new Error(`工具 ${spec.id} 参数 "${key}" 应为选项字符串：${choices.join(' / ')}`);
      }
      const matched = choices.find((c) => c === value) ?? choices.find((c) => c.toLowerCase() === value.toLowerCase());
      if (!matched) {
        throw new Error(`工具 ${spec.id} 参数 "${key}" 仅支持：${choices.join(' / ')}（收到 "${value}"）`);
      }
      params[key] = matched;
      continue;
    }

    if (kind === 'Number') {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new Error(`工具 ${spec.id} 参数 "${key}" 应为有限数值`);
      }
      continue;
    }

    if (kind === 'Bool') {
      if (typeof value !== 'boolean') {
        throw new Error(`工具 ${spec.id} 参数 "${key}" 应为布尔值 true/false`);
      }
      continue;
    }

    if (/(?:^|Raster|Vector|Polygon|Point|Line)Layer$/.test(kind)) {
      if (typeof value !== 'string' || !value.trim()) {
        throw new Error(`工具 ${spec.id} 参数 "${key}" 应为已加载图层名称`);
      }
      if (layers.length > 0) {
        const layer = layers.find((l) => l.name === value);
        if (!layer) {
          const cands = candidateLayersForParam(layers, kind);
          throw new Error(
            `工具 ${spec.id} 找不到图层「${value}」${cands.length ? `，当前符合 ${kind} 的图层：${cands.join('、')}` : '，当前画布无匹配类型图层'}`,
          );
        }
        if (!layerMatchesKind(layer, kind)) {
          const actual = isRasterLayer(layer) ? '栅格图层' : `矢量图层(${layer.dataset?.geometry_type ?? 'unknown'})`;
          throw new Error(`工具 ${spec.id} 参数 "${key}" 需要 ${kind}，但「${value}」是${actual}`);
        }
      }
      continue;
    }

    if ((kind === 'Field' || kind === 'NumericField') && typeof value === 'string' && value.trim()) {
      const inputLayer = findPrimaryInputLayer(spec, params, layers);
      const fields = inputLayer?.dataset?.fields ?? [];
      if (fields.length > 0) {
        const hit = fields.find((f) => f.name === value);
        if (!hit) {
          throw new Error(
            `工具 ${spec.id} 在图层「${inputLayer?.name}」中找不到字段「${value}」（可用字段：${fields.map((f) => f.name).join('、')}）`,
          );
        }
        if (kind === 'NumericField' && !NUMERIC_FIELD_RE.test(String(hit.ty ?? ''))) {
          throw new Error(`工具 ${spec.id} 参数 "${key}" 需要数值字段，但「${value}」类型为 ${hit.ty ?? 'unknown'}`);
        }
      }
    }
  }

  return { tool: spec.id, params, spec };
}

function boxesDisjoint(
  a: { left: number; right: number; bottom: number; top: number },
  b: { left: number; right: number; bottom: number; top: number },
): boolean {
  return a.right < b.left || b.right < a.left || a.top < b.bottom || b.top < a.bottom;
}

/**
 * TellGIS-inspired pre-execution silent GIS mistake checks (deterministic, 0 LLM calls).
 * - GIS102 (warning): Web Mercator distance/area distortion notice.
 * - GIS104 (error): two vector overlay inputs have completely disjoint extents.
 */
export function checkGpPreconditions(
  toolId: string,
  params: Record<string, unknown>,
  project: RawProjectSnapshot | null,
): SilentGisFinding[] {
  const findings: SilentGisFinding[] = [];
  if (!project) return findings;
  const map = project.maps?.[project.active_map ?? 0];
  const layers = map?.layers ?? [];

  if (DISTANCE_AREA_SENSITIVE_TOOLS.has(toolId) && map?.projection === 'WebMercator') {
    findings.push({
      code: 'GIS102',
      level: 'warning',
      message: `当前画布投影为 WebMercator（EPSG:3857），在高纬度会放大距离/面积视觉比例（工具 ${toolId} 的结果若用于严格面积/距离对比，请注明投影或核对等积/局部投影）。`,
      fix: '做全域面积比较建议切等积投影（equalEarth），做高精度局部量测建议在报告中注明单位与坐标系。',
    });
  }

  const pairKeys = TWO_LAYER_OVERLAY_TOOLS[toolId];
  if (pairKeys) {
    const [kA, kB] = pairKeys;
    const layerA = typeof params[kA] === 'string' ? layers.find((l) => l.name === params[kA]) : undefined;
    const layerB = typeof params[kB] === 'string' ? layers.find((l) => l.name === params[kB]) : undefined;
    if (layerA && layerB && !isRasterLayer(layerA) && !isRasterLayer(layerB)) {
      const boxA = layerA.dataset?.features?.length ? bounds(layerA.dataset.features) : undefined;
      const boxB = layerB.dataset?.features?.length ? bounds(layerB.dataset.features) : undefined;
      if (boxA && boxB && boxesDisjoint(boxA, boxB)) {
        findings.push({
          code: 'GIS104',
          level: 'error',
          message: `图层「${layerA.name}」与「${layerB.name}」的空间外接范围完全不相交，执行 ${toolId} 会静默产出空结果。`,
          fix: '请核对两图层是否覆盖同一研究区，或是否存在经纬度 X/Y 颠倒与坐标系错配。',
        });
      }
    }
  }

  return findings;
}

/**
 * TellGIS-inspired post-execution silent GIS mistake checks on newly produced layers.
 * - GIS404 (warning): zonalStats zones with fewer than 10 valid pixels.
 */
export function checkGpOutput(
  toolId: string,
  createdLayers: SnapshotLayer[],
): SilentGisFinding[] {
  const findings: SilentGisFinding[] = [];
  if (toolId === 'zonalStats') {
    for (const layer of createdLayers) {
      const fields = layer.dataset?.fields ?? [];
      const countIdx = fields.findIndex((f) => /_count$/i.test(f.name ?? ''));
      const features = layer.dataset?.features ?? [];
      if (countIdx >= 0 && features.length > 0) {
        let lowCountZones = 0;
        for (const feat of features) {
          const attrs = (feat as { attrs?: Array<Record<string, unknown>> })?.attrs;
          const cell = attrs?.[countIdx];
          const val = cell && typeof cell === 'object' ? (cell.Int ?? cell.Float) : null;
          if (typeof val !== 'number' || !Number.isFinite(val) || val < 10) {
            lowCountZones++;
          }
        }
        if (lowCountZones > 0) {
          findings.push({
            code: 'GIS404',
            level: 'warning',
            message: `分区统计结果「${layer.name}」中有 ${lowCountZones}/${features.length} 个区域覆盖的有效栅格像元少于 10 个，其均值/标准差代表性偏弱。`,
            fix: '请在汇报中说明小面积分区像元数，或换用更高分辨率栅格后再统计。',
          });
        }
      }
    }
  }
  return findings;
}

/**
 * TellGIS GIS501 check: warn when choropleth shades polygons by a raw count/total field
 * across polygons with markedly unequal sizes.
 */
export function checkThematicSilentMistakes(layer: SnapshotLayer, fieldName: string): SilentGisFinding[] {
  const findings: SilentGisFinding[] = [];
  if (isRasterLayer(layer)) return findings;
  const geom = String(layer.dataset?.geometry_type ?? '').toLowerCase();
  if (!geom.includes('polygon')) return findings;

  const isNormalized = /(density|rate|ratio|pct|percent|per_|avg|mean|index|gdp_per|capita|密度|率|人均|均值)/i.test(fieldName);
  const looksLikeCount = /(^pop(_?est|_?total)?$|population|count|total|num_|cases|gdp_md|人口|总数|数量)/i.test(fieldName);
  if (isNormalized || !looksLikeCount) return findings;

  const features = layer.dataset?.features ?? [];
  if (features.length < 4) return findings;

  const areas: number[] = [];
  for (const feat of features.slice(0, 300)) {
    const b = bounds([feat]);
    if (!b) continue;
    const a = Math.max(0, (b.right - b.left) * (b.top - b.bottom));
    if (a > 0) areas.push(a);
  }
  if (areas.length >= 4) {
    const minA = Math.min(...areas);
    const maxA = Math.max(...areas);
    if (minA > 0 && maxA / minA > 3) {
      findings.push({
        code: 'GIS501',
        level: 'warning',
        message: `字段「${fieldName}」疑似绝对总量指标，且图层多边形面积跨度较大（约 ${(maxA / minA).toFixed(1)} 倍），直接面状分级设色容易受面积大小误导。`,
        fix: '汇报时请注明为绝对总量而非密度；如需消除面积偏差，可改用密度字段或叠加柱状/饼图（layer.diagram）。',
      });
    }
  }
  return findings;
}
