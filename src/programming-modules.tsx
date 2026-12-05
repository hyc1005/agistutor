import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { TactileTabs } from './ui/TactileTabs';

type StationFeature = {
  st_id: string;
  name: string;
  water_cm: number;
  elev_m: number;
  lon: number;
  lat: number;
  // SVG coordinates in 420x260 river/road GIS map
  x: number;
  y: number;
};

const STATIONS: readonly StationFeature[] = [
  { st_id: 'S01', name: '北门低洼口', water_cm: 42, elev_m: 12.4, lon: 118.781, lat: 32.061, x: 96, y: 66 },
  { st_id: 'S02', name: '南湖桥涵洞', water_cm: 68, elev_m: 11.2, lon: 118.786, lat: 32.056, x: 214, y: 126 },
  { st_id: 'S03', name: '图书馆广场', water_cm: 8, elev_m: 16.8, lon: 118.792, lat: 32.063, x: 332, y: 62 },
  { st_id: 'S04', name: '东区操场', water_cm: 24, elev_m: 14.1, lon: 118.795, lat: 32.052, x: 336, y: 186 },
  { st_id: 'S05', name: '西岸堤坝', water_cm: 55, elev_m: 11.8, lon: 118.778, lat: 32.050, x: 108, y: 192 },
];

type SeqBlockId = 'assign' | 'convert' | 'print';
type LoopSubBlockId = 'append' | 'print';
type FieldKey = 'water_cm' | 'elev_m';
type OpKey = '>=' | '>' | '<';

type SeqExecStep = {
  blockId: SeqBlockId;
  vars: { name?: string; water_cm?: number; water_m?: string };
  output: string[];
  error?: string;
};

function buildSeqTrace(order: SeqBlockId[], station: StationFeature): SeqExecStep[] {
  const steps: SeqExecStep[] = [];
  const vars: SeqExecStep['vars'] = {};
  const output: string[] = [];

  for (const id of order) {
    if (id === 'assign') {
      vars.name = station.name;
      vars.water_cm = station.water_cm;
      steps.push({ blockId: id, vars: { ...vars }, output: [...output] });
    } else if (id === 'convert') {
      if (vars.water_cm === undefined) {
        steps.push({
          blockId: id,
          vars: { ...vars },
          output: [...output],
          error: "NameError: 'water_cm' 还没定义，得先设定变量再换算。",
        });
        break;
      }
      vars.water_m = (vars.water_cm / 100).toFixed(2);
      steps.push({ blockId: id, vars: { ...vars }, output: [...output] });
    } else if (id === 'print') {
      if (vars.water_m === undefined || vars.name === undefined) {
        steps.push({
          blockId: id,
          vars: { ...vars },
          output: [...output],
          error: "NameError: 'water_m' 还没算出来，先执行前面的变量和换算块。",
        });
        break;
      }
      output.push(`${vars.name} · 积水 ${vars.water_m} m (EPSG:4326)`);
      steps.push({ blockId: id, vars: { ...vars }, output: [...output] });
    }
  }
  return steps;
}

type LoopExecStep = {
  activeBlock: 'for' | 'if' | LoopSubBlockId;
  featureIndex: number;
  condPassed?: boolean;
  alertIds: string[];
  output: string[];
};

function evalCond(val: number, op: OpKey, threshold: number): boolean {
  if (op === '>=') return val >= threshold;
  if (op === '>') return val > threshold;
  return val < threshold;
}

