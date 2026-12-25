import { useEffect, useMemo, useRef, useState } from 'react';
import type { CourseConfig, Stage } from './custom-course';
import {
  courseConfigToJson, importCourse, MAX_PACKAGE, readCourses, resolveCourseData, saveCourses, stabilizeColorSlots, validateCourseConfig, validatePackageSize,
} from './custom-course';
import {
  bboxOfLayers, deriveLegend, refKey, resToZoom, sceneCameraOf, zoomToRes,
} from './scene-data';
import type { FeatureRef, LessonScene, SceneCamera, SceneMapHandle } from './scene-types';
import SceneMap from './scene-map';
import { LessonView } from './lesson-view';
import { AdvancedJson } from './editor-json';
import { AuthorGuide } from './author-guide';
import { DataPanel, ReviewPanel, ScenePanel, StagePanel } from './editor-panels';
import { sampleCourse } from './editor-sample';
import { earthShowcaseConfig } from './earth-custom-showcase';
import {
  EditorImpactBanner,
  LiveDataSummaryBar,
  LiveSceneCardPreview,
  type EditorFocusArea,
} from './editor-live-preview';
import {
  STEP_TITLES, collectProblems, emptyConfig, emptyScene, emptyStage, maxSuffix, serialize,
  type Draft, type Problem, type Resolved, type Upload,
} from './editor-types';

function problemText(problem: unknown) {
  return problem instanceof SyntaxError ? '不是有效的 JSON，请检查引号、逗号和括号。'
    : problem instanceof Error ? problem.message : '读取失败。';
}

function withoutLayer(scene: LessonScene, layerId: string): LessonScene {
  return {
    ...scene,
    map: {
      ...scene.map,
      layers: scene.map.layers.filter((ref) => ref.id !== layerId),
      focus: scene.map.focus?.filter((ref) => ref.layerId !== layerId),
      labels: scene.map.labels?.filter((label) => label.feature.layerId !== layerId),
    },
    ...(scene.table?.layerId === layerId ? { table: undefined } : {}),
  };
}

function TaskPreview({ stage, names, activeField }: { stage: Stage; names: Map<string, string>; activeField?: EditorFocusArea }) {
  const [open, setOpen] = useState(false);
  const hl = (area: EditorFocusArea) => (activeField === area ? ' live-hl' : '');
  return <article className="task-card preview-task">
    <div className="task-header"><span className="eyebrow">任务卡预览</span></div>
    <h1 className={hl('stage-title').trim() || undefined}>{stage.title || '未命名关卡'}</h1>
    <p className={hl('stage-body').trim() || undefined}>{stage.body || '还没有填写任务正文。'}</p>
    {!!stage.steps.length && <div className={`task-section${hl('stage-hints')}`}>
      <div className="task-section-heading"><h2>操作步骤</h2>
        <button type="button" className="text-button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '收起操作提示' : '查看操作提示'}</button>
      </div>
      {open && <ol className="hints">{stage.steps.map((step, index) => <li key={index}>{step || '（空提示）'}</li>)}</ol>}
    </div>}
    {stage.attributeQuery && <div className={`task-section query-example${hl('stage-query')}`}>
      <h2>查询条件（SQL WHERE 子句）</h2>
      <pre><code>{stage.attributeQuery.where || '（尚未填写条件）'}</code></pre>
      <p>图层：{names.get(stage.attributeQuery.layerId) ?? stage.attributeQuery.layerId} · 预期选中 {stage.attributeQuery.expectedFeatureIds.length} 个对象</p>
      <p className="small-note">手动路径：主页 › 选择 › 按属性选择，新建选择。学生端提供「打开按属性查询」与「检查选择结果」。预览不执行查询，不创建进度。</p>
    </div>}
    <div className={`task-section${hl('stage-layers')}`}><h2>本关图层</h2>
      <ul className="preview-layers">{stage.layers.map((ref) => <li key={ref.id}>
        <span>{names.get(ref.id) ?? ref.id}</span><span className="status-chip">{ref.visible ? '初始显示' : '初始隐藏'}</span>
      </li>)}</ul>
    </div>
  </article>;
}

type Props = { initial?: Draft; onExit: () => void };

