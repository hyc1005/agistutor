import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { CustomCourseBadge, SealIconKind } from './achievements';
import { PRESET_DATASET_SPECS, type PresetDatasetId } from './course-authoring/schema';
import { summarizeLayerForAgent } from './course-authoring/normalize';
import { refKey } from './scene-data';
import type { FeatureRef, SceneMapHandle } from './scene-types';
import {
  evaluateSimpleWhere,
  MAX_UNIFIED_MODULES,
  moduleTitle,
  type CourseModule,
  type UnifiedCourse,
} from './unified-course';
import { courseReadiness } from './unified-course-wizard';
import { UnifiedCourseRenderer, type UnifiedMapAuthoringBridge } from './unified-course-renderer';
import { VisualPrimitiveEditor } from './unified-course-visual-editors';
import {
  clampSceneBounds,
  clearSceneFocus,
  formatBoundsSummary,
  isEditableVisual,
  MAX_SCENE_FOCUS,
  removeSceneFocus,
  resolveFocusChipLabel,
  toggleSceneFocus,
} from './unified-course-visual-helpers';
import type { WorkbenchQuizItem } from './workbench-course';

const BADGE_ICON_OPTIONS: readonly { value: SealIconKind; label: string }[] = [
  { value: 'compass', label: '罗盘（通用测绘）' },
  { value: 'globe', label: '地球（地球科学）' },
  { value: 'atlas', label: '图集（地图制图）' },
  { value: 'hydro', label: '水文（流域分析）' },
  { value: 'prism', label: '棱镜（遥感光谱）' },
  { value: 'query', label: '查询（空间数据库）' },
  { value: 'kriging', label: '插值（空间分析）' },
  { value: 'tin', label: '地形（三维高程）' },
  { value: 'level', label: '水准（外业测量）' },
  { value: 'waypoint', label: '航点（卫星导航）' },
];

/* ============================================================================
 * Stage 1: Cover & Map Data
 * ========================================================================== */