function buildLoopTrace(
  field: FieldKey,
  op: OpKey,
  threshold: number,
  subOrder: LoopSubBlockId[],
): LoopExecStep[] {
  const steps: LoopExecStep[] = [];
  const alerts: string[] = [];
  const output: string[] = [];

  STATIONS.forEach((s, idx) => {
    steps.push({
      activeBlock: 'for',
      featureIndex: idx,
      alertIds: [...alerts],
      output: [...output],
    });

    const val = field === 'water_cm' ? s.water_cm : s.elev_m;
    const ok = evalCond(val, op, threshold);
    steps.push({
      activeBlock: 'if',
      featureIndex: idx,
      condPassed: ok,
      alertIds: [...alerts],
      output: [...output],
    });

    if (ok) {
      for (const sub of subOrder) {
        if (sub === 'append') {
          alerts.push(s.st_id);
        } else {
          output.push(`预警: ${s.name} (${field === 'water_cm' ? `${s.water_cm} cm` : `${s.elev_m} m`})`);
        }
        steps.push({
          activeBlock: sub,
          featureIndex: idx,
          condPassed: true,
          alertIds: [...alerts],
          output: [...output],
        });
      }
    }
  });
  return steps;
}

function reorder<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list];
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function ProgrammingWorkbench() {
  const [mode, setMode] = useState<'loop' | 'seq'>('loop');

  // Mode 1: For + If flood alert filter
  const [field, setField] = useState<FieldKey>('water_cm');
  const [op, setOp] = useState<OpKey>('>=');
  const [threshold, setThreshold] = useState<number>(30);
  const [subOrder, setSubOrder] = useState<LoopSubBlockId[]>(['append', 'print']);
  const [loopStep, setLoopStep] = useState<number>(1);

  // Mode 2: Sequence & Variables
  const [seqOrder, setSeqOrder] = useState<SeqBlockId[]>(['assign', 'convert', 'print']);
  const [selectedId, setSelectedId] = useState<string>('S02');
  const [seqStep, setSeqStep] = useState<number>(0);

  // Playback & Drag state
  const [playing, setPlaying] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const selectedStation = STATIONS.find(s => s.st_id === selectedId) ?? STATIONS[1];
  const seqTrace = useMemo(() => buildSeqTrace(seqOrder, selectedStation), [seqOrder, selectedStation]);
  const loopTrace = useMemo(() => buildLoopTrace(field, op, threshold, subOrder), [field, op, threshold, subOrder]);

  const currentStep = mode === 'seq' ? seqStep : loopStep;
  const maxStep = mode === 'seq' ? seqTrace.length - 1 : loopTrace.length - 1;
  const setStep = mode === 'seq' ? setSeqStep : setLoopStep;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setStep(prev => {
        if (prev >= maxStep) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 850);
    return () => window.clearInterval(timer);
  }, [playing, maxStep, setStep]);

  const handleFieldChange = (nextField: FieldKey) => {
    setField(nextField);
    if (nextField === 'water_cm') {
      setOp('>=');
      setThreshold(30);
    } else {
      setOp('<');
      setThreshold(13.0);
    }
    setPlaying(false);
    setLoopStep(0);
  };

  const handleModeChange = (next: 'loop' | 'seq') => {
    setMode(next);
    setPlaying(false);
    if (next === 'seq') setSeqStep(0);
    else setLoopStep(1);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.key === 'ArrowLeft' && currentStep > 0) {
      e.preventDefault();
      setPlaying(false);
      setStep(currentStep - 1);
    } else if (e.key === 'ArrowRight' && currentStep < maxStep) {
      e.preventDefault();
      setPlaying(false);
      setStep(currentStep + 1);
    }
  };

  const seqState = seqStep >= 0 ? seqTrace[Math.min(seqStep, seqTrace.length - 1)] : null;
  const loopState = loopStep >= 0 ? loopTrace[Math.min(loopStep, loopTrace.length - 1)] : null;
  const activeStation = mode === 'seq'
    ? selectedStation
    : (loopState ? STATIONS[loopState.featureIndex] : null);

  const alertIds = mode === 'loop' && loopState ? loopState.alertIds : [];

  const moveSeqBlock = (from: number, to: number) => {
    setSeqOrder(prev => reorder(prev, from, to));
    setPlaying(false);
    setSeqStep(-1);
  };

  const moveSubBlock = (from: number, to: number) => {
    setSubOrder(prev => reorder(prev, from, to));
    setPlaying(false);
    setLoopStep(0);
  };

  const isRunning = currentStep >= 0;

  return (
    <section className="earth-module-card prog-shell" aria-labelledby="prog-workbench-heading" onKeyDown={handleKeyDown}>
      <div className="prog-topbar">
        <div>
          <span className="earth-step-badge">01 · 暴雨积水监测预警</span>
          <h2 id="prog-workbench-heading">用 Python 批量筛选积水监测点</h2>
        </div>
        <TactileTabs
          value={mode}
          onValueChange={handleModeChange}
          layoutId="prog-mode-tabs"
          ariaLabel="切换循环筛选与顺序变量模式"
          items={[
            { value: 'loop', label: 'for + if 筛选预警点' },
            { value: 'seq', label: '变量与顺序（拖拽排错）' },
          ]}
        />
      </div>

      <div className="prog-workbench">
        {/* LEFT COLUMN: Spacious Draggable & Highlightable Python Code Blocks */}
        <div className="prog-code-col">
          <div className="prog-code-card">
            <div className="prog-card-head">
              <span>Python 指令块（拖拽 ⠿ 调换顺序）</span>
              <span className="prog-step-meta">
                {currentStep >= 0 ? `第 ${currentStep + 1} / ${maxStep + 1} 步` : '未运行'}
              </span>
            </div>

            {mode === 'seq' ? (
              <div className="prog-block-list" role="list" aria-label="可拖拽 Python 语句块">
                {seqOrder.map((blockId, idx) => {
                  const isActive = seqState?.blockId === blockId;
                  const isError = isActive && Boolean(seqState?.error);
                  const isDimmed = isRunning && !isActive;
                  const isDragOver = dragOverIndex === idx && dragIndex !== idx;

                  return (
                    <div
                      key={blockId}
                      role="listitem"
                      draggable
                      onDragStart={() => setDragIndex(idx)}
                      onDragOver={e => { e.preventDefault(); setDragOverIndex(idx); }}
                      onDrop={e => {
                        e.preventDefault();
                        if (dragIndex !== null) moveSeqBlock(dragIndex, idx);
                        setDragIndex(null);
                        setDragOverIndex(null);
                      }}
                      onDragEnd={() => { setDragIndex(null); setDragOverIndex(null); }}
                      className={[
                        'prog-block',
                        isActive ? 'is-active' : '',
                        isError ? 'is-error' : '',
                        isDimmed ? 'is-dimmed' : '',
                        isDragOver ? 'is-drop-target' : '',
                      ].filter(Boolean).join(' ')}
                    >
                      <span className="prog-drag-handle" aria-hidden="true" title="拖拽调换顺序">⠿</span>
                      <span className="prog-line-no">{idx + 1}</span>
                      <div className="prog-block-code">
                        {blockId === 'assign' && (
                          <>
                            <span className="prog-tag is-var">变量</span>
                            <code>
                              water_cm ={' '}
                              <select
                                className="prog-token-select"
                                aria-label="选择监测站的积水深度"
                                value={selectedId}
                                onChange={e => {
                                  setSelectedId(e.target.value);
                                  setPlaying(false);
                                  setSeqStep(0);
                                }}
                              >
                                {STATIONS.map(s => (
                                  <option key={s.st_id} value={s.st_id}>
                                    {s.water_cm} ({s.name})
                                  </option>
                                ))}
                              </select>
                            </code>
                          </>
                        )}
                        {blockId === 'convert' && (
                          <>
                            <span className="prog-tag is-calc">换算</span>
                            <code>water_m = water_cm / 100</code>
                          </>
                        )}
                        {blockId === 'print' && (
                          <>
                            <span className="prog-tag is-out">输出</span>
                            <code><b className="prog-kw">print</b>(name, water_m)</code>
                          </>
                        )}
                      </div>
                      <div className="prog-order-btns">
                        <button
                          type="button"
                          aria-label={`上移第 ${idx + 1} 块`}
                          disabled={idx === 0}
                          onClick={() => moveSeqBlock(idx, idx - 1)}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          aria-label={`下移第 ${idx + 1} 块`}
                          disabled={idx === seqOrder.length - 1}
                          onClick={() => moveSeqBlock(idx, idx + 1)}
                        >
                          ↓
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="prog-block-list" role="list" aria-label="嵌套循环与条件代码块">
                <div className={`prog-block ${loopState?.activeBlock === 'for' ? 'is-active' : 'is-dimmed'}`}>
                  <span className="prog-line-no">1</span>
                  <div className="prog-block-code">
                    <span className="prog-tag is-loop">循环</span>
                    <code><b className="prog-kw">for</b> s <b className="prog-kw">in</b> stations:</code>
                  </div>
                </div>

                <div className={`prog-block is-indent-1 ${loopState?.activeBlock === 'if' ? 'is-active' : 'is-dimmed'}`}>
                  <span className="prog-line-no">2</span>
                  <div className="prog-block-code">
                    <span className="prog-tag is-if">条件</span>
                    <code>
                      <b className="prog-kw">if</b> s[
                      <select
                        className="prog-token-select"
                        aria-label="选择筛选字段"
                        value={field}
                        onChange={e => handleFieldChange(e.target.value as FieldKey)}
                      >
                        <option value="water_cm">"WATER_CM"</option>
                        <option value="elev_m">"ELEV_M"</option>
                      </select>
                      ]{' '}
                      <select
                        className="prog-token-select"
                        aria-label="选择比较符号"
                        value={op}
                        onChange={e => { setOp(e.target.value as OpKey); setPlaying(false); setLoopStep(0); }}
                      >
                        <option value=">=">&gt;=</option>
                        <option value=">">&gt;</option>
                        <option value="<">&lt;</option>
                      </select>{' '}
                      <select
                        className="prog-token-select"
                        aria-label="选择筛选阈值"
                        value={threshold}
                        onChange={e => { setThreshold(Number(e.target.value)); setPlaying(false); setLoopStep(0); }}
                      >
                        {field === 'water_cm' ? (
                          <>
                            <option value={20}>20</option>
                            <option value={30}>30</option>
                            <option value={50}>50</option>
                          </>
                        ) : (
                          <>
                            <option value={12.0}>12.0</option>
                            <option value={13.0}>13.0</option>
                            <option value={15.0}>15.0</option>
                          </>
                        )}
                      </select>
                      :
                    </code>
                  </div>
                </div>

                {subOrder.map((subId, idx) => {
                  const isActive = loopState?.activeBlock === subId;
                  const isDragOver = dragOverIndex === idx && dragIndex !== idx;
                  return (
                    <div
                      key={subId}
                      role="listitem"
                      draggable
                      onDragStart={() => setDragIndex(idx)}
                      onDragOver={e => { e.preventDefault(); setDragOverIndex(idx); }}
                      onDrop={e => {
                        e.preventDefault();
                        if (dragIndex !== null) moveSubBlock(dragIndex, idx);
                        setDragIndex(null);
                        setDragOverIndex(null);
                      }}
                      onDragEnd={() => { setDragIndex(null); setDragOverIndex(null); }}
                      className={[
                        'prog-block is-indent-2',
                        isActive ? 'is-active' : 'is-dimmed',
                        isDragOver ? 'is-drop-target' : '',
                      ].filter(Boolean).join(' ')}
                    >
                      <span className="prog-drag-handle" aria-hidden="true" title="拖拽调换顺序">⠿</span>
                      <span className="prog-line-no">{idx + 3}</span>
                      <div className="prog-block-code">
                        {subId === 'append' ? (
                          <>
                            <span className="prog-tag is-var">收集</span>
                            <code>alerts.append(s["NAME"])</code>
                          </>
                        ) : (
                          <>
                            <span className="prog-tag is-out">输出</span>
                            <code><b className="prog-kw">print</b>("预警:", s["NAME"])</code>
                          </>
                        )}
                      </div>
                      <div className="prog-order-btns">
                        <button
                          type="button"
                          aria-label={`调换内层第 ${idx + 1} 块`}
                          onClick={() => moveSubBlock(idx, idx === 0 ? 1 : 0)}
                        >
                          {idx === 0 ? '↓' : '↑'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="prog-transport">
              <div className="study-controls">
                <button
                  type="button"
                  className="button compact"
                  disabled={currentStep <= 0}
                  onClick={() => { setPlaying(false); setStep(Math.max(0, currentStep - 1)); }}
                >
                  ← 上一步
                </button>
                <button
                  type="button"
                  className="button compact primary"
                  disabled={currentStep >= maxStep}
                  onClick={() => { setPlaying(false); setStep(Math.min(maxStep, currentStep + 1)); }}
                >
                  下一步 →
                </button>
                <button
                  type="button"
                  className="button compact"
                  onClick={() => {
                    if (playing) {
                      setPlaying(false);
                    } else {
                      if (currentStep >= maxStep || currentStep < 0) setStep(0);
                      setPlaying(true);
                    }
                  }}
                >
                  {playing ? '暂停' : '自动运行'}
                </button>
                <button
                  type="button"
                  className="button compact"
                  onClick={() => { setPlaying(false); setStep(0); }}
                >
                  重置
                </button>
                {mode === 'seq' && seqOrder.join(',') !== 'assign,convert,print' && (
                  <button
                    type="button"
                    className="button compact"
                    onClick={() => { setSeqOrder(['assign', 'convert', 'print']); setSeqStep(0); }}
                  >
                    恢复正确顺序
                  </button>
                )}
              </div>
              <span className="prog-key-hint">支持 ← → 步进</span>
            </div>
          </div>

          {/* Compact State Inspector Card */}
          <div className="prog-state-card" aria-live="polite">
            <div className="prog-card-head">
              <span>实时状态</span>
            </div>

            {mode === 'seq' ? (
              <div className="prog-state-rows">
                <div className="prog-state-row">
                  <span className="prog-state-key">当前变量</span>
                  <div className="prog-chip-group">
                    <span className="prog-chip">water_cm = {seqState?.vars.water_cm ?? '—'}</span>
                    <span className="prog-chip">water_m = {seqState?.vars.water_m ?? '—'}</span>
                  </div>
                </div>
                <div className="prog-state-row">
                  <span className="prog-state-key">终端输出</span>
                  {seqState?.error ? (
                    <span className="prog-error-pill">{seqState.error}</span>
                  ) : seqState?.output.length ? (
                    <code className="prog-out-line">{seqState.output[0]}</code>
                  ) : (
                    <span className="prog-muted">等待运行到 print 块…</span>
                  )}
                </div>
              </div>
            ) : (
              <div className="prog-state-rows">
                <div className="prog-state-row">
                  <span className="prog-state-key">当前监测站 s</span>
                  <div className="prog-chip-group">
                    {activeStation ? (
                      <span className="prog-chip is-focus">
                        {activeStation.st_id} · {activeStation.name} ·{' '}
                        {field === 'water_cm' ? `积水 ${activeStation.water_cm} cm` : `高程 ${activeStation.elev_m} m`}
                      </span>
                    ) : (
                      <span className="prog-muted">—</span>
                    )}
                  </div>
                </div>
                <div className="prog-state-row">
                  <span className="prog-state-key">预警列表 alerts</span>
                  <div className="prog-chip-group">
                    {alertIds.length ? (
                      alertIds.map(id => {
                        const item = STATIONS.find(x => x.st_id === id);
                        return item ? <span key={id} className="prog-chip is-alert">{item.name}</span> : null;
                      })
                    ) : (
                      <span className="prog-muted">[]</span>
                    )}
                  </div>
                </div>
                <div className="prog-state-row">
                  <span className="prog-state-key">终端输出</span>
                  <div className="prog-out-stack">
                    {loopState?.output.length ? (
                      loopState.output.map(line => <code key={line} className="prog-out-line">{line}</code>)
                    ) : (
                      <span className="prog-muted">暂无输出</span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Vivid River & Road Flood-Monitoring GIS Map */}
        <div className="prog-canvas-card">
          <div className="prog-card-head">
            <span>防汛监测点图层 · EPSG:4326</span>
            <span className="prog-map-legend">
              <i className="prog-dot is-scan" />扫描中
              <i className="prog-dot is-alert" />已预警
            </span>
          </div>

          <svg
            className="prog-map-svg"
            viewBox="0 0 420 260"
            role="img"
            aria-label="5 个河道与道路积水监测点地图，运行代码时高亮当前扫描点与触发预警的点位"
          >
            <defs>
              <pattern id="progGrid" width="20" height="20" patternUnits="userSpaceOnUse">
                <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(120, 145, 132, 0.14)" strokeWidth="0.8" />
              </pattern>
            </defs>
            <rect width="420" height="260" fill="#f3f7f1" />
            <rect width="420" height="260" fill="url(#progGrid)" />

            {/* River channel winding through the low-lying western/central zone */}
            <path
              d="M 48 -8 Q 92 78, 174 118 T 136 270"
              fill="none"
              stroke="#cbe2ee"
              strokeWidth="28"
              strokeLinecap="round"
            />
            <path
              d="M 48 -8 Q 92 78, 174 118 T 136 270"
              fill="none"
              stroke="#9fc8de"
              strokeWidth="1.5"
              strokeDasharray="6 5"
            />
            <text x="150" y="242" fontSize="10" fontWeight="600" fill="#4f839e">南湖河道</text>

            {/* Arterial roads */}
            <path d="M 16 126 Q 214 120 406 132" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
            <path d="M 16 126 Q 214 120 406 132" fill="none" stroke="#d0dbd2" strokeWidth="1.2" />
            <path d="M 272 14 L 272 248" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
            <path d="M 272 14 L 272 248" fill="none" stroke="#d0dbd2" strokeWidth="1.1" />

            {STATIONS.map(s => {
              const isActive = activeStation?.st_id === s.st_id && isRunning;
              const isAlert = alertIds.includes(s.st_id);
              const isSeqError = mode === 'seq' && Boolean(seqState?.error) && isActive;
              const dotFill = isSeqError || isAlert
                ? '#c83e2b'
                : isActive
                  ? '#d95f36'
                  : '#2b6e52';

              const showBubble =
                mode === 'loop' &&
                isActive &&
                loopState &&
                loopState.condPassed !== undefined;
              const fieldVal = field === 'water_cm' ? `${s.water_cm}cm` : `${s.elev_m}m`;
              const unit = field === 'water_cm' ? 'cm' : 'm';

              return (
                <g
                  key={s.st_id}
                  className={mode === 'seq' ? 'prog-building-click' : undefined}
                  onClick={() => {
                    if (mode === 'seq') {
                      setSelectedId(s.st_id);
                      setPlaying(false);
                      setSeqStep(0);
                    }
                  }}
                >
                  {(isActive || isAlert) && (
                    <circle
                      cx={s.x}
                      cy={s.y}
                      r={isActive ? 18 : 13}
                      fill={isAlert || isSeqError ? 'rgba(200, 62, 43, 0.18)' : 'rgba(217, 95, 54, 0.20)'}
                      stroke={dotFill}
                      strokeWidth={isActive ? 1.8 : 1.2}
                      strokeDasharray={isActive ? '4 3' : undefined}
                    />
                  )}
                  <circle cx={s.x} cy={s.y} r="7.5" fill={dotFill} stroke="#fff" strokeWidth="2" />

                  <g transform={`translate(${s.x} ${s.y + 20})`}>
                    <rect x="-44" y="-10" width="88" height="28" rx="6" fill="rgba(255,255,255,0.92)" stroke={isActive ? dotFill : '#ccd8cf'} strokeWidth="1.1" />
                    <text y="2" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1d3528">
                      {s.name}
                    </text>
                    <text y="13.5" textAnchor="middle" fontSize="9.5" fontFamily="ui-monospace, Consolas, monospace" fill="#51665b">
                      {field === 'elev_m' ? `ELEV ${s.elev_m} m` : `积水 ${s.water_cm} cm`}
                    </text>
                  </g>

                  {showBubble && (
                    <g transform={`translate(${s.x} ${s.y - 24})`}>
                      <rect
                        x="-58"
                        y="-11"
                        width="116"
                        height="21"
                        rx="10.5"
                        fill={loopState.condPassed ? '#c83e2b' : '#52655b'}
                      />
                      <text y="3" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff">
                        {`${fieldVal} ${op} ${threshold}${unit} ${loopState.condPassed ? '✓ 预警' : '× 正常'}`}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </section>
  );
}

const PROG_QUIZ = [
  {
    id: 'var-order',
    prompt: '1. 先算 water_m = 68 / 100，下一行再把 water_cm 改成 20。这时 print(water_m) 会输出哪个？',
    choices: [
      { id: 'old', label: '0.68（算完就存好了，不会自动跟着变）' },
      { id: 'new', label: '0.20（变量会自动重新计算）' },
    ],
    answer: 'old',
    explain: 'Python 按顺序执行赋值。改了后面的 water_cm，前面已经算好存进 water_m 的值不会跟着变。',
  },
  {
    id: 'if-elev',
    prompt: '2. 已知某监测点 ELEV_M = 12.4，执行 if ELEV_M < 13.0: tag = "低洼区" else: tag = "安全区"，结果 tag 是什么？',
    choices: [
      { id: 'low', label: '"低洼区"' },
      { id: 'safe', label: '"安全区"' },
    ],
    answer: 'low',
    explain: '12.4 小于 13.0，条件成立，程序走 if 分支。',
  },
  {
    id: 'for-count',
    prompt: '3. 遍历 5 个监测站的 WATER_CM = [42, 68, 8, 24, 55]，统计大于等于 30 的数量，循环结束后结果是几？',
    choices: [
      { id: '2', label: '2' },
      { id: '3', label: '3' },
      { id: '4', label: '4' },
    ],
    answer: '3',
    explain: '42、68、55 这 3 个站达到或超过 30 cm，共 3 个预警点。',
  },
] as const;

export function ProgrammingQuiz() {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const answeredCount = Object.keys(answers).length;
  const correctCount = PROG_QUIZ.filter(q => answers[q.id] === q.answer).length;

  return (
    <section className="earth-module-card" aria-labelledby="prog-quiz-heading">
      <div className="earth-module-head">
        <span className="earth-step-badge">02 · 读代码判断</span>
        <h2 id="prog-quiz-heading">读懂这 3 段小代码</h2>
      </div>

      <div className="earth-quiz-list">
        {PROG_QUIZ.map(item => {
          const picked = answers[item.id];
          const isCorrect = picked === item.answer;
          return (
            <article key={item.id} className="earth-quiz-item">
              <p className="earth-quiz-prompt">{item.prompt}</p>
              <div className="earth-quiz-options" role="group" aria-label={item.prompt}>
                {item.choices.map(choice => {
                  const isPicked = picked === choice.id;
                  const stateClass =
                    picked === undefined
                      ? ''
                      : choice.id === item.answer
                        ? 'is-correct'
                        : isPicked
                          ? 'is-wrong'
                          : '';
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      className={`button compact earth-quiz-btn ${stateClass}`}
                      aria-pressed={isPicked}
                      onClick={() => setAnswers(prev => ({ ...prev, [item.id]: choice.id }))}
                    >
                      {choice.label}
                    </button>
                  );
                })}
              </div>
              {picked && (
                <p className={`earth-quiz-feedback ${isCorrect ? 'is-correct' : 'is-wrong'}`} aria-live="polite">
                  <strong>{isCorrect ? '对。' : '不太对。'}</strong>
                  {item.explain}
                </p>
              )}
            </article>
          );
        })}
      </div>

      {answeredCount === PROG_QUIZ.length && (
        <div className="earth-quiz-summary" aria-live="polite">
          <span>{PROG_QUIZ.length} 题都做完了，答对 {correctCount} 题。</span>
        </div>
      )}
    </section>
  );
}