export default function CourseEditor({ initial, onExit }: Props) {
  const start = useRef<Draft>(initial ?? { config: emptyConfig(), uploads: new Map<string, Upload>() }).current;
  const [draft, setDraft] = useState<Draft>(start);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const [step, setStep] = useState(0);
  const [furthestStep, setFurthestStep] = useState(0);
  const [sceneId, setSceneId] = useState(() => start.config.scenes[0]?.id ?? '');
  const [stageIndex, setStageIndex] = useState(0);
  const [stageTab, setStageTab] = useState<'map' | 'task'>('map');
  const [picking, setPicking] = useState(false);
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [savedId, setSavedId] = useState('');
  const [mapStatus, setMapStatus] = useState({ ready: false, failed: false });
  const [previewing, setPreviewing] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [samplePrompt, setSamplePrompt] = useState<'campus' | 'earth' | null>(null);
  const [activeField, setActiveField] = useState<EditorFocusArea>(null);
  const [jsonOpen, setJsonOpen] = useState(false);
  const [jsonText, setJsonText] = useState(() => serialize(start.config));
  const [jsonError, setJsonError] = useState('');
  const [jsonDirty, setJsonDirty] = useState(false);
  const [dataRevision, setDataRevision] = useState(0);

  const lastValid = useRef(start.config);
  const mapHandle = useRef<SceneMapHandle>(null);
  const layerCounter = useRef(maxSuffix(start.config.layers.map((layer) => layer.id), 'layer') + 1);
  const sceneCounter = useRef(maxSuffix(start.config.scenes.map((scene) => scene.id), 'scene') + 1);

  const files = useMemo(() => new Map([...draft.uploads].map(([name, upload]) => [name, upload.data] as const)), [draft.uploads]);
  const resolvedData = useMemo(() => resolveCourseData(draft.config, files), [draft.config, files]);
  const resolved: Resolved = useMemo(() => ({
    map: resolvedData.layers,
    list: [...resolvedData.layers.values()],
    missing: resolvedData.missingFiles,
    errors: resolvedData.dataErrors,
    refErrors: resolvedData.refErrors,
  }), [resolvedData]);
  const configText = useMemo(() => serialize(draft.config), [draft.config]);
  const packageError = useMemo(() => {
    try { validatePackageSize(configText, [...draft.uploads.values()]); return ''; }
    catch (problem) { return problemText(problem); }
  }, [configText, draft.uploads]);
  const packageSize = useMemo(
    () => new Blob([configText]).size + [...draft.uploads.values()].reduce((size, upload) => size + upload.size, 0),
    [configText, draft.uploads],
  );
  const problems = useMemo(() => collectProblems(draft, resolved, packageError), [draft, resolved, packageError]);
  const stepProblems = problems.filter((problem) => problem.step === step);

  const config = draft.config;
  const activeScene = config.scenes.find((scene) => scene.id === sceneId) ?? config.scenes[0];
  const activeStage = config.stages[Math.min(stageIndex, Math.max(config.stages.length - 1, 0))];
  const bottomInset = config.scenes.some((scene) => scene.table) ? 180 : 0;

  useEffect(() => {
    if (!config.scenes.some((scene) => scene.id === sceneId)) setSceneId(config.scenes[0]?.id ?? '');
  }, [config.scenes, sceneId]);
  useEffect(() => {
    if (stageIndex > Math.max(config.stages.length - 1, 0)) setStageIndex(Math.max(config.stages.length - 1, 0));
  }, [config.stages.length, stageIndex]);
  useEffect(() => { setMapStatus({ ready: false, failed: false }); }, [step]);
  useEffect(() => { window.scrollTo(0, 0); }, [step]);
  useEffect(() => { setFurthestStep((previous) => Math.max(previous, step)); }, [step]);

  // Form edits are the source of truth; JSON text follows unless it is being edited.
  useEffect(() => { if (!jsonDirty) setJsonText(configText); }, [configText, jsonDirty]);
  useEffect(() => {
    if (!jsonDirty) return;
    const timer = window.setTimeout(() => {
      try {
        const parsed = validateCourseConfig(JSON.parse(jsonText));
        syncCounters(parsed);
        lastValid.current = parsed;
        draftRef.current = { ...draftRef.current, config: parsed };
        setDraft((current) => ({ ...current, config: parsed }));
        setJsonError('');
        setJsonDirty(false);
        setSavedId('');
      } catch (problem) {
        setJsonError(problemText(problem));
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [jsonText, jsonDirty]);

  function syncCounters(next: CourseConfig) {
    layerCounter.current = Math.max(layerCounter.current, maxSuffix(next.layers.map((layer) => layer.id), 'layer') + 1);
    sceneCounter.current = Math.max(sceneCounter.current, maxSuffix(next.scenes.map((scene) => scene.id), 'scene') + 1);
  }

  function nextId(prefix: 'layer' | 'scene') {
    const counter = prefix === 'layer' ? layerCounter : sceneCounter;
    const id = `${prefix}-${counter.current}`;
    counter.current += 1;
    return id;
  }

  function update(mutate: (config: CourseConfig) => CourseConfig) {
    const nextConfig = mutate(draftRef.current.config);
    syncCounters(nextConfig);
    lastValid.current = nextConfig;
    draftRef.current = { ...draftRef.current, config: nextConfig };
    setDraft((current) => ({ ...current, config: nextConfig }));
    setJsonError('');
    setJsonDirty(false);
    setSavedId('');
  }

  function adopt(nextConfig: CourseConfig, uploads: Map<string, Upload>) {
    syncCounters(nextConfig);
    const nextDraft = { config: nextConfig, uploads };
    draftRef.current = nextDraft;
    lastValid.current = nextConfig;
    setDraft(nextDraft);
    setDataRevision((value) => value + 1);
    setSceneId(nextConfig.scenes[0]?.id ?? '');
    setStageIndex(0);
    setStep(0);
    setFurthestStep(0);
    setPicking(false);
    setPreviewing(false);
    setPreviewIndex(0);
    setJsonText(serialize(nextConfig));
    setJsonError('');
    setJsonDirty(false);
    setSavedId('');
    setSaveError('');
    setFileErrors([]);
  }

  async function readConfig(file: File) {
    setBusy(true);
    setFileErrors([]);
    try {
      if (file.size > MAX_PACKAGE) throw new Error('配置文件不能超过 2 MiB。');
      const parsed = validateCourseConfig(JSON.parse(await file.text()));
      adopt(parsed, draftRef.current.uploads);
    } catch (problem) {
      setFileErrors([problemText(problem)]);
    } finally { setBusy(false); }
  }

  async function uploadFiles(list: File[]) {
    setBusy(true);
    const errors: string[] = [];
    const added: { name: string; upload: Upload }[] = [];
    for (const file of list) {
      if (file.size > MAX_PACKAGE) { errors.push(`${file.name} 超过 2 MiB。`); continue; }
      try { added.push({ name: file.name, upload: { data: JSON.parse(await file.text()), size: file.size } }); }
      catch { errors.push(`无法读取 ${file.name}，请选择有效的 GeoJSON 文件。`); }
    }
    if (added.length) {
      const current = draftRef.current;
      const uploads = new Map(current.uploads);
      const layers = [...current.config.layers];
      const used = new Set(layers.map((layer) => layer.colorSlot).filter((slot): slot is number => typeof slot === 'number'));
      let slot = 0;
      const nextSlot = () => {
        while (used.has(slot)) slot += 1;
        used.add(slot);
        return slot;
      };
      for (const item of added) {
        uploads.set(item.name, item.upload);
        if (!layers.some((layer) => layer.file === item.name)) {
          layers.push({ id: nextId('layer'), name: item.name.replace(/\.(geojson|json)$/i, ''), file: item.name, colorSlot: nextSlot() });
        }
      }
      const nextConfig = { ...current.config, layers };
      lastValid.current = nextConfig;
      draftRef.current = { config: nextConfig, uploads };
      setDraft({ config: nextConfig, uploads });
      setDataRevision((value) => value + 1);
      setJsonDirty(false);
      setJsonError('');
      setSavedId('');
    }
    setFileErrors(errors);
    setBusy(false);
  }

  function removeLayer(id: string) {
    update((current) => ({
      ...current,
      layers: current.layers.filter((layer) => layer.id !== id),
      scenes: current.scenes.map((scene) => withoutLayer(scene, id)),
      stages: current.stages.map((stage) => ({ ...stage, layers: stage.layers.filter((ref) => ref.id !== id) })),
    }));
  }

  function moveLayer(id: string, delta: number) {
    update((current) => {
      const layers = stabilizeColorSlots(current.layers);
      const from = layers.findIndex((layer) => layer.id === id);
      const to = from + delta;
      if (from < 0 || to < 0 || to >= layers.length) return current;
      [layers[from], layers[to]] = [layers[to], layers[from]];
      const order = new Map(layers.map((layer, index) => [layer.id, index]));
      const sortRefs = <T extends { id: string }>(refs: T[]) => [...refs].sort((left, right) => (order.get(left.id) ?? 0) - (order.get(right.id) ?? 0));
      // Keep every existing reference; only its order follows the new layer order.
      return {
        ...current,
        layers,
        scenes: current.scenes.map((scene) => ({ ...scene, map: { ...scene.map, layers: sortRefs(scene.map.layers) } })),
        stages: current.stages.map((stage) => ({ ...stage, layers: sortRefs(stage.layers) })),
      };
    });
  }

  function applySample(kind: 'campus' | 'earth' = 'campus') {
    try {
      const source = kind === 'earth' ? earthShowcaseConfig : sampleCourse;
      adopt(validateCourseConfig(source), new Map());
      setSamplePrompt(null);
    } catch (problem) {
      setFileErrors([problemText(problem)]);
    }
  }

  function requestSample(kind: 'campus' | 'earth' = 'campus') {
    const hasInput = config.layers.length > 0 || config.scenes.length > 0 || config.title.trim().length > 0;
    if (hasInput) setSamplePrompt(kind);
    else applySample(kind);
  }

  function addScene() {
    const id = nextId('scene');
    update((current) => ({ ...current, scenes: [...current.scenes, emptyScene(current.layers, id)] }));
    setSceneId(id);
    setPicking(false);
  }

  function removeScene(id: string) {
    const current = draftRef.current.config;
    const position = current.scenes.findIndex((scene) => scene.id === id);
    const scenes = current.scenes.filter((scene) => scene.id !== id);
    const next = scenes[Math.max(0, position - 1)] ?? scenes[0];
    update((draftConfig) => ({
      ...draftConfig,
      scenes: draftConfig.scenes.filter((scene) => scene.id !== id),
      stages: draftConfig.stages.map((stage) => {
        if (stage.reviewSceneId !== id) return stage;
        const { reviewSceneId: _removed, ...rest } = stage;
        return rest;
      }),
    }));
    setSceneId(next?.id ?? '');
    setPicking(false);
  }

  function moveScene(id: string, delta: number) {
    update((current) => {
      const scenes = [...current.scenes];
      const position = scenes.findIndex((scene) => scene.id === id);
      const target = position + delta;
      if (position < 0 || target < 0 || target >= scenes.length) return current;
      [scenes[position], scenes[target]] = [scenes[target], scenes[position]];
      return { ...current, scenes };
    });
  }

  function patchStage(index: number, change: (stage: Stage) => Stage) {
    update((current) => ({ ...current, stages: current.stages.map((stage, at) => (at === index ? change(stage) : stage)) }));
  }

  function addStage() {
    update((current) => ({ ...current, stages: [...current.stages, emptyStage(current.layers)] }));
    setStageIndex(config.stages.length);
    setStageTab('map');
  }

  function removeStage(index: number) {
    const current = draftRef.current.config;
    const stages = current.stages.filter((_, at) => at !== index);
    update((draftConfig) => ({ ...draftConfig, stages: draftConfig.stages.filter((_, at) => at !== index) }));
    setStageIndex(Math.max(0, Math.min(index - 1, stages.length - 1)));
  }

  function moveStage(index: number, delta: number) {
    update((current) => {
      const stages = [...current.stages];
      const target = index + delta;
      if (target < 0 || target >= stages.length) return current;
      [stages[index], stages[target]] = [stages[target], stages[index]];
      return { ...current, stages };
    });
    setStageIndex(Math.max(0, Math.min(index + delta, config.stages.length - 1)));
  }

  function toggleFocus(ref: FeatureRef) {
    update((current) => ({
      ...current,
      scenes: current.scenes.map((scene) => {
        if (scene.id !== activeScene?.id) return scene;
        const focus = scene.map.focus ?? [];
        const exists = focus.some((entry) => refKey(entry) === refKey(ref));
        return {
          ...scene,
          map: {
            ...scene.map,
            focus: exists ? focus.filter((entry) => refKey(entry) !== refKey(ref)) : [...focus, ref],
            labels: exists ? (scene.map.labels ?? []).filter((entry) => refKey(entry.feature) !== refKey(ref)) : scene.map.labels,
          },
        };
      }),
    }));
  }

  function sceneBounds(scene: LessonScene) {
    const ids = scene.map.layers.map((ref) => ref.id);
    const subset = resolved.list.filter((layer) => ids.includes(layer.id));
    return bboxOfLayers(subset.length ? subset : resolved.list);
  }

  function writeSceneBounds(bounds: LessonScene['map']['bounds'] | null) {
    if (!bounds || !activeScene) return;
    update((current) => ({
      ...current,
      scenes: current.scenes.map((scene) => (scene.id === activeScene.id ? { ...scene, map: { ...scene.map, bounds } } : scene)),
    }));
  }

  function fitSceneBounds() {
    if (!activeScene) return;
    writeSceneBounds(sceneBounds(activeScene));
  }

  function saveSceneView() {
    const bounds = mapHandle.current?.getViewBounds();
    if (!bounds) { setFileErrors(['当前没有可用的交互地图，无法保存视野。']); return; }
    writeSceneBounds(bounds);
  }

  function setStageView() {
    if (!activeStage) return;
    const center = mapHandle.current?.getCenter();
    const zoom = mapHandle.current?.getZoom();
    if (!center || !zoom) { setFileErrors(['当前没有可用的交互地图，无法设置初始视野。']); return; }
    patchStage(stageIndex, (stage) => ({ ...stage, view: { center, metersPerPixel: zoomToRes(zoom) } }));
  }

  function clearStageView() {
    patchStage(stageIndex, (stage) => {
      const { view: _removed, ...rest } = stage;
      return rest;
    });
  }

  function jump(problem: Problem) {
    setStep(Math.min(Math.max(problem.step, 0), 3));
    if (problem.sceneId) setSceneId(problem.sceneId);
    if (problem.stageIndex !== undefined) setStageIndex(problem.stageIndex);
    setPreviewing(false);
  }

  async function save() {
    if (saving || jsonError || problems.length) return;
    setSaving(true);
    setSaveError('');
    setSavedId('');
    try {
      const course = importCourse(courseConfigToJson(draftRef.current.config), files);
      const updated = [...readCourses(), course];
      try { saveCourses(updated); }
      catch { throw new Error('浏览器本地存储不足，课程未保存。'); }
      setSavedId(course.id);
    } catch (problem) {
      setSaveError(problemText(problem));
    } finally { setSaving(false); }
  }

  const dataScene: LessonScene = {
    id: '__data', label: '数据', title: '数据预览', body: '',
    map: { layers: config.layers.map((layer) => ({ id: layer.id, visible: true })) },
  };
  const stageScene: LessonScene = {
    id: `stage-${stageIndex}`, label: '', title: '', body: '',
    map: { layers: activeStage?.layers ?? [] },
  };
  const stageCamera: SceneCamera | null = activeStage?.view
    ? { kind: 'view', center: activeStage.view.center, zoom: resToZoom(activeStage.view.metersPerPixel) }
    : sceneCameraOf(stageScene, resolved.list);
  const previewScene = config.scenes[Math.min(previewIndex, Math.max(config.scenes.length - 1, 0))];
  const version = `${dataRevision}:${resolved.list.map((layer) => `${layer.id}:${layer.features.length}`).join('|')}`;
  const jsonInvalid = !!jsonError;
  const layerNames = new Map(resolved.list.map((layer) => [layer.id, layer.name]));

  const mapHighlighted = activeField === 'scene-layers'
    || activeField === 'scene-focus'
    || activeField === 'scene-labels'
    || activeField === 'scene-table';

  function renderPreview() {
    if (step === 0) {
      if (!resolved.list.length) return <p className="small-note">上传数据或点击「载入地概示范课程」后，这里会实时显示图层结构与地图。</p>;
      return <>
        <LiveDataSummaryBar config={config} resolved={resolved} activeField={activeField} />
        <SceneMap layers={resolved.list} scene={dataScene} camera={sceneCameraOf(dataScene, resolved.list)}
          variant="custom" padding={20} authorMode dataVersion={`data:${version}`} attribution={config.attribution || '作者预览'}
          onStatus={setMapStatus} />
      </>;
    }
    if (step === 1) {
      if (!activeScene) return <p className="small-note">添加讲解步骤后，这里会实时显示学生端讲解卡与当前步骤的地图。</p>;
      if (!resolved.list.length) return <p className="small-note">还没有有效图层，地图区域无法绘制。</p>;
      return <>
        <LiveSceneCardPreview scenes={config.scenes} scene={activeScene} activeField={activeField} onSelectScene={setSceneId} />
        <div className={mapHighlighted ? 'editor-map-shell is-highlighted' : 'editor-map-shell'} data-preview-slot="scene-map">
          <SceneMap layers={resolved.list} scene={activeScene} camera={sceneCameraOf(activeScene, resolved.list)}
            variant="custom" padding={24} bottomInset={bottomInset} legend={deriveLegend(activeScene, resolved.list)}
            authorMode picking={picking} onToggleFocus={toggleFocus} dataVersion={`scene:${version}`}
            attribution={config.attribution || '作者预览'} onStatus={setMapStatus} ref={mapHandle} />
        </div>
      </>;
    }
    if (step === 2) {
      if (!activeStage) return <p className="small-note">添加实操关卡后，这里会显示初始地图与任务卡。</p>;
      if (stageTab === 'task') return <TaskPreview stage={activeStage} names={layerNames} activeField={activeField} />;
      if (!resolved.list.length) return <p className="small-note">还没有有效图层，初始地图无法绘制。</p>;
      return <SceneMap layers={resolved.list} scene={stageScene} camera={stageCamera} variant="custom" padding={20}
        authorMode dataVersion={`stage:${version}`} attribution={config.attribution || '作者预览'}
        onStatus={setMapStatus} ref={mapHandle} />;
    }
    if (!previewing) return <p className="small-note">点击左侧「从头预览讲解」，会用学生学习页同一套组件与步骤切换逻辑播放。</p>;
    if (!previewScene) return <p className="small-note">这门课程没有讲解步骤，学生进入后直接到实操。</p>;
    return <LessonView compact scenes={config.scenes} index={previewIndex} onSelect={setPreviewIndex}
      layers={resolved.list} legend={(index) => deriveLegend(config.scenes[index], resolved.list)}
      padding={24} bottomInset={bottomInset} attribution={config.attribution || '作者预览'}
      variant="custom" dataVersion={`preview:${version}`} caption={config.title || '课程预览'}
      heading={<h2>{config.title || '课程预览'}</h2>} preview />;
  }

  return <main className="layout editor">
    <div className="editor-top">
      <div>
        <a className="back" href="#/courses" onClick={(event) => { event.preventDefault(); onExit(); }}>← 课程目录</a>
        <h1>{config.title || '新建课程'}</h1>
        <p className="small-note">四步创建一门课程；保存后创建新课程，不修改已有课程。完成当前步骤后，可在右侧核对图层、讲解或任务卡。草稿保存在当前页面，刷新后需重新编辑。</p>
      </div>
    </div>
    <AuthorGuide step={step} />
    {samplePrompt && <div className="feedback" role="alert">
      <p>当前草稿会被{samplePrompt === 'earth' ? '「地概示范课程（板块与地震）」' : '「校园设施示例课程」'}替换。</p>
      <button type="button" className="button compact" onClick={() => applySample(samplePrompt)}>替换草稿</button>
      <button type="button" className="text-button" onClick={() => setSamplePrompt(null)}>取消</button>
    </div>}
    <ol className="editor-steps" aria-label="编辑步骤">
      {STEP_TITLES.map((title, index) => <li key={title}>
        <button type="button" aria-current={step === index ? 'step' : undefined} disabled={index > furthestStep} onClick={() => { setStep(index); setActiveField(null); }}>
          <span>{index + 1}</span>{title}
        </button>
      </li>)}
    </ol>

    <div className="editor-body">
      <section className="editor-form" aria-label="编辑表单">
        <fieldset className="editor-fieldset" disabled={jsonInvalid || busy}>
          {step === 0 && <DataPanel config={config} resolved={resolved} fileErrors={fileErrors} update={update}
            onUpload={(list) => void uploadFiles(list)} onRemoveLayer={removeLayer} onMoveLayer={moveLayer}
            onReadConfig={(file) => void readConfig(file)} onSample={() => requestSample('campus')}
            onEarthSample={() => requestSample('earth')} onFocusArea={setActiveField} busy={busy} />}
          {step === 1 && <ScenePanel config={config} resolved={resolved} sceneId={activeScene?.id ?? ''}
            onSelectScene={setSceneId} update={update} onAddScene={addScene} onRemoveScene={removeScene}
            onMoveScene={moveScene} picking={picking} onPicking={setPicking} mapStatus={mapStatus}
            onFitBounds={fitSceneBounds} onSaveView={saveSceneView} onRestoreView={() => mapHandle.current?.resetView()}
            hasSavedBounds={!!activeScene?.map.bounds} onUseSample={() => requestSample('campus')} onFocusArea={setActiveField} />}
          {step === 2 && <StagePanel config={config} resolved={resolved} stageIndex={stageIndex}
            onSelectStage={setStageIndex} update={update} onAddStage={addStage} onRemoveStage={removeStage}
            onMoveStage={moveStage} onSetView={setStageView} onClearView={clearStageView} mapStatus={mapStatus}
            onFocusArea={setActiveField} />}
          {step === 3 && <ReviewPanel config={config} problems={problems} packageSize={packageSize}
            onJump={jump} onPreview={() => setPreviewing(!previewing)} previewing={previewing}
            saving={saving} onSave={() => void save()} savedId={savedId} error={saveError} />}
        </fieldset>
        {jsonInvalid && <p className="feedback" role="alert">JSON 无效，表单暂时禁用。当前预览仍是上次有效配置。</p>}
        <AdvancedJson open={jsonOpen} onOpenChange={setJsonOpen} text={jsonText} error={jsonError}
          disabled={saving} onChange={(text) => { setJsonText(text); setJsonDirty(true); }}
          onRestore={() => {
            const valid = lastValid.current;
            draftRef.current = { ...draftRef.current, config: valid };
            setDraft((current) => ({ ...current, config: valid }));
            setJsonText(serialize(valid));
            setJsonError('');
            setJsonDirty(false);
          }}
          onReadFile={(file) => void readConfig(file)} />
      </section>

      <aside className="editor-preview" aria-label="预览" aria-busy={busy}>
        <div className="preview-bar">
          <h2>{step === 0 ? '数据实时预览' : step === 1 ? '本步骤实时预览' : step === 2 ? '关卡实时预览' : '讲解预览'}</h2>
          {step === 2 && <div className="preview-tabs" role="group" aria-label="关卡预览类型">
            <button type="button" className="button compact" aria-pressed={stageTab === 'map'} onClick={() => setStageTab('map')}>初始地图</button>
            <button type="button" className="button compact" aria-pressed={stageTab === 'task'} onClick={() => setStageTab('task')}>任务卡</button>
          </div>}
        </div>
        <EditorImpactBanner area={activeField} />
        {renderPreview()}
      </aside>
    </div>

    <div className="editor-footer">
      <button type="button" className="button" disabled={step === 0} onClick={() => { setStep(step - 1); setActiveField(null); }}>上一步</button>
      <div className="editor-step-note">
        {stepProblems.length
          ? <ul>{stepProblems.slice(0, 4).map((problem, index) => <li key={index}>{problem.message}</li>)}</ul>
          : <span>本步内容完整。</span>}
      </div>
      <button type="button" className="button primary" disabled={step === 3 || stepProblems.length > 0} onClick={() => { setStep(step + 1); setActiveField(null); }}>下一步</button>
    </div>
  </main>;
}
