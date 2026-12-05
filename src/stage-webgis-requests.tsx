import { useEffect, useRef, useState } from 'react';
import { useObservationChoice } from './concept-guide';
import { StageShell } from './ui/StageShell';
import { TactileTabs } from './ui/TactileTabs';
import {
  downloadGeoJson,
  filterCampusByBbox,
  useRealCampusWebgis,
} from './webgis-real-data';
import './styles/stage-webgis-requests.css';

type ViewScale = 'whole' | 'detail';
type PanOffset = -1 | 0 | 1;

const SCALE_CFG: Record<ViewScale, { n: number; viewSpan: number; zoomLabel: string; xBase: number; yBase: number }> = {
  whole: { n: 2, viewSpan: 2, zoomLabel: 'z = 15', xBase: 5301, yBase: 12612 },
  detail: { n: 4, viewSpan: 2, zoomLabel: 'z = 16', xBase: 10602, yBase: 25224 },
};

function defaultScaleForStep(step: number): ViewScale {
  return step === 0 ? 'whole' : 'detail';
}

function defaultPanForStep(step: number): PanOffset {
  return step === 2 ? 1 : 0;
}

export function WebgisRequestsStage({
  step,
  onStepChange,
}: {
  step: number;
  onStepChange?: (next: number) => void;
}) {
  const { data: campus, error } = useRealCampusWebgis();
  const [scale, setScale] = useObservationChoice<ViewScale>(step, defaultScaleForStep(step));
  const [pan, setPan] = useObservationChoice<PanOffset>(step, defaultPanForStep(step));
  const [filterByView, setFilterByView] = useObservationChoice<boolean>(step, step === 3);

  const prevKeysRef = useRef<Set<string>>(new Set());
  const [cachedKeys, setCachedKeys] = useState<Set<string>>(() => new Set());

  const cfg = SCALE_CFG[scale];
  const cell = 400 / cfg.n;
  const maxStart = cfg.n - cfg.viewSpan;
  const centerStart = Math.floor(maxStart / 2);
  const startCol = Math.max(0, Math.min(maxStart, centerStart + pan));
  const startRow = centerStart;

  const viewRect = {
    x: startCol * cell,
    y: startRow * cell,
    size: cfg.viewSpan * cell,
  };

  const activeTiles: { col: number; row: number; key: string }[] = [];
  for (let r = startRow; r < startRow + cfg.viewSpan; r++) {
    for (let c = startCol; c < startCol + cfg.viewSpan; c++) {
      activeTiles.push({
        col: c,
        row: r,
        key: `${cfg.zoomLabel.slice(4)}/${cfg.xBase + c}/${cfg.yBase + r}`,
      });
    }
  }
  const activeKeySet = new Set(activeTiles.map((t) => t.key));

  useEffect(() => {
    setCachedKeys(new Set(prevKeysRef.current));
    const nextCache = new Set(prevKeysRef.current);
    for (const t of activeTiles) nextCache.add(t.key);
    prevKeysRef.current = nextCache;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale, pan]);

  const totalTiles = cfg.n * cfg.n;
  const freshCount = activeTiles.filter((t) => !cachedKeys.has(t.key)).length;
  const hitCount = activeTiles.length - freshCount;
  const skippedCount = totalTiles - activeTiles.length;
  const canPan = scale === 'detail';

  const currentBbox = campus
    ? campus.svgRectToBbox(viewRect.x, viewRect.y, viewRect.size, viewRect.size)
    : null;
  const bboxCollection =
    campus && currentBbox ? filterCampusByBbox(campus.raw, currentBbox) : null;

  const visibleLandmarks = campus
    ? campus.landmarks.filter(
        (pt) =>
          pt.x >= viewRect.x &&
          pt.x <= viewRect.x + viewRect.size &&
          pt.y >= viewRect.y &&
          pt.y <= viewRect.y + viewRect.size,
      )
    : [];

  function handleScaleChange(next: ViewScale) {
    setScale(next);
    setPan(0);
    if (next === 'detail' && step === 0) onStepChange?.(1);
  }

  function handlePan(next: PanOffset) {
    setPan(next);
    if (next !== 0 && step < 2) onStepChange?.(2);
  }

  function handleFilterToggle() {
    const next = !filterByView;
    setFilterByView(next);
    if (next && step < 3) onStepChange?.(3);
  }

  function handleDownload() {
    if (!campus) return;
    if (filterByView && bboxCollection) {
      downloadGeoJson(bboxCollection, `uc-davis-viewport-${scale}.geojson`);
    } else {
      downloadGeoJson(campus.raw, 'uc-davis-campus.geojson');
    }
  }

  return (
    <StageShell
      className="webgis-req-stage"
      kicker="切块按需加载与视野筛选 · UC Davis 真实数据"
      controls={
        <TactileTabs
          value={scale}
          onValueChange={handleScaleChange}
          layoutId="webgis-scale-tabs"
          ariaLabel="切换地图缩放视角"
          items={[
            { value: 'whole', label: '全校视角' },
            { value: 'detail', label: '局部放大' },
          ]}
        />
      }
      dock={
        <div className="webgis-req-dock" aria-live="polite">
          <div className="webgis-req-dock-bar">
            <label className="webgis-req-check">
              <input
                type="checkbox"
                checked={filterByView}
                onChange={handleFilterToggle}
              />
              <span>按视野查建筑</span>
            </label>
            <button
              type="button"
              className="button compact"
              disabled={!campus}
              onClick={handleDownload}
            >
              下载真实 GeoJSON
            </button>
          </div>
          <div className="webgis-req-summary">
            <span className="webgis-req-summary-main">
              {filterByView && bboxCollection
                ? `只传当前屏幕里的 ${bboxCollection.features.length} 个真实要素（全校共 ${campus?.totalFeatures ?? 0} 个），命中地标：${visibleLandmarks.map((l) => l.shortName).join('、') || '无'}`
                : `屏幕内加载 ${activeTiles.length} 块拼图（新下载 ${freshCount} · 复用缓存 ${hitCount}），屏幕外 ${skippedCount} 块未下载`}
            </span>
            <span className="webgis-req-summary-meta">
              {filterByView && currentBbox
                ? `BBOX: ${currentBbox.map((n) => n.toFixed(4)).join(', ')}`
                : `${cfg.zoomLabel} · ${cfg.n}×${cfg.n} 瓦片`}
            </span>
          </div>
          <div className="webgis-req-terms">
            {filterByView
              ? '专业术语对照：按屏幕矩形范围筛选数据叫「BBOX 范围查询」，返回的是标准 GeoJSON 文本，点击上方按钮即可下载到本地用 RustGIS 打开。'
              : '专业术语对照：这些地图拼图叫「瓦片（Tile）」，滑走后记住已看过的块叫「浏览器缓存（304）」。'}
          </div>
        </div>
      }
    >
      {error ? (
        <div className="stage-loading">{error}</div>
      ) : !campus ? (
        <div className="stage-loading">正在载入真实校园 GeoJSON 数据…</div>
      ) : (
        <div className="webgis-req-grid">
          {/* Left: Global server tile grid + green screen window */}
          <div className="webgis-req-col">
            <div className="webgis-req-col-head">
              <span className="webgis-req-col-title">服务器视角：全校被切成 {totalTiles} 块拼图</span>
              <span className="webgis-req-col-meta">{cfg.zoomLabel}</span>
            </div>
            <svg
              className="webgis-req-svg"
              viewBox="0 0 400 400"
              role="img"
              aria-label={`服务器全局切块图，共 ${totalTiles} 块瓦片，绿色框内为当前屏幕`}
            >
              <path
                d={campus.pathsPath}
                fill="none"
                stroke="var(--wr-map-path)"
                strokeWidth="1.2"
              />
              <path
                d={campus.buildingsPath}
                fill="var(--wr-map-bldg)"
                stroke="var(--wr-map-bldg-stroke)"
                strokeWidth="0.6"
                opacity="0.7"
              />
              {Array.from({ length: totalTiles }, (_, idx) => {
                const col = idx % cfg.n;
                const row = Math.floor(idx / cfg.n);
                const key = `${cfg.zoomLabel.slice(4)}/${cfg.xBase + col}/${cfg.yBase + row}`;
                const active = activeKeySet.has(key);
                const isHit = active && cachedKeys.has(key);
                const x = col * cell;
                const y = row * cell;
                return (
                  <g key={key}>
                    <rect
                      className="webgis-req-tile"
                      x={x}
                      y={y}
                      width={cell}
                      height={cell}
                      fill={
                        !active
                          ? 'var(--wr-tile-idle)'
                          : isHit
                            ? 'var(--wr-tile-hit)'
                            : 'var(--wr-tile-fresh)'
                      }
                      stroke="var(--wr-tile-border)"
                      strokeWidth="1"
                    />
                    <text
                      x={x + 6}
                      y={y + 16}
                      fill={active ? 'var(--accent)' : 'var(--muted)'}
                      fontFamily="var(--font-sans)"
                      fontSize="10"
                      fontWeight={active ? '600' : '400'}
                    >
                      {!active ? '未下载' : isHit ? '缓存' : '新下载'}
                    </text>
                  </g>
                );
              })}
              <rect
                x={viewRect.x + 1.5}
                y={viewRect.y + 1.5}
                width={viewRect.size - 3}
                height={viewRect.size - 3}
                rx="4"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2.6"
              />
            </svg>
          </div>

          {/* Right: Actual zoomed & panned browser viewport */}
          <div className="webgis-req-col">
            <div className="webgis-req-col-head">
              <span className="webgis-req-col-title">浏览器屏幕：实际看到的局部画面</span>
              <span className="webgis-req-col-meta">
                {scale === 'whole' ? '1× 全局' : '2× 放大'}
              </span>
            </div>
            <svg
              className="webgis-req-svg"
              viewBox={`${viewRect.x} ${viewRect.y} ${viewRect.size} ${viewRect.size}`}
              role="img"
              aria-label={`浏览器当前真实校园画面，${scale === 'whole' ? '全校视角' : '局部放大视角'}`}
            >
              <path
                d={campus.pathsPath}
                fill="none"
                stroke="var(--wr-map-path)"
                strokeWidth={scale === 'detail' ? '1.1' : '1.5'}
                strokeLinecap="round"
              />
              <path
                d={campus.buildingsPath}
                fill="var(--wr-map-bldg)"
                stroke="var(--wr-map-bldg-stroke)"
                strokeWidth={scale === 'detail' ? '0.7' : '0.9'}
              />
              {filterByView &&
                visibleLandmarks.map((pt) => {
                  const isDetail = scale === 'detail';
                  const boxW = pt.shortName.length * (isDetail ? 4.5 : 6.4) + 10;
                  const boxH = isDetail ? 14 : 19;
                  const gap = isDetail ? 6 : 8;
                  const rectX =
                    pt.labelDir === 'left'
                      ? -boxW - gap
                      : pt.labelDir === 'top'
                        ? -boxW / 2
                        : gap;
                  const rectY = pt.labelDir === 'top' ? -(boxH + gap) : -boxH / 2;
                  return (
                    <g key={pt.id} transform={`translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`}>
                      <circle
                        r={isDetail ? 4.2 : 6}
                        fill="var(--wr-poi-fill)"
                        stroke="var(--wr-poi-stroke)"
                        strokeWidth={isDetail ? 1.4 : 1.8}
                      />
                      <rect
                        x={rectX}
                        y={rectY}
                        width={boxW}
                        height={boxH}
                        rx="3"
                        fill="var(--wr-poi-label-bg)"
                        stroke="var(--wr-poi-fill)"
                        strokeWidth="0.8"
                      />
                      <text
                        x={rectX + 4}
                        y={rectY + (isDetail ? 10 : 13)}
                        fill="var(--wr-poi-label-ink)"
                        fontFamily="var(--font-sans)"
                        fontSize={isDetail ? 7.5 : 10}
                        fontWeight="600"
                      >
                        {pt.shortName}
                      </text>
                    </g>
                  );
                })}
            </svg>

            <div className="webgis-req-actions">
              <div className="webgis-req-pan" role="group" aria-label="平移校园画面">
                <button
                  type="button"
                  className="button compact"
                  disabled={!canPan || pan === -1}
                  onClick={() => handlePan(-1)}
                >
                  ← 向左滑
                </button>
                <button
                  type="button"
                  className="button compact"
                  disabled={!canPan || pan === 0}
                  onClick={() => handlePan(0)}
                >
                  回中央
                </button>
                <button
                  type="button"
                  className="button compact"
                  disabled={!canPan || pan === 1}
                  onClick={() => handlePan(1)}
                >
                  向右滑 →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </StageShell>
  );
}

export default WebgisRequestsStage;
