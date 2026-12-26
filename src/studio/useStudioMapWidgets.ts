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
}

export function useStudioMapWidgets({
  project,
  bridge,
  bridgeReady,
  agentRunning,
  onNotice,
}: {
  project: RawProjectSnapshot | null;
  bridge: RustGisBridge;
  bridgeReady: boolean;
  agentRunning: boolean;
  onNotice: (msg: string) => void;
}): StudioMapWidgetsController {
  const [dockOpen, setDockOpen] = useState(false);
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
  const lastSelectionSigRef = useRef<string>('');
  const selfSelectingRef = useRef(false);
  const dualTintRestoreRef = useRef<{ layerName: string; fillHex?: string } | null>(null);

  const handleSetDockOpen = useCallback((open: boolean) => {
    setDockOpen(open);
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

  // Default stays collapsed as the top-right pill.
  // Only when an Agent turn finishes (agentRunning: true -> false) and produced
  // a genuinely new thematic ranking do we auto-open once to the Ranking tab.
  useEffect(() => {
    const wasRunning = prevAgentRunningRef.current;
    prevAgentRunningRef.current = agentRunning;

    if (!ranking) return;
    const sig = `${ranking.layer}|${ranking.metricField}`;

    if (wasRunning && !agentRunning) {
      if (sig !== lastRankingSigRef.current) {
        lastRankingSigRef.current = sig;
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
  }, [agentRunning, ranking]);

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

  // Silently sync Inspector index when the user clicks a feature on the RustGIS canvas,
  // WITHOUT auto-opening the dock (only opens when the user explicitly clicks the top-right pill).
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
      }
    }
  }, [activeLayer, profiles]);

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

  return {
    hasData: visibleLayers.length > 0 && profiles.length > 0,
    dockOpen,
    setDockOpen: handleSetDockOpen,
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
  };
}
