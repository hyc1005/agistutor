import { useState } from 'react';
import type { CourseConfig, Stage } from './custom-course';
import { MAX_QUERY_OBJECTS, MAX_QUERY_TEXT } from './custom-course';
import type { LessonScene, SceneLayer } from './scene-types';
import { ExerciseDownloads } from './author-guide';
import { displayName, findFeature, idKey, refKey } from './scene-data';
import type { Problem, Resolved } from './editor-types';
import { referencedBy } from './editor-types';
import type { EditorFocusArea } from './editor-live-preview';

type Update = (mutate: (config: CourseConfig) => CourseConfig) => void;

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="field">
    <span>{label}</span>
    {children}
    {hint && <small className="small-note">{hint}</small>}
  </label>;
}

function bytes(value: number) {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KiB`;
  return `${(value / 1024 / 1024).toFixed(2)} MiB`;
}

function sampleValues(layer: SceneLayer | undefined, field: string) {
  if (!layer) return '无';
  const values = layer.features
    .map((feature) => feature.properties[field])
    .filter((value) => value !== undefined && value !== null && value !== '');
  const shown = [...new Set(values.map((value) => (typeof value === 'object' ? JSON.stringify(value) : String(value))))].slice(0, 3);
  return shown.length ? shown.join('、') : '无';
}

/* ------------------------------------------------------------------ data */

export type DataPanelProps = {
  config: CourseConfig;
  resolved: Resolved;
  fileErrors: string[];
  update: Update;
  onUpload: (files: File[]) => void;
  onRemoveLayer: (id: string) => void;
  onMoveLayer: (id: string, delta: number) => void;
  onReadConfig: (file: File) => void;
  onSample: () => void;
  onEarthSample?: () => void;
  onFocusArea?: (area: EditorFocusArea) => void;
  busy: boolean;
};

export function DataPanel({ config, resolved, fileErrors, update, onUpload, onRemoveLayer, onMoveLayer, onReadConfig, onSample, onEarthSample, onFocusArea, busy }: DataPanelProps) {
  return <div className="editor-panel">
    <div className="panel-actions">
      {onEarthSample && <button type="button" className="button primary compact" onClick={onEarthSample} disabled={busy}>载入地概示范课程</button>}
      <button type="button" className="button compact" onClick={onSample} disabled={busy}>使用示例课程</button>
      <label className="button compact">读取课程配置
        <input type="file" accept=".json,application/json" hidden onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) onReadConfig(file);
          event.currentTarget.value = '';
        }} />
      </label>
    </div>
    <ExerciseDownloads />
    <Field label="课程名称">
      <input value={config.title} maxLength={100} placeholder="例如：校园急救设施分布"
        onFocus={() => onFocusArea?.('course-info')}
        onChange={(event) => update((draft) => ({ ...draft, title: event.currentTarget.value }))} />
    </Field>
    <Field label="数据来源与署名" hint="会显示在学生端地图右下角与任务卡上。">
      <input value={config.attribution} maxLength={300} placeholder="例如：教学用合成数据，非真实位置。"
        onFocus={() => onFocusArea?.('course-info')}
        onChange={(event) => update((draft) => ({ ...draft, attribution: event.currentTarget.value }))} />
    </Field>
    <Field label="GeoJSON 文件" hint="支持 .geojson / .json，WGS84，点线面分开放置。">
      <input type="file" multiple accept=".geojson,.json,application/geo+json,application/json" disabled={busy} onChange={(event) => {
        const files = Array.from(event.currentTarget.files ?? []);
        if (files.length) onUpload(files);
        event.currentTarget.value = '';
      }} />
    </Field>
    {!!fileErrors.length && <div className="feedback" role="alert"><ul>{fileErrors.map((message, index) => <li key={index}>{message}</li>)}</ul></div>}

    <h3 className="panel-title">已读取图层（{resolved.list.length}/{config.layers.length}）</h3>
    <p className="small-note">列表第一项绘制在最底层，末项绘制在最上层。用 ↑↓ 调整时，本关与各讲解步骤的已有图层引用会同步按新顺序整理，显隐不变。</p>
    {!config.layers.length && <p className="small-note">先上传至少一份 GeoJSON；也可以点击「读取课程配置」或「使用示例课程」。</p>}
    <ul className="layer-list" onFocus={() => onFocusArea?.('layers')}>
      {config.layers.map((source, position) => {
        const layer = resolved.map.get(source.id);
        const refs = referencedBy(config, source.id);
        const missing = source.file ? resolved.missing.includes(source.file) : false;
        const error = resolved.errors.find((message) => message.startsWith(`图层「${source.name}」`));
        return <li key={source.id} className="layer-row data-layer">
          <div className="layer-main">
            <input aria-label={`图层 ${source.id} 名称`} value={source.name} maxLength={80}
              onChange={(event) => {
                const name = event.currentTarget.value;
                update((draft) => ({ ...draft, layers: draft.layers.map((item) => (item.id === source.id ? { ...item, name } : item)) }));
              }} />
            <span className="status-chip">{layer ? `${layer.geometry} · ${layer.features.length} 个要素` : missing ? '待上传文件' : '数据无效'}</span>
          </div>
          <div className="layer-meta">
            <span className="small-note">从底部数第 {position + 1} 层 · {source.file ?? '内嵌数据'} · {source.id}</span>
            {error && <span className="feedback inline" role="alert">{error}</span>}
          </div>
          <div className="layer-actions">
            <button type="button" className="text-button" aria-label={`上移图层 ${source.name}`} title="上移（更靠底层）"
              disabled={position === 0} onClick={() => onMoveLayer(source.id, -1)}>↑</button>
            <button type="button" className="text-button" aria-label={`下移图层 ${source.name}`} title="下移（更靠顶层）"
              disabled={position === config.layers.length - 1} onClick={() => onMoveLayer(source.id, 1)}>↓</button>
            <button type="button" className="text-button" disabled={refs.length > 0} title={refs.length ? `仍被引用：${refs.join('、')}` : '删除图层'}
              onClick={() => onRemoveLayer(source.id)}>删除</button>
          </div>
          {!!refs.length && <p className="small-note">先解除引用后才能删除：{refs.join('、')}</p>}
        </li>;
      })}
    </ul>
  </div>;
}

/* ----------------------------------------------------------------- scene */

export type ScenePanelProps = {
  config: CourseConfig;
  resolved: Resolved;
  sceneId: string;
  onSelectScene: (id: string) => void;
  update: Update;
  onAddScene: () => void;
  onRemoveScene: (id: string) => void;
  onMoveScene: (id: string, delta: number) => void;
  picking: boolean;
  onPicking: (value: boolean) => void;
  mapStatus: { ready: boolean; failed: boolean };
  onFitBounds: () => void;
  onSaveView: () => void;
  onRestoreView: () => void;
  hasSavedBounds: boolean;
  onUseSample: () => void;
  onFocusArea?: (area: EditorFocusArea) => void;
};

function patchScene(update: Update, scene: LessonScene, change: (scene: LessonScene) => LessonScene) {
  update((config) => ({ ...config, scenes: config.scenes.map((item) => (item.id === scene.id ? change(item) : item)) }));
}

export function ScenePanel({
  config, resolved, sceneId, onSelectScene, update, onAddScene, onRemoveScene, onMoveScene,
  picking, onPicking, mapStatus, onFitBounds, onSaveView, onRestoreView, hasSavedBounds, onUseSample, onFocusArea,
}: ScenePanelProps) {
  const index = config.scenes.findIndex((scene) => scene.id === sceneId);
  const scene = config.scenes[index];
  const layerOptions = config.layers;
  const [clearConfirm, setClearConfirm] = useState(false);

  if (!scene) {
    return <div className="editor-panel">
      <p className="small-note">这门课程当前没有讲解步骤，学生会直接进入实操。若想先讲解，请添加步骤。</p>
      <div className="panel-actions">
        <button type="button" className="button primary" onClick={onAddScene}>添加讲解步骤</button>
        <button type="button" className="button compact" onClick={onUseSample}>用示例填充</button>
      </div>
    </div>;
  }

  const focus = scene.map.focus ?? [];
  const labels = scene.map.labels ?? [];
  const table = scene.table;
  const tableLayer = table ? resolved.map.get(table.layerId) : undefined;

  return <div className="editor-panel">
    <div className="scene-tabs" role="group" aria-label="讲解步骤">
      {config.scenes.map((item, position) => <span key={item.id} className={`scene-tab${item.id === scene.id ? ' is-current' : ''}`}>
        <button type="button" onClick={() => onSelectScene(item.id)}>{position + 1}. {item.label || '未命名'}</button>
        <button type="button" aria-label="上移" disabled={position === 0} onClick={() => onMoveScene(item.id, -1)}>↑</button>
        <button type="button" aria-label="下移" disabled={position === config.scenes.length - 1} onClick={() => onMoveScene(item.id, 1)}>↓</button>
        <button type="button" aria-label="删除" onClick={() => onRemoveScene(item.id)}>×</button>
      </span>)}
      <button type="button" className="button compact" onClick={onAddScene}>+ 步骤</button>
    </div>

    <details className="direct-lab">
      <summary>本课程直接进入实操</summary>
      {clearConfirm
        ? <div className="direct-lab-body">
          <p className="small-note">确认后会移除全部 {config.scenes.length} 个讲解步骤，学生进入课程后直接到 RustGIS。</p>
          <button type="button" className="button compact" onClick={() => {
            update((current) => ({
              ...current,
              scenes: [],
              stages: current.stages.map(({ reviewSceneId: _removed, ...stage }) => stage),
            }));
            onSelectScene('');
            setClearConfirm(false);
          }}>确认清空讲解</button>
          <button type="button" className="text-button" onClick={() => setClearConfirm(false)}>取消</button>
        </div>
        : <div className="direct-lab-body">
          <p className="small-note">当前有 {config.scenes.length} 个讲解步骤。若这门课不需要讲解，可以清空后直接进入实操。</p>
          <button type="button" className="button compact" onClick={() => setClearConfirm(true)}>清空讲解步骤</button>
        </div>}
    </details>

    <div className="form-grid">
      <Field label="导航短标题"><input value={scene.label} maxLength={60} onFocus={() => onFocusArea?.('scene-label')} onChange={(event) => patchScene(update, scene, (item) => ({ ...item, label: event.currentTarget.value }))} /></Field>
      <Field label="讲解标题"><input value={scene.title} maxLength={120} onFocus={() => onFocusArea?.('scene-title')} onChange={(event) => patchScene(update, scene, (item) => ({ ...item, title: event.currentTarget.value }))} /></Field>
    </div>
    <Field label="正文"><textarea rows={4} value={scene.body} onFocus={() => onFocusArea?.('scene-body')} onChange={(event) => patchScene(update, scene, (item) => ({ ...item, body: event.currentTarget.value }))} /></Field>
    <Field label="本步骤的问题（会加粗显示）"><input value={scene.question ?? ''} onFocus={() => onFocusArea?.('scene-question')} onChange={(event) => patchScene(update, scene, (item) => ({ ...item, question: event.currentTarget.value || undefined }))} /></Field>
    <Field label="观察提示"><textarea rows={2} value={scene.observation ?? ''} onFocus={() => onFocusArea?.('scene-observation')} onChange={(event) => patchScene(update, scene, (item) => ({ ...item, observation: event.currentTarget.value || undefined }))} /></Field>

    <h3 className="panel-title">地图配置</h3>
    <fieldset className="check-list" onFocus={() => onFocusArea?.('scene-layers')}>
      <legend>本步骤包含的图层</legend>
      {!layerOptions.length && <p className="small-note">先到第一步上传数据。</p>}
      {layerOptions.map((layer) => {
        const ref = scene.map.layers.find((item) => item.id === layer.id);
        return <div className="layer-toggle" key={layer.id}>
          <label className="inline-check">
            <input type="checkbox" checked={!!ref} onChange={(event) => {
              const include = event.currentTarget.checked;
              patchScene(update, scene, (item) => ({
                ...item,
                map: {
                  ...item.map,
                  layers: include
                    ? [...item.map.layers, { id: layer.id, visible: true }]
                    : item.map.layers.filter((entry) => entry.id !== layer.id),
                  focus: include ? item.map.focus : (item.map.focus ?? []).filter((entry) => entry.layerId !== layer.id),
                  labels: include ? item.map.labels : (item.map.labels ?? []).filter((entry) => entry.feature.layerId !== layer.id),
                },
              }));
            }} />
            {layer.name}
          </label>
          {ref && <label className="inline-check">
            <input type="checkbox" aria-label={`${layer.name} 初始显示`} checked={ref.visible} onChange={(event) => {
              const visible = event.currentTarget.checked;
              patchScene(update, scene, (item) => ({
                ...item,
                map: { ...item.map, layers: item.map.layers.map((entry) => (entry.id === layer.id ? { ...entry, visible } : entry)) },
              }));
            }} />
            初始显示
          </label>}
        </div>;
      })}
    </fieldset>

    <div className="panel-actions">
      <button type="button" className="button compact" onClick={onFitBounds} disabled={!resolved.list.length}>适配本步骤数据范围</button>
      <button type="button" className="button compact" onClick={onSaveView} disabled={!mapStatus.ready || mapStatus.failed}>保存当前讲解视野</button>
      <button type="button" className="button compact" onClick={onRestoreView} disabled={!hasSavedBounds}>恢复已保存视野</button>
    </div>
    {mapStatus.failed && <p className="small-note">备用地图模式下不能保存视野；请恢复交互地图后再试。</p>}
    <p className="small-note">「适配本步骤数据范围」按本步骤引用的全部图层计算，包括初始隐藏的图层。保存的视野按地图可见范围记录，重新选中本步骤时恢复。</p>

    <div className="panel-actions">
      <button type="button" className={`button compact${picking ? ' primary' : ''}`} onClick={() => onPicking(!picking)} disabled={!mapStatus.ready || mapStatus.failed}>
        {picking ? '结束选取重点对象' : '选取重点对象'}
      </button>
      <span className="small-note">{picking ? '在右侧地图点击对象加入或移出；重叠时会出现候选列表。' : '也可以从下面的列表中选择。'}</span>
    </div>

    {!!focus.length && <ul className="layer-list compact-list">
      {focus.map((ref) => {
        const layer = resolved.map.get(ref.layerId);
        const feature = layer ? findFeature(layer, ref.featureId) : null;
        const label = labels.find((item) => refKey(item.feature) === refKey(ref));
        const fields = layer?.fields ?? [];
        return <li key={refKey(ref)} className="layer-row">
          <div className="layer-main">
            <span>{layer?.name ?? ref.layerId} · {feature ? displayName(feature) : String(ref.featureId)}</span>
            <button type="button" className="text-button" onClick={() => patchScene(update, scene, (item) => ({
              ...item,
              map: {
                ...item.map,
                focus: (item.map.focus ?? []).filter((entry) => refKey(entry) !== refKey(ref)),
                labels: (item.map.labels ?? []).filter((entry) => refKey(entry.feature) !== refKey(ref)),
              },
            }))}>移除</button>
          </div>
          <label className="inline-check">
            <input type="checkbox" checked={!!label} disabled={!fields.length} onChange={(event) => {
              const next = event.currentTarget.checked;
              patchScene(update, scene, (item) => ({
                ...item,
                map: {
                  ...item.map,
                  labels: next
                    ? [...(item.map.labels ?? []), { feature: ref, field: fields.find((field) => field.name === 'name')?.name ?? fields[0]?.name ?? 'name' }]
                    : (item.map.labels ?? []).filter((entry) => refKey(entry.feature) !== refKey(ref)),
                },
              }));
            }} />显示标注
          </label>
          {label && <select aria-label="标注字段" value={label.field} onChange={(event) => {
            const field = event.currentTarget.value;
            patchScene(update, scene, (item) => ({
              ...item,
              map: { ...item.map, labels: (item.map.labels ?? []).map((entry) => (refKey(entry.feature) === refKey(ref) ? { ...entry, field } : entry)) },
            }));
          }}>{fields.map((field) => <option key={field.name} value={field.name}>{field.name}</option>)}</select>}
        </li>;
      })}
    </ul>}

    {!!layerOptions.length && <details className="add-focus">
      <summary>从图层要素列表中选择重点对象</summary>
      {layerOptions.map((source) => {
        const layer = resolved.map.get(source.id);
        if (!layer) return null;
        return <div key={source.id} className="focus-source">
          <b>{layer.name}</b>
          <div className="focus-choices">
            {layer.features.slice(0, 120).map((feature) => {
              const ref = { layerId: source.id, featureId: feature.id };
              const checked = focus.some((entry) => refKey(entry) === refKey(ref));
              return <label key={String(feature.id)} className="inline-check">
                <input type="checkbox" checked={checked} onChange={() => {
                  patchScene(update, scene, (item) => ({
                    ...item,
                    map: {
                      ...item.map,
                      focus: checked ? (item.map.focus ?? []).filter((entry) => refKey(entry) !== refKey(ref)) : [...(item.map.focus ?? []), ref],
                      labels: checked ? (item.map.labels ?? []).filter((entry) => refKey(entry.feature) !== refKey(ref)) : item.map.labels,
                    },
                  }));
                }} />{displayName(feature)}
              </label>;
            })}
          </div>
          {layer.features.length > 120 && <p className="small-note">只列出前 120 个要素，请在地图上点选其余对象。</p>}
        </div>;
      })}
    </details>}

    <div className="form-grid">
      <Field label="重点面填充">
        <select value={scene.map.fillPattern ?? 'solid'} onChange={(event) => patchScene(update, scene, (item) => ({ ...item, map: { ...item.map, fillPattern: event.currentTarget.value as 'solid' | 'hatch' } }))}>
          <option value="solid">实色</option><option value="hatch">斜线纹理</option>
        </select>
      </Field>
      <Field label="步骤切换">
        <select value={scene.transition ?? 'smooth'} onChange={(event) => patchScene(update, scene, (item) => ({ ...item, transition: event.currentTarget.value as 'smooth' | 'instant' }))}>
          <option value="smooth">平滑过渡（800 ms）</option><option value="instant">直接切换</option>
        </select>
      </Field>
    </div>

    <h3 className="panel-title">教学属性表</h3>
    <label className="inline-check" onFocus={() => onFocusArea?.('scene-table')}><input type="checkbox" checked={!!table} onChange={(event) => {
      patchScene(update, scene, (item) => ({
        ...item,
        table: event.currentTarget.checked
          ? { layerId: resolved.list[0]?.id ?? layerOptions[0]?.id ?? '', featureIds: [], fields: [] }
          : undefined,
      }));
    }} />在本步骤显示教学属性表</label>

    {table && tableLayer && <>
      <Field label="表格图层">
        <select value={table.layerId} onChange={(event) => {
          const layerId = event.currentTarget.value;
          patchScene(update, scene, (item) => ({ ...item, table: { layerId, featureIds: [], fields: [] } }));
        }}>{resolved.list.map((layer) => <option key={layer.id} value={layer.id}>{layer.name}</option>)}</select>
      </Field>
      <div className="table-config">
        <div>
          <b>勾选记录</b>
          <div className="scroll-box">
            {tableLayer.features.slice(0, 200).map((feature) => {
              const id = feature.id;
              const checked = table.featureIds.some((entry) => refKey({ layerId: table.layerId, featureId: entry }) === refKey({ layerId: table.layerId, featureId: id }));
              return <label key={String(id)} className="inline-check">
                <input type="checkbox" checked={checked} onChange={() => {
                  patchScene(update, scene, (item) => ({
                    ...item,
                    table: {
                      ...item.table!,
                      featureIds: checked ? item.table!.featureIds.filter((entry) => refKey({ layerId: table.layerId, featureId: entry }) !== refKey({ layerId: table.layerId, featureId: id })) : [...item.table!.featureIds, id],
                    },
                  }));
                }} />{displayName(feature)}
              </label>;
            })}
          </div>
        </div>
        <div>
          <b>勾选属性字段</b>
          <div className="scroll-box">
            {tableLayer.fields.map((field) => <label key={field.name} className="inline-check">
              <input type="checkbox" checked={table.fields.includes(field.name)} onChange={() => {
                patchScene(update, scene, (item) => ({
                  ...item,
                  table: {
                    ...item.table!,
                    fields: table.fields.includes(field.name) ? item.table!.fields.filter((entry) => entry !== field.name) : [...item.table!.fields, field.name],
                  },
                }));
              }} />{field.name}
            </label>)}
            {!tableLayer.fields.length && <p className="small-note">该图层没有属性字段。</p>}
          </div>
        </div>
      </div>
      <b>待计算列</b>
      {(table.pendingFields ?? []).map((field, position) => <div key={position} className="pending-row">
        <input aria-label="待计算字段名" value={field.name} onChange={(event) => {
          const name = event.currentTarget.value;
          patchScene(update, scene, (item) => ({ ...item, table: { ...item.table!, pendingFields: item.table!.pendingFields!.map((entry, at) => (at === position ? { ...entry, name } : entry)) } }));
        }} />
        <input aria-label="待计算展示名" value={field.label} onChange={(event) => {
          const label = event.currentTarget.value;
          patchScene(update, scene, (item) => ({ ...item, table: { ...item.table!, pendingFields: item.table!.pendingFields!.map((entry, at) => (at === position ? { ...entry, label } : entry)) } }));
        }} />
        <button type="button" className="text-button" onClick={() => {
          patchScene(update, scene, (item) => ({ ...item, table: { ...item.table!, pendingFields: item.table!.pendingFields!.filter((_, at) => at !== position) } }));
        }}>删除</button>
      </div>)}
      <button type="button" className="button compact" onClick={() => {
        patchScene(update, scene, (item) => ({ ...item, table: { ...item.table!, pendingFields: [...(item.table!.pendingFields ?? []), { name: 'area_km2', label: '面积（km²）' }] } }));
      }}>添加待计算列</button>
    </>}
    {table && !tableLayer && <p className="feedback">表格引用的图层还没有有效数据。</p>}
  </div>;
}

/* ----------------------------------------------------------------- stage */

export type StagePanelProps = {
  config: CourseConfig;
  resolved: Resolved;
  stageIndex: number;
  onSelectStage: (index: number) => void;
  update: Update;
  onAddStage: () => void;
  onRemoveStage: (index: number) => void;
  onMoveStage: (index: number, delta: number) => void;
  onSetView: () => void;
  onClearView: () => void;
  mapStatus: { ready: boolean; failed: boolean };
  onFocusArea?: (area: EditorFocusArea) => void;
};

function patchStage(update: Update, index: number, change: (stage: Stage) => Stage) {
  update((config) => ({ ...config, stages: config.stages.map((item, at) => (at === index ? change(item) : item)) }));
}

export function StagePanel({
  config, resolved, stageIndex, onSelectStage, update, onAddStage, onRemoveStage, onMoveStage, onSetView, onClearView, mapStatus, onFocusArea,
}: StagePanelProps) {
  const stage = config.stages[Math.min(stageIndex, config.stages.length - 1)];
  if (!stage) {
    return <div className="editor-panel">
      <p className="small-note">还没有实操关卡。每个关卡会在 RustGIS 里从自己的初始状态开始。</p>
      <button type="button" className="button primary" onClick={onAddStage}>添加实操关卡</button>
    </div>;
  }
  const index = config.stages.indexOf(stage);

  return <div className="editor-panel">
    <div className="scene-tabs" role="group" aria-label="实操关卡">
      {config.stages.map((item, position) => <span key={position} className={`scene-tab${position === index ? ' is-current' : ''}`}>
        <button type="button" onClick={() => onSelectStage(position)}>{position + 1}. {item.title || '未命名关卡'}</button>
        <button type="button" aria-label="上移" disabled={position === 0} onClick={() => onMoveStage(position, -1)}>↑</button>
        <button type="button" aria-label="下移" disabled={position === config.stages.length - 1} onClick={() => onMoveStage(position, 1)}>↓</button>
        <button type="button" aria-label="删除" onClick={() => onRemoveStage(position)}>×</button>
      </span>)}
      <button type="button" className="button compact" onClick={onAddStage}>+ 关卡</button>
    </div>

    <p className="small-note">每关从自己的初始状态开始，与上一关互不影响。</p>
    <Field label="任务标题"><input value={stage.title} maxLength={100} onFocus={() => onFocusArea?.('stage-title')} onChange={(event) => patchStage(update, index, (item) => ({ ...item, title: event.currentTarget.value }))} /></Field>
    <Field label="任务正文"><textarea rows={3} value={stage.body} onFocus={() => onFocusArea?.('stage-body')} onChange={(event) => patchStage(update, index, (item) => ({ ...item, body: event.currentTarget.value }))} /></Field>

    <h3 className="panel-title">操作提示</h3>
    {stage.steps.map((step, position) => <div key={position} className="pending-row" onFocus={() => onFocusArea?.('stage-hints')}>
      <input aria-label={`提示 ${position + 1}`} value={step} onChange={(event) => {
        const value = event.currentTarget.value;
        patchStage(update, index, (item) => ({ ...item, steps: item.steps.map((entry, at) => (at === position ? value : entry)) }));
      }} />
      <button type="button" className="text-button" onClick={() => patchStage(update, index, (item) => ({ ...item, steps: item.steps.filter((_, at) => at !== position) }))}>删除</button>
    </div>)}
    <button type="button" className="button compact" onClick={() => patchStage(update, index, (item) => ({ ...item, steps: [...item.steps, ''] }))}>添加提示</button>

    <h3 className="panel-title">本关图层与初始显隐</h3>
    {config.layers.map((layer) => {
      const ref = stage.layers.find((item) => item.id === layer.id);
      return <div key={layer.id} className="layer-row" onFocus={() => onFocusArea?.('stage-layers')}>
        <label className="inline-check">
          <input type="checkbox" checked={!!ref} onChange={(event) => {
            patchStage(update, index, (item) => ({
              ...item,
              layers: event.currentTarget.checked ? [...item.layers, { id: layer.id, visible: true }] : item.layers.filter((entry) => entry.id !== layer.id),
            }));
          }} />{resolved.map.get(layer.id)?.name ?? layer.name}
        </label>
        {ref && <label className="inline-check">
          <input type="checkbox" checked={ref.visible} onChange={(event) => {
            const visible = event.currentTarget.checked;
            patchStage(update, index, (item) => ({ ...item, layers: item.layers.map((entry) => (entry.id === layer.id ? { ...entry, visible } : entry)) }));
          }} />初始显示
        </label>}
      </div>;
    })}

    <h3 className="panel-title">完成方式</h3>
    <div className="check-list" role="radiogroup" aria-label="完成方式" onFocus={() => onFocusArea?.('stage-query')}>
      <label className="inline-check">
        <input type="radio" name={`stage-mode-${index}`} checked={!stage.attributeQuery} onChange={() => patchStage(update, index, (item) => {
          const { attributeQuery: _removed, ...rest } = item;
          return rest;
        })} />手动确认（学生点「我已完成这一步」）
      </label>
      <label className="inline-check">
        <input type="radio" name={`stage-mode-${index}`} checked={!!stage.attributeQuery} onChange={() => patchStage(update, index, (item) => (
          item.attributeQuery ? item : { ...item, attributeQuery: { layerId: item.layers[0]?.id ?? '', where: '', expectedFeatureIds: [] } }
        ))} />检查属性查询结果
      </label>
    </div>

    {stage.attributeQuery && (() => {
      const query = stage.attributeQuery;
      const layer = resolved.map.get(query.layerId);
      const source = config.layers.find((item) => item.id === query.layerId);
      const fields = layer?.fields ?? [];
      const features = layer?.features ?? [];
      const change = (next: Partial<typeof query>) => patchStage(update, index, (item) => ({ ...item, attributeQuery: { ...query, ...next } }));
      return <>
        <Field label="查询图层" hint="只列出本关包含的数据图层。切换图层会清空预期对象，SQL 条件保留。">
          <select value={query.layerId} onChange={(event) => change({ layerId: event.currentTarget.value, expectedFeatureIds: [] })}>
            {!stage.layers.length && <option value="">先勾选本关图层</option>}
            {stage.layers.map((ref) => <option key={ref.id} value={ref.id}>{resolved.map.get(ref.id)?.name ?? ref.id}</option>)}
          </select>
        </Field>
        <p><b>字段与示例值</b></p>
        {fields.length
          ? <ul className="query-fields small-note">{fields.map((field) => <li key={field.name}>
            <code>{field.name}</code> · {field.type} · 示例：{sampleValues(layer, field.name)}
          </li>)}</ul>
          : <p className="small-note">该图层还没有可读字段；请确认数据已上传。</p>}
        <Field label="SQL 条件" hint={`这是 WHERE 子句的条件，只填条件；文本值用英文单引号；最多 ${MAX_QUERY_TEXT} 个字符。`}>
          <textarea rows={3} maxLength={MAX_QUERY_TEXT} value={query.where} placeholder="例如：priority = 3" onChange={(event) => change({ where: event.currentTarget.value })} />
        </Field>
        <p><b>预期选中对象（{query.expectedFeatureIds.length}）</b></p>
        {features.length ? <div className="scroll-box">
          {features.map((feature) => {
            const checked = query.expectedFeatureIds.some((id) => idKey(id) === idKey(feature.id));
            return <label key={idKey(feature.id)} className="inline-check">
              <input type="checkbox" checked={checked} disabled={!checked && query.expectedFeatureIds.length >= MAX_QUERY_OBJECTS} onChange={() => change({
                expectedFeatureIds: checked
                  ? query.expectedFeatureIds.filter((id) => idKey(id) !== idKey(feature.id))
                  : [...query.expectedFeatureIds, feature.id],
              })} />{displayName(feature)}
            </label>;
          })}
        </div> : <p className="small-note">图层数据可用后，这里会列出可勾选的对象。</p>}
        <p className="small-note">最多选择 {MAX_QUERY_OBJECTS} 个对象。</p>
        {source && <p className="small-note">预期对象按原始 GeoJSON ID 保存；字段或表格的显示顺序不影响检查。</p>}
      </>;
    })()}

    <h3 className="panel-title">初始地图视野</h3>
    <p className="small-note">
      {stage.view
        ? `中心 ${stage.view.center[0].toFixed(5)}, ${stage.view.center[1].toFixed(5)} · ${stage.view.metersPerPixel.toFixed(2)} 米/像素`
        : '尚未设置：进入本关时自动适配本关图层范围。'}
    </p>
    <div className="panel-actions">
      <button type="button" className="button compact" onClick={onSetView} disabled={!mapStatus.ready || mapStatus.failed}>设为本关初始视野</button>
      <button type="button" className="button compact" onClick={onClearView} disabled={!stage.view}>清除</button>
    </div>

    <Field label="从本关返回讲解时对应场景">
      <select value={stage.reviewSceneId ?? ''} onChange={(event) => patchStage(update, index, (item) => {
        const value = event.currentTarget.value;
        const { reviewSceneId: _ignored, ...rest } = item;
        return value ? { ...rest, reviewSceneId: value } : rest;
      })}>
        <option value="">未指定（回到上次查看的场景）</option>
        {config.scenes.map((scene) => <option key={scene.id} value={scene.id}>{scene.label || scene.title || scene.id}</option>)}
      </select>
    </Field>
  </div>;
}

/* ---------------------------------------------------------------- review */

export type ReviewPanelProps = {
  config: CourseConfig;
  problems: Problem[];
  packageSize: number;
  onJump: (problem: Problem) => void;
  onPreview: () => void;
  previewing: boolean;
  saving: boolean;
  onSave: () => void;
  savedId: string;
  error: string;
};

export function ReviewPanel({ config, problems, packageSize, onJump, onPreview, previewing, saving, onSave, savedId, error }: ReviewPanelProps) {
  const blocking = problems.length > 0;
  return <div className="editor-panel">
    <div className="summary-grid">
      <div><b>{config.layers.length}</b><span>数据图层</span></div>
      <div><b>{config.scenes.length}</b><span>讲解步骤</span></div>
      <div><b>{config.stages.length}</b><span>实操关卡</span></div>
      <div><b>{bytes(packageSize)}</b><span>配置与数据总大小</span></div>
    </div>
    <p className="small-note">数据来源：{config.attribution || '未填写'}</p>

    <div className="panel-actions">
      <button type="button" className="button compact" onClick={onPreview}>{previewing ? '收起从头预览' : '从头预览讲解'}</button>
    </div>

    <h3 className="panel-title">检查结果（{blocking ? `${problems.length} 项待处理` : '全部通过'}）</h3>
    {!blocking && <p role="status">结构与引用检查通过，可以保存到课程目录。</p>}
    <ul className="problem-list">
      {problems.map((problem, index) => <li key={index}>
        <button type="button" className="problem" onClick={() => onJump(problem)}>
          <b>{problem.category}</b><span>{problem.message}</span><em>去修改</em>
        </button>
      </li>)}
    </ul>

    <div className="panel-actions">
      <button type="button" className="button primary" disabled={blocking || saving} onClick={onSave}>{saving ? '正在保存…' : '保存到课程目录'}</button>
      {savedId && <a className="button" href={`#/course/${savedId}`}>打开课程</a>}
    </div>
    {savedId && <p role="status">已保存。学生端入口已出现在课程目录。</p>}
    {error && <p className="feedback" role="alert">{error}</p>}
  </div>;
}
