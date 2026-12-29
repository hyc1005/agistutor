import {
  evaluateSafeFormula,
  type CompareMatrixColumn,
  type CompareMatrixRow,
  type FormulaBand,
  type FormulaParam,
  type TimelineStep,
  type WorkbenchVisual,
} from './workbench-course.ts';
import type { Bounds, FeatureRef, LessonScene, SavedLayer } from './scene-types.ts';
import { refKey } from './scene-data.ts';

export type EditableVisualKind = 'bars' | 'formula' | 'timeline' | 'compare-matrix';
export type EditableVisual = Extract<WorkbenchVisual, { kind: EditableVisualKind }>;
export type BarsVisual = Extract<WorkbenchVisual, { kind: 'bars' }>;
export type FormulaVisual = Extract<WorkbenchVisual, { kind: 'formula' }>;
export type TimelineVisual = Extract<WorkbenchVisual, { kind: 'timeline' }>;
export type CompareMatrixVisual = Extract<WorkbenchVisual, { kind: 'compare-matrix' }>;

export const MAX_BAR_ITEMS = 8;
export const MIN_BAR_ITEMS = 1;
export const MAX_FORMULA_PARAMS = 3;
export const MIN_FORMULA_PARAMS = 1;
export const MAX_FORMULA_BANDS = 6;
export const MAX_TIMELINE_STEPS = 8;
export const MIN_TIMELINE_STEPS = 1;
export const MAX_MATRIX_COLUMNS = 6;
export const MIN_MATRIX_COLUMNS = 2;
export const MAX_MATRIX_ROWS = 8;
export const MIN_MATRIX_ROWS = 1;

export function isEditableVisual(visual: WorkbenchVisual | undefined): visual is EditableVisual {
  return Boolean(
    visual
    && (visual.kind === 'bars'
      || visual.kind === 'formula'
      || visual.kind === 'timeline'
      || visual.kind === 'compare-matrix'),
  );
}

export function summarizeEditableVisual(visual: EditableVisual): { title: string; summary: string } {
  if (visual.kind === 'bars') {
    const unitPart = visual.unit.trim() ? ` · ${visual.unit.trim()}` : '';
    return {
      title: '柱状对比数据',
      summary: `${visual.items.length} 项${unitPart}`,
    };
  }
  if (visual.kind === 'formula') {
    const bandCount = visual.bands?.length ?? 0;
    const bandPart = bandCount > 0 ? ` · ${bandCount} 档` : '';
    return {
      title: '公式与参数',
      summary: `${visual.params.length} 参数${bandPart}`,
    };
  }
  if (visual.kind === 'timeline') {
    return {
      title: '演化步骤节点',
      summary: `${visual.steps.length} 步`,
    };
  }
  return {
    title: '对照矩阵数据',
    summary: `${visual.columns.length} 列 × ${visual.rows.length} 行`,
  };
}

export function moveArrayItem<T>(items: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) {
    return [...items];
  }
  const next = [...items];
  const [picked] = next.splice(from, 1);
  next.splice(to, 0, picked);
  return next;
}

function nextUniqueString(existing: Iterable<string>, factory: (n: number) => string, start = 1): string {
  const used = new Set(existing);
  let n = start;
  let candidate = factory(n);
  while (used.has(candidate)) {
    n += 1;
    candidate = factory(n);
  }
  return candidate;
}

/* ---------------- Bars helpers ---------------- */

export function addBarItem(visual: BarsVisual): BarsVisual {
  if (visual.items.length >= MAX_BAR_ITEMS) return visual;
  const label = nextUniqueString(
    visual.items.map((item) => item.label),
    (n) => `对比项 ${n}`,
    visual.items.length + 1,
  );
  return {
    ...visual,
    items: [...visual.items, { label, value: 50 }],
  };
}

export function removeBarItem(visual: BarsVisual, index: number): BarsVisual {
  if (visual.items.length <= MIN_BAR_ITEMS) return visual;
  return {
    ...visual,
    items: visual.items.filter((_, idx) => idx !== index),
  };
}

/* ---------------- Formula helpers ---------------- */

