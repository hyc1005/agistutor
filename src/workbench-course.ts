/**
 * 标准工作台自定义课程（schemaVersion: 2, kind: 'workbench'）。
 * 让代码基础不强的作者也能直接使用 AGISTutor 内置课程同款的
 * CourseChapterDeck / ExhibitFrame / ChapterReadout / 分段按钮 / 下拉框 / 精密滑条 / ExercismQuiz / 概念速查。
 */

export type WorkbenchControl =
  | {
      kind: 'buttons';
      label: string;
      options: { id: string; label: string }[];
    }
  | {
      kind: 'select';
      label: string;
      options: { id: string; label: string; meta?: string }[];
    }
  | {
      kind: 'slider';
      label: string;
      min: number;
      max: number;
      step: number;
      unit: string;
      defaultValue: number;
      stops: { max: number; stateId: string; badge?: string }[];
    };

export type DiagramPreset =
  | 'subduction'
  | 'ridge'
  | 'collision'
  | 'transform'
  | 'depth-profile'
  | 'earth-layers';

export type FormulaParam = {
  id: string;
  name: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit?: string;
};

export type HotspotPin = {
  id: string;
  xPct: number;
  yPct: number;
  label: string;
  detail: string;
  metric?: string;
};

export type TimelineStep = {
  id: string;
  tag: string;
  title: string;
  detail: string;
  metric?: string;
};

export type FormulaBand = {
  max: number;
  label: string;
  tone?: 'good' | 'warn' | 'neutral';
};

export type CompareMatrixColumn = {
  id: string;
  label: string;
};

export type CompareMatrixRow = {
  id: string;
  label: string;
  values: Record<string, string>;
  highlight?: boolean;
  badge?: string;
};

export type ProfileChartPoint = {
  x: string;
  y: number;
  note?: string;
};

export type ProfileChartSeries = {
  id: string;
  label: string;
  color?: 'accent' | 'secondary' | 'muted';
  points: ProfileChartPoint[];
};

export type ProfileChartBand = {
  label: string;
  min: number;
  max: number;
};

export type GeoSketchPolygon = {
  id: string;
  points: [number, number][];
  label?: string;
  tone?: 'accent' | 'secondary' | 'muted' | 'highlight';
};

export type GeoSketchLine = {
  id: string;
  points: [number, number][];
  label?: string;
  dashed?: boolean;
  tone?: 'accent' | 'secondary' | 'muted';
};

export type GeoSketchPoint = {
  id: string;
  x: number;
  y: number;
  label: string;
  detail?: string;
  tone?: 'accent' | 'secondary' | 'muted';
};

export type WorkbenchVisual =
  | {
      kind: 'diagram';
      preset: DiagramPreset;
      focus?: string;
      depthKm?: number;
    }
  | {
      kind: 'bars';
      unit: string;
      items: { label: string; value: number; note?: string; accent?: boolean }[];
    }
  | {
      kind: 'image';
      src: string;
      alt: string;
      caption?: string;
    }
  | {
      kind: 'swipe';
      beforeSrc: string;
      afterSrc: string;
      beforeLabel: string;
      afterLabel: string;
      defaultSplit?: number;
    }
  | {
      kind: 'formula';
      expression: string;
      resultLabel: string;
      resultUnit?: string;
      minResult?: number;
      maxResult?: number;
      params: FormulaParam[];
      bands?: FormulaBand[];
    }
  | {
      kind: 'hotspot';
      src?: string;
      alt?: string;
      pins: HotspotPin[];
    }
  | {
      kind: 'timeline';
      steps: TimelineStep[];
    }
  | {
      kind: 'compare-matrix';
      columns: CompareMatrixColumn[];
      rows: CompareMatrixRow[];
      footnote?: string;
    }
  | {
      kind: 'profile-chart';
      xLabel: string;
      yLabel: string;
      yUnit?: string;
      series: ProfileChartSeries[];
      bands?: ProfileChartBand[];
    }
  | {
      kind: 'geo-sketch';
      caption?: string;
      polygons?: GeoSketchPolygon[];
      lines?: GeoSketchLine[];
      points?: GeoSketchPoint[];
    };

export type WorkbenchState = {
  id: string;
  title: string;
  tag?: string;
  conclusion: string;
  metrics: { label: string; value: string }[];
  visual: WorkbenchVisual;
  meter?: { label: string; value: string };
  footerNote?: string;
};

export type WorkbenchChapter = {
  id: string;
  code: string;
  title: string;
  exhibitTitle: string;
  exhibitMeta: string;
  question: string;
  missionPrompt?: string;
  missionDoneLabel?: string;
  control?: WorkbenchControl;
  states: WorkbenchState[];
};

export type WorkbenchQuizItem = {
  id: string;
  prompt: string;
  choices: { id: string; label: string }[];
  answer: string;
  explain: string;
  chapterId?: string;
};

export type WorkbenchSections = {
  showQuiz?: boolean;
  showGlossary?: boolean;
};

export type WorkbenchCourse = {
  schemaVersion: 2;
  kind: 'workbench';
  id: string;
  title: string;
  subtitle: string;
  attribution: string;
  sections?: WorkbenchSections;
  chapters: WorkbenchChapter[];
  quiz: WorkbenchQuizItem[];
  glossary: { term: string; detail: string }[];
};

