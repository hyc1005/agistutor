import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RawProjectSnapshot, RustGisBridge } from '../agent/adapters/rustgis-bridge';
import {
  buildFeatureCompare,
  buildStudioRanking,
  computeUnionExtent,
  extractLayerFeatureProfiles,
  focusExtent,
  sqlWhereEquals,
  sqlWhereIn,
  type FeatureCompareModel,
  type FeatureProfile,
  type StudioRankingModel,
} from '../agent/adapters/rustgis-layer-data';

export type ActiveWidgetTab = 'ranking' | 'compare' | 'inspector';

export interface StudioMapWidgetsController {
  hasData: boolean;
  dockOpen: boolean;
  setDockOpen: (open: boolean) => void;
  stayClosed: boolean;
  setStayClosed: (closed: boolean) => void;
  activeTab: ActiveWidgetTab;
  setActiveTab: (tab: ActiveWidgetTab) => void;
  layerNames: string[];
  activeLayerName: string | null;
  setActiveLayerName: (name: string) => void;
  ranking: StudioRankingModel | null;
  rankingOrder: 'top' | 'bottom';
  setRankingOrder: (order: 'top' | 'bottom') => void;
  rankingSearch: string;
  setRankingSearch: (q: string) => void;
  profiles: FeatureProfile[];
  focusedKey: string | null;
  inspectorIndex: number;
  setInspectorIndex: (idx: number) => void;
  activeProfile: FeatureProfile | null;
  compareLeftKey: string | null;
  compareRightKey: string | null;
  setCompareLeftKey: (key: string) => void;
  setCompareRightKey: (key: string) => void;
  swapCompare: () => void;
  compareModel: FeatureCompareModel | null;
  canDualTint: boolean;
  dualTinted: boolean;
  focusFeature: (keyValue: string) => Promise<void>;
  focusComparePair: () => Promise<void>;
  toggleDualTint: () => Promise<void>;
  assignCompareSlot: (slot: 'left' | 'right', keyValue: string) => void;
  askTutorRanking: () => void;
  askTutorCompare: () => void;
  askTutorFeature: (profile: FeatureProfile) => void;
}

const STAY_CLOSED_KEY = 'agis.studio.widgets.stayClosed';