export function addFormulaParam(visual: FormulaVisual): FormulaVisual {
  if (visual.params.length >= MAX_FORMULA_PARAMS) return visual;
  const id = nextUniqueString(
    visual.params.map((p) => p.id),
    (n) => `p${n}`,
    visual.params.length + 1,
  );
  const name = nextUniqueString(
    visual.params.map((p) => p.name),
    (n) => `x${n}`,
    visual.params.length + 1,
  );
  const label = nextUniqueString(
    visual.params.map((p) => p.label),
    (n) => `参数 ${n}`,
    visual.params.length + 1,
  );
  const nextParam: FormulaParam = {
    id,
    name,
    label,
    min: 0,
    max: 100,
    step: 1,
    defaultValue: 50,
  };
  return {
    ...visual,
    params: [...visual.params, nextParam],
  };
}

export function removeFormulaParam(visual: FormulaVisual, index: number): FormulaVisual {
  if (visual.params.length <= MIN_FORMULA_PARAMS) return visual;
  return {
    ...visual,
    params: visual.params.filter((_, idx) => idx !== index),
  };
}

export function normalizeFormulaParamRange(param: FormulaParam): FormulaParam {
  const min = Number.isFinite(param.min) ? param.min : 0;
  const step = Number.isFinite(param.step) && param.step > 0 ? param.step : 1;
  const max = Number.isFinite(param.max) && param.max > min ? param.max : min + Math.max(step * 10, 1);
  const rawDef = Number.isFinite(param.defaultValue) ? param.defaultValue : min;
  const defaultValue = Math.min(max, Math.max(min, rawDef));
  return { ...param, min, max, step, defaultValue };
}

export function addFormulaBand(visual: FormulaVisual): FormulaVisual {
  const existing = visual.bands ?? [];
  if (existing.length >= MAX_FORMULA_BANDS) return visual;
  const lastMax = existing.length > 0 ? existing[existing.length - 1].max : undefined;
  const defaultMax = lastMax !== undefined
    ? Number((lastMax + (Math.abs(lastMax) < 2 ? 0.5 : 10)).toFixed(3))
    : (visual.maxResult ?? 100);
  const label = nextUniqueString(
    existing.map((b) => b.label),
    (n) => `区间 ${n}`,
    existing.length + 1,
  );
  const nextBand: FormulaBand = {
    max: defaultMax,
    label,
    tone: 'neutral',
  };
  return {
    ...visual,
    bands: [...existing, nextBand],
  };
}

export function removeFormulaBand(visual: FormulaVisual, index: number): FormulaVisual {
  const existing = visual.bands ?? [];
  const next = existing.filter((_, idx) => idx !== index);
  if (next.length === 0) {
    const copy = { ...visual };
    delete copy.bands;
    return copy;
  }
  return {
    ...visual,
    bands: next,
  };
}

export type FormulaPreviewCheck =
  | { ok: true; value: number; formatted: string; band?: FormulaBand; warning?: string }
  | { ok: false; message: string };

export function previewFormulaEvaluation(visual: FormulaVisual): FormulaPreviewCheck {
  if (!visual.expression.trim()) {
    return { ok: false, message: '请输入数学表达式，例如 (nir - red) / (nir + red)' };
  }
  const vars: Record<string, number> = {};
  let rangeWarning: string | undefined;
  for (const p of visual.params) {
    const key = p.name.trim();
    if (key) vars[key] = Number.isFinite(p.defaultValue) ? p.defaultValue : p.min;
    if (!rangeWarning && (p.max <= p.min || p.step <= 0)) {
      rangeWarning = `参数「${p.label || p.name}」的上下限或步长需满足 最大 > 最小 且 步长 > 0`;
    }
  }
  const result = evaluateSafeFormula(visual.expression, vars);
  if (result === null) {
    return { ok: false, message: '表达式暂不可计算，请检查变量名、运算符与括号' };
  }
  const formatted = Number.isInteger(result)
    ? String(result)
    : Number(result.toFixed(3)).toString();
  const band = visual.bands && visual.bands.length > 0
    ? (visual.bands.find((b) => result <= b.max) ?? visual.bands[visual.bands.length - 1])
    : undefined;
  return {
    ok: true,
    value: result,
    formatted,
    ...(band ? { band } : {}),
    ...(rangeWarning ? { warning: rangeWarning } : {}),
  };
}

/* ---------------- Timeline helpers ---------------- */

