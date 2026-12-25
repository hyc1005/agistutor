import { useEffect, useRef, useState } from 'react';
import { Keyline } from '../../agent/ui/Keyline';
import { CustomSelect } from '../../agent/ui/CustomSelect';
import { TactileTabs } from '../../ui/TactileTabs';
import type { ActiveWidgetTab, StudioMapWidgetsController } from '../useStudioMapWidgets';
import { RankingWidgetCard } from './RankingWidgetCard';
import { CompareWidgetCard } from './CompareWidgetCard';
import { FeatureInspectorCard } from './FeatureInspectorCard';
import './studio-widgets.css';

export function StudioMapWidgetDock({
  controller,
  busy,
  onDraggingChange,
}: {
  controller: StudioMapWidgetsController;
  busy: boolean;
  onDraggingChange?: (dragging: boolean) => void;
}) {
  const dockRef = useRef<HTMLElement>(null);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  // Clamp offset on window resize, split-pane resize, or dock reopen so the dock never drifts outside the canvas pane
  useEffect(() => {
    const clampOffset = () => {
      setOffset((prev) => {
        if (prev.x === 0 && prev.y === 0) return prev;
        const el = dockRef.current;
        const parent = el?.offsetParent as HTMLElement | null;
        if (!el || !parent) return { x: 0, y: 0 };
        const maxLeft = Math.min(0, -(parent.clientWidth - el.offsetWidth - 28));
        const maxDown = Math.max(0, parent.clientHeight - el.offsetHeight - 72);
        const nextX = Math.max(maxLeft, Math.min(0, prev.x));
        const nextY = Math.max(-44, Math.min(maxDown, prev.y));
        return nextX === prev.x && nextY === prev.y ? prev : { x: nextX, y: nextY };
      });
    };
    clampOffset();
    window.addEventListener('resize', clampOffset);
    const parent = dockRef.current?.offsetParent as HTMLElement | null;
    const ro = typeof ResizeObserver !== 'undefined' && parent ? new ResizeObserver(clampOffset) : null;
    if (ro && parent) ro.observe(parent);
    return () => {
      window.removeEventListener('resize', clampOffset);
      ro?.disconnect();
    };
  }, [controller.dockOpen]);

  if (!controller.hasData) return null;

  function startDrag(e: React.PointerEvent<HTMLDivElement>) {
    // Ignore clicks on buttons, selects, or inputs inside the header
    if ((e.target as HTMLElement).closest('button, input, select, [role="listbox"], .agent-select')) {
      return;
    }
    e.preventDefault();
    const target = e.currentTarget;
    try { target.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    const el = dockRef.current;
    const parent = el?.offsetParent as HTMLElement | null;
    const startX = e.clientX;
    const startY = e.clientY;
    const origin = { ...offset };
    const minX = el && parent ? Math.min(0, -(parent.clientWidth - el.offsetWidth - 28)) : -600;
    const maxY = el && parent ? Math.max(0, parent.clientHeight - el.offsetHeight - 72) : 400;

    setDragging(true);
    onDraggingChange?.(true);

    const onMove = (ev: PointerEvent) => {
      const nextX = Math.max(minX, Math.min(0, origin.x + (ev.clientX - startX)));
      const nextY = Math.max(-44, Math.min(maxY, origin.y + (ev.clientY - startY)));
      setOffset({ x: Math.round(nextX), y: Math.round(nextY) });
    };
    const cleanup = () => {
      setDragging(false);
      onDraggingChange?.(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
  }

  function resetPosition() {
    setOffset({ x: 0, y: 0 });
  }

  const {
    dockOpen,
    setDockOpen,
    stayClosed,
    setStayClosed,
    activeTab,
    setActiveTab,
    layerNames,
    activeLayerName,
    setActiveLayerName,
    ranking,
    rankingOrder,
    setRankingOrder,
    rankingSearch,
    setRankingSearch,
    profiles,
    focusedKey,
    inspectorIndex,
    setInspectorIndex,
    activeProfile,
    compareLeftKey,
    compareRightKey,
    setCompareLeftKey,
    setCompareRightKey,
    swapCompare,
    compareModel,
    canDualTint,
    dualTinted,
    focusFeature,
    focusComparePair,
    toggleDualTint,
    assignCompareSlot,
    askTutorRanking,
    askTutorCompare,
    askTutorFeature,
  } = controller;

  if (!dockOpen) {
    return (
      <div className="sw-dock-collapsed">
        <button
          type="button"
          className="sw-collapsed-pill"
          aria-expanded="false"
          title={stayClosed ? '已开启常关（点击手动展开空间微件）' : '点击展开空间微件（平时不因手动点击弹出）'}
          onClick={() => setDockOpen(true)}
        >
          <Keyline name="layers" size={15} />
          <span>{stayClosed ? '空间微件 · 常关' : '空间微件'}</span>
          {ranking && !stayClosed && <span className="sw-pill-dot" aria-hidden="true" />}
        </button>
      </div>
    );
  }

  return (
    <aside
      ref={dockRef}
      className={`sw-dock${dragging ? ' is-dragging' : ''}`}
      aria-label="地图联动微件面板"
      style={
        offset.x !== 0 || offset.y !== 0
          ? { transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }
          : undefined
      }
    >
      <div
        className="sw-dock-head is-draggable"
        title="按住拖动面板位置 · 双击恢复默认位置"
        onPointerDown={startDrag}
        onDoubleClick={resetPosition}
      >
        <div className="sw-dock-title">
          <span className="sw-drag-grip" aria-hidden="true">⋮⋮</span>
          <Keyline name="layers" size={15} />
          {layerNames.length > 1 ? (
            <CustomSelect
              className="sw-layer-select"
              ariaLabel="选择联动图层"
              value={activeLayerName ?? ''}
              options={layerNames.map((n) => ({ value: n, label: n }))}
              onChange={setActiveLayerName}
            />
          ) : (
            <span className="sw-dock-layer-name" title={activeLayerName ?? ''}>
              {activeLayerName ?? '当前图层'}
            </span>
          )}
        </div>
        <div className="sw-dock-head-actions">
          <button
            type="button"
            className={`sw-pin-closed-btn${stayClosed ? ' is-active' : ''}`}
            aria-pressed={stayClosed}
            title={
              stayClosed
                ? '已开启常关：连 Agent 调用时也不自动展开（点击恢复仅 Agent 调用时展开）'
                : '开启常关：始终收起，连 Agent 调用时也不自动展开，仅手动点击打开'
            }
            onClick={() => setStayClosed(!stayClosed)}
          >
            {stayClosed ? '已常关' : '常关'}
          </button>
          <button
            type="button"
            className="sw-collapse-btn"
            aria-label="关闭空间微件"
            title="关闭面板"
            onClick={() => setDockOpen(false)}
          >
            <Keyline name="x" size={15} />
          </button>
        </div>
      </div>

      <div className="sw-dock-tabs">
        <TactileTabs<ActiveWidgetTab>
          value={activeTab}
          onValueChange={setActiveTab}
          layoutId="studio-map-widget-tabs"
          ariaLabel="空间微件切换"
          className="sw-tabs-list"
          items={[
            { value: 'ranking', label: ranking ? `排行 (${ranking.total})` : '排行' },
            { value: 'compare', label: '对比' },
            { value: 'inspector', label: '检查' },
          ]}
        />
      </div>

      <div className="sw-dock-body">
        {activeTab === 'ranking' && (
          <RankingWidgetCard
            ranking={ranking}
            order={rankingOrder}
            onOrderChange={setRankingOrder}
            search={rankingSearch}
            onSearchChange={setRankingSearch}
            focusedKey={focusedKey}
            busy={busy}
            onSelectFeature={(key) => void focusFeature(key)}
            onAskTutor={askTutorRanking}
          />
        )}
        {activeTab === 'compare' && (
          <CompareWidgetCard
            profiles={profiles}
            leftKey={compareLeftKey}
            rightKey={compareRightKey}
            onLeftChange={setCompareLeftKey}
            onRightChange={setCompareRightKey}
            onSwap={swapCompare}
            compareModel={compareModel}
            canDualTint={canDualTint}
            dualTinted={dualTinted}
            busy={busy}
            onFocusPair={() => void focusComparePair()}
            onToggleDualTint={() => void toggleDualTint()}
            onAskTutor={askTutorCompare}
          />
        )}
        {activeTab === 'inspector' && (
          <FeatureInspectorCard
            profile={activeProfile}
            index={inspectorIndex}
            total={profiles.length}
            busy={busy}
            onPrev={() => {
              const next = (inspectorIndex - 1 + profiles.length) % profiles.length;
              setInspectorIndex(next);
              const target = profiles[next];
              if (target) void focusFeature(target.keyValue);
            }}
            onNext={() => {
              const next = (inspectorIndex + 1) % profiles.length;
              setInspectorIndex(next);
              const target = profiles[next];
              if (target) void focusFeature(target.keyValue);
            }}
            onFocus={(key) => void focusFeature(key)}
            onAssignCompare={assignCompareSlot}
            onAskTutor={askTutorFeature}
          />
        )}
      </div>
    </aside>
  );
}
