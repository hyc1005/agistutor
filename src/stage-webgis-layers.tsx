import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useObservationChoice } from './concept-guide';
import { StageShell } from './ui/StageShell';
import { TactileTabs } from './ui/TactileTabs';
import { CAMPUS_TILE_LABELS, WEBGIS_LAYERS, type WebgisLayerId } from './webgis-layer-data';
import { useRealCampusWebgis, type RealCampusWebgis } from './webgis-real-data';
import './styles/stage-webgis-layers.css';

type LayoutMode = 'flat' | 'cascade' | 'grid';

const DEFAULT_ORBIT = { rx: 52, rz: -30 };
const DEFAULT_VISIBLE: Record<WebgisLayerId, boolean> = {
  basemap: true,
  data: true,
  view: true,
};

function LayerGraphic({ id, campus }: { id: WebgisLayerId; campus: RealCampusWebgis }) {
  switch (id) {
    case 'basemap':
      return (
        <svg className="webgis-plate-svg" viewBox="0 0 400 400" aria-hidden="true">
          {/* Campus lawn / ground backdrop */}
          <rect x="20" y="20" width="360" height="360" rx="14" fill="var(--wg-green-fill)" opacity="0.28" />
          {/* Real Web Mercator z=16 tile grid */}
          <path
            d="M100 0V400M200 0V400M300 0V400M0 100H400M0 200H400M0 300H400"
            stroke="var(--wg-tile-grid)"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
          <g fill="var(--wg-tile-label)" fontFamily="var(--mono)" fontSize="9.5" opacity="0.86">
            {CAMPUS_TILE_LABELS.map((tile) => (
              <text key={tile.code} x={tile.x} y={tile.y}>
                {tile.code}
              </text>
            ))}
          </g>
        </svg>
      );

    case 'data':
      return (
        <svg className="webgis-plate-svg" viewBox="0 0 400 400" aria-hidden="true">
          {/* 382 real OSM walkways */}
          <path
            d={campus.pathsPath}
            fill="none"
            stroke="var(--wg-road-ring)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.72"
          />
          {/* 89 real OSM building footprints */}
          <path
            d={campus.buildingsPath}
            fill="var(--wg-building-fill)"
            stroke="var(--wg-building-stroke)"
            strokeWidth="0.9"
          />
        </svg>
      );

    case 'view':
      return (
        <svg className="webgis-plate-svg" viewBox="0 0 400 400" aria-hidden="true">
          {campus.landmarks.map((pt) => {
            const boxW = pt.shortName.length * 6.4 + 12;
            const rectX = pt.labelDir === 'left' ? -boxW - 9 : pt.labelDir === 'top' ? -boxW / 2 : 9;
            const rectY = pt.labelDir === 'top' ? -28 : -10;
            return (
              <g key={pt.id} transform={`translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`}>
                <circle r="10.5" fill="var(--wg-poi-ring)" />
                <circle r="5.2" fill="var(--wg-poi-fill)" stroke="var(--wg-poi-stroke)" strokeWidth="1.8" />
                <rect
                  x={rectX}
                  y={rectY}
                  width={boxW}
                  height="19"
                  rx="4"
                  fill="var(--wg-poi-label-bg)"
                  stroke="var(--wg-poi-fill)"
                  strokeWidth="1"
                />
                <text
                  x={rectX + 6}
                  y={rectY + 13}
                  fill="var(--wg-poi-label-ink)"
                  fontFamily="var(--font-sans)"
                  fontSize="10"
                  fontWeight="600"
                >
                  {pt.shortName}
                </text>
              </g>
            );
          })}
        </svg>
      );
  }
}

function defaultLayoutForStep(step: number): LayoutMode {
  if (step === 0) return 'flat';
  if (step === 3) return 'grid';
  return 'cascade';
}

function defaultFocusForStep(step: number): WebgisLayerId | null {
  if (step === 2) return 'view';
  return null;
}