export function addTimelineStep(visual: TimelineVisual): { next: TimelineVisual; addedId: string } | null {
  if (visual.steps.length >= MAX_TIMELINE_STEPS) return null;
  const id = nextUniqueString(
    visual.steps.map((s) => s.id),
    (n) => `step-${n}`,
    visual.steps.length + 1,
  );
  const idx = visual.steps.length + 1;
  const step: TimelineStep = {
    id,
    tag: `步骤 ${String(idx).padStart(2, '0')}`,
    title: `阶段节点 ${idx}`,
    detail: '请输入本阶段的关键演化特征或操作说明。',
  };
  return {
    next: { ...visual, steps: [...visual.steps, step] },
    addedId: id,
  };
}

export function removeTimelineStep(visual: TimelineVisual, index: number): TimelineVisual {
  if (visual.steps.length <= MIN_TIMELINE_STEPS) return visual;
  return {
    ...visual,
    steps: visual.steps.filter((_, idx) => idx !== index),
  };
}

/* ---------------- Compare-Matrix helpers ---------------- */

export function addMatrixColumn(visual: CompareMatrixVisual): CompareMatrixVisual {
  if (visual.columns.length >= MAX_MATRIX_COLUMNS) return visual;
  const id = nextUniqueString(
    visual.columns.map((c) => c.id),
    (n) => `col-${n}`,
    visual.columns.length + 1,
  );
  const label = nextUniqueString(
    visual.columns.map((c) => c.label),
    (n) => `维度 ${n}`,
    visual.columns.length + 1,
  );
  const nextCol: CompareMatrixColumn = { id, label };
  return {
    ...visual,
    columns: [...visual.columns, nextCol],
    rows: visual.rows.map((row) => ({
      ...row,
      values: { ...row.values, [id]: '—' },
    })),
  };
}

export function removeMatrixColumn(visual: CompareMatrixVisual, colIndex: number): CompareMatrixVisual {
  if (visual.columns.length <= MIN_MATRIX_COLUMNS) return visual;
  const removed = visual.columns[colIndex];
  if (!removed) return visual;
  return {
    ...visual,
    columns: visual.columns.filter((_, idx) => idx !== colIndex),
    rows: visual.rows.map((row) => {
      const nextValues = { ...row.values };
      delete nextValues[removed.id];
      return { ...row, values: nextValues };
    }),
  };
}

export function addMatrixRow(visual: CompareMatrixVisual): { next: CompareMatrixVisual; addedId: string } | null {
  if (visual.rows.length >= MAX_MATRIX_ROWS) return null;
  const id = nextUniqueString(
    visual.rows.map((r) => r.id),
    (n) => `row-${n}`,
    visual.rows.length + 1,
  );
  const label = nextUniqueString(
    visual.rows.map((r) => r.label),
    (n) => `对比方案 ${n}`,
    visual.rows.length + 1,
  );
  const values: Record<string, string> = {};
  for (const col of visual.columns) {
    values[col.id] = '—';
  }
  const row: CompareMatrixRow = { id, label, values };
  return {
    next: { ...visual, rows: [...visual.rows, row] },
    addedId: id,
  };
}

export function removeMatrixRow(visual: CompareMatrixVisual, rowIndex: number): CompareMatrixVisual {
  if (visual.rows.length <= MIN_MATRIX_ROWS) return visual;
  return {
    ...visual,
    rows: visual.rows.filter((_, idx) => idx !== rowIndex),
  };
}

/* ---------------- Map-Scene Camera Bounds & Focus helpers (P2) ---------------- */

export const MAX_SCENE_FOCUS = 60;

const MAX_BOUND_LNG = 179.999;
const MAX_BOUND_LAT = 85;

function roundCoord(value: number): number {
  return Math.round(value * 1e5) / 1e5;
}

/**
 * Clamp and round a MapLibre viewport Bounds into a valid WGS84 / Web Mercator Bounds
 * accepted by `parseBounds` (`west < east`, `south < north`, `|lng| <= 180`, `|lat| <= 85.0511`).
 */