const STORAGE_KEY = 'agistutor:workbench-courses:v1';
export const MAX_WORKBENCH_PACKAGE = 2 * 1024 * 1024;

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label}格式无效，应为对象。`);
  }
  return value as Record<string, unknown>;
}

function asText(value: unknown, label: string, max = 600, allowEmpty = false): string {
  if (typeof value !== 'string') throw new Error(`${label}应为文本。`);
  const trimmed = value.trim();
  if (!allowEmpty && !trimmed) throw new Error(`${label}不能为空。`);
  return trimmed.slice(0, max);
}

export function isWorkbenchCourseJson(raw: unknown): boolean {
  return Boolean(
    raw && typeof raw === 'object' && !Array.isArray(raw)
    && (raw as Record<string, unknown>).kind === 'workbench'
    && (raw as Record<string, unknown>).schemaVersion === 2,
  );
}

export function validateWorkbenchCourse(raw: unknown, keepId?: string): WorkbenchCourse {
  const obj = asRecord(raw, '工作台课程');
  if (obj.schemaVersion !== 2 || obj.kind !== 'workbench') {
    throw new Error('工作台课程需包含 schemaVersion: 2 与 kind: "workbench"。');
  }
  const title = asText(obj.title, '课程标题', 100);
  const subtitle = typeof obj.subtitle === 'string' ? obj.subtitle.trim().slice(0, 240) : '';
  const attribution = typeof obj.attribution === 'string' ? obj.attribution.trim().slice(0, 300) : '';

  if (!Array.isArray(obj.chapters) || obj.chapters.length === 0) {
    throw new Error('工作台课程至少需要 1 个交互章节。');
  }
  const chapters: WorkbenchChapter[] = obj.chapters.slice(0, 12).map((item, idx) => {
    const ch = asRecord(item, `第 ${idx + 1} 节`);
    const id = asText(ch.id, `第 ${idx + 1} 节 ID`, 60);
    const code = typeof ch.code === 'string' && ch.code.trim() ? ch.code.trim().slice(0, 6) : String(idx + 1).padStart(2, '0');
    const chTitle = asText(ch.title, `第 ${idx + 1} 节标题`, 40);
    const exhibitTitle = asText(ch.exhibitTitle ?? chTitle, `第 ${idx + 1} 节展品标题`, 60);
    const exhibitMeta = typeof ch.exhibitMeta === 'string' ? ch.exhibitMeta.trim().slice(0, 60) : '交互模拟';
    const question = asText(ch.question, `第 ${idx + 1} 节核心问题`, 180);

    let control: WorkbenchControl | undefined;
    if (ch.control && typeof ch.control === 'object') {
      const ctrlObj = asRecord(ch.control, `第 ${idx + 1} 节控件`);
      if (ctrlObj.kind === 'buttons' || ctrlObj.kind === 'select') {
        if (!Array.isArray(ctrlObj.options) || ctrlObj.options.length === 0) {
          throw new Error(`第 ${idx + 1} 节控件至少需要 1 个选项。`);
        }
        const options = ctrlObj.options.slice(0, 10).map((opt, oi) => {
          const o = asRecord(opt, `选项 ${oi + 1}`);
          return {
            id: asText(o.id, `选项 ${oi + 1} ID`, 60),
            label: asText(o.label, `选项 ${oi + 1} 名称`, 40),
            ...(typeof o.meta === 'string' && o.meta.trim() ? { meta: o.meta.trim().slice(0, 40) } : {}),
          };
        });
        control = ctrlObj.kind === 'buttons'
          ? { kind: 'buttons', label: asText(ctrlObj.label ?? '切换状态', '控件标签', 40), options: options.map(({ id: oid, label }) => ({ id: oid, label })) }
          : { kind: 'select', label: asText(ctrlObj.label ?? '选择对象', '控件标签', 40), options };
      } else if (ctrlObj.kind === 'slider') {
        const min = Number(ctrlObj.min);
        const max = Number(ctrlObj.max);
        const step = Number(ctrlObj.step) || 1;
        const defaultValue = Number(ctrlObj.defaultValue ?? min);
        if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
          throw new Error(`第 ${idx + 1} 节滑条范围无效。`);
        }
        if (!Array.isArray(ctrlObj.stops) || ctrlObj.stops.length === 0) {
          throw new Error(`第 ${idx + 1} 节滑条至少需要 1 个分段映射。`);
        }
        const stops = ctrlObj.stops.slice(0, 8).map((s, si) => {
          const st = asRecord(s, `滑条分段 ${si + 1}`);
          return {
            max: Number(st.max),
            stateId: asText(st.stateId, `滑条分段 ${si + 1} stateId`, 60),
            ...(typeof st.badge === 'string' && st.badge.trim() ? { badge: st.badge.trim().slice(0, 30) } : {}),
          };
        });
        control = {
          kind: 'slider',
          label: asText(ctrlObj.label ?? '参数调节', '滑条标签', 40),
          min,
          max,
          step: step > 0 ? step : 1,
          unit: typeof ctrlObj.unit === 'string' ? ctrlObj.unit.trim().slice(0, 16) : '',
          defaultValue: Math.min(max, Math.max(min, Number.isFinite(defaultValue) ? defaultValue : min)),
          stops,
        };
      } else {
        throw new Error(`第 ${idx + 1} 节控件类型不支持（需为 buttons / select / slider）。`);
      }
    }

    if (!Array.isArray(ch.states) || ch.states.length === 0) {
      throw new Error(`第 ${idx + 1} 节至少需要 1 个展示状态。`);
    }
    const states: WorkbenchState[] = ch.states.slice(0, 10).map((s, si) => {
      const st = asRecord(s, `状态 ${si + 1}`);
      const visualRaw = asRecord(st.visual, `状态 ${si + 1} 舞台配置`);
      let visual: WorkbenchVisual;
      if (visualRaw.kind === 'diagram') {
        visual = {
          kind: 'diagram',
          preset: asText(visualRaw.preset, '图解预设', 40) as DiagramPreset,
          ...(typeof visualRaw.focus === 'string' ? { focus: visualRaw.focus.slice(0, 40) } : {}),
          ...(typeof visualRaw.depthKm === 'number' && Number.isFinite(visualRaw.depthKm) ? { depthKm: visualRaw.depthKm } : {}),
        };
      } else if (visualRaw.kind === 'bars') {
        const items = Array.isArray(visualRaw.items) ? visualRaw.items.slice(0, 8).map((b, bi) => {
          const bar = asRecord(b, `柱状项 ${bi + 1}`);
          return {
            label: asText(bar.label, `柱状项 ${bi + 1} 名称`, 32),
            value: Number(bar.value) || 0,
            ...(typeof bar.note === 'string' ? { note: bar.note.slice(0, 40) } : {}),
            ...(bar.accent ? { accent: true } : {}),
          };
        }) : [];
        visual = { kind: 'bars', unit: typeof visualRaw.unit === 'string' ? visualRaw.unit.slice(0, 20) : '', items };
      } else if (visualRaw.kind === 'image') {
        visual = {
          kind: 'image',
          src: asText(visualRaw.src, '图片地址', 600_000),
          alt: asText(visualRaw.alt ?? '展品图片', '图片说明', 120),
          ...(typeof visualRaw.caption === 'string' ? { caption: visualRaw.caption.slice(0, 160) } : {}),
        };
      } else if (visualRaw.kind === 'swipe') {
        const splitRaw = Number(visualRaw.defaultSplit ?? 50);
        visual = {
          kind: 'swipe',
          beforeSrc: typeof visualRaw.beforeSrc === 'string' ? visualRaw.beforeSrc.trim().slice(0, 600_000) : '',
          afterSrc: typeof visualRaw.afterSrc === 'string' ? visualRaw.afterSrc.trim().slice(0, 600_000) : '',
          beforeLabel: asText(visualRaw.beforeLabel ?? '变化前', '左侧标签', 32),
          afterLabel: asText(visualRaw.afterLabel ?? '变化后', '右侧标签', 32),
          defaultSplit: Number.isFinite(splitRaw) ? Math.max(10, Math.min(90, splitRaw)) : 50,
        };
      } else if (visualRaw.kind === 'formula') {
        const params = Array.isArray(visualRaw.params)
          ? visualRaw.params.slice(0, 3).map((p, pi) => {
              const pr = asRecord(p, `公式参数 ${pi + 1}`);
              const min = Number(pr.min ?? 0);
              const max = Number(pr.max ?? 100);
              const step = Number(pr.step ?? 1);
              const def = Number(pr.defaultValue ?? min);
              return {
                id: asText(pr.id ?? `p${pi + 1}`, `参数 ${pi + 1} ID`, 32),
                name: asText(pr.name ?? `x${pi + 1}`, `参数 ${pi + 1} 变量名`, 24),
                label: asText(pr.label ?? `参数 ${pi + 1}`, `参数 ${pi + 1} 名称`, 32),
                min: Number.isFinite(min) ? min : 0,
                max: Number.isFinite(max) && max > min ? max : min + 10,
                step: Number.isFinite(step) && step > 0 ? step : 1,
                defaultValue: Number.isFinite(def) ? def : min,
                ...(typeof pr.unit === 'string' && pr.unit.trim() ? { unit: pr.unit.trim().slice(0, 16) } : {}),
              };
            })
          : [];
        if (!params.length) throw new Error('公式实验室至少需要 1 个参数。');
        const bands: FormulaBand[] | undefined = Array.isArray(visualRaw.bands)
          ? visualRaw.bands.slice(0, 6).flatMap((b, bi): FormulaBand[] => {
              if (!b || typeof b !== 'object' || Array.isArray(b)) return [];
              const br = b as Record<string, unknown>;
              const max = Number(br.max);
              if (!Number.isFinite(max)) return [];
              const tone: FormulaBand['tone'] = br.tone === 'good' || br.tone === 'warn' || br.tone === 'neutral'
                ? br.tone
                : undefined;
              return [{
                max,
                label: asText(br.label ?? `区间 ${bi + 1}`, `分级区间 ${bi + 1} 标签`, 32),
                ...(tone ? { tone } : {}),
              }];
            })
          : undefined;
        visual = {
          kind: 'formula',
          expression: asText(visualRaw.expression, '数学表达式', 160),
          resultLabel: asText(visualRaw.resultLabel ?? '计算结果', '结果名称', 40),
          ...(typeof visualRaw.resultUnit === 'string' && visualRaw.resultUnit.trim() ? { resultUnit: visualRaw.resultUnit.trim().slice(0, 16) } : {}),
          ...(typeof visualRaw.minResult === 'number' && Number.isFinite(visualRaw.minResult) ? { minResult: visualRaw.minResult } : {}),
          ...(typeof visualRaw.maxResult === 'number' && Number.isFinite(visualRaw.maxResult) ? { maxResult: visualRaw.maxResult } : {}),
          params,
          ...(bands && bands.length > 0 ? { bands } : {}),
        };
      } else if (visualRaw.kind === 'compare-matrix') {
        const columns = Array.isArray(visualRaw.columns)
          ? visualRaw.columns.slice(0, 6).map((c, ci) => {
              const cr = asRecord(c, `对照矩阵列 ${ci + 1}`);
              return {
                id: asText(cr.id ?? `col-${ci + 1}`, `列 ${ci + 1} ID`, 40),
                label: asText(cr.label, `列 ${ci + 1} 标题`, 40),
              };
            })
          : [];
        if (columns.length < 2) throw new Error('多维对照矩阵至少需要 2 列。');
        const rows = Array.isArray(visualRaw.rows)
          ? visualRaw.rows.slice(0, 8).map((r, ri) => {
              const rr = asRecord(r, `对照矩阵行 ${ri + 1}`);
              const rawVals = rr.values && typeof rr.values === 'object' && !Array.isArray(rr.values)
                ? (rr.values as Record<string, unknown>)
                : {};
              const values: Record<string, string> = {};
              for (const col of columns) {
                const v = rawVals[col.id];
                values[col.id] = v === undefined || v === null ? '—' : String(v).trim().slice(0, 120) || '—';
              }
              return {
                id: asText(rr.id ?? `row-${ri + 1}`, `行 ${ri + 1} ID`, 40),
                label: asText(rr.label, `行 ${ri + 1} 名称`, 48),
                values,
                ...(rr.highlight ? { highlight: true } : {}),
                ...(typeof rr.badge === 'string' && rr.badge.trim() ? { badge: rr.badge.trim().slice(0, 28) } : {}),
              };
            })
          : [];
        if (!rows.length) throw new Error('多维对照矩阵至少需要 1 行。');
        visual = {
          kind: 'compare-matrix',
          columns,
          rows,
          ...(typeof visualRaw.footnote === 'string' && visualRaw.footnote.trim()
            ? { footnote: visualRaw.footnote.trim().slice(0, 160) }
            : {}),
        };
      } else if (visualRaw.kind === 'profile-chart') {
        const series = Array.isArray(visualRaw.series)
          ? visualRaw.series.slice(0, 3).map((srRaw, sIdx) => {
              const sr = asRecord(srRaw, `曲线序列 ${sIdx + 1}`);
              const points = Array.isArray(sr.points)
                ? sr.points.slice(0, 24).map((ptRaw, pIdx) => {
                    const pt = asRecord(ptRaw, `数据点 ${pIdx + 1}`);
                    const y = Number(pt.y);
                    if (!Number.isFinite(y)) throw new Error(`曲线序列 ${sIdx + 1} 第 ${pIdx + 1} 个点的 y 值无效。`);
                    return {
                      x: asText(typeof pt.x === 'number' ? String(pt.x) : pt.x, `数据点 ${pIdx + 1} x 标签`, 24),
                      y,
                      ...(typeof pt.note === 'string' && pt.note.trim() ? { note: pt.note.trim().slice(0, 120) } : {}),
                    };
                  })
                : [];
              if (points.length < 2) throw new Error(`曲线序列 ${sIdx + 1} 至少需要 2 个数据点。`);
              const color: ProfileChartSeries['color'] = sr.color === 'accent' || sr.color === 'secondary' || sr.color === 'muted'
                ? sr.color
                : undefined;
              return {
                id: asText(sr.id ?? `series-${sIdx + 1}`, `序列 ${sIdx + 1} ID`, 40),
                label: asText(sr.label, `序列 ${sIdx + 1} 名称`, 40),
                ...(color ? { color } : {}),
                points,
              };
            })
          : [];
        if (!series.length) throw new Error('二维曲线图至少需要 1 条数据序列。');
        const bands = Array.isArray(visualRaw.bands)
          ? visualRaw.bands.slice(0, 4).flatMap((bRaw, bIdx) => {
              if (!bRaw || typeof bRaw !== 'object' || Array.isArray(bRaw)) return [];
              const br = bRaw as Record<string, unknown>;
              const min = Number(br.min);
              const max = Number(br.max);
              if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return [];
              return [{
                label: asText(br.label ?? `区间 ${bIdx + 1}`, `参考带 ${bIdx + 1} 标签`, 32),
                min,
                max,
              }];
            })
          : undefined;
        visual = {
          kind: 'profile-chart',
          xLabel: asText(visualRaw.xLabel ?? '横轴', '横轴名称', 40),
          yLabel: asText(visualRaw.yLabel ?? '纵轴', '纵轴名称', 40),
          ...(typeof visualRaw.yUnit === 'string' && visualRaw.yUnit.trim() ? { yUnit: visualRaw.yUnit.trim().slice(0, 16) } : {}),
          series,
          ...(bands && bands.length > 0 ? { bands } : {}),
        };
      } else if (visualRaw.kind === 'geo-sketch') {
        const clampCoord = (n: unknown) => {
          const v = Number(n);
          return Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 50;
        };
        const parsePairs = (rawPts: unknown): [number, number][] =>
          Array.isArray(rawPts)
            ? rawPts.slice(0, 32).flatMap((p): [number, number][] =>
                Array.isArray(p) && p.length >= 2 ? [[clampCoord(p[0]), clampCoord(p[1])]] : [],
              )
            : [];
        const polygons: GeoSketchPolygon[] = Array.isArray(visualRaw.polygons)
          ? visualRaw.polygons.slice(0, 12).flatMap((polyRaw, pi): GeoSketchPolygon[] => {
              if (!polyRaw || typeof polyRaw !== 'object' || Array.isArray(polyRaw)) return [];
              const pr = polyRaw as Record<string, unknown>;
              const pts = parsePairs(pr.points);
              if (pts.length < 3) return [];
              const tone: GeoSketchPolygon['tone'] =
                pr.tone === 'accent' || pr.tone === 'secondary' || pr.tone === 'muted' || pr.tone === 'highlight'
                  ? pr.tone
                  : undefined;
              return [{
                id: asText(pr.id ?? `poly-${pi + 1}`, `多边形 ${pi + 1} ID`, 40),
                points: pts,
                ...(typeof pr.label === 'string' && pr.label.trim() ? { label: pr.label.trim().slice(0, 32) } : {}),
                ...(tone ? { tone } : {}),
              }];
            })
          : [];
        const lines: GeoSketchLine[] = Array.isArray(visualRaw.lines)
          ? visualRaw.lines.slice(0, 16).flatMap((lineRaw, li): GeoSketchLine[] => {
              if (!lineRaw || typeof lineRaw !== 'object' || Array.isArray(lineRaw)) return [];
              const lr = lineRaw as Record<string, unknown>;
              const pts = parsePairs(lr.points);
              if (pts.length < 2) return [];
              const tone: GeoSketchLine['tone'] =
                lr.tone === 'accent' || lr.tone === 'secondary' || lr.tone === 'muted' ? lr.tone : undefined;
              return [{
                id: asText(lr.id ?? `line-${li + 1}`, `线段 ${li + 1} ID`, 40),
                points: pts,
                ...(typeof lr.label === 'string' && lr.label.trim() ? { label: lr.label.trim().slice(0, 32) } : {}),
                ...(lr.dashed ? { dashed: true } : {}),
                ...(tone ? { tone } : {}),
              }];
            })
          : [];
        const points: GeoSketchPoint[] = Array.isArray(visualRaw.points)
          ? visualRaw.points.slice(0, 20).flatMap((ptRaw, pti): GeoSketchPoint[] => {
              if (!ptRaw || typeof ptRaw !== 'object' || Array.isArray(ptRaw)) return [];
              const pr = ptRaw as Record<string, unknown>;
              const tone: GeoSketchPoint['tone'] =
                pr.tone === 'accent' || pr.tone === 'secondary' || pr.tone === 'muted' ? pr.tone : undefined;
              return [{
                id: asText(pr.id ?? `pt-${pti + 1}`, `控制点 ${pti + 1} ID`, 40),
                x: clampCoord(pr.x),
                y: clampCoord(pr.y),
                label: asText(pr.label ?? `点 ${pti + 1}`, `控制点 ${pti + 1} 名称`, 32),
                ...(typeof pr.detail === 'string' && pr.detail.trim() ? { detail: pr.detail.trim().slice(0, 200) } : {}),
                ...(tone ? { tone } : {}),
              }];
            })
          : [];
        if (polygons.length === 0 && lines.length === 0 && points.length === 0) {
          throw new Error('几何示意画布（geo-sketch）至少需要包含 1 个多边形、线段或点。');
        }
        visual = {
          kind: 'geo-sketch',
          ...(typeof visualRaw.caption === 'string' && visualRaw.caption.trim()
            ? { caption: visualRaw.caption.trim().slice(0, 140) }
            : {}),
          ...(polygons.length ? { polygons } : {}),
          ...(lines.length ? { lines } : {}),
          ...(points.length ? { points } : {}),
        };
      } else if (visualRaw.kind === 'hotspot') {
        const pins = Array.isArray(visualRaw.pins)
          ? visualRaw.pins.slice(0, 12).map((pin, pi) => {
              const pr = asRecord(pin, `热点 ${pi + 1}`);
              const xPct = Number(pr.xPct ?? 50);
              const yPct = Number(pr.yPct ?? 50);
              return {
                id: asText(pr.id ?? `pin-${pi + 1}`, `热点 ${pi + 1} ID`, 40),
                xPct: Number.isFinite(xPct) ? Math.max(4, Math.min(96, xPct)) : 50,
                yPct: Number.isFinite(yPct) ? Math.max(6, Math.min(94, yPct)) : 50,
                label: asText(pr.label, `热点 ${pi + 1} 标题`, 40),
                detail: asText(pr.detail, `热点 ${pi + 1} 说明`, 240),
                ...(typeof pr.metric === 'string' && pr.metric.trim() ? { metric: pr.metric.trim().slice(0, 40) } : {}),
              };
            })
          : [];
        visual = {
          kind: 'hotspot',
          ...(typeof visualRaw.src === 'string' && visualRaw.src.trim() ? { src: visualRaw.src.trim().slice(0, 600_000) } : {}),
          ...(typeof visualRaw.alt === 'string' && visualRaw.alt.trim() ? { alt: visualRaw.alt.trim().slice(0, 120) } : {}),
          pins,
        };
      } else if (visualRaw.kind === 'timeline') {
        const steps = Array.isArray(visualRaw.steps)
          ? visualRaw.steps.slice(0, 8).map((stp, si2) => {
              const sr = asRecord(stp, `演化节点 ${si2 + 1}`);
              return {
                id: asText(sr.id ?? `step-${si2 + 1}`, `节点 ${si2 + 1} ID`, 40),
                tag: asText(sr.tag ?? `阶段 ${si2 + 1}`, `节点 ${si2 + 1} 标签`, 24),
                title: asText(sr.title, `节点 ${si2 + 1} 标题`, 60),
                detail: asText(sr.detail, `节点 ${si2 + 1} 说明`, 260),
                ...(typeof sr.metric === 'string' && sr.metric.trim() ? { metric: sr.metric.trim().slice(0, 40) } : {}),
              };
            })
          : [];
        if (!steps.length) throw new Error('演化时间轴至少需要 1 个阶段节点。');
        visual = { kind: 'timeline', steps };
      } else {
        throw new Error(`状态 ${si + 1} 舞台类型不支持。`);
      }

      const metrics = Array.isArray(st.metrics)
        ? st.metrics.slice(0, 3).map((m, mi) => {
          const mr = asRecord(m, `指标 ${mi + 1}`);
          return {
            label: asText(mr.label, `指标 ${mi + 1} 名称`, 30),
            value: asText(mr.value, `指标 ${mi + 1} 数值`, 40),
          };
        })
        : [];

      const meter = st.meter && typeof st.meter === 'object'
        ? {
          label: asText((st.meter as Record<string, unknown>).label, '仪表标签', 30),
          value: asText((st.meter as Record<string, unknown>).value, '仪表数值', 30),
        }
        : undefined;

      return {
        id: asText(st.id, `状态 ${si + 1} ID`, 60),
        title: asText(st.title, `状态 ${si + 1} 标题`, 80),
        ...(typeof st.tag === 'string' && st.tag.trim() ? { tag: st.tag.trim().slice(0, 32) } : {}),
        conclusion: asText(st.conclusion, `状态 ${si + 1} 结论`, 400),
        metrics,
        visual,
        ...(meter ? { meter } : {}),
        ...(typeof st.footerNote === 'string' && st.footerNote.trim() ? { footerNote: st.footerNote.trim().slice(0, 120) } : {}),
      };
    });

    return {
      id,
      code,
      title: chTitle,
      exhibitTitle,
      exhibitMeta,
      question,
      ...(typeof ch.missionPrompt === 'string' && ch.missionPrompt.trim() ? { missionPrompt: ch.missionPrompt.trim().slice(0, 120) } : {}),
      ...(typeof ch.missionDoneLabel === 'string' && ch.missionDoneLabel.trim() ? { missionDoneLabel: ch.missionDoneLabel.trim().slice(0, 120) } : {}),
      ...(control ? { control } : {}),
      states,
    };
  });

  const quiz: WorkbenchQuizItem[] = Array.isArray(obj.quiz)
    ? obj.quiz.slice(0, 12).map((q, qi) => {
      const qr = asRecord(q, `自测题 ${qi + 1}`);
      const choices = Array.isArray(qr.choices)
        ? qr.choices.slice(0, 5).map((c, ci) => {
          const cr = asRecord(c, `选项 ${ci + 1}`);
          return {
            id: asText(cr.id, `选项 ${ci + 1} ID`, 20),
            label: asText(cr.label, `选项 ${ci + 1} 文案`, 140),
          };
        })
        : [];
      return {
        id: asText(qr.id ?? `q-${qi + 1}`, `题目 ${qi + 1} ID`, 40),
        prompt: asText(qr.prompt, `题目 ${qi + 1} 题干`, 240),
        choices,
        answer: asText(qr.answer, `题目 ${qi + 1} 答案`, 20),
        explain: asText(qr.explain, `题目 ${qi + 1} 解析`, 300),
        ...(typeof qr.chapterId === 'string' && qr.chapterId.trim() ? { chapterId: qr.chapterId.trim().slice(0, 60) } : {}),
      };
    })
    : [];

  const glossary = Array.isArray(obj.glossary)
    ? obj.glossary.slice(0, 20).map((g, gi) => {
      const gr = asRecord(g, `术语 ${gi + 1}`);
      return {
        term: asText(gr.term, `术语 ${gi + 1} 名称`, 60),
        detail: asText(gr.detail, `术语 ${gi + 1} 说明`, 300),
      };
    })
    : [];

  const resolvedId = keepId
    ?? (typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 80) : crypto.randomUUID());

  const sectionsRaw = obj.sections && typeof obj.sections === 'object'
    ? (obj.sections as Record<string, unknown>)
    : undefined;
  const sections: WorkbenchSections | undefined = sectionsRaw
    ? {
        showQuiz: sectionsRaw.showQuiz !== false,
        showGlossary: sectionsRaw.showGlossary !== false,
      }
    : undefined;

  return {
    schemaVersion: 2,
    kind: 'workbench',
    id: resolvedId,
    title,
    subtitle,
    attribution,
    ...(sections ? { sections } : {}),
    chapters,
    quiz,
    glossary,
  };
}

export function readWorkbenchCourses(): WorkbenchCourse[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((entry) => {
      try { return [validateWorkbenchCourse(entry)]; } catch { return []; }
    });
  } catch {
    return [];
  }
}

export function saveWorkbenchCourses(courses: WorkbenchCourse[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(courses));
}

export function upsertWorkbenchCourse(course: WorkbenchCourse): WorkbenchCourse[] {
  const existing = readWorkbenchCourses();
  const idx = existing.findIndex((item) => item.id === course.id);
  const next = idx >= 0
    ? existing.map((item, at) => (at === idx ? course : item))
    : [course, ...existing];
  saveWorkbenchCourses(next);
  return next;
}

export function removeWorkbenchCourse(id: string): WorkbenchCourse[] {
  const next = readWorkbenchCourses().filter((item) => item.id !== id);
  saveWorkbenchCourses(next);
  return next;
}

export function emptyWorkbenchCourse(): WorkbenchCourse {
  return {
    schemaVersion: 2,
    kind: 'workbench',
    id: crypto.randomUUID(),
    title: '未命名工作台课程',
    subtitle: '使用 AGISTutor 标准课程工作台组件编排的交互式课程。',
    attribution: '作者自建教学内容',
    chapters: [
      {
        id: 'ch-1',
        code: '01',
        title: '核心概念',
        exhibitTitle: '现象对比展品',
        exhibitMeta: '分段按钮 · 状态联动',
        question: '切换不同状态时，核心指标和左侧图解发生了什么变化？',
        missionPrompt: '点击下方任意状态按钮，观察左侧剖面与右侧读数变化。',
        missionDoneLabel: '已完成状态对比探索',
        control: {
          kind: 'buttons',
          label: '切换状态',
          options: [
            { id: 'st-a', label: '状态 A' },
            { id: 'st-b', label: '状态 B' },
          ],
        },
        states: [
          {
            id: 'st-a',
            title: '状态 A 的科学结论',
            tag: '基准对照',
            conclusion: '在这里写 1–2 句准确、凝练的结论，右侧与左侧展品会同步联动。',
            metrics: [
              { label: '核心指标 1', value: '8.5 cm/yr' },
              { label: '核心指标 2', value: '600 km' },
            ],
            visual: { kind: 'diagram', preset: 'subduction' },
            meter: { label: '状态', value: 'A' },
          },
          {
            id: 'st-b',
            title: '状态 B 的科学结论',
            tag: '对比观察',
            conclusion: '切换按钮后，结论、指标和左侧视觉舞台都会平滑同步切换。',
            metrics: [
              { label: '核心指标 1', value: '2.5 cm/yr' },
              { label: '核心指标 2', value: '10 km' },
            ],
            visual: { kind: 'diagram', preset: 'ridge' },
            meter: { label: '状态', value: 'B' },
          },
        ],
      },
    ],
    quiz: [
      {
        id: 'q-1',
        prompt: '在 AGISTutor 标准工作台课程中，哪种控件最适合连续数值（如震源深度、海拔）的实时探索？',
        choices: [
          { id: 'a', label: '精密游标滑条（TactileSlider）' },
          { id: 'b', label: '静态纯文本段落' },
          { id: 'c', label: '普通超链接' },
        ],
        answer: 'a',
        explain: '精密滑条可以将连续数值区间自动映射到不同教学状态，并实时更新左侧剖面和右侧指标。',
        chapterId: 'ch-1',
      },
    ],
    glossary: [
      { term: '标准工作台课程', detail: '直接复用 CourseChapterDeck、ExhibitFrame、ChapterReadout 与安全 API 组装的交互课程。' },
    ],
  };
}

type FormulaToken =
  | { t: 'num'; v: number }
  | { t: 'id'; v: string }
  | { t: 'op'; v: string }
  | { t: 'p'; v: '(' | ')' | ',' };

const SAFE_MATH_FNS: Record<string, (...args: number[]) => number> = {
  sqrt: (x) => Math.sqrt(x),
  abs: (x) => Math.abs(x),
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  log: (x) => Math.log10(x),
  ln: (x) => Math.log(x),
  exp: (x) => Math.exp(x),
  round: (x) => Math.round(x),
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
  min: (...xs) => Math.min(...xs),
  max: (...xs) => Math.max(...xs),
  pow: (a, b) => Math.pow(a, b),
};

/**
 * Pure zero-eval mathematical expression evaluator for custom Formula Lab blocks.
 * Supports +, -, *, /, ^, (), numeric literals, variable names, pi, and whitelisted functions.
 */
export function evaluateSafeFormula(
  expression: string,
  vars: Record<string, number>,
): number | null {
  const tokens: FormulaToken[] = [];
  let i = 0;
  while (i < expression.length) {
    const ch = expression[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '(' || ch === ')' || ch === ',') {
      tokens.push({ t: 'p', v: ch });
      i++;
      continue;
    }
    if ('+-*/^'.includes(ch)) {
      tokens.push({ t: 'op', v: ch });
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      const m = expression.slice(i).match(/^(?:\d+(?:\.\d*)?|\.\d+)/);
      if (!m) return null;
      const num = Number(m[0]);
      if (!Number.isFinite(num)) return null;
      tokens.push({ t: 'num', v: num });
      i += m[0].length;
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      const m = expression.slice(i).match(/^[a-zA-Z_][a-zA-Z0-9_]*/);
      if (!m) return null;
      tokens.push({ t: 'id', v: m[0] });
      i += m[0].length;
      continue;
    }
    return null;
  }
  if (!tokens.length) return null;

  let pos = 0;
  const peek = () => tokens[pos];
  const take = () => tokens[pos++];

  const parseAdd = (): number => {
    let val = parseMul();
    while (peek()?.t === 'op' && ((peek() as { v: string }).v === '+' || (peek() as { v: string }).v === '-')) {
      const op = (take() as { v: string }).v;
      const rhs = parseMul();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  };

  const parseMul = (): number => {
    let val = parsePow();
    while (peek()?.t === 'op' && ((peek() as { v: string }).v === '*' || (peek() as { v: string }).v === '/')) {
      const op = (take() as { v: string }).v;
      const rhs = parsePow();
      val = op === '*' ? val * rhs : val / rhs;
    }
    return val;
  };

  const parsePow = (): number => {
    const base = parseUnary();
    if (peek()?.t === 'op' && (peek() as { v: string }).v === '^') {
      take();
      return Math.pow(base, parsePow());
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek()?.t === 'op' && (peek() as { v: string }).v === '-') {
      take();
      return -parseUnary();
    }
    if (peek()?.t === 'op' && (peek() as { v: string }).v === '+') {
      take();
      return parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const tok = take();
    if (!tok) return NaN;
    if (tok.t === 'num') return tok.v;
    if (tok.t === 'p' && tok.v === '(') {
      const inner = parseAdd();
      const close = take();
      if (!close || close.t !== 'p' || close.v !== ')') return NaN;
      return inner;
    }
    if (tok.t === 'id') {
      const lower = tok.v.toLowerCase();
      if (peek()?.t === 'p' && (peek() as { v: string }).v === '(') {
        take();
        const fn = SAFE_MATH_FNS[lower];
        if (!fn) return NaN;
        const args: number[] = [];
        if (!(peek()?.t === 'p' && (peek() as { v: string }).v === ')')) {
          args.push(parseAdd());
          while (peek()?.t === 'p' && (peek() as { v: string }).v === ',') {
            take();
            args.push(parseAdd());
          }
        }
        const close = take();
        if (!close || close.t !== 'p' || close.v !== ')') return NaN;
        return fn(...args);
      }
      if (lower === 'pi') return Math.PI;
      if (Object.hasOwn(vars, tok.v)) return vars[tok.v];
      if (Object.hasOwn(vars, lower)) return vars[lower];
      return NaN;
    }
    return NaN;
  };

  const result = parseAdd();
  if (pos !== tokens.length || !Number.isFinite(result)) return null;
  return result;
}

/** Convert an exported Studio `.recipe.json` into an interactive Timeline WorkbenchChapter. */
export function workbenchChapterFromStudioRecipe(raw: unknown, index = 0): WorkbenchChapter {
  const obj = asRecord(raw, 'Studio 配方');
  const title = asText(obj.title ?? '空间分析流程', '配方标题', 40);
  const prompt = typeof obj.prompt === 'string' && obj.prompt.trim()
    ? obj.prompt.trim().slice(0, 180)
    : `如何按步骤完成「${title}」？`;
  if (!Array.isArray(obj.steps) || obj.steps.length === 0) {
    throw new Error('Studio 配方缺少有效步骤列表。');
  }
  const steps: TimelineStep[] = obj.steps.slice(0, 8).map((s, si) => {
    const sr = asRecord(s, `步骤 ${si + 1}`);
    const sqlWhere = typeof sr.sqlWhere === 'string' && sr.sqlWhere.trim() ? `SQL: ${sr.sqlWhere.trim()}` : '';
    const summary = typeof sr.summary === 'string' ? sr.summary.trim() : '';
    const teaching = typeof sr.teachingNote === 'string' ? sr.teachingNote.trim() : '';
    const detail = [teaching, summary, sqlWhere].filter(Boolean).join(' · ') || '执行空间分析与制图操作。';
    const cmds = Array.isArray(sr.commands)
      ? sr.commands.filter((c): c is string => typeof c === 'string' && c.trim().length > 0).map((c) => c.trim()).join(' → ')
      : '';
    return {
      id: `rcp-step-${si + 1}`,
      tag: `步骤 ${String(si + 1).padStart(2, '0')}`,
      title: asText(sr.title ?? `步骤 ${si + 1}`, `步骤 ${si + 1} 标题`, 60),
      detail: detail.slice(0, 260),
      ...(cmds ? { metric: cmds.slice(0, 40) } : {}),
    };
  });
  const code = String(index + 1).padStart(2, '0');
  return {
    id: `ch-recipe-${Date.now().toString(36)}-${index + 1}`,
    code,
    title,
    exhibitTitle: `${title} · 空间步骤复盘`,
    exhibitMeta: `Studio 配方导入 · ${steps.length} 步`,
    question: prompt,
    states: [
      {
        id: 'recipe-flow',
        title: `${title}（${steps.length} 步流程）`,
        tag: 'Studio 配方',
        conclusion: '点击左侧步骤节点逐一复盘每步空间操作、SQL 条件与制图原理。',
        metrics: [
          { label: '步骤数', value: `${steps.length} 步` },
          ...(Array.isArray(obj.layerNames) && obj.layerNames.length
            ? [{ label: '涉及图层', value: obj.layerNames.map(String).slice(0, 2).join('、') }]
            : []),
        ],
        visual: { kind: 'timeline', steps },
      },
    ],
  };
}