export function WebgisLayersStage({
  step,
  onStepChange,
}: {
  step: number;
  onStepChange?: (next: number) => void;
}) {
  const { data: campus, error } = useRealCampusWebgis();
  const [layout, setLayout] = useObservationChoice<LayoutMode>(step, defaultLayoutForStep(step));
  const [focusedId, setFocusedId] = useObservationChoice<WebgisLayerId | null>(step, defaultFocusForStep(step));
  const [visible, setVisible] = useState<Record<WebgisLayerId, boolean>>(DEFAULT_VISIBLE);
  const [orbit, setOrbit] = useState(DEFAULT_ORBIT);
  const [dragging, setDragging] = useState(false);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startRx: number;
    startRz: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    if (step === 0) {
      setVisible(DEFAULT_VISIBLE);
      setOrbit(DEFAULT_ORBIT);
    }
  }, [step]);

  const activeSpec = focusedId
    ? WEBGIS_LAYERS.find((item) => item.id === focusedId) ?? null
    : null;
  const visibleCount = WEBGIS_LAYERS.filter((item) => visible[item.id]).length;
  const isDefaultOrbit =
    Math.abs(orbit.rx - DEFAULT_ORBIT.rx) < 0.5 && Math.abs(orbit.rz - DEFAULT_ORBIT.rz) < 0.5;

  function handleLayoutChange(next: LayoutMode) {
    setLayout(next);
    if (next === 'cascade' && step === 0) {
      onStepChange?.(1);
    } else if (next === 'grid' && step < 3) {
      onStepChange?.(3);
    }
  }

  function handleLayerSelect(id: WebgisLayerId) {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (layout === 'flat') {
      handleLayoutChange('cascade');
      setFocusedId(id);
      return;
    }
    setFocusedId(focusedId === id ? null : id);
  }

  function toggleVisibility(id: WebgisLayerId) {
    setVisible((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (layout !== 'cascade') return;
    if ((event.target as HTMLElement).closest('button, input')) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startRx: orbit.rx,
      startRz: orbit.rz,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 4) {
      drag.moved = true;
    }
    const nextRx = Math.max(18, Math.min(74, drag.startRx - dy * 0.35));
    const nextRz = ((drag.startRz + dx * 0.45 + 180) % 360 + 360) % 360 - 180;
    setOrbit({ rx: nextRx, rz: nextRz });
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.moved) {
      suppressClickRef.current = true;
    }
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDragging(false);
  }

  function worldTransform(): string {
    if (layout === 'flat') return 'scale(1.24) rotateX(0deg) rotateZ(0deg)';
    if (layout === 'grid') return 'scale(1) rotateX(0deg) rotateZ(0deg)';
    return `scale(0.92) rotateX(${orbit.rx.toFixed(1)}deg) rotateZ(${orbit.rz.toFixed(1)}deg)`;
  }

  function plateTransform(slotIndex: number, id: WebgisLayerId): string {
    if (layout === 'flat') {
      return 'translate3d(0px, 0px, 0px)';
    }
    if (layout === 'grid') {
      const col = slotIndex - 1;
      return `translate3d(${col * 84}%, 0px, 0px) scale(0.76)`;
    }
    const k = slotIndex - 1;
    const isFocused = focusedId === id;
    const x = k * 116;
    const y = k * 56 + (isFocused ? 42 : 0);
    const z = k * 34 + (isFocused ? 20 : 0);
    return `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px)`;
  }

  return (
    <StageShell
      className="webgis-layers-stage"
      kicker="WebGIS 三层架构 · UC Davis 真实 OSM 数据"
      controls={
        <div className="webgis-header-controls">
          <TactileTabs
            value={layout}
            onValueChange={handleLayoutChange}
            layoutId="webgis-layout-tabs"
            ariaLabel="切换图层布局"
            items={[
              { value: 'flat', label: '合并底图' },
              { value: 'cascade', label: '阶梯拆解' },
              { value: 'grid', label: '平铺对比' },
            ]}
          />
          {layout === 'cascade' && !isDefaultOrbit && (
            <button
              type="button"
              className="button compact"
              onClick={() => setOrbit(DEFAULT_ORBIT)}
            >
              重置视角
            </button>
          )}
        </div>
      }
      dock={
        <div className="webgis-dock">
          <div className="webgis-layer-strip" role="group" aria-label="分层选择与显隐">
            {WEBGIS_LAYERS.map((layer) => {
              const isOn = visible[layer.id];
              return (
                <div
                  key={layer.id}
                  className={`webgis-layer-item ${!isOn ? 'is-off' : ''}`}
                >
                  <input
                    type="checkbox"
                    className="webgis-layer-check"
                    checked={isOn}
                    aria-label={`${isOn ? '隐藏' : '显示'} ${layer.name}`}
                    onChange={() => toggleVisibility(layer.id)}
                  />
                  <button
                    type="button"
                    className="webgis-layer-btn"
                    aria-pressed={focusedId === layer.id}
                    onClick={() => handleLayerSelect(layer.id)}
                  >
                    <span
                      className="webgis-layer-dot"
                      style={{ backgroundColor: `var(${layer.swatchVar})` }}
                      aria-hidden="true"
                    />
                    <span className="webgis-layer-code">{layer.code}</span>
                    <span>{layer.shortName}</span>
                  </button>
                </div>
              );
            })}
          </div>

          <div className="webgis-readout" aria-live="polite">
            {activeSpec ? (
              <>
                <span className="webgis-readout-title">
                  {activeSpec.code} {activeSpec.name}
                </span>
                <span className="webgis-readout-meta">
                  {activeSpec.format} · {activeSpec.contents}
                </span>
                <span className="webgis-readout-desc">{activeSpec.summary}</span>
              </>
            ) : (
              <>
                <span className="webgis-readout-title">
                  可见层级 {visibleCount} / {WEBGIS_LAYERS.length}
                </span>
                <span className="webgis-readout-meta">数据来源：© OpenStreetMap contributors</span>
                <span className="webgis-readout-desc">
                  {layout === 'flat'
                    ? '由真实校园 GeoJSON 经墨卡托投影实时绘制。'
                    : '拖拽画布可自由旋转角度，点击任意层可单独抽出。'}
                </span>
              </>
            )}
          </div>
        </div>
      }
    >
      {error ? (
        <div className="stage-loading">{error}</div>
      ) : !campus ? (
        <div className="stage-loading">正在载入真实校园 GeoJSON 数据…</div>
      ) : (
        <div
          className={`webgis-viewport is-${layout} ${dragging ? 'is-dragging' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <div
            className="webgis-world"
            style={{ transform: worldTransform() }}
            role="region"
            aria-label={`UC Davis 真实 OSM 数据 WebGIS 三层地图分解视图，当前模式：${
              layout === 'flat' ? '合并底图' : layout === 'cascade' ? '阶梯拆解' : '平铺对比'
            }`}
          >
            {WEBGIS_LAYERS.map((layer, slotIndex) => {
              const isOn = visible[layer.id];
              const isFocused = focusedId === layer.id;
              const isDimmed = layout !== 'flat' && focusedId !== null && !isFocused;
              return (
                <div
                  key={layer.id}
                  role="button"
                  tabIndex={isOn ? 0 : -1}
                  aria-label={`${layer.code} ${layer.name}（${layer.format}）`}
                  aria-pressed={isFocused}
                  data-layer-id={layer.id}
                  className={[
                    'webgis-plate',
                    layer.id === 'basemap' ? 'is-base' : '',
                    isFocused ? 'is-focused' : '',
                    isDimmed ? 'is-dimmed' : '',
                    !isOn ? 'is-hidden' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={{
                    transform: plateTransform(slotIndex, layer.id),
                    zIndex: slotIndex + 1,
                  }}
                  onClick={() => handleLayerSelect(layer.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      handleLayerSelect(layer.id);
                    }
                  }}
                >
                  <LayerGraphic id={layer.id} campus={campus} />
                  <span className="webgis-plate-tag">
                    <span className="webgis-plate-tag-code">{layer.code}</span>
                    <span>{layer.shortName}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </StageShell>
  );
}

export default WebgisLayersStage;
