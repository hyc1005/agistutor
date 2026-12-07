import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { INTERACTION_TAGS } from './achievements';
import { computeD8, D8_PRESETS, RIVER_THRESHOLD, type D8Cell } from './d8-math';
import { pickText, useLocale } from './i18n';
import { ease, prefersReducedMotion, useMotionScript } from './motion';
import { recordCourseInteraction } from './progress-store';

const D8Diorama = lazy(() => import('./terrain-scene'));

function elevColor(elev: number, min: number, max: number) {
  const span = Math.max(1, max - min);
  const t = Math.max(0, Math.min(1, (elev - min) / span));
  if (t < 0.5) {
    const k = t * 2;
    return `rgb(${Math.round(156 + k * 49)},${Math.round(202 + k * 22)},${Math.round(166 + k * 29)})`;
  }
  const k = (t - 0.5) * 2;
  return `rgb(${Math.round(205 + k * 34)},${Math.round(224 + k * 2)},${Math.round(195 + k * 9)})`;
}

/**
 * 2D SVG fallback for environments without WebGL2 (e.g. mobile WebGL fallback test).
 */
function D8Grid2D({ d8, step, editable, presetLabel, onCellClick }: {
  d8: ReturnType<typeof computeD8>;
  step: number;
  editable: boolean;
  presetLabel: string;
  onCellClick: (r: number, c: number) => void;
}) {
  const [rainProgress, setRainProgress] = useState(1);
  const showArrows = step >= 1;
  const showAccumulation = step >= 2;
  const flatElevs = d8.cells.flat().map(c => c.elev);
  const minElev = Math.min(...flatElevs);
  const maxElev = Math.max(...flatElevs);
  const cellSize = Math.floor(Math.min(440 / d8.cols, 296 / d8.rows));
  const padX = Math.round((560 - d8.cols * cellSize) / 2);
  const padY = Math.round((340 - d8.rows * cellSize) / 2);
  const centerOf = (r: number, c: number) => [padX + c * cellSize + cellSize / 2, padY + r * cellSize + cellSize / 2] as const;

  useMotionScript(async ({ tween }) => {
    if (!showAccumulation || prefersReducedMotion()) { setRainProgress(1); return; }
    setRainProgress(0);
    await tween(800, t => setRainProgress(ease.out(t)));
    setRainProgress(1);
  }, [showAccumulation]);

  return <svg className="stage-svg" viewBox="0 0 560 340" role="img"
    aria-label={`${d8.rows}乘${d8.cols} DEM 网格，${presetLabel}，最大汇流累积 ${d8.maxAcc}`}>
    {d8.cells.map((row, r) => row.map((cell: D8Cell, c) => {
      const x = padX + c * cellSize;
      const y = padY + r * cellSize;
      const isRiver = showAccumulation && cell.acc >= RIVER_THRESHOLD && rainProgress > 0.5;
      const fill = cell.isSink && showArrows ? '#f7dad4'
        : isRiver ? `rgba(26, 122, 178, ${Math.min(0.9, 0.32 + (cell.acc / Math.max(1, d8.maxAcc)) * 0.58).toFixed(2)})`
          : elevColor(cell.elev, minElev, maxElev);
      return <g key={`${r}-${c}`} className={editable ? 'stage-clickable' : undefined} onClick={() => onCellClick(r, c)}>
        <rect x={x + 1.2} y={y + 1.2} width={cellSize - 2.4} height={cellSize - 2.4} rx="5"
          fill={fill} stroke={cell.isSink && showArrows ? '#b3412e' : '#c7d3c6'} strokeWidth="1" />
        <text x={x + 5} y={y + 13} className="d8-elev" style={{ fontSize: '9.5px', fill: isRiver && cell.acc > 16 ? '#eef7fc' : '#3d5146' }}>{cell.elev}</text>
        {showAccumulation && <text x={x + cellSize - 5} y={y + cellSize - 5} textAnchor="end" className="d8-acc"
          style={{ fontSize: '12px', fill: isRiver && cell.acc > 16 ? '#fff' : '#0f4c70', opacity: rainProgress }}>{cell.acc}</text>}
      </g>;
    }))}
    {showArrows && d8.cells.flat().map(cell => {
      if (!cell.target) return null;
      const [x1, y1] = centerOf(cell.r, cell.c);
      const [x2, y2] = centerOf(cell.target[0], cell.target[1]);
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
      const sx = x1 + ux * 3, sy = y1 + uy * 3, ex = x1 + ux * (len * 0.55), ey = y1 + uy * (len * 0.55);
      const isRiverEdge = showAccumulation && cell.acc >= RIVER_THRESHOLD;
      const color = isRiverEdge ? '#0b4e75' : '#245841';
      return <g key={`a-${cell.r}-${cell.c}`} pointerEvents="none">
        <line x1={sx} y1={sy} x2={ex} y2={ey} stroke={color} strokeWidth={isRiverEdge ? 2.8 : 1.5} strokeLinecap="round" />
        <polygon points={`${ex + ux * 4.2},${ey + uy * 4.2} ${ex - uy * 2.8},${ey + ux * 2.8} ${ex + uy * 2.8},${ey - ux * 2.8}`} fill={color} />
      </g>;
    })}
  </svg>;
}

/**
 * Unified 5×5 D8 Hydrological Stage:
 * Primary stage is the interactive 3D Three.js Diorama (smooth top-down <-> 3D camera,
 * orbit drag, rolling water droplets, raycast click to raise/lower blocks);
 * seamlessly falls back to 2D SVG D8 grid if WebGL2 is unavailable.
 */