export function CoverStageView({
  course,
  loadingPreset,
  onPatchMeta,
  onPatchBadge,
  onUploadGeoJson,
  onAttachPreset,
  onRemoveLayer,
}: {
  course: UnifiedCourse;
  loadingPreset: boolean;
  onPatchMeta: (patch: Partial<Pick<UnifiedCourse, 'title' | 'subtitle' | 'attribution'>>, coalesceKey?: string) => void;
  onPatchBadge: (patch: Partial<CustomCourseBadge> | null) => void;
  onUploadGeoJson: (file: File) => void;
  onAttachPreset: (presetId: PresetDatasetId, where: string, maxFeatures: number) => void;
  onRemoveLayer: (layerId: string) => void;
}) {
  const [wantsMapData, setWantsMapData] = useState(() => course.layers.length > 0);
  const [presetId, setPresetId] = useState<PresetDatasetId>('usgs-2025-m5');
  const [presetWhere, setPresetWhere] = useState('');
  const [presetMaxFeatures, setPresetMaxFeatures] = useState(40);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    if (course.layers.length > 0 && !wantsMapData) {
      setWantsMapData(true);
    }
  }, [course.layers.length]);

  return (
    <div className="ucw-stage-center">
      <div className="ucw-stage-header">
        <span className="ucw-stage-eyebrow">第 1 步 · 课程封面与数据</span>
        <h1>先定好这门课讲什么</h1>
        <p className="detail-plain">填完标题与简介即可进入下一步编写章节；如果需要真实地图讲解或 RustGIS 实操，在这里顺手挂上数据。</p>
      </div>

      <section className="ucw-card-block" aria-label="基本信息">
        <div className="ucw-meta-form">
          <label>
            <span>课程标题（≤100字）</span>
            <input
              type="text"
              maxLength={100}
              placeholder="例如：城市热岛与遥感反演入门"
              value={course.title}
              onChange={(e) => onPatchMeta({ title: e.currentTarget.value }, 'meta:title')}
            />
          </label>
          <label>
            <span>一句话简介（可选，≤240字）</span>
            <textarea
              rows={2}
              maxLength={240}
              placeholder="简短说明学生学完本课将掌握的核心概念或技能…"
              value={course.subtitle}
              onChange={(e) => onPatchMeta({ subtitle: e.currentTarget.value }, 'meta:subtitle')}
            />
          </label>
        </div>
      </section>

      <section className="ucw-card-block" aria-label="地图数据配置">
        <div className="ucw-cover-data-head">
          <div>
            <strong className="ucw-field-kicker">这门课需要真实 GeoJSON 地图吗？</strong>
            <p className="ucw-preset-desc">纯概念互动课（公式、曲线、对照矩阵、几何示意）无需上传任何地图数据。</p>
          </div>
          <div className="hig-segmented ucw-compact-seg" role="group" aria-label="地图数据模式">
            <button
              type="button"
              className={!wantsMapData ? 'is-active' : ''}
              aria-pressed={!wantsMapData}
              onClick={() => setWantsMapData(false)}
            >
              纯互动概念课
            </button>
            <button
              type="button"
              className={wantsMapData ? 'is-active' : ''}
              aria-pressed={wantsMapData}
              onClick={() => setWantsMapData(true)}
            >
              含地图 / 实操 ({course.layers.length})
            </button>
          </div>
        </div>

        {wantsMapData && (
          <div
            className={`ucw-cover-layers-body ucw-layer-dropzone${dragOver ? ' is-drag-over' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const file = e.dataTransfer.files?.[0];
              if (file) onUploadGeoJson(file);
            }}
          >
            <div className="ucw-preset-bar">
              <div className="ucw-preset-row">
                <select
                  aria-label="选择内置公共地学数据集"
                  value={presetId}
                  onChange={(e) => setPresetId(e.currentTarget.value as PresetDatasetId)}
                >
                  {PRESET_DATASET_SPECS.map((spec) => (
                    <option key={spec.id} value={spec.id}>
                      {spec.label}（{spec.geometryType}）
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="button compact"
                  disabled={loadingPreset}
                  onClick={() => onAttachPreset(presetId, presetWhere, presetMaxFeatures)}
                >
                  {loadingPreset ? '挂载中…' : '+ 挂载内置数据'}
                </button>
                <label className="button compact">
                  + 上传本地 GeoJSON
                  <input
                    type="file"
                    accept=".geojson,.json,application/geo+json,application/json"
                    hidden
                    onChange={(e) => {
                      const file = e.currentTarget.files?.[0];
                      if (file) onUploadGeoJson(file);
                      e.currentTarget.value = '';
                    }}
                  />
                </label>
              </div>
              <details className="ucw-inline-details">
                <summary>内置数据筛选选项（可选）</summary>
                <div className="ucw-preset-options">
                  <input
                    type="text"
                    aria-label="内置数据集可选筛选条件"
                    placeholder="可选 WHERE 筛选，如 mag >= 6 或 kind = 'building'"
                    value={presetWhere}
                    onChange={(e) => setPresetWhere(e.currentTarget.value)}
                  />
                  <label className="ucw-preset-limit">
                    <span>上限</span>
                    <input
                      type="number"
                      min={5}
                      max={100}
                      step={5}
                      value={presetMaxFeatures}
                      onChange={(e) => setPresetMaxFeatures(Math.max(5, Math.min(100, Number(e.currentTarget.value) || 40)))}
                    />
                  </label>
                </div>
              </details>
              <p className="ucw-preset-desc">
                {PRESET_DATASET_SPECS.find((s) => s.id === presetId)?.description}
                {' '}（支持直接拖入本地 <code>.geojson</code> 文件，混合几何会自动拆分为点/线/面图层）
              </p>
            </div>

            {course.layers.length > 0 && (
              <ul className="ucw-layer-list">
                {course.layers.map((layer) => {
                  const summary = summarizeLayerForAgent(layer);
                  return (
                    <li key={layer.id} className="ucw-layer-item">
                      <div className="ucw-layer-item-info">
                        <div className="ucw-layer-item-head">
                          <strong>{layer.name}</strong>
                          <code>{layer.id}</code>
                          <span className="status-chip">
                            {summary.geometryTypes.join('/') || 'GeoJSON'} · {summary.featureCount} 要素
                          </span>
                        </div>
                        {summary.fields.length > 0 && (
                          <div className="ucw-layer-item-fields">
                            字段：{summary.fields.slice(0, 6).map((f) => <code key={f}>{f}</code>)}
                            {summary.fields.length > 6 ? <span> +{summary.fields.length - 6}</span> : null}
                          </div>
                        )}
                      </div>
                      <button type="button" className="text-button" onClick={() => onRemoveLayer(layer.id)}>
                        移除
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </section>

      <details className="ucw-card-block ucw-collapsible-card">
        <summary className="ucw-collapsible-summary">
          <span>更多选项（数据来源说明 · 结课客座印章）</span>
          <span className="ucw-summary-hint">{course.badge?.title ? `已设印章：${course.badge.title}` : '可选'}</span>
        </summary>
        <div className="ucw-collapsible-body ucw-meta-form">
          <label>
            <span>数据与资料来源说明（≤300字）</span>
            <input
              type="text"
              maxLength={300}
              value={course.attribution}
              onChange={(e) => onPatchMeta({ attribution: e.currentTarget.value }, 'meta:attribution')}
            />
          </label>
          <div className="ucw-badge-grid">
            <label>
              <span>结课印章名称（≤24字）</span>
              <input
                type="text"
                maxLength={24}
                placeholder="如：板块深震探索者"
                value={course.badge?.title ?? ''}
                onChange={(e) => onPatchBadge({ title: e.currentTarget.value })}
              />
            </label>
            <label>
              <span>印章短编号（≤8字）</span>
              <input
                type="text"
                maxLength={8}
                placeholder="如：GEO-01"
                value={course.badge?.code ?? ''}
                onChange={(e) => onPatchBadge({ code: e.currentTarget.value, title: course.badge?.title || course.title.slice(0, 16) })}
              />
            </label>
          </div>
          <div className="ucw-badge-grid">
            <label>
              <span>印章图标</span>
              <select
                value={course.badge?.icon ?? 'compass'}
                onChange={(e) => onPatchBadge({ icon: e.currentTarget.value as SealIconKind, title: course.badge?.title || course.title.slice(0, 16) })}
              >
                {BADGE_ICON_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </label>
            <label>
              <span>结课寄语（≤80字）</span>
              <input
                type="text"
                maxLength={80}
                placeholder="学生完成本课后在学习档案中展示"
                value={course.badge?.summary ?? ''}
                onChange={(e) => onPatchBadge({ summary: e.currentTarget.value, title: course.badge?.title || course.title.slice(0, 16) })}
              />
            </label>
          </div>
          {course.badge?.title && (
            <div>
              <button type="button" className="text-button" onClick={() => onPatchBadge(null)}>
                清除结课印章
              </button>
            </div>
          )}
        </div>
      </details>
    </div>
  );
}

/* ============================================================================
 * Stage 2: Focused Single-Chapter View (Edit / Split / Preview)
 * ========================================================================== */

type ModuleViewMode = 'edit' | 'split' | 'preview';

export function ModuleStageView({
  course,
  moduleIndex,
  allowSplit,
  onPatchModule,
  onDuplicateModule,
  onDeleteModule,
  onOpenCodeDrawer,
}: {
  course: UnifiedCourse;
  moduleIndex: number;
  allowSplit: boolean;
  onPatchModule: (updater: (mod: CourseModule) => CourseModule, coalesceKey?: string) => void;
  onDuplicateModule: () => void;
  onDeleteModule: () => void;
  onOpenCodeDrawer: () => void;
}) {
  const mod = course.modules[moduleIndex];
  const [userViewMode, setUserViewMode] = useState<ModuleViewMode | null>(null);
  const [activeStateIdx, setActiveStateIdx] = useState(0);
  const [pickingFocus, setPickingFocus] = useState(false);
  const [mapStatus, setMapStatus] = useState<{ ready: boolean; failed: boolean }>({ ready: false, failed: false });
  const mapHandleRef = useRef<SceneMapHandle | null>(null);

  useEffect(() => {
    setActiveStateIdx(0);
    setPickingFocus(false);
    setMapStatus({ ready: false, failed: false });
  }, [mod?.id]);

  // Effective view mode: if screen shrinks below split threshold, downgrade 'split' to 'edit' cleanly
  const viewMode: ModuleViewMode = (() => {
    if (userViewMode === 'preview') return 'preview';
    if (userViewMode === 'edit') return 'edit';
    if (userViewMode === 'split') return allowSplit ? 'split' : 'edit';
    return allowSplit ? 'split' : 'edit';
  })();

  useEffect(() => {
    if (viewMode === 'edit' && pickingFocus) {
      setPickingFocus(false);
    }
  }, [viewMode, pickingFocus]);

  const handleToggleFocus = useCallback((ref: FeatureRef) => {
    const result: { action: 'added' | 'removed' | 'full' | null } = { action: null };
    onPatchModule((m) => {
      if (m.kind !== 'map-scene') return m;
      const res = toggleSceneFocus(m.scene, ref);
      result.action = res.action;
      return { ...m, scene: res.next };
    });
    if (result.action === 'full') {
      toast.error(`单个场景最多标记 ${MAX_SCENE_FOCUS} 个焦点要素`);
    } else if (result.action) {
      const label = resolveFocusChipLabel(course.layers, ref);
      toast.success(result.action === 'added' ? `已设为焦点：${label}` : `已取消焦点：${label}`);
    }
  }, [onPatchModule, course.layers]);

  const handleRecordCurrentView = useCallback(() => {
    if (viewMode === 'edit') {
      setUserViewMode(allowSplit ? 'split' : 'preview');
      toast.message('已切至地图视图，调整好视野后再点「记录当前视角」');
      return;
    }
    const clamped = clampSceneBounds(mapHandleRef.current?.getViewBounds());
    if (!clamped) {
      toast.error('当前预览地图尚未就绪或不可交互，请稍后再试');
      return;
    }
    onPatchModule((m) => {
      if (m.kind !== 'map-scene') return m;
      return { ...m, scene: { ...m.scene, map: { ...m.scene.map, bounds: clamped } } };
    });
    toast.success('已记录当前地图视角');
  }, [viewMode, allowSplit, onPatchModule]);

  const handleResetViewBounds = useCallback(() => {
    onPatchModule((m) => {
      if (m.kind !== 'map-scene') return m;
      const nextMap = { ...m.scene.map };
      delete nextMap.bounds;
      return { ...m, scene: { ...m.scene, map: nextMap } };
    });
    requestAnimationFrame(() => mapHandleRef.current?.resetView());
    toast.success('已恢复自动适配视野');
  }, [onPatchModule]);

  const handleTogglePickingMode = useCallback(() => {
    if (viewMode === 'edit') {
      setUserViewMode(allowSplit ? 'split' : 'preview');
      setPickingFocus(true);
      return;
    }
    setPickingFocus((prev) => !prev);
  }, [viewMode, allowSplit]);

  const mapAuthoring = useMemo<UnifiedMapAuthoringBridge | undefined>(() => {
    if (mod?.kind !== 'map-scene') return undefined;
    return {
      mapRef: mapHandleRef,
      picking: pickingFocus,
      onToggleFocus: handleToggleFocus,
      onMapStatus: setMapStatus,
    };
  }, [mod?.kind, pickingFocus, handleToggleFocus]);

  const layerFieldMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const layer of course.layers) {
      const fields = new Set<string>();
      for (const feat of layer.data?.features ?? []) {
        if (feat.properties && typeof feat.properties === 'object') {
          for (const key of Object.keys(feat.properties)) fields.add(key);
        }
      }
      map.set(layer.id, Array.from(fields).slice(0, 16));
    }
    return map;
  }, [course.layers]);

  // Build a single-module preview course so the chapter preview stays locked to this chapter cleanly
  const singleModulePreviewCourse = useMemo<UnifiedCourse>(() => ({
    ...course,
    modules: mod ? [mod] : course.modules.slice(0, 1),
    sections: { showQuiz: false, showGlossary: false },
  }), [course, mod]);

  if (!mod) return null;

  const kindLabel = mod.kind === 'interactive'
    ? '互动展品节'
    : mod.kind === 'map-scene'
      ? 'GeoJSON 地图讲解节'
      : 'RustGIS SQL 实操关';

  const renderForm = () => {
    if (mod.kind === 'interactive') {
      const ch = mod.chapter;
      const clampedStIdx = Math.max(0, Math.min(ch.states.length - 1, activeStateIdx));
      const st = ch.states[clampedStIdx];

      return (
        <div className="ucw-module-form-body">
          <div className="ucw-meta-form">
            <label>
              <span>章节标题（≤40字）</span>
              <input
                type="text"
                maxLength={40}
                value={ch.title}
                onChange={(e) => {
                  const val = e.currentTarget.value;
                  onPatchModule((m) => {
                    if (m.kind === 'interactive') m.chapter.title = val;
                    return m;
                  }, `ch:title:${mod.id}`);
                }}
              />
            </label>
            <label>
              <span>左侧展品标题（≤60字）</span>
              <input
                type="text"
                maxLength={60}
                value={ch.exhibitTitle}
                onChange={(e) => {
                  const val = e.currentTarget.value;
                  onPatchModule((m) => {
                    if (m.kind === 'interactive') m.chapter.exhibitTitle = val;
                    return m;
                  }, `ch:exhibit:${mod.id}`);
                }}
              />
            </label>
            <label>
              <span>启发问题（≤180字）</span>
              <textarea
                rows={2}
                maxLength={180}
                value={ch.question}
                onChange={(e) => {
                  const val = e.currentTarget.value;
                  onPatchModule((m) => {
                    if (m.kind === 'interactive') m.chapter.question = val;
                    return m;
                  }, `ch:q:${mod.id}`);
                }}
              />
            </label>
          </div>

          {st && (
            <div className="ucw-state-editor">
              <div className="ucw-state-tabs">
                <span className="ucw-field-kicker">展品状态与结论 ({ch.states.length})</span>
                {ch.states.length > 1 && (
                  <div className="ucw-state-pills" role="tablist" aria-label="切换编辑的状态">
                    {ch.states.map((item, idx) => (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={idx === clampedStIdx}
                        className={`ucw-mini-pill${idx === clampedStIdx ? ' is-active' : ''}`}
                        onClick={() => setActiveStateIdx(idx)}
                      >
                        {item.tag || item.title.slice(0, 10) || `状态 ${idx + 1}`}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="ucw-meta-form">
                <label>
                  <span>结论主标题（≤80字）</span>
                  <input
                    type="text"
                    maxLength={80}
                    value={st.title}
                    onChange={(e) => {
                      const val = e.currentTarget.value;
                      onPatchModule((m) => {
                        if (m.kind === 'interactive' && m.chapter.states[clampedStIdx]) {
                          m.chapter.states[clampedStIdx].title = val;
                        }
                        return m;
                      }, `st:title:${mod.id}:${clampedStIdx}`);
                    }}
                  />
                </label>
                <label>
                  <span>核心结论（1–2 句，≤400字）</span>
                  <textarea
                    rows={3}
                    maxLength={400}
                    value={st.conclusion}
                    onChange={(e) => {
                      const val = e.currentTarget.value;
                      onPatchModule((m) => {
                        if (m.kind === 'interactive' && m.chapter.states[clampedStIdx]) {
                          m.chapter.states[clampedStIdx].conclusion = val;
                        }
                        return m;
                      }, `st:concl:${mod.id}:${clampedStIdx}`);
                    }}
                  />
                </label>

                <div className="ucw-metrics-box">
                  <div className="ucw-inspector-head">
                    <span className="ucw-field-kicker">关键定量指标（最多 3 项）</span>
                    {st.metrics.length < 3 && (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => onPatchModule((m) => {
                          if (m.kind === 'interactive' && m.chapter.states[clampedStIdx]) {
                            m.chapter.states[clampedStIdx].metrics.push({ label: '新指标', value: '—' });
                          }
                          return m;
                        })}
                      >
                        + 添加指标
                      </button>
                    )}
                  </div>
                  {st.metrics.map((metric, mi) => (
                    <div key={mi} className="ucw-metric-edit-row">
                      <input
                        type="text"
                        aria-label={`指标 ${mi + 1} 名称`}
                        placeholder="指标名"
                        maxLength={30}
                        value={metric.label}
                        onChange={(e) => {
                          const val = e.currentTarget.value;
                          onPatchModule((m) => {
                            if (m.kind === 'interactive' && m.chapter.states[clampedStIdx]?.metrics[mi]) {
                              m.chapter.states[clampedStIdx].metrics[mi].label = val;
                            }
                            return m;
                          }, `st:ml:${mod.id}:${clampedStIdx}:${mi}`);
                        }}
                      />
                      <input
                        type="text"
                        aria-label={`指标 ${mi + 1} 数值`}
                        placeholder="读数"
                        maxLength={40}
                        value={metric.value}
                        onChange={(e) => {
                          const val = e.currentTarget.value;
                          onPatchModule((m) => {
                            if (m.kind === 'interactive' && m.chapter.states[clampedStIdx]?.metrics[mi]) {
                              m.chapter.states[clampedStIdx].metrics[mi].value = val;
                            }
                            return m;
                          }, `st:mv:${mod.id}:${clampedStIdx}:${mi}`);
                        }}
                      />
                      <button
                        type="button"
                        className="text-button"
                        aria-label={`删除指标 ${mi + 1}`}
                        onClick={() => onPatchModule((m) => {
                          if (m.kind === 'interactive' && m.chapter.states[clampedStIdx]) {
                            m.chapter.states[clampedStIdx].metrics.splice(mi, 1);
                          }
                          return m;
                        })}
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <VisualPrimitiveEditor
                key={`${mod.id}:${clampedStIdx}:${st.visual.kind}`}
                moduleId={mod.id}
                stateIndex={clampedStIdx}
                visual={st.visual}
                onChangeVisual={(updater, coalesceKey) => {
                  onPatchModule((m) => {
                    if (m.kind === 'interactive' && m.chapter.states[clampedStIdx]) {
                      const cur = m.chapter.states[clampedStIdx].visual;
                      if (isEditableVisual(cur)) {
                        m.chapter.states[clampedStIdx].visual = updater(cur);
                      }
                    }
                    return m;
                  }, coalesceKey);
                }}
              />
            </div>
          )}

          {(!st || !isEditableVisual(st.visual)) && (
            <p className="ucw-form-foot-hint">
              该展品类型的几何坐标或曲线点位可通过右上角{' '}
              <button type="button" className="text-button" onClick={onOpenCodeDrawer}>
                {'</> 源码'}
              </button>{' '}
              精调。
            </p>
          )}
        </div>
      );
    }

    if (mod.kind === 'map-scene') {
      const sc = mod.scene;
      const visibleSet = new Set(sc.map.layers.filter((l) => l.visible).map((l) => l.id));

      return (
        <div className="ucw-module-form-body">
          <div className="ucw-meta-form">
            <label>
              <span>导航短标题（≤60字）</span>
              <input
                type="text"
                maxLength={60}
                value={sc.label}
                onChange={(e) => {
                  const val = e.currentTarget.value;
                  onPatchModule((m) => {
                    if (m.kind === 'map-scene') m.scene.label = val;
                    return m;
                  }, `sc:label:${mod.id}`);
                }}
              />
            </label>
            <label>
              <span>场景主标题（≤120字）</span>
              <input
                type="text"
                maxLength={120}
                value={sc.title}
                onChange={(e) => {
                  const val = e.currentTarget.value;
                  onPatchModule((m) => {
                    if (m.kind === 'map-scene') m.scene.title = val;
                    return m;
                  }, `sc:title:${mod.id}`);
                }}
              />
            </label>
            <label>
              <span>引导问题（可选）</span>
              <input
                type="text"
                maxLength={300}
                value={sc.question ?? ''}
                onChange={(e) => {
                  const val = e.currentTarget.value;
                  onPatchModule((m) => {
                    if (m.kind === 'map-scene') m.scene.question = val || undefined;
                    return m;
                  }, `sc:q:${mod.id}`);
                }}
              />
            </label>
            <label>
              <span>地图讲解正文</span>
              <textarea
                rows={3}
                maxLength={1600}
                value={sc.body}
                onChange={(e) => {
                  const val = e.currentTarget.value;
                  onPatchModule((m) => {
                    if (m.kind === 'map-scene') m.scene.body = val;
                    return m;
                  }, `sc:body:${mod.id}`);
                }}
              />
            </label>
            <label>
              <span>观察提示（可选）</span>
              <input
                type="text"
                maxLength={600}
                value={sc.observation ?? ''}
                onChange={(e) => {
                  const val = e.currentTarget.value;
                  onPatchModule((m) => {
                    if (m.kind === 'map-scene') m.scene.observation = val || undefined;
                    return m;
                  }, `sc:obs:${mod.id}`);
                }}
              />
            </label>

            {course.layers.length > 0 && (
              <div className="ucw-layer-toggles">
                <span className="ucw-field-kicker">本节可见图层</span>
                {course.layers.map((layer) => {
                  const checked = visibleSet.has(layer.id);
                  return (
                    <label key={layer.id} className="ucw-check-row">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const nextVisible = e.currentTarget.checked;
                          onPatchModule((m) => {
                            if (m.kind !== 'map-scene') return m;
                            const others = m.scene.map.layers.filter((l) => l.id !== layer.id);
                            m.scene.map.layers = [...others, { id: layer.id, visible: nextVisible }];
                            return m;
                          });
                        }}
                      />
                      <span>{layer.name} <code>{layer.id}</code></span>
                    </label>
                  );
                })}
              </div>
            )}

            {course.layers.length > 0 && (() => {
              const focusList = sc.map.focus ?? [];
              const focusKeySet = new Set(focusList.map((ref) => refKey(ref)));
              const candidateOptions: { key: string; ref: FeatureRef; label: string }[] = [];
              for (const layer of course.layers) {
                if (!visibleSet.has(layer.id)) continue;
                for (let fi = 0; fi < (layer.data?.features?.length ?? 0); fi++) {
                  if (candidateOptions.length >= 40) break;
                  const feat = layer.data.features[fi];
                  const fid = feat.id ?? fi;
                  const ref: FeatureRef = { layerId: layer.id, featureId: fid };
                  const key = refKey(ref);
                  if (focusKeySet.has(key)) continue;
                  candidateOptions.push({ key, ref, label: resolveFocusChipLabel(course.layers, ref) });
                }
              }

              return (
                <div className="ucw-map-control-box">
                  <div className="ucw-map-subblock">
                    <div className="ucw-inspector-head">
                      <span className="ucw-field-kicker">镜头视角范围</span>
                      {sc.map.bounds && (
                        <button type="button" className="text-button" onClick={handleResetViewBounds}>
                          重置自动视野
                        </button>
                      )}
                    </div>
                    <div className={`ucw-bounds-readout${sc.map.bounds ? ' is-locked' : ''}`}>
                      <strong>{sc.map.bounds ? '已锁定自定义视角' : '自动适配视野'}</strong>
                      <span>{formatBoundsSummary(sc.map.bounds)}</span>
                    </div>
                    <div className="ucw-map-btn-row">
                      <button
                        type="button"
                        className="button compact"
                        disabled={viewMode !== 'edit' && (!mapStatus.ready || mapStatus.failed)}
                        onClick={handleRecordCurrentView}
                      >
                        记录当前视角
                      </button>
                    </div>
                  </div>

                  <div className="ucw-map-subblock">
                    <div className="ucw-inspector-head">
                      <span className="ucw-field-kicker">焦点要素（{focusList.length}）</span>
                      {focusList.length > 0 && (
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => {
                            onPatchModule((m) => (m.kind === 'map-scene' ? { ...m, scene: clearSceneFocus(m.scene) } : m));
                            toast.success('已清空焦点要素');
                          }}
                        >
                          清空焦点
                        </button>
                      )}
                    </div>

                    <div className="ucw-map-btn-row">
                      <button
                        type="button"
                        className={`button compact${pickingFocus ? ' is-toggled' : ''}`}
                        aria-pressed={pickingFocus}
                        disabled={viewMode !== 'edit' && (!mapStatus.ready || mapStatus.failed)}
                        onClick={handleTogglePickingMode}
                      >
                        {pickingFocus ? '✓ 结束地图点选' : '点选要素设为焦点'}
                      </button>
                    </div>

                    {focusList.length > 0 && (
                      <ul className="ucw-focus-chips" aria-label="已选焦点要素">
                        {focusList.map((ref) => {
                          const key = refKey(ref);
                          const hidden = !visibleSet.has(ref.layerId);
                          const label = resolveFocusChipLabel(course.layers, ref);
                          return (
                            <li key={key} className={`ucw-focus-chip${hidden ? ' is-hidden-layer' : ''}`}>
                              <span title={label}>
                                {label}
                                {hidden ? '（已隐藏）' : ''}
                              </span>
                              <button
                                type="button"
                                className="ucw-focus-chip-remove"
                                aria-label={`移除焦点 ${label}`}
                                onClick={() => {
                                  onPatchModule((m) => (m.kind === 'map-scene' ? { ...m, scene: removeSceneFocus(m.scene, ref) } : m));
                                }}
                              >
                                ✕
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {candidateOptions.length > 0 && focusList.length < MAX_SCENE_FOCUS && (
                      <select
                        aria-label="从图层列表快速添加焦点"
                        value=""
                        onChange={(e) => {
                          const pickedKey = e.currentTarget.value;
                          const hit = candidateOptions.find((opt) => opt.key === pickedKey);
                          if (hit) handleToggleFocus(hit.ref);
                        }}
                      >
                        <option value="">+ 从可见图层快速选择焦点…</option>
                        {candidateOptions.map((opt) => (
                          <option key={opt.key} value={opt.key}>{opt.label}</option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      );
    }

    // gis-lab
    const stage = mod.stage;
    const aq = stage.attributeQuery;
    const targetLayer = aq ? course.layers.find((l) => l.id === aq.layerId) : course.layers[0];
    const targetFields = targetLayer ? (layerFieldMap.get(targetLayer.id) ?? []) : [];
    const liveMatches = (() => {
      if (!aq || !targetLayer) return null;
      const where = aq.where.trim();
      const features = targetLayer.data?.features ?? [];
      if (!where) return { total: features.length, matchedIds: [] as (string | number)[], emptyWhere: true };
      const matched = features.filter((f) => evaluateSimpleWhere(f.properties ?? {}, where));
      return {
        total: features.length,
        matchedIds: matched.map((f, idx) => f.id ?? idx),
        emptyWhere: false,
      };
    })();

    const expectedSynced = Boolean(
      aq && liveMatches && !liveMatches.emptyWhere
      && aq.expectedFeatureIds.length === liveMatches.matchedIds.length
      && aq.expectedFeatureIds.every((id, i) => String(id) === String(liveMatches.matchedIds[i])),
    );

    return (
      <div className="ucw-module-form-body">
        <div className="ucw-meta-form">
          <label>
            <span>关卡标题（≤100字）</span>
            <input
              type="text"
              maxLength={100}
              value={stage.title}
              onChange={(e) => {
                const val = e.currentTarget.value;
                onPatchModule((m) => {
                  if (m.kind === 'gis-lab') m.stage.title = val;
                  return m;
                }, `lab:title:${mod.id}`);
              }}
            />
          </label>
          <label>
            <span>实操任务说明</span>
            <textarea
              rows={2}
              maxLength={800}
              value={stage.body}
              onChange={(e) => {
                const val = e.currentTarget.value;
                onPatchModule((m) => {
                  if (m.kind === 'gis-lab') m.stage.body = val;
                  return m;
                }, `lab:body:${mod.id}`);
              }}
            />
          </label>

          <div className="ucw-metrics-box">
            <div className="ucw-inspector-head">
              <span className="ucw-field-kicker">操作步骤（{stage.steps.length} 条）</span>
              {stage.steps.length < 6 && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => onPatchModule((m) => {
                    if (m.kind === 'gis-lab') m.stage.steps.push('请输入新操作步骤。');
                    return m;
                  })}
                >
                  + 添加步骤
                </button>
              )}
            </div>
            {stage.steps.map((stepText, si) => (
              <div key={si} className="ucw-step-edit-row">
                <span className="ucw-step-num">{si + 1}.</span>
                <input
                  type="text"
                  aria-label={`操作步骤 ${si + 1}`}
                  value={stepText}
                  onChange={(e) => {
                    const val = e.currentTarget.value;
                    onPatchModule((m) => {
                      if (m.kind === 'gis-lab') m.stage.steps[si] = val;
                      return m;
                    }, `lab:step:${mod.id}:${si}`);
                  }}
                />
                <button
                  type="button"
                  className="text-button"
                  aria-label={`删除步骤 ${si + 1}`}
                  onClick={() => onPatchModule((m) => {
                    if (m.kind === 'gis-lab') m.stage.steps.splice(si, 1);
                    return m;
                  })}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>

          <div className="ucw-sql-preview-box">
            <div className="ucw-inspector-head">
              <span className="ucw-field-kicker">SQL 自动判题与实时命中预演</span>
              {!aq && course.layers.length > 0 && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    const lyr = course.layers[0];
                    const firstId = lyr.data?.features?.[0]?.id ?? 'feat-1';
                    onPatchModule((m) => {
                      if (m.kind === 'gis-lab') {
                        m.stage.attributeQuery = {
                          layerId: lyr.id,
                          where: '',
                          expectedFeatureIds: [firstId],
                        };
                      }
                      return m;
                    });
                  }}
                >
                  + 启用 SQL 自动判题
                </button>
              )}
              {aq && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => onPatchModule((m) => {
                    if (m.kind === 'gis-lab') delete m.stage.attributeQuery;
                    return m;
                  })}
                >
                  关闭自动判题
                </button>
              )}
            </div>

            {aq && (
              <>
                <label>
                  <span>查询目标图层</span>
                  <select
                    value={aq.layerId}
                    onChange={(e) => {
                      const nextLayerId = e.currentTarget.value;
                      onPatchModule((m) => {
                        if (m.kind === 'gis-lab' && m.stage.attributeQuery) {
                          m.stage.attributeQuery.layerId = nextLayerId;
                        }
                        return m;
                      });
                    }}
                  >
                    {course.layers.map((lyr) => (
                      <option key={lyr.id} value={lyr.id}>
                        {lyr.name} ({lyr.id})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>筛选条件（WHERE 子句）</span>
                  <input
                    type="text"
                    placeholder="例如 depth_km >= 300 或 kind = 'building'"
                    value={aq.where}
                    onChange={(e) => {
                      const nextWhere = e.currentTarget.value;
                      onPatchModule((m) => {
                        if (m.kind === 'gis-lab' && m.stage.attributeQuery) {
                          m.stage.attributeQuery.where = nextWhere;
                          const lyr = course.layers.find((l) => l.id === m.stage.attributeQuery?.layerId);
                          if (lyr && nextWhere.trim()) {
                            const hits = (lyr.data?.features ?? [])
                              .filter((f) => evaluateSimpleWhere(f.properties ?? {}, nextWhere))
                              .map((f, idx) => f.id ?? idx);
                            if (hits.length > 0) m.stage.attributeQuery.expectedFeatureIds = hits;
                          }
                        }
                        return m;
                      }, `lab:where:${mod.id}`);
                    }}
                  />
                </label>

                {targetFields.length > 0 && (
                  <p className="ucw-sql-fields">
                    可用字段：{targetFields.map((f) => <code key={f}>{f}</code>)}
                  </p>
                )}

                {liveMatches && (
                  <div className={`ucw-sql-readout${liveMatches.matchedIds.length === 0 ? ' is-warn' : ' is-ok'}`}>
                    <div>
                      {liveMatches.emptyWhere ? (
                        <span>请输入 WHERE 条件以预演命中结果</span>
                      ) : (
                        <>
                          <strong>实时命中：{liveMatches.matchedIds.length} / {liveMatches.total} 个要素</strong>
                          {liveMatches.matchedIds.length > 0 && (
                            <span className="ucw-sql-sample-ids">
                              示例 ID：{liveMatches.matchedIds.slice(0, 5).join(', ')}
                              {liveMatches.matchedIds.length > 5 ? ' …' : ''}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                    {!liveMatches.emptyWhere && liveMatches.matchedIds.length > 0 && !expectedSynced && (
                      <button
                        type="button"
                        className="button compact"
                        onClick={() => onPatchModule((m) => {
                          if (m.kind === 'gis-lab' && m.stage.attributeQuery) {
                            m.stage.attributeQuery.expectedFeatureIds = liveMatches.matchedIds;
                          }
                          return m;
                        })}
                      >
                        同步为判题答案
                      </button>
                    )}
                    {expectedSynced && <span className="ucw-sql-synced-tag">✓ 判题答案已同步</span>}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="ucw-module-stage">
      <div className="ucw-module-toolbar">
        <div className="ucw-module-toolbar-left">
          <span className="ucw-outline-code">{mod.code}</span>
          <strong className="ucw-module-heading">{moduleTitle(mod)}</strong>
          <span className={`ucw-outline-kind is-${mod.kind}`}>{kindLabel}</span>
        </div>

        <div className="ucw-module-toolbar-right">
          <div className="hig-segmented ucw-compact-seg" role="tablist" aria-label="章节工作区视图">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'edit'}
              className={viewMode === 'edit' ? 'is-active' : ''}
              onClick={() => setUserViewMode('edit')}
            >
              编辑
            </button>
            {allowSplit && (
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'split'}
                className={viewMode === 'split' ? 'is-active' : ''}
                onClick={() => setUserViewMode('split')}
              >
                分屏
              </button>
            )}
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'preview'}
              className={viewMode === 'preview' ? 'is-active' : ''}
              onClick={() => setUserViewMode('preview')}
            >
              预览
            </button>
          </div>

          <button
            type="button"
            className="text-button"
            disabled={course.modules.length >= MAX_UNIFIED_MODULES}
            onClick={onDuplicateModule}
          >
            复制本节
          </button>
          <button
            type="button"
            className="text-button"
            disabled={course.modules.length <= 1}
            onClick={onDeleteModule}
          >
            删除
          </button>
        </div>
      </div>

      <div className={`ucw-module-body is-${viewMode}`}>
        {viewMode !== 'preview' && (
          <section className="ucw-module-form-pane" aria-label="当前章节编辑表单">
            {renderForm()}
          </section>
        )}
        {viewMode !== 'edit' && (
          <section className="ucw-module-preview-pane" aria-label="当前章节实时预览">
            {mod.kind === 'map-scene' && course.layers.length > 0 && (
              <div className="ucw-map-author-bar" role="toolbar" aria-label="预览地图编排工具">
                <div className="ucw-map-author-status">
                  <span className={`ucw-map-status-pill${mod.scene.map.bounds ? ' is-locked' : ''}`}>
                    {mod.scene.map.bounds ? '已锁定视角' : '自动视野'}
                  </span>
                  <span className="ucw-map-status-pill">
                    焦点 {mod.scene.map.focus?.length ?? 0}
                  </span>
                </div>
                <div className="ucw-map-author-actions">
                  <button
                    type="button"
                    className="button compact"
                    disabled={!mapStatus.ready || mapStatus.failed}
                    onClick={handleRecordCurrentView}
                  >
                    记录当前视角
                  </button>
                  {mod.scene.map.bounds && (
                    <button type="button" className="text-button" onClick={handleResetViewBounds}>
                      重置视野
                    </button>
                  )}
                  <button
                    type="button"
                    className={`button compact${pickingFocus ? ' is-toggled' : ''}`}
                    aria-pressed={pickingFocus}
                    disabled={!mapStatus.ready || mapStatus.failed}
                    onClick={handleTogglePickingMode}
                  >
                    {pickingFocus ? '✓ 结束点选' : '点选要素设为焦点'}
                  </button>
                </div>
              </div>
            )}
            <div className="ucw-preview-stage-inner">
              <UnifiedCourseRenderer
                course={singleModulePreviewCourse}
                activeStateId={
                  mod.kind === 'interactive'
                    ? mod.chapter.states[Math.max(0, Math.min(mod.chapter.states.length - 1, activeStateIdx))]?.id
                    : undefined
                }
                mapAuthoring={mapAuthoring}
                preview
              />
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * Stage 3: Quiz & Glossary (Optional)
 * ========================================================================== */

export function ExtrasStageView({
  course,
  onChangeQuiz,
  onChangeGlossary,
}: {
  course: UnifiedCourse;
  onChangeQuiz: (nextQuiz: WorkbenchQuizItem[], coalesceKey?: string) => void;
  onChangeGlossary: (nextGlossary: { term: string; detail: string }[], coalesceKey?: string) => void;
}) {
  const [expandedQuizId, setExpandedQuizId] = useState<string | null>(course.quiz[0]?.id ?? null);

  function addQuizItem() {
    if (course.quiz.length >= 12) return;
    const qId = `q-${Date.now().toString(36)}-${course.quiz.length + 1}`;
    const item: WorkbenchQuizItem = {
      id: qId,
      prompt: `（第 ${course.quiz.length + 1} 题）结合本课核心概念，以下哪项判断最准确？`,
      choices: [
        { id: 'a', label: '选项 A（正确答案）' },
        { id: 'b', label: '选项 B（干扰项）' },
        { id: 'c', label: '选项 C（干扰项）' },
      ],
      answer: 'a',
      explain: '请补充 1–2 句解析说明。',
      ...(course.modules[0] ? { chapterId: course.modules[0].id } : {}),
    };
    onChangeQuiz([...course.quiz, item]);
    setExpandedQuizId(qId);
  }

  function addGlossaryItem() {
    if (course.glossary.length >= 20) return;
    onChangeGlossary([
      ...course.glossary,
      { term: `核心概念 ${course.glossary.length + 1}`, detail: '请输入简明准确的地理释义。' },
    ]);
  }

  return (
    <div className="ucw-stage-center">
      <div className="ucw-stage-header">
        <span className="ucw-stage-eyebrow">第 3 步 · 自测与概念速查（可选）</span>
        <h1>给学生配几道自测题和核心术语</h1>
        <p className="detail-plain">这一步完全可选——不想添加可以直接点右下角「下一步 →」进入完整预览与发布。</p>
      </div>

      <section className="ucw-card-block" aria-label="随堂自测">
        <div className="ucw-inspector-head">
          <strong className="ucw-field-kicker">随堂自测（{course.quiz.length} / 12 题）</strong>
          <button
            type="button"
            className="button compact"
            disabled={course.quiz.length >= 12}
            onClick={addQuizItem}
          >
            + 新增自测题
          </button>
        </div>

        {course.quiz.length === 0 ? (
          <p className="detail-plain">暂无随堂自测题。添加 2–3 道核心选择题，学生作答后可一键回跳对应章节复习。</p>
        ) : (
          <div className="ucw-extras-list">
            {course.quiz.map((q, qi) => {
              const isOpen = expandedQuizId === q.id;
              return (
                <div key={q.id} className="ucw-extra-card">
                  <div className="ucw-inspector-head">
                    <button
                      type="button"
                      className="ucw-fold-toggle"
                      aria-expanded={isOpen}
                      onClick={() => setExpandedQuizId(isOpen ? null : q.id)}
                    >
                      <span>{isOpen ? '▾' : '▸'} Q{qi + 1}. {q.prompt.slice(0, 46)}{q.prompt.length > 46 ? '…' : ''}</span>
                    </button>
                    <button
                      type="button"
                      className="text-button"
                      aria-label={`删除第 ${qi + 1} 题`}
                      onClick={() => onChangeQuiz(course.quiz.filter((_, i) => i !== qi))}
                    >
                      删除
                    </button>
                  </div>

                  {isOpen && (
                    <div className="ucw-meta-form">
                      <label>
                        <span>题干</span>
                        <textarea
                          rows={2}
                          maxLength={240}
                          value={q.prompt}
                          onChange={(e) => {
                            const val = e.currentTarget.value;
                            onChangeQuiz(course.quiz.map((item, idx) => (idx === qi ? { ...item, prompt: val } : item)), `q:p:${q.id}`);
                          }}
                        />
                      </label>
                      {q.choices.map((ch, ci) => (
                        <div key={ch.id} className="ucw-quiz-choice-row">
                          <label className="ucw-quiz-radio">
                            <input
                              type="radio"
                              name={`ans-${q.id}`}
                              checked={q.answer === ch.id}
                              onChange={() => onChangeQuiz(course.quiz.map((item, idx) => (idx === qi ? { ...item, answer: ch.id } : item)))}
                            />
                            <span>{ch.id.toUpperCase()}</span>
                          </label>
                          <input
                            type="text"
                            aria-label={`第 ${qi + 1} 题选项 ${ch.id.toUpperCase()}`}
                            maxLength={140}
                            value={ch.label}
                            onChange={(e) => {
                              const val = e.currentTarget.value;
                              const nextChoices = q.choices.map((c, idx2) => (idx2 === ci ? { ...c, label: val } : c));
                              onChangeQuiz(course.quiz.map((item, idx) => (idx === qi ? { ...item, choices: nextChoices } : item)), `q:c:${q.id}:${ci}`);
                            }}
                          />
                        </div>
                      ))}
                      <label>
                        <span>答案解析（≤300字）</span>
                        <textarea
                          rows={2}
                          maxLength={300}
                          value={q.explain}
                          onChange={(e) => {
                            const val = e.currentTarget.value;
                            onChangeQuiz(course.quiz.map((item, idx) => (idx === qi ? { ...item, explain: val } : item)), `q:e:${q.id}`);
                          }}
                        />
                      </label>
                      <label>
                        <span>错题回跳章节</span>
                        <select
                          value={q.chapterId ?? ''}
                          onChange={(e) => {
                            const val = e.currentTarget.value || undefined;
                            onChangeQuiz(course.quiz.map((item, idx) => (idx === qi ? { ...item, chapterId: val } : item)));
                          }}
                        >
                          <option value="">不关联</option>
                          {course.modules.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.code} · {moduleTitle(m)}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="ucw-card-block" aria-label="概念速查">
        <div className="ucw-inspector-head">
          <strong className="ucw-field-kicker">概念速查（{course.glossary.length} / 20 条）</strong>
          <button
            type="button"
            className="button compact"
            disabled={course.glossary.length >= 20}
            onClick={addGlossaryItem}
          >
            + 新增术语
          </button>
        </div>

        {course.glossary.length === 0 ? (
          <p className="detail-plain">暂无概念速查条目。可在课程底部折叠沉淀核心 GIS 术语与定量标准。</p>
        ) : (
          <div className="ucw-extras-list">
            {course.glossary.map((g, gi) => (
              <div key={gi} className="ucw-extra-card">
                <div className="ucw-metric-edit-row">
                  <input
                    type="text"
                    aria-label={`术语 ${gi + 1} 名称`}
                    maxLength={60}
                    placeholder="术语名称"
                    value={g.term}
                    onChange={(e) => {
                      const val = e.currentTarget.value;
                      onChangeGlossary(course.glossary.map((item, idx) => (idx === gi ? { ...item, term: val } : item)), `g:t:${gi}`);
                    }}
                  />
                  <button
                    type="button"
                    className="text-button"
                    aria-label={`删除术语 ${gi + 1}`}
                    onClick={() => onChangeGlossary(course.glossary.filter((_, idx) => idx !== gi))}
                  >
                    删除
                  </button>
                </div>
                <textarea
                  rows={2}
                  aria-label={`术语 ${gi + 1} 说明`}
                  maxLength={300}
                  placeholder="简明释义"
                  value={g.detail}
                  onChange={(e) => {
                    const val = e.currentTarget.value;
                    onChangeGlossary(course.glossary.map((item, idx) => (idx === gi ? { ...item, detail: val } : item)), `g:d:${gi}`);
                  }}
                />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/* ============================================================================
 * Stage 4: Full-Width Preview & Publish
 * ========================================================================== */

export function PublishStageView({
  course,
  onSaveAndOpenStudent,
  onExportJson,
}: {
  course: UnifiedCourse;
  onSaveAndOpenStudent: () => void;
  onExportJson: () => void;
}) {
  const readiness = useMemo(() => courseReadiness(course), [course]);

  return (
    <div className="ucw-publish-stage">
      <div className="ucw-publish-bar">
        <div className="ucw-publish-checks" aria-label="发布前体检清单">
          {readiness.checks.map((item) => (
            <span key={item.id} className={`ucw-check-pill is-${item.tone}`}>
              {item.tone === 'ok' ? '✓' : item.tone === 'warn' ? '!' : '·'} {item.text}
            </span>
          ))}
        </div>
        <div className="ucw-publish-actions">
          <button type="button" className="button compact" onClick={onExportJson}>
            导出课程包 (.json)
          </button>
          <button type="button" className="button primary compact" onClick={onSaveAndOpenStudent}>
            保存并进入学生视角 →
          </button>
        </div>
      </div>

      <div className="ucw-publish-preview">
        <div className="ucw-preview-stage-inner">
          <UnifiedCourseRenderer course={course} preview />
        </div>
      </div>
    </div>
  );
}
