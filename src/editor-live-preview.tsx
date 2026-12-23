import type { CourseConfig } from './custom-course';
import type { Resolved } from './editor-types';
import type { LessonScene } from './scene-types';

export type EditorFocusArea =
  | 'course-info'
  | 'layers'
  | 'scene-label'
  | 'scene-title'
  | 'scene-body'
  | 'scene-question'
  | 'scene-observation'
  | 'scene-layers'
  | 'scene-focus'
  | 'scene-labels'
  | 'scene-table'
  | 'stage-title'
  | 'stage-body'
  | 'stage-hints'
  | 'stage-layers'
  | 'stage-query'
  | null;

const IMPACT_HINTS: Record<Exclude<EditorFocusArea, null>, string> = {
  'course-info': '正在编辑课程标题/署名 → 显示在课程目录、学习页顶部与地图右下角署名栏',
  layers: '正在调整图层顺序与名称 → 决定地图从底到顶的叠放顺序，以及图例和 RustGIS 图层面板名称',
  'scene-label': '正在编辑「导航短标题」 → 实时更新右侧学生端顶部步骤胶囊按钮文字',
  'scene-title': '正在编辑「讲解标题」 → 实时更新右侧学生端讲解卡大标题',
  'scene-body': '正在编辑「正文」 → 实时更新右侧学生端讲解卡主段落',
  'scene-question': '正在编辑「本步骤的问题」 → 以加粗引导句显示在学生端讲解卡中',
  'scene-observation': '正在编辑「观察提示」 → 显示在学生端讲解卡底部的提示条中',
  'scene-layers': '正在配置「本步地图图层」 → 即时控制下方地图中各图层的显示或隐藏',
  'scene-focus': '正在配置「重点对象 / 填充样式」 → 在下方地图中高亮强调指定要素并淡化其余要素',
  'scene-labels': '正在配置「地图标注」 → 在下方地图高亮对象上方弹出文字标签',
  'scene-table': '正在配置「教学属性表」 → 在下方地图底部展示可与地图互相点击联动的属性表',
  'stage-title': '正在编辑「任务标题」 → 显示在 RustGIS 实操任务卡顶部（切换到「任务卡」可见）',
  'stage-body': '正在编辑「任务正文」 → 显示在实操任务卡的核心任务说明区',
  'stage-hints': '正在编辑「操作提示」 → 折叠在实操任务卡的「查看操作提示」分步列表中',
  'stage-layers': '正在配置「本关图层与初始视野」 → 决定学生进入 RustGIS 时看到哪些图层与初始范围',
  'stage-query': '正在配置「SQL 属性查询检查」 → 学生按条件选出对应对象后，系统自动核对放行',
};

const GEOM_LABELS: Record<string, string> = {
  Polygon: '面',
  Polyline: '线',
  Point: '点',
};

export function EditorImpactBanner({ area }: { area: EditorFocusArea }) {
  if (!area) return null;
  return (
    <div className="editor-impact-banner" role="status" aria-live="polite">
      <span className="impact-dot" aria-hidden="true" />
      <span>{IMPACT_HINTS[area]}</span>
    </div>
  );
}

/** Step 0 数据预览顶部：实时展示图层叠放顺序（底 → 顶）、几何类型与属性字段。 */
export function LiveDataSummaryBar({
  config,
  resolved,
  activeField,
}: {
  config: CourseConfig;
  resolved: Resolved;
  activeField: EditorFocusArea;
}) {
  if (!resolved.list.length) return null;
  const highlight = activeField === 'layers' || activeField === 'course-info';
  return (
    <div className={highlight ? 'live-data-summary is-highlighted' : 'live-data-summary'} aria-label="实时图层结构预览">
      <div className="live-preview-bar-head">
        <span className="eyebrow">实时图层结构（自底向上叠放）</span>
        <span className="status-chip">{config.title || '未命名课程'} · {resolved.list.length} 层</span>
      </div>
      <div className="live-layer-pills">
        {config.layers.map((source, index) => {
          const layer = resolved.map.get(source.id);
          if (!layer) return null;
          const geomTag = GEOM_LABELS[layer.geometry] ?? layer.geometry;
          const fields = layer.fields.slice(0, 4).map((f) => f.name).join(', ');
          return (
            <div key={source.id} className={`live-layer-pill geom-${layer.geometry.toLowerCase()}`}>
              <span className="live-layer-order">{index + 1}</span>
              <strong>{layer.name}</strong>
              <span className="live-layer-meta">{geomTag} · {layer.features.length}</span>
              {fields && <span className="live-layer-fields" title={layer.fields.map((f) => f.name).join(', ')}>字段：{fields}{layer.fields.length > 4 ? '…' : ''}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Step 1 概念讲解右侧顶部：学生端讲解卡实时预览（与下方地图同级，不触发地图重挂载）。 */
export function LiveSceneCardPreview({
  scenes,
  scene,
  activeField,
  onSelectScene,
}: {
  scenes: LessonScene[];
  scene: LessonScene;
  activeField: EditorFocusArea;
  onSelectScene: (id: string) => void;
}) {
  const index = Math.max(0, scenes.findIndex((item) => item.id === scene.id));
  const hl = (area: EditorFocusArea) => (activeField === area ? ' live-hl' : '');

  return (
    <section className="live-scene-card" aria-label="学生端讲解卡实时预览">
      <div className="live-preview-bar-head">
        <span className="eyebrow">学生端讲解卡 · 实时预览</span>
        <span className="status-chip">步骤 {index + 1} / {scenes.length}</span>
      </div>

      <div className={`live-scene-nav${hl('scene-label')}`} data-preview-slot="scene-label">
        {scenes.map((item, i) => (
          <button
            key={item.id}
            type="button"
            aria-label={`预览步骤 ${i + 1}：${item.label || '未命名步骤'}`}
            className={item.id === scene.id ? 'live-scene-pill is-current' : 'live-scene-pill'}
            onClick={() => onSelectScene(item.id)}
          >
            {i + 1}. {item.label || '未命名步骤'}
          </button>
        ))}
      </div>

      <div className={`live-scene-title${hl('scene-title')}`} data-preview-slot="scene-title">
        {scene.title || <span className="live-placeholder">（在左侧填写「讲解标题」，这里会即时显示）</span>}
      </div>

      <p className={`live-scene-body${hl('scene-body')}`} data-preview-slot="scene-body">
        {scene.body || <span className="live-placeholder">（在左侧填写「正文」，向学生解释这一步的地图现象）</span>}
      </p>

      {(scene.question || activeField === 'scene-question') && (
        <p className={`live-scene-question${hl('scene-question')}`} data-preview-slot="scene-question">
          <strong>{scene.question || '（可选）填写本步骤的问题，将以加粗引导句呈现在这里'}</strong>
        </p>
      )}

      {(scene.observation || activeField === 'scene-observation') && (
        <p className={`live-scene-observation${hl('scene-observation')}`} data-preview-slot="scene-observation">
          <span className="live-obs-badge">观察提示</span>
          <span>{scene.observation || '（可选）填写观察提示，提醒学生先看哪里、怎么点表格'}</span>
        </p>
      )}
    </section>
  );
}