export default function D8Stage({ step }: { step: number }) {
  const [locale] = useLocale();
  const [presetIndex, setPresetIndex] = useState(0);
  const [grid, setGrid] = useState<number[][]>(() => D8_PRESETS[0].grid.map(row => [...row]));
  const [editMode, setEditMode] = useState<'raise' | 'lower'>('raise');
  const [webglFailed, setWebglFailed] = useState(false);

  const d8 = useMemo(() => computeD8(grid), [grid]);
  const showArrows = step >= 1;
  const showAccumulation = step >= 2;
  const editable = step >= 3;
  const riverCount = d8.cells.flat().filter(cell => cell.acc >= RIVER_THRESHOLD).length;

  const applyPreset = (idx: number) => {
    setPresetIndex(idx);
    setGrid(D8_PRESETS[idx].grid.map(row => [...row]));
  };

  const editCell = useCallback((r: number, c: number) => {
    if (!editable) return;
    setGrid(prev => {
      const next = prev.map((row, ri) => row.map((v, ci) =>
        ri === r && ci === c ? Math.max(90, Math.min(130, v + (editMode === 'raise' ? 2 : -2))) : v,
      ));
      const res = computeD8(next);
      const hasInteriorSink = res.cells.flat().some(
        (cell) => cell.isSink && cell.r > 0 && cell.r < res.rows - 1 && cell.c > 0 && cell.c < res.cols - 1,
      );
      if (hasInteriorSink) {
        recordCourseInteraction('web3d', INTERACTION_TAGS.D8_SINK_TRAPPED);
      }
      return next;
    });
  }, [editable, editMode]);

  const handleFallback = useCallback(() => setWebglFailed(true), []);

  const presetEn: Record<string, string> = { valley: 'Valley', confluence: 'Confluence', flat: 'Flat' };

  return <section className="study-state">
    <div className="visual-stage">
      <div className="stage-header">
        <span className="stage-kicker">
          {showAccumulation
            ? (locale === 'en'
                ? `D8 Flow · Max Acc ${d8.maxAcc} cells · Stream ${riverCount} cells${d8.sinks.length ? ` · Sinks ${d8.sinks.length}` : ''}`
                : `D8 汇流 · 最大累积 ${d8.maxAcc} 格 · 河道像元 ${riverCount} 个${d8.sinks.length ? ` · 洼地 ${d8.sinks.length} 处` : ''}`)
            : showArrows
              ? pickText(locale, 'D8 流向 · 每格指向 8 邻域最陡下坡', 'D8 Direction · Each cell flows to steepest of 8 neighbors')
              : (locale === 'en' ? `${d8.rows}×${d8.cols} 3D DEM Terrain Sandbox (m)` : `${d8.rows}×${d8.cols} DEM 立体地形沙盘（单位：米）`)}
        </span>
        <div className="study-controls stage-pills" role="group" aria-label={pickText(locale, '地形样本切换', 'Terrain presets')}>
          {D8_PRESETS.map((preset, idx) => (
            <button key={preset.id} type="button" className="button compact"
              aria-pressed={presetIndex === idx} onClick={() => applyPreset(idx)}>
              {pickText(locale, preset.label, presetEn[preset.id] ?? preset.label)}
            </button>
          ))}
        </div>
      </div>

      {webglFailed ? <>
        <p role="status" className="d8-fallback-note">{pickText(locale, '三维视图暂不可用，已自动切换为平面 D8 网格。', '3D WebGL view unavailable; switched to 2D D8 grid.')}</p>
        <D8Grid2D d8={d8} step={step} editable={editable} presetLabel={D8_PRESETS[presetIndex].label} onCellClick={editCell} />
      </> : <Suspense fallback={<div className="d8-canvas-loading" role="status">{pickText(locale, '正在生成三维水文沙盘…', 'Building 3D hydrological diorama…')}</div>}>
        <D8Diorama d8={d8} step={step} editable={editable} onCellClick={editCell} onFallback={handleFallback} />
      </Suspense>}

      <div className="stage-dock">
        {editable ? <div className="study-controls stage-pills" role="group" aria-label={pickText(locale, '地形编辑模式', 'Terrain edit mode')}>
          <button type="button" className="button compact" aria-pressed={editMode === 'raise'} onClick={() => setEditMode('raise')}>{pickText(locale, '点击方块 +2 m（筑坝）', 'Click cell +2 m (Dam)')}</button>
          <button type="button" className="button compact" aria-pressed={editMode === 'lower'} onClick={() => setEditMode('lower')}>{pickText(locale, '点击方块 −2 m（挖沟）', 'Click cell −2 m (Carve)')}</button>
          <button type="button" className="button compact" onClick={() => applyPreset(presetIndex)}>{pickText(locale, '重置地形', 'Reset Terrain')}</button>
        </div> : <span className="stage-hint">
          {locale === 'en'
            ? `Top-left = Elevation (m)${showAccumulation ? ` · Bottom-right = Accumulation · Blue = Stream (≥${RIVER_THRESHOLD})` : ''}`
            : `顶面左上 = 海拔（m）${showAccumulation ? ` · 右下粗字 = 汇流累积格数 · 蓝块 = 河道（≥${RIVER_THRESHOLD}）` : ''}`}
        </span>}
      </div>
    </div>
  </section>;
}