function readStayClosedPref(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(STAY_CLOSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function useStudioMapWidgets({
  project,
  bridge,
  bridgeReady,
  agentTriggered = false,
  onAskTutor,
  agentRunning = false,
  onNotice,
}: {
  project: RawProjectSnapshot | null;
  bridge: RustGisBridge;
  bridgeReady: boolean;
  agentTriggered?: boolean;
  onAskTutor: (prompt: string) => void;
  agentRunning?: boolean;
  onNotice: (msg: string) => void;
}): StudioMapWidgetsController {
  const [dockOpen, setDockOpen] = useState(false);
  const [stayClosed, setStayClosedState] = useState<boolean>(readStayClosedPref);
  const [activeTab, setActiveTab] = useState<ActiveWidgetTab>('ranking');
  const [preferredLayer, setPreferredLayer] = useState<string | null>(null);
  const [rankingOrder, setRankingOrder] = useState<'top' | 'bottom'>('top');
  const [rankingSearch, setRankingSearch] = useState('');
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const [inspectorIndex, setInspectorIndex] = useState(0);
  const [compareLeftKey, setCompareLeftKey] = useState<string | null>(null);
  const [compareRightKey, setCompareRightKey] = useState<string | null>(null);
  const [dualTinted, setDualTinted] = useState(false);

  const lastRankingSigRef = useRef<string>('');
  const prevAgentRunningRef = useRef(false);
  const userDismissedDockRef = useRef(false);
  const lastSelectionSigRef = useRef<string>('');
  const selfSelectingRef = useRef(false);
  const dualTintRestoreRef = useRef<{ layerName: string; fillHex?: string } | null>(null);

  const handleSetDockOpen = useCallback((open: boolean) => {
    userDismissedDockRef.current = !open;
    setDockOpen(open);
  }, []);

  const handleSetStayClosed = useCallback((closed: boolean) => {
    setStayClosedState(closed);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STAY_CLOSED_KEY, closed ? '1' : '0');
      }
    } catch {
      /* ignore */
    }
    if (closed) {
      userDismissedDockRef.current = true;
      setDockOpen(false);
    } else {
      userDismissedDockRef.current = false;
    }
  }, []);

  const visibleLayers = useMemo(() => {
    const map = project?.maps?.[project.active_map ?? 0];
    return (map?.layers ?? []).filter(
      (l) => l.visible !== false && (l.transparency ?? 0) < 100 && (l.dataset?.features?.length ?? 0) > 0,
    );
  }, [project]);

  const layerNames = useMemo(
    () => visibleLayers.map((l) => l.name ?? '').filter(Boolean),
    [visibleLayers],
  );

  const ranking = useMemo(
    () => buildStudioRanking(visibleLayers, { language: 'zh', preferredLayer: preferredLayer ?? undefined }),
    [visibleLayers, preferredLayer],
  );

  const activeLayer = useMemo(() => {
    if (preferredLayer) {
      const hit = visibleLayers.find((l) => l.name === preferredLayer);
      if (hit) return hit;
    }
    if (ranking) {
      const hit = visibleLayers.find((l) => l.name === ranking.layer);
      if (hit) return hit;
    }
    return visibleLayers[0] ?? null;
  }, [visibleLayers, preferredLayer, ranking]);

  const activeLayerName = activeLayer?.name ?? null;

  const profiles = useMemo(
    () => (activeLayer ? extractLayerFeatureProfiles(activeLayer, { language: 'zh', limit: 300 }) : []),
    [activeLayer],
  );

  const canDualTint = useMemo(() => {
    if (!activeLayer) return false;
    const renderer = activeLayer.renderer as { Single?: unknown } | undefined;
    return Boolean(renderer?.Single) || dualTinted;
  }, [activeLayer, dualTinted]);

  // Clean up dangling preferredLayer when the layer is renamed or removed
  useEffect(() => {
    if (preferredLayer && !visibleLayers.some((l) => l.name === preferredLayer)) {
      setPreferredLayer(null);
      setDualTinted(false);
      dualTintRestoreRef.current = null;
    }
  }, [preferredLayer, visibleLayers]);

  // Auto-open only for a new ranking produced by an Agent turn, unless the user pinned it closed.
  useEffect(() => {
    const wasRunning = prevAgentRunningRef.current;
    prevAgentRunningRef.current = agentRunning;

    if (!ranking) return;
    const sig = `${ranking.layer}|${ranking.metricField}`;
    if (sig !== lastRankingSigRef.current) {
      lastRankingSigRef.current = sig;
      if ((agentTriggered || (wasRunning && !agentRunning)) && !stayClosed && !userDismissedDockRef.current) {
        setActiveTab('ranking');
        setDockOpen(true);
      }
      return;
    }
    // Outside Agent completion (manual layer load / manual styling), record the signature silently
    // without auto-opening so the dock stays tucked in the top-right pill until clicked.
    if (!agentRunning) {
      lastRankingSigRef.current = sig;
    }
  }, [agentRunning, ranking, agentTriggered, stayClosed]);

  // Keep compare slots populated with top 2 distinct features when layer changes
  useEffect(() => {
    if (profiles.length < 2) {
      setCompareLeftKey(profiles[0]?.keyValue ?? null);
      setCompareRightKey(null);
      return;
    }
    setCompareLeftKey((prev) =>
      prev && profiles.some((p) => p.keyValue === prev) ? prev : profiles[0].keyValue,
    );
    setCompareRightKey((prev) =>
      prev && profiles.some((p) => p.keyValue === prev) ? prev : profiles[1].keyValue,
    );
  }, [profiles]);

  // Clamp inspector index when profiles list shrinks
  useEffect(() => {
    setInspectorIndex((prev) => {
      if (!profiles.length) return 0;
      return Math.max(0, Math.min(profiles.length - 1, prev));
    });
  }, [profiles]);

  // Sync Inspector selection silently in background when user clicks a feature on the RustGIS canvas
  // (never force-open the dock on manual clicks so it does not obstruct the map view)
  useEffect(() => {
    if (!activeLayer || !profiles.length) return;
    const sel = Array.isArray(activeLayer.selection) ? activeLayer.selection : [];
    const sig = `${activeLayer.name ?? ''}:${sel.join(',')}`;
    if (sig === lastSelectionSigRef.current) return;
    lastSelectionSigRef.current = sig;
    if (selfSelectingRef.current) {
      selfSelectingRef.current = false;
      return;
    }
    if (sel.length > 0) {
      const targetIdx = profiles.findIndex((p) => p.featureIndex === sel[0]);
      if (targetIdx >= 0) {
        setInspectorIndex(targetIdx);
        setFocusedKey(profiles[targetIdx].keyValue);
        if (dockOpen) {
          setActiveTab('inspector');
        }
      }
    }
  }, [activeLayer, profiles, dockOpen]);

  const activeProfile = profiles[inspectorIndex] ?? null;

  const compareModel = useMemo(
    () => buildFeatureCompare(profiles, compareLeftKey, compareRightKey),
    [profiles, compareLeftKey, compareRightKey],
  );

  const focusFeature = useCallback(
    async (keyValue: string) => {
      if (!activeLayer || !activeLayerName || !bridgeReady) return;
      const idx = profiles.findIndex((p) => p.keyValue === keyValue);
      const profile = idx >= 0 ? profiles[idx] : undefined;
      if (!profile) return;
      setFocusedKey(keyValue);
      setInspectorIndex(idx);
      const where = sqlWhereEquals(profile.keyField, profile.keyValue);
      selfSelectingRef.current = true;
      try {
        await bridge.runCommand('select.byAttributes', { layer: activeLayerName, where });
        let extent: [number, number, number, number] | undefined;
        try {
          extent = focusExtent(activeLayer, { field: profile.keyField, value: profile.keyValue }) as [
            number,
            number,
            number,
            number,
          ];
        } catch {
          extent = profile.extent;
        }
        if (extent) {
          await bridge.runCommand('map.zoomToExtent', { extent });
        }
      } catch (err) {
        selfSelectingRef.current = false;
        onNotice(`定位「${keyValue}」失败：${err instanceof Error ? err.message : String(err)}`);
      }
    },
    [activeLayer, activeLayerName, bridge, bridgeReady, onNotice, profiles],
  );

  const focusComparePair = useCallback(async () => {
    if (!compareModel || !bridgeReady) return;
    const { layerName, keyField, left, right } = compareModel;
    const where = sqlWhereIn(keyField, [left.keyValue, right.keyValue]);
    selfSelectingRef.current = true;
    try {
      await bridge.runCommand('select.byAttributes', { layer: layerName, where });
      const union = computeUnionExtent([left.extent, right.extent]);
      if (union) {
        await bridge.runCommand('map.zoomToExtent', { extent: union });
      }
    } catch (err) {
      selfSelectingRef.current = false;
      onNotice(`双要素定位失败：${err instanceof Error ? err.message : String(err)}`);
    }
  }, [bridge, bridgeReady, compareModel, onNotice]);

  const toggleDualTint = useCallback(async () => {
    if (!compareModel || !bridgeReady) return;
    const { layerName, keyField, left, right } = compareModel;
    if (left.keyValue === right.keyValue) {
      onNotice('请选择两个不同的要素后再执行双色染色');
      return;
    }
    try {
      if (dualTinted) {
        const saved = dualTintRestoreRef.current;
        try {
          await bridge.runCommand('layer.symbology', { layer: layerName, type: 'single' });
          if (saved?.layerName === layerName && saved.fillHex) {
            await bridge.runCommand('layer.color', { layer: layerName, color: saved.fillHex });
          }
        } catch {
          // Fallback: undo the 3 classStyle commands applied during tinting
          await bridge.runCommand('edit.undo', {});
          await bridge.runCommand('edit.undo', {});
          await bridge.runCommand('edit.undo', {});
        }
        dualTintRestoreRef.current = null;
        setDualTinted(false);
        onNotice('已恢复原图层配色');
        return;
      }
      const singleFill = (activeLayer?.renderer as { Single?: { fill?: number[] } } | undefined)?.Single?.fill;
      const fillHex = Array.isArray(singleFill) && singleFill.length >= 3
        ? '#' + singleFill.slice(0, 3).map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('')
        : undefined;
      dualTintRestoreRef.current = { layerName, fillHex };
      await bridge.runCommand('layer.classStyle', {
        layer: layerName,
        field: keyField,
        value: left.keyValue,
        create: true,
        color: '#0F766EFF',
        label: left.keyValue,
      });
      await bridge.runCommand('layer.classStyle', {
        layer: layerName,
        field: keyField,
        value: right.keyValue,
        create: true,
        color: '#CF681CFF',
        label: right.keyValue,
      });
      await bridge.runCommand('layer.classStyle', {
        layer: layerName,
        other: true,
        color: '#CBD5E1CC',
        label: '其他区域',
      });
      setDualTinted(true);
      onNotice(`已在地图上双色突出「${left.keyValue}」与「${right.keyValue}」`);
    } catch (err) {
      onNotice(`双色染色未生效：${err instanceof Error ? err.message : String(err)}`);
    }
  }, [activeLayer, bridge, bridgeReady, compareModel, dualTinted, onNotice]);

  const swapCompare = useCallback(() => {
    setCompareLeftKey(compareRightKey);
    setCompareRightKey(compareLeftKey);
  }, [compareLeftKey, compareRightKey]);

  const assignCompareSlot = useCallback((slot: 'left' | 'right', keyValue: string) => {
    if (slot === 'left') setCompareLeftKey(keyValue);
    else setCompareRightKey(keyValue);
    setActiveTab('compare');
    setDockOpen(true);
  }, []);

  const askTutorRanking = useCallback(() => {
    if (!ranking) return;
    const top3 = ranking.top.slice(0, 3).map((e, i) => `${i + 1}.${e.label}(${e.formatted})`).join('、');
    const bottom3 = ranking.bottom.slice(0, 3).map((e, i) => `${i + 1}.${e.label}(${e.formatted})`).join('、');
    onAskTutor([
      '请仅做空间分布解读（不要修改地图样式）：',
      `当前图层「${ranking.layer}」按字段 ${ranking.metricLabel}（${ranking.metricField}）共统计 ${ranking.total} 个要素。`,
      `最高前 3：${top3}；${bottom3 ? `最低前 3：${bottom3}。` : ''}`,
      '请简明分析其空间分异特征与可能的地理成因。',
    ].join('\n'));
  }, [onAskTutor, ranking]);

  const askTutorCompare = useCallback(() => {
    if (!compareModel) return;
    const summaryRows = compareModel.rows.slice(0, 4)
      .map((r) => `${r.label}：${compareModel.left.keyValue}=${r.leftFormatted}，${compareModel.right.keyValue}=${r.rightFormatted}（差值 ${r.diffFormatted}）`)
      .join('；');
    onAskTutor([
      '请仅做对比分析（不要修改地图样式）：',
      `图层「${compareModel.layerName}」中「${compareModel.left.keyValue}」与「${compareModel.right.keyValue}」的关键指标对比如下：`,
      summaryRows || '暂无共有数值指标。',
      '请结合地理背景简明解读两者差异。',
    ].join('\n'));
  }, [compareModel, onAskTutor]);

  const askTutorFeature = useCallback((profile: FeatureProfile) => {
    const metricsText = profile.metrics.slice(0, 4)
      .map((m) => `${m.label}=${m.formatted}（第 ${m.rank}/${m.total}）`)
      .join('；');
    onAskTutor([
      `请仅做要素解读（不要修改地图样式）：`,
      `图层「${profile.layerName}」要素「${profile.keyValue}」${profile.subtitle ? `（${profile.subtitle}）` : ''}的关键指标：`,
      metricsText || '无数值统计字段。',
      '请说明该要素在整体分布中的位置与地理意义。',
    ].join('\n'));
  }, [onAskTutor]);

  return {
    hasData: visibleLayers.length > 0 && profiles.length > 0,
    dockOpen,
    setDockOpen: handleSetDockOpen,
    stayClosed,
    setStayClosed: handleSetStayClosed,
    activeTab,
    setActiveTab,
    layerNames,
    activeLayerName,
    setActiveLayerName: (name: string) => {
      setPreferredLayer(name);
      setDualTinted(false);
      dualTintRestoreRef.current = null;
      setRankingSearch('');
      setFocusedKey(null);
    },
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
  };
}