export function clampSceneBounds(raw: Bounds | null | undefined): Bounds | null {
  if (!raw || raw.length !== 2) return null;
  const [[rawW, rawS], [rawE, rawN]] = raw;
  if (
    !Number.isFinite(rawW)
    || !Number.isFinite(rawS)
    || !Number.isFinite(rawE)
    || !Number.isFinite(rawN)
  ) {
    return null;
  }
  const west = roundCoord(Math.max(-MAX_BOUND_LNG, Math.min(MAX_BOUND_LNG, rawW)));
  const east = roundCoord(Math.max(-MAX_BOUND_LNG, Math.min(MAX_BOUND_LNG, rawE)));
  const south = roundCoord(Math.max(-MAX_BOUND_LAT, Math.min(MAX_BOUND_LAT, rawS)));
  const north = roundCoord(Math.max(-MAX_BOUND_LAT, Math.min(MAX_BOUND_LAT, rawN)));
  if (west >= east || south >= north) return null;
  return [[west, south], [east, north]];
}

function formatDegree(value: number, posHemisphere: string, negHemisphere: string, digits: number): string {
  const abs = Math.abs(value).toFixed(digits);
  if (Math.abs(value) < 1e-6) return `0°`;
  return `${abs}°${value >= 0 ? posHemisphere : negHemisphere}`;
}

export function formatBoundsSummary(bounds: Bounds | undefined): string {
  if (!bounds) return '自动适配可见图层范围';
  const [[west, south], [east, north]] = bounds;
  const span = Math.max(Math.abs(east - west), Math.abs(north - south));
  const digits = span < 0.2 ? 4 : span < 5 ? 2 : 1;
  return `${formatDegree(west, 'E', 'W', digits)}–${formatDegree(east, 'E', 'W', digits)} · ${formatDegree(south, 'N', 'S', digits)}–${formatDegree(north, 'N', 'S', digits)}`;
}

export function toggleSceneFocus(
  scene: LessonScene,
  ref: FeatureRef,
): { next: LessonScene; action: 'added' | 'removed' | 'full' } {
  const existing = scene.map.focus ?? [];
  const targetKey = refKey(ref);
  const exists = existing.some((item) => refKey(item) === targetKey);
  if (exists) {
    const nextFocus = existing.filter((item) => refKey(item) !== targetKey);
    const nextLabels = scene.map.labels?.filter((lbl) => refKey(lbl.feature) !== targetKey);
    const nextMap = { ...scene.map };
    if (nextFocus.length > 0) nextMap.focus = nextFocus;
    else delete nextMap.focus;
    if (nextLabels && nextLabels.length > 0) nextMap.labels = nextLabels;
    else delete nextMap.labels;
    return {
      next: { ...scene, map: nextMap },
      action: 'removed',
    };
  }
  if (existing.length >= MAX_SCENE_FOCUS) {
    return { next: scene, action: 'full' };
  }
  return {
    next: {
      ...scene,
      map: {
        ...scene.map,
        focus: [...existing, ref],
      },
    },
    action: 'added',
  };
}

export function removeSceneFocus(scene: LessonScene, ref: FeatureRef): LessonScene {
  const existing = scene.map.focus ?? [];
  const targetKey = refKey(ref);
  if (!existing.some((item) => refKey(item) === targetKey)) return scene;
  return toggleSceneFocus(scene, ref).next;
}

export function clearSceneFocus(scene: LessonScene): LessonScene {
  const nextMap = { ...scene.map };
  delete nextMap.focus;
  delete nextMap.labels;
  return { ...scene, map: nextMap };
}

export function resolveFocusChipLabel(layers: readonly SavedLayer[], ref: FeatureRef): string {
  const layer = layers.find((item) => item.id === ref.layerId);
  if (!layer) return `${ref.layerId} · ${String(ref.featureId)}`;
  const feat = (layer.data?.features ?? []).find((f, idx) => {
    const fid = f.id ?? idx;
    return typeof fid === typeof ref.featureId && String(fid) === String(ref.featureId);
  });
  const props = feat?.properties;
  const rawName = props && typeof props === 'object' ? (props as Record<string, unknown>).name : undefined;
  const featLabel = typeof rawName === 'string' && rawName.trim()
    ? rawName.trim()
    : typeof rawName === 'number' && Number.isFinite(rawName)
      ? String(rawName)
      : String(ref.featureId);
  return `${layer.name} · ${featLabel}`;
}
