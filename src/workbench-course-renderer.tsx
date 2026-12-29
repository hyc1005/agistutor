import { useEffect, useMemo, useRef, useState } from 'react';
import { AGISTutorCourseSDK } from './course-sdk';
import type { CourseChapter } from './ui/CourseChapterDeck';
import type { QuizQuestion } from './ui/ExercismQuiz';
import {
  evaluateSafeFormula,
  type WorkbenchChapter,
  type WorkbenchCourse,
  type WorkbenchState,
  type WorkbenchVisual,
} from './workbench-course';

const {
  CourseChapterDeck,
  ChapterReadout,
  ExhibitFrame,
  SegmentedButtons,
  CustomSelect,
  TactileSlider,
  ExercismQuiz,
  UiDisclosure,
} = AGISTutorCourseSDK.components;

export function resolveSliderStateId(chapter: WorkbenchChapter, value: number): string {
  if (!chapter.control || chapter.control.kind !== 'slider') return chapter.states[0]?.id ?? '';
  for (const stop of chapter.control.stops) {
    if (value <= stop.max) return stop.stateId;
  }
  return chapter.control.stops[chapter.control.stops.length - 1]?.stateId ?? chapter.states[0]?.id ?? '';
}

function DiagramStage({
  visual,
  liveDepthKm,
}: {
  visual: Extract<WorkbenchVisual, { kind: 'diagram' }>;
  liveDepthKm?: number;
}) {
  const { preset, focus } = visual;
  const depth = liveDepthKm ?? visual.depthKm ?? 35;

  if (preset === 'subduction') {
    return (
      <svg className="wb-diagram-svg" viewBox="0 0 480 300" role="img" aria-label="洋陆俯冲构造剖面图">
        <rect x="0" y="0" width="480" height="300" className="wbd-sky" />
        <rect x="0" y="96" width="220" height="34" className="wbd-ocean" />
        <path d="M0,130 L175,130 Q205,132 232,165 L350,285 L312,285 L205,172 Q188,154 166,154 L0,154 Z" className="wbd-ocean-crust" />
        <path d="M210,126 L262,102 L292,66 L316,102 L480,104 L480,174 L245,174 Z" className="wbd-cont-crust" />
        <path d="M0,154 L166,154 L312,285 L0,285 Z" className="wbd-mantle" />
        <path d="M245,174 L480,174 L480,285 L350,285 Z" className="wbd-mantle" />
        <path d="M285,180 Q292,135 292,72" className="wbd-magma" fill="none" />
        <circle cx="204" cy="146" r="6" className="wbd-quake" />
        <circle cx="246" cy="186" r="5.5" className="wbd-quake-mid" />
        <circle cx="292" cy="232" r="6.5" className="wbd-quake-deep" />
        <circle cx="326" cy="264" r="6.5" className="wbd-quake-deep" />
        <text x="64" y="118" className="wbd-text">大洋板块 →</text>
        <text x="195" y="118" textAnchor="middle" className="wbd-text-accent">深海沟</text>
        <text x="292" y="54" textAnchor="middle" className="wbd-text">岛弧火山</text>
        <text x="392" y="142" textAnchor="middle" className="wbd-text">大陆岩石圈</text>
        <text x="396" y="256" textAnchor="middle" className="wbd-text-muted">贝尼奥夫深源震带</text>
      </svg>
    );
  }

  if (preset === 'collision') {
    return (
      <svg className="wb-diagram-svg" viewBox="0 0 480 300" role="img" aria-label="陆陆碰撞造山剖面图">
        <rect x="0" y="0" width="480" height="300" className="wbd-sky" />
        <path d="M0,136 L145,136 L186,98 L224,62 L256,88 L294,74 L344,116 L480,124 L480,210 L265,232 L175,212 L0,188 Z" className="wbd-cont-crust" />
        <path d="M0,188 L175,212 L265,232 L480,210 L480,285 L0,285 Z" className="wbd-mantle" />
        <path d="M168,132 L212,186 M218,96 L258,196 M266,104 L298,192" className="wbd-fault" fill="none" />
        <circle cx="194" cy="148" r="6" className="wbd-quake" />
        <circle cx="242" cy="138" r="5.5" className="wbd-quake" />
        <circle cx="278" cy="166" r="5" className="wbd-quake-mid" />
        <text x="68" y="124" className="wbd-text">印度板块 →</text>
        <text x="386" y="112" className="wbd-text">← 欧亚板块</text>
        <text x="234" y="48" textAnchor="middle" className="wbd-text-accent">喜马拉雅山脉 · 青藏高原</text>
        <text x="238" y="218" textAnchor="middle" className="wbd-text">加厚陆壳山根（~70 km）</text>
      </svg>
    );
  }

  if (preset === 'ridge') {
    return (
      <svg className="wb-diagram-svg" viewBox="0 0 480 300" role="img" aria-label="大洋中脊拉张剖面图">
        <rect x="0" y="0" width="480" height="300" className="wbd-sky" />
        <rect x="0" y="74" width="480" height="72" className="wbd-ocean" />
        <path d="M0,146 L160,140 L214,116 L232,128 L248,128 L266,116 L320,140 L480,146 L480,174 L268,166 L240,152 L212,166 L0,174 Z" className="wbd-ocean-crust" />
        <path d="M0,174 L212,166 L240,152 L268,166 L480,174 L480,285 L0,285 Z" className="wbd-mantle" />
        <path d="M240,276 L240,134" className="wbd-magma" fill="none" />
        <path d="M222,192 L240,150 L258,192" className="wbd-magma" fill="none" />
        <circle cx="240" cy="138" r="6" className="wbd-quake" />
        <circle cx="222" cy="144" r="4.5" className="wbd-quake" />
        <circle cx="258" cy="144" r="4.5" className="wbd-quake" />
        <text x="116" y="106" textAnchor="middle" className="wbd-text">← 板块扩张</text>
        <text x="364" y="106" textAnchor="middle" className="wbd-text">板块扩张 →</text>
        <text x="240" y="96" textAnchor="middle" className="wbd-text-accent">中央裂谷（浅源震 ~10 km）</text>
        <text x="240" y="256" textAnchor="middle" className="wbd-text-muted">软流圈减压上涌生成新洋壳</text>
      </svg>
    );
  }

  if (preset === 'transform') {
    return (
      <svg className="wb-diagram-svg" viewBox="0 0 480 300" role="img" aria-label="转换断层水平错动示意图">
        <rect x="0" y="0" width="480" height="300" className="wbd-sky" />
        <polygon points="48,72 232,72 214,244 30,244" className="wbd-cont-crust" />
        <polygon points="248,56 446,56 428,228 230,228" className="wbd-ocean-crust" />
        <line x1="240" y1="42" x2="220" y2="258" className="wbd-fault-accent" />
        <path d="M126,184 L138,116" className="wbd-motion" />
        <path d="M350,104 L338,172" className="wbd-motion" />
        <circle cx="231" cy="148" r="7" className="wbd-quake" />
        <circle cx="226" cy="196" r="5" className="wbd-quake" />
        <text x="132" y="98" textAnchor="middle" className="wbd-text">板块 A（北移）</text>
        <text x="348" y="204" textAnchor="middle" className="wbd-text">板块 B（南移）</text>
        <text x="240" y="34" textAnchor="middle" className="wbd-text-accent">走滑转换断层（纯水平剪切）</text>
      </svg>
    );
  }

  if (preset === 'depth-profile') {
    const clamped = Math.max(10, Math.min(650, depth));
    const t = (clamped - 10) / 640;
    const focusX = 112 + t * 238;
    const focusY = 58 + t * 204;
    const bandColor = clamped <= 70 ? 'wbd-quake' : clamped <= 300 ? 'wbd-quake-mid' : 'wbd-quake-deep';
    return (
      <svg className="wb-diagram-svg" viewBox="0 0 480 300" role="img" aria-label={`震源深度 ${clamped} km 俯冲剖面`}>
        <rect x="0" y="0" width="480" height="300" className="wbd-sky" />
        <rect x="44" y="48" width="412" height="30" className="wbd-band-shallow" />
        <rect x="44" y="78" width="412" height="82" className="wbd-band-mid" />
        <rect x="44" y="160" width="412" height="110" className="wbd-band-deep" />
        <line x1="44" y1="78" x2="456" y2="78" className="wbd-dash" />
        <line x1="44" y1="160" x2="456" y2="160" className="wbd-dash" />
        <line x1="44" y1="270" x2="456" y2="270" className="wbd-dash" />
        <path d="M52,52 L116,52 L366,268 L334,268 L104,70 L52,70 Z" className="wbd-ocean-crust" />
        <line x1="44" y1={focusY} x2="456" y2={focusY} className="wbd-depth-cursor" />
        <circle cx={focusX} cy={focusY} r="13" className="wbd-pulse" />
        <circle cx={focusX} cy={focusY} r="6.5" className={bandColor} />
        <rect x={Math.min(344, focusX + 14)} y={Math.max(26, focusY - 14)} width="98" height="24" rx="6" className="wbd-badge-bg" />
        <text x={Math.min(393, focusX + 63)} y={Math.max(42, focusY + 2)} textAnchor="middle" className="wbd-text-accent">
          {clamped} km
        </text>
        <text x="52" y="68" className="wbd-text-mini">浅源 0–70 km</text>
        <text x="52" y="124" className="wbd-text-mini">中源 70–300 km</text>
        <text x="52" y="218" className="wbd-text-mini">深源 300–660 km（过渡带）</text>
        <text x="450" y="286" textAnchor="end" className="wbd-text-muted">660 km 下地幔边界</text>
      </svg>
    );
  }

  // earth-layers concentric cutaway
  const layers = [
    { id: 'crust', r: 122, label: '地壳', cls: 'wbd-layer-crust' },
    { id: 'mantle', r: 112, label: '地幔', cls: 'wbd-layer-mantle' },
    { id: 'outer-core', r: 64, label: '液态外核', cls: 'wbd-layer-outer' },
    { id: 'inner-core', r: 30, label: '固态内核', cls: 'wbd-layer-inner' },
  ] as const;

  return (
    <svg className="wb-diagram-svg" viewBox="0 0 480 300" role="img" aria-label="地球内部圈层与地震波传播剖面">
      <rect x="0" y="0" width="480" height="300" className="wbd-sky" />
      <g transform="translate(185, 152)">
        {layers.map((layer) => (
          <circle
            key={layer.id}
            cx="0"
            cy="0"
            r={layer.r}
            className={`${layer.cls}${focus === layer.id ? ' is-focused' : ''}`}
          />
        ))}
        {/* P wave crosses entire Earth */}
        <path d="M0,-122 Q26,-20 0,122" className="wbd-p-wave" fill="none" />
        {/* S wave stops at liquid outer core */}
        <path d="M0,-122 Q-26,-88 -24,-59" className="wbd-s-wave" fill="none" />
        <circle cx="-24" cy="-59" r="5" className="wbd-s-stop" />
      </g>
      <g transform="translate(334, 72)">
        <text x="0" y="0" className="wbd-text-accent">地震波传播对照</text>
        <line x1="0" y1="22" x2="26" y2="22" className="wbd-p-wave" />
        <text x="34" y="26" className="wbd-text">P 波（穿核）</text>
        <line x1="0" y1="48" x2="26" y2="48" className="wbd-s-wave" />
        <text x="34" y="52" className="wbd-text">S 波（外核阻断）</text>
        <text x="0" y="92" className="wbd-text-mini">古登堡面：2,891 km</text>
        <text x="0" y="114" className="wbd-text-mini">莱曼面：5,150 km</text>
        <text x="0" y="136" className="wbd-text-mini">地心深度：6,371 km</text>
      </g>
    </svg>
  );
}

function BarCompareStage({ visual }: { visual: Extract<WorkbenchVisual, { kind: 'bars' }> }) {
  const maxVal = Math.max(1, ...visual.items.map((item) => item.value));
  return (
    <div className="wb-bars-stage" role="list" aria-label="定量数据柱状对比">
      {visual.items.map((item, idx) => {
        const pct = Math.max(6, Math.round((item.value / maxVal) * 100));
        return (
          <div key={`${idx}:${item.label}`} className="wb-bar-row" role="listitem">
            <div className="wb-bar-head">
              <strong>{item.label}</strong>
              <span className="wb-bar-val">
                {item.value} {visual.unit}
                {item.note ? <em> · {item.note}</em> : null}
              </span>
            </div>
            <div className="wb-bar-track">
              <div className={`wb-bar-fill${item.accent ? ' is-accent' : ''}`} style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function SwipeStage({
  visual,
  onInteract,
}: {
  visual: Extract<WorkbenchVisual, { kind: 'swipe' }>;
  onInteract?: () => void;
}) {
  const [split, setSplit] = useState(visual.defaultSplit ?? 50);
  useEffect(() => {
    setSplit(visual.defaultSplit ?? 50);
  }, [visual.defaultSplit]);
  return (
    <div className="wb-custom-stage wb-swipe-stage">
      <div className="wb-swipe-viewport">
        <div className="wb-swipe-layer is-after">
          {visual.afterSrc ? (
            <img src={visual.afterSrc} alt={visual.afterLabel} />
          ) : (
            <div className="wb-swipe-placeholder is-after">
              <span>{visual.afterLabel}</span>
            </div>
          )}
          <span className="wb-swipe-badge is-right">{visual.afterLabel}</span>
        </div>
        <div
          className="wb-swipe-layer is-before"
          style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
        >
          {visual.beforeSrc ? (
            <img src={visual.beforeSrc} alt={visual.beforeLabel} />
          ) : (
            <div className="wb-swipe-placeholder is-before">
              <span>{visual.beforeLabel}</span>
            </div>
          )}
          <span className="wb-swipe-badge is-left">{visual.beforeLabel}</span>
        </div>
        <div className="wb-swipe-divider" style={{ left: `${split}%` }} aria-hidden="true" />
      </div>
      <div className="wb-swipe-slider-wrap">
        <TactileSlider
          label="卷帘位置"
          value={split}
          min={5}
          max={95}
          step={1}
          valueText={`${split}%`}
          onChange={(next) => {
            setSplit(next);
            onInteract?.();
          }}
        />
      </div>
    </div>
  );
}

function FormulaLabStage({
  visual,
  onInteract,
}: {
  visual: Extract<WorkbenchVisual, { kind: 'formula' }>;
  onInteract?: () => void;
}) {
  const [values, setValues] = useState<Record<string, number>>(() =>
    Object.fromEntries(visual.params.map((p) => [p.name, p.defaultValue])),
  );
  const prevDefaultsRef = useRef<Record<string, number>>(
    Object.fromEntries(visual.params.map((p) => [p.id, p.defaultValue])),
  );

  const paramDefaultsSig = visual.params.map((p) => `${p.id}:${p.name}:${p.defaultValue}:${p.min}:${p.max}`).join('|');
  useEffect(() => {
    setValues((prev) => {
      const next: Record<string, number> = {};
      const nextDefaults: Record<string, number> = {};
      for (const p of visual.params) {
        nextDefaults[p.id] = p.defaultValue;
        const defaultChanged = prevDefaultsRef.current[p.id] !== p.defaultValue;
        const cur = prev[p.name];
        next[p.name] = !defaultChanged && typeof cur === 'number' && cur >= p.min && cur <= p.max
          ? cur
          : p.defaultValue;
      }
      prevDefaultsRef.current = nextDefaults;
      return next;
    });
  }, [paramDefaultsSig]);

  const vars = useMemo(() => {
    const out: Record<string, number> = {};
    for (const p of visual.params) {
      out[p.name] = values[p.name] ?? p.defaultValue;
    }
    return out;
  }, [visual.params, values]);

  const result = evaluateSafeFormula(visual.expression, vars);
  const formatted = result === null
    ? '表达式无效'
    : Number.isInteger(result)
      ? String(result)
      : Number(result.toFixed(3)).toString();
  const minR = visual.minResult ?? 0;
  const maxR = visual.maxResult ?? 100;
  const ratio = result !== null && maxR > minR
    ? Math.max(0.03, Math.min(1, (result - minR) / (maxR - minR)))
    : 0.5;
  const activeBand = result !== null && visual.bands && visual.bands.length > 0
    ? (visual.bands.find((b) => result <= b.max) ?? visual.bands[visual.bands.length - 1])
    : undefined;

  return (
    <div className="wb-custom-stage wb-formula-stage">
      <div className="wb-formula-hero">
        <div className="wb-formula-head">
          <span className="wb-formula-label">{visual.resultLabel}</span>
          <code className="wb-formula-expr">{visual.expression}</code>
        </div>
        <div className="wb-formula-value-row">
          <div className="wb-formula-value">
            {formatted}
            {result !== null && visual.resultUnit ? <small> {visual.resultUnit}</small> : null}
          </div>
          {activeBand && (
            <span className={`wb-formula-band is-${activeBand.tone ?? 'neutral'}`}>
              {activeBand.label}
            </span>
          )}
        </div>
        <div className="wb-bar-track">
          <div className="wb-bar-fill is-accent" style={{ width: `${Math.round(ratio * 100)}%` }} />
        </div>
      </div>
      <div className="wb-formula-sliders">
        {visual.params.map((p) => {
          const val = vars[p.name];
          return (
            <TactileSlider
              key={p.id}
              label={`${p.label} (${p.name})`}
              value={val}
              min={p.min}
              max={p.max}
              step={p.step}
              valueText={`${val}${p.unit ? ` ${p.unit}` : ''}`}
              onChange={(next) => {
                setValues((prev) => ({ ...prev, [p.name]: next }));
                onInteract?.();
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

function HotspotStage({
  visual,
  onInteract,
}: {
  visual: Extract<WorkbenchVisual, { kind: 'hotspot' }>;
  onInteract?: () => void;
}) {
  const [activeId, setActiveId] = useState<string>(visual.pins[0]?.id ?? '');
  const activePin = visual.pins.find((p) => p.id === activeId) ?? visual.pins[0];

  return (
    <div className="wb-custom-stage wb-hotspot-stage">
      <div className="wb-hotspot-canvas">
        {visual.src ? (
          <img src={visual.src} alt={visual.alt ?? '交互热点底图'} />
        ) : (
          <div className="wb-hotspot-grid" aria-hidden="true" />
        )}
        {visual.pins.map((pin, idx) => {
          const isActive = pin.id === activePin?.id;
          return (
            <button
              key={pin.id}
              type="button"
              className={`wb-hotspot-pin${isActive ? ' is-active' : ''}`}
              style={{ left: `${pin.xPct}%`, top: `${pin.yPct}%` }}
              aria-pressed={isActive}
              title={pin.label}
              onClick={() => {
                setActiveId(pin.id);
                onInteract?.();
              }}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>
      {activePin && (
        <div className="wb-hotspot-card">
          <div className="wb-hotspot-card-head">
            <strong>{activePin.label}</strong>
            {activePin.metric && <span className="wb-hotspot-metric">{activePin.metric}</span>}
          </div>
          <p>{activePin.detail}</p>
        </div>
      )}
    </div>
  );
}

function TimelineStage({
  visual,
  onInteract,
}: {
  visual: Extract<WorkbenchVisual, { kind: 'timeline' }>;
  onInteract?: () => void;
}) {
  const [activeId, setActiveId] = useState<string>(visual.steps[0]?.id ?? '');
  const activeStep = visual.steps.find((s) => s.id === activeId) ?? visual.steps[0];

  return (
    <div className="wb-custom-stage wb-timeline-stage">
      <div className="wb-timeline-rail" role="tablist" aria-label="演化步骤轨道">
        {visual.steps.map((step, idx) => {
          const isActive = step.id === activeStep?.id;
          return (
            <button
              key={step.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`wb-timeline-node${isActive ? ' is-active' : ''}`}
              onClick={() => {
                setActiveId(step.id);
                onInteract?.();
              }}
            >
              <span className="wb-timeline-num">{String(idx + 1).padStart(2, '0')}</span>
              <span className="wb-timeline-tag">{step.tag}</span>
            </button>
          );
        })}
      </div>
      {activeStep && (
        <div className="wb-timeline-detail">
          <div className="wb-timeline-detail-head">
            <h4>{activeStep.title}</h4>
            {activeStep.metric && <span className="wb-hotspot-metric">{activeStep.metric}</span>}
          </div>
          <p>{activeStep.detail}</p>
        </div>
      )}
    </div>
  );
}

function CompareMatrixStage({
  visual,
  onInteract,
}: {
  visual: Extract<WorkbenchVisual, { kind: 'compare-matrix' }>;
  onInteract?: () => void;
}) {
  const defaultRowId = visual.rows.find((r) => r.highlight)?.id ?? visual.rows[0]?.id ?? '';
  const [selectedRowId, setSelectedRowId] = useState(defaultRowId);

  return (
    <div className="wb-custom-stage wb-matrix-stage">
      <div className="wb-matrix-scroll">
        <table className="wb-matrix-table">
          <thead>
            <tr>
              <th>对比项</th>
              {visual.columns.map((col) => (
                <th key={col.id}>{col.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visual.rows.map((row) => {
              const isSelected = row.id === selectedRowId;
              return (
                <tr
                  key={row.id}
                  className={`${row.highlight ? 'is-highlight' : ''} ${isSelected ? 'is-selected' : ''}`.trim()}
                  onClick={() => {
                    setSelectedRowId(row.id);
                    onInteract?.();
                  }}
                >
                  <th>
                    <span className="wb-matrix-row-label">{row.label}</span>
                    {row.badge && <span className="wb-matrix-badge">{row.badge}</span>}
                  </th>
                  {visual.columns.map((col) => (
                    <td key={col.id}>{row.values[col.id] ?? '—'}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {visual.footnote && <p className="wb-matrix-footnote">{visual.footnote}</p>}
    </div>
  );
}

function ProfileChartStage({
  visual,
  onInteract,
}: {
  visual: Extract<WorkbenchVisual, { kind: 'profile-chart' }>;
  onInteract?: () => void;
}) {
  const firstSeries = visual.series[0];
  const [activeIdx, setActiveIdx] = useState(0);

  const allY = [
    ...visual.series.flatMap((s) => s.points.map((p) => p.y)),
    ...(visual.bands ?? []).flatMap((b) => [b.min, b.max]),
  ];
  const rawMin = Math.min(...allY);
  const rawMax = Math.max(...allY);
  const pad = rawMax === rawMin ? Math.max(1, Math.abs(rawMax) * 0.2) : (rawMax - rawMin) * 0.12;
  const minY = rawMin - pad;
  const maxY = rawMax + pad;

  const width = 460;
  const height = 220;
  const left = 46;
  const right = 18;
  const top = 16;
  const bottom = 36;
  const plotW = width - left - right;
  const plotH = height - top - bottom;

  const maxPoints = Math.max(2, ...visual.series.map((s) => s.points.length));
  const xAt = (idx: number, len: number) => left + (len <= 1 ? 0 : (idx / (len - 1)) * plotW);
  const yAt = (y: number) => top + plotH - ((y - minY) / Math.max(1e-6, maxY - minY)) * plotH;

  const clampedIdx = Math.max(0, Math.min((firstSeries?.points.length ?? 1) - 1, activeIdx));
  const activeXLabel = firstSeries?.points[clampedIdx]?.x ?? '';

  return (
    <div className="wb-custom-stage wb-profile-stage">
      <div className="wb-profile-legend">
        {visual.series.map((s, idx) => (
          <span key={s.id} className={`wb-profile-legend-item is-${s.color ?? (idx === 0 ? 'accent' : idx === 1 ? 'secondary' : 'muted')}`}>
            <i aria-hidden="true" />
            {s.label}
          </span>
        ))}
        <span className="wb-profile-axis-meta">{visual.yLabel}{visual.yUnit ? ` (${visual.yUnit})` : ''}</span>
      </div>

      <svg className="wb-profile-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${visual.xLabel} 与 ${visual.yLabel} 曲线图`}>
        {(visual.bands ?? []).map((band, bi) => {
          const y1 = Math.max(top, Math.min(top + plotH, yAt(band.max)));
          const y2 = Math.max(top, Math.min(top + plotH, yAt(band.min)));
          return (
            <g key={bi}>
              <rect x={left} y={y1} width={plotW} height={Math.max(2, y2 - y1)} className="wb-profile-band" />
              <text x={width - right - 4} y={y1 + 12} textAnchor="end" className="wb-profile-band-label">{band.label}</text>
            </g>
          );
        })}

        {[0, 0.5, 1].map((t) => {
          const yVal = minY + (1 - t) * (maxY - minY);
          const py = top + t * plotH;
          return (
            <g key={t}>
              <line x1={left} y1={py} x2={width - right} y2={py} className="wb-profile-grid" />
              <text x={left - 6} y={py + 4} textAnchor="end" className="wb-profile-tick">
                {Number.isInteger(yVal) ? yVal : yVal.toFixed(1)}
              </text>
            </g>
          );
        })}

        <line x1={left} y1={top + plotH} x2={width - right} y2={top + plotH} className="wb-profile-axis" />

        {visual.series.map((s, sIdx) => {
          const tone = s.color ?? (sIdx === 0 ? 'accent' : sIdx === 1 ? 'secondary' : 'muted');
          const d = s.points
            .map((pt, pi) => `${pi === 0 ? 'M' : 'L'}${xAt(pi, s.points.length).toFixed(1)},${yAt(pt.y).toFixed(1)}`)
            .join(' ');
          return (
            <g key={s.id}>
              <path d={d} fill="none" className={`wb-profile-line is-${tone}`} />
              {s.points.map((pt, pi) => {
                const cx = xAt(pi, s.points.length);
                const cy = yAt(pt.y);
                const isSel = pi === clampedIdx;
                return (
                  <circle
                    key={`${s.id}-${pi}`}
                    cx={cx}
                    cy={cy}
                    r={isSel ? 5.5 : 3.5}
                    className={`wb-profile-dot is-${tone}${isSel ? ' is-active' : ''}`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      setActiveIdx(pi);
                      onInteract?.();
                    }}
                  />
                );
              })}
            </g>
          );
        })}

        {firstSeries?.points.map((pt, pi) => {
          const showLabel = maxPoints <= 7 || pi === 0 || pi === firstSeries.points.length - 1 || pi === clampedIdx || pi % Math.ceil(maxPoints / 5) === 0;
          if (!showLabel) return null;
          return (
            <text key={pi} x={xAt(pi, firstSeries.points.length)} y={height - 14} textAnchor="middle" className="wb-profile-tick">
              {pt.x}
            </text>
          );
        })}
        <text x={left + plotW / 2} y={height - 2} textAnchor="middle" className="wb-profile-axis-title">{visual.xLabel}</text>
      </svg>

      <div className="wb-profile-readout">
        <div className="wb-profile-readout-head">
          <strong>{activeXLabel}</strong>
          <div className="wb-profile-readout-vals">
            {visual.series.map((s) => {
              const pt = s.points[clampedIdx];
              if (!pt) return null;
              return (
                <span key={s.id}>
                  {s.label}：<strong>{pt.y}{visual.yUnit ? ` ${visual.yUnit}` : ''}</strong>
                </span>
              );
            })}
          </div>
        </div>
        {firstSeries?.points[clampedIdx]?.note && (
          <p className="wb-profile-readout-note">{firstSeries.points[clampedIdx].note}</p>
        )}
      </div>
    </div>
  );
}

function GeoSketchStage({
  visual,
  onInteract,
}: {
  visual: Extract<WorkbenchVisual, { kind: 'geo-sketch' }>;
  onInteract?: () => void;
}) {
  const pts = visual.points ?? [];
  const [activeId, setActiveId] = useState<string>(pts[0]?.id ?? '');
  const activePt = pts.find((p) => p.id === activeId) ?? pts[0];

  const width = 460;
  const height = 250;
  const padX = 24;
  const padY = 18;
  const sx = (x: number) => padX + (x / 100) * (width - padX * 2);
  const sy = (y: number) => padY + (y / 100) * (height - padY * 2);

  return (
    <div className="wb-custom-stage wb-sketch-stage">
      <svg className="wb-sketch-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={visual.caption ?? '空间几何机理示意图'}>
        <rect x="0" y="0" width={width} height={height} rx="10" className="wb-sketch-bg" />
        {[20, 40, 60, 80].map((g) => (
          <g key={g}>
            <line x1={sx(g)} y1={padY} x2={sx(g)} y2={height - padY} className="wb-sketch-grid" />
            <line x1={padX} y1={sy(g)} x2={width - padX} y2={sy(g)} className="wb-sketch-grid" />
          </g>
        ))}

        {(visual.polygons ?? []).map((poly) => {
          const ptsAttr = poly.points.map(([x, y]) => `${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join(' ');
          const cx = poly.points.reduce((acc, [x]) => acc + x, 0) / poly.points.length;
          const cy = poly.points.reduce((acc, [, y]) => acc + y, 0) / poly.points.length;
          const nearPoint = pts.some((pt) => Math.hypot(pt.x - cx, pt.y - cy) < 16);
          const labelY = nearPoint ? (cy < 78 ? sy(cy) + 20 : sy(cy) - 18) : sy(cy) + 4;
          return (
            <g key={poly.id}>
              <polygon points={ptsAttr} className={`wb-sketch-poly is-${poly.tone ?? 'muted'}`} />
              {poly.label && (
                <text x={sx(cx)} y={labelY} textAnchor="middle" className="wb-sketch-poly-label">
                  {poly.label}
                </text>
              )}
            </g>
          );
        })}

        {(visual.lines ?? []).map((line) => {
          const d = line.points
            .map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`)
            .join(' ');
          const mid: [number, number] | undefined = line.points.length === 2
            ? [(line.points[0][0] + line.points[1][0]) / 2, (line.points[0][1] + line.points[1][1]) / 2]
            : line.points[Math.floor((line.points.length - 1) / 2)];
          return (
            <g key={line.id}>
              <path
                d={d}
                fill="none"
                className={`wb-sketch-line is-${line.tone ?? 'accent'}${line.dashed ? ' is-dashed' : ''}`}
              />
              {line.label && mid && (
                <text x={sx(mid[0])} y={sy(mid[1]) - 7} textAnchor="middle" className="wb-sketch-line-label">
                  {line.label}
                </text>
              )}
            </g>
          );
        })}

        {pts.map((pt) => {
          const isSel = pt.id === activePt?.id;
          return (
            <g
              key={pt.id}
              className="wb-sketch-point-group"
              style={{ cursor: 'pointer' }}
              onClick={() => {
                setActiveId(pt.id);
                onInteract?.();
              }}
            >
              {isSel && <circle cx={sx(pt.x)} cy={sy(pt.y)} r="11" className="wb-sketch-point-ring" />}
              <circle cx={sx(pt.x)} cy={sy(pt.y)} r={isSel ? 6 : 4.5} className={`wb-sketch-point is-${pt.tone ?? 'accent'}`} />
              <text x={sx(pt.x)} y={sy(pt.y) - 10} textAnchor="middle" className="wb-sketch-point-label">
                {pt.label}
              </text>
            </g>
          );
        })}
      </svg>

      {activePt?.detail ? (
        <div className="wb-profile-readout">
          <div className="wb-profile-readout-head">
            <strong>{activePt.label}</strong>
            <span className="wb-profile-axis-meta">({Math.round(activePt.x)}, {Math.round(activePt.y)})</span>
          </div>
          <p className="wb-profile-readout-note">{activePt.detail}</p>
        </div>
      ) : visual.caption ? (
        <p className="wb-matrix-footnote">{visual.caption}</p>
      ) : null}
    </div>
  );
}

export function StateVisual({
  state,
  liveDepthKm,
  onInteract,
}: {
  state: WorkbenchState;
  liveDepthKm?: number;
  onInteract?: () => void;
}) {
  if (state.visual.kind === 'diagram') {
    return <DiagramStage visual={state.visual} liveDepthKm={liveDepthKm} />;
  }
  if (state.visual.kind === 'bars') {
    return <BarCompareStage visual={state.visual} />;
  }
  if (state.visual.kind === 'swipe') {
    return <SwipeStage visual={state.visual} onInteract={onInteract} />;
  }
  if (state.visual.kind === 'formula') {
    return <FormulaLabStage visual={state.visual} onInteract={onInteract} />;
  }
  if (state.visual.kind === 'hotspot') {
    return <HotspotStage visual={state.visual} onInteract={onInteract} />;
  }
  if (state.visual.kind === 'timeline') {
    return <TimelineStage visual={state.visual} onInteract={onInteract} />;
  }
  if (state.visual.kind === 'compare-matrix') {
    return <CompareMatrixStage visual={state.visual} onInteract={onInteract} />;
  }
  if (state.visual.kind === 'profile-chart') {
    return <ProfileChartStage visual={state.visual} onInteract={onInteract} />;
  }
  if (state.visual.kind === 'geo-sketch') {
    return <GeoSketchStage visual={state.visual} onInteract={onInteract} />;
  }
  return (
    <figure className="wb-image-stage">
      <img src={state.visual.src} alt={state.visual.alt} />
      {state.visual.caption && <figcaption>{state.visual.caption}</figcaption>}
    </figure>
  );
}

export function WorkbenchCourseRenderer({
  course,
  activeChapterIndex,
  onChapterChange,
  preview = false,
}: {
  course: WorkbenchCourse;
  activeChapterIndex?: number;
  onChapterChange?: (index: number) => void;
  preview?: boolean;
}) {
  const [deckIndex, setDeckIndex] = useState(activeChapterIndex ?? 0);
  const [selectedStates, setSelectedStates] = useState<Record<string, string>>({});
  const [sliderValues, setSliderValues] = useState<Record<string, number>>({});
  const [explored, setExplored] = useState<Record<string, boolean>>({});
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});

  useEffect(() => {
    if (typeof activeChapterIndex === 'number' && activeChapterIndex !== deckIndex) {
      setDeckIndex(activeChapterIndex);
    }
  }, [activeChapterIndex]);

  const chapterIndexMap = useMemo(
    () => new Map(course.chapters.map((ch, idx) => [ch.id, idx])),
    [course.chapters],
  );

  const deckChapters: CourseChapter[] = useMemo(() => {
    const items: CourseChapter[] = course.chapters.map((chapter) => {
      const ctrl = chapter.control;
      const currentSliderVal = ctrl?.kind === 'slider'
        ? (sliderValues[chapter.id] ?? ctrl.defaultValue)
        : undefined;

      const currentStateId = !ctrl
        ? (chapter.states[0]?.id ?? '')
        : ctrl.kind === 'slider'
          ? resolveSliderStateId(chapter, currentSliderVal ?? ctrl.defaultValue)
          : (selectedStates[chapter.id] ?? ctrl.options[0]?.id ?? chapter.states[0]?.id ?? '');

      const activeState = chapter.states.find((s) => s.id === currentStateId) ?? chapter.states[0];

      const markExplored = () => {
        if (!explored[chapter.id]) {
          setExplored((prev) => ({ ...prev, [chapter.id]: true }));
        }
      };

      const renderControl = () => {
        if (!ctrl) return null;
        if (ctrl.kind === 'buttons') {
          return (
            <div className="wb-control-block">
              <span className="wb-control-label">{ctrl.label}</span>
              <SegmentedButtons
                value={currentStateId}
                ariaLabel={ctrl.label}
                options={ctrl.options.map((o) => ({ value: o.id, label: o.label }))}
                onChange={(next) => {
                  setSelectedStates((prev) => ({ ...prev, [chapter.id]: next }));
                  markExplored();
                }}
              />
            </div>
          );
        }

        if (ctrl.kind === 'select') {
          return (
            <div className="wb-control-block">
              <span className="wb-control-label">{ctrl.label}</span>
              <CustomSelect
                value={currentStateId}
                ariaLabel={ctrl.label}
                options={ctrl.options.map((o) => ({ value: o.id, label: o.label, meta: o.meta }))}
                onChange={(next) => {
                  setSelectedStates((prev) => ({ ...prev, [chapter.id]: next }));
                  markExplored();
                }}
              />
            </div>
          );
        }

        const sliderVal = currentSliderVal ?? ctrl.defaultValue;
        const activeStop = ctrl.stops.find((s) => sliderVal <= s.max)
          ?? ctrl.stops[ctrl.stops.length - 1];
        return (
          <div className="wb-control-block">
            <TactileSlider
              label={ctrl.label}
              value={sliderVal}
              min={ctrl.min}
              max={ctrl.max}
              step={ctrl.step}
              valueText={`${sliderVal} ${ctrl.unit}${activeStop?.badge ? ` · ${activeStop.badge}` : ''}`}
              onChange={(next) => {
                setSliderValues((prev) => ({ ...prev, [chapter.id]: next }));
                markExplored();
              }}
            />
          </div>
        );
      };

      return {
        id: chapter.id,
        code: chapter.code,
        title: chapter.title,
        mission: chapter.missionPrompt
          ? {
            prompt: chapter.missionPrompt,
            done: Boolean(explored[chapter.id]),
            doneLabel: chapter.missionDoneLabel ?? '已完成本节互动探索',
          }
          : undefined,
        canvas: () => (
          <ExhibitFrame
            code={chapter.code}
            title={chapter.exhibitTitle}
            meta={chapter.exhibitMeta}
            variant="diorama"
            meter={activeState?.meter ? (
              <div className="wb-meter">
                <span>{activeState.meter.label}</span>
                <strong>{activeState.meter.value}</strong>
              </div>
            ) : undefined}
            footer={activeState?.footerNote ? <span className="wb-footer-note">{activeState.footerNote}</span> : undefined}
          >
            {activeState ? (
              <StateVisual
                key={`${chapter.id}:${activeState.id}`}
                state={activeState}
                liveDepthKm={currentSliderVal}
                onInteract={markExplored}
              />
            ) : null}
          </ExhibitFrame>
        ),
        readout: () => (
          <ChapterReadout
            question={chapter.question}
            title={activeState?.title ?? chapter.title}
            tag={activeState?.tag}
            conclusion={activeState?.conclusion ?? ''}
            steadyConclusion
            metrics={activeState?.metrics}
            steadyMetrics
            controls={renderControl()}
          />
        ),
      };
    });

    if (course.sections?.showQuiz !== false && course.quiz.length > 0) {
      const quizQuestions: QuizQuestion[] = course.quiz.map((q) => {
        const linkedIdx = q.chapterId ? chapterIndexMap.get(q.chapterId) : undefined;
        const linkedChapter = linkedIdx !== undefined ? course.chapters[linkedIdx] : undefined;
        return {
          id: q.id,
          prompt: q.prompt,
          choices: q.choices,
          answer: q.answer,
          explain: q.explain,
          chapterTag: linkedChapter ? `${linkedChapter.code} · ${linkedChapter.title}` : undefined,
          onReviewChapter: linkedIdx !== undefined ? () => setDeckIndex(linkedIdx) : undefined,
        };
      });

      const code = String(course.chapters.length + 1).padStart(2, '0');
      items.push({
        id: 'wb-quiz',
        code,
        title: '随堂自测',
        render: () => (
          <ExercismQuiz
            items={quizQuestions}
            answers={quizAnswers}
            onAnswer={(qid, cid) => setQuizAnswers((prev) => ({ ...prev, [qid]: cid }))}
            onReset={() => setQuizAnswers({})}
            practiceHref="#/courses"
            practiceLabel="返回自定义课程目录 →"
          />
        ),
      });
    }

    return items;
  }, [course, selectedStates, sliderValues, explored, quizAnswers, chapterIndexMap]);

  useEffect(() => {
    setDeckIndex((prev) => Math.max(0, Math.min(deckChapters.length - 1, prev)));
  }, [deckChapters.length]);

  useEffect(() => {
    if (preview) return;
    const ch = course.chapters[deckIndex];
    if (!ch) return;
    AGISTutorCourseSDK.api.reportTeachingContext({
      courseId: course.id,
      courseTitle: course.title,
      chapterTitle: `${ch.code} · ${ch.title}`,
      summary: `${ch.question} ${ch.states[0]?.conclusion ?? ''}`,
    });
  }, [preview, course, deckIndex]);

  return (
    <div className={preview ? 'wb-course-renderer is-preview' : 'wb-course-renderer'}>
      <CourseChapterDeck
        courseId={preview ? undefined : `wb:${course.id}`}
        chapters={deckChapters}
        activeIndex={deckIndex}
        onChapterChange={(idx) => {
          setDeckIndex(idx);
          onChapterChange?.(idx);
        }}
      />

      {course.sections?.showGlossary !== false && course.glossary.length > 0 && (
        <section className="wb-glossary" aria-label="概念速查">
          <h2 className="panel-title">概念速查</h2>
          <div className="wb-glossary-list">
            {course.glossary.map((item) => (
              <UiDisclosure key={item.term} summary={item.term}>
                <p>{item.detail}</p>
              </UiDisclosure>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
