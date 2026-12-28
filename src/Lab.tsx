import { getAgentContext, updateAgentContext, type LabSummary } from './agent-context';
import { useEffect, useRef, useState } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import { AED_PROJECT_KEY, ATTRIBUTION, BUILDINGS, LAYERS, buildingAreaEvidence, lessonEvidence, parseProject, seedProject, type BuiltinLesson, type Campus, type RustProject } from './campus';
import { buildingAreaCopy, customQueryCopy, labCopy, type LabLanguage } from './lab-copy';
import { stageMappingKey, type AttributeQuery, type StageMapping } from './custom-course';
import { checkQuerySelection, type QueryCheck } from './query-check';
import { assetUrl } from './base-url';
import { getLocale } from './i18n';


const PREFERENCES_KEY = 'agistutor:lab-preferences';
const SITE_THEME_KEY = 'agistutor:theme';

function savedPreferences(): { language: LabLanguage; dark: boolean } {
  let language: LabLanguage = getLocale();
  let labDark: boolean | null = null;
  try {
    const value = JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? 'null');
    if (value?.language === 'en' || value?.language === 'zh') {
      // Site-wide locale takes priority when explicitly toggled
      language = getLocale() === 'en' ? 'en' : value.language;
    }
    if (typeof value?.dark === 'boolean') labDark = value.dark;
  } catch { /* fallback below */ }
  try {
    const siteTheme = document.documentElement.dataset.theme || localStorage.getItem(SITE_THEME_KEY);
    if (siteTheme === 'dark' || siteTheme === 'light') {
      return { language, dark: siteTheme === 'dark' };
    }
  } catch { /* fallback below */ }
  return { language, dark: labDark === true };
}

function savedProject(key: string) {
  try { return parseProject(localStorage.getItem(key) ?? ''); }
  catch { return null; }
}

function savedMapping(key: string): StageMapping | null {
  try {
    const value = JSON.parse(localStorage.getItem(stageMappingKey(key)) ?? 'null');
    if (value?.version !== 1 || typeof value.courseId !== 'string' || !Number.isInteger(value.stageIndex) || !Array.isArray(value.layers)) return null;
    const valid = value.layers.every((entry: unknown) => {
      const layer = entry as { courseLayerId?: unknown; runtimeLayerId?: unknown; featureIds?: unknown } | null;
      return !!layer && typeof layer.courseLayerId === 'string' && Number.isInteger(layer.runtimeLayerId) && Array.isArray(layer.featureIds);
    });
    return valid ? value as StageMapping : null;
  } catch { /* A missing or unreadable record is treated as unknown. */ }
  return null;
}

function storeMapping(key: string, mapping: StageMapping) {
  try { localStorage.setItem(stageMappingKey(key), JSON.stringify(mapping)); return true; }
  catch { return false; }
}

type CustomLab = {
  projectKey: string; initialProject: RustProject; title: string; attribution: string; stageCount: number;
  task: { title: string; body: string; steps: string[] };
  query?: AttributeQuery & { layerName: string };
  mapping?: StageMapping;
  successFeedback?: readonly string[];
  startCollapsed?: boolean;
  taskDock?: 'left';
  describeQueryFailure?: (project: RustProject | null, mapping: StageMapping | null) => string | undefined;
  reviewLabel?: readonly [string, string];
  checkStep?: (step: number, project: RustProject | null) => string | null;
  reset: () => void;
  resetStage?: () => void;
};
type LabProps = ({ campus: Campus; custom?: undefined } | { campus?: undefined; custom: CustomLab }) & {
  step: number; onAdvance: (step: number) => void; onReview: () => void; active?: boolean; lesson?: BuiltinLesson;
};

export default function Lab({ campus, custom, step, onAdvance, onReview, active = true, lesson = 'aed' }: LabProps) {
  const areaLesson = !custom && lesson === 'building-area';
  const projectKey = custom?.projectKey ?? (areaLesson ? 'agistutor:building-area-v1:project' : AED_PROJECT_KEY);
  const frame = useRef<HTMLIFrameElement>(null);
  const taskButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  const firstControl = useRef<HTMLButtonElement>(null);
  const hideTimer = useRef(0);
  const shownAt = useRef(0);
  const hold = useRef({ zone: false, bar: false, focus: false });
  const [project, setProject] = useState(() => savedProject(projectKey));
  const current = useRef(project);
  const receivingProject = useRef(false);
  const [{ language, dark }, setPreferences] = useState(savedPreferences);
  const initialLanguage = useRef(language);
  const [ready, setReady] = useState(false);
  const [passedStep, setPassedStep] = useState<number | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [generation, setGeneration] = useState(0);
  const [open, setOpen] = useState(() => (!custom?.startCollapsed || step >= custom.stageCount) && !(areaLesson && window.innerWidth <= 720));
  const [full, setFull] = useState(Boolean(document.fullscreenElement));
  const [toolUnavailable, setToolUnavailable] = useState(false);
  const [where, setWhere] = useState('');
  const [queryStatus, setQueryStatus] = useState<'idle'|'busy'|'failed'|'done'>('idle');
  const queryLayer = custom?.query?.layerName ?? (areaLesson && step !== 1 ? LAYERS.buildings : undefined);
  const [feedback, setFeedback] = useState('');
  const [answer, setAnswer] = useState('');
  const [hint, setHint] = useState(false);
  const [shown, setShown] = useState(false);
  const [controlsTip, setControlsTip] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);
  const [queryReset, setQueryReset] = useState(false);
  const [confirmStageReset, setConfirmStageReset] = useState(false);
  const copy = labCopy[language];
  const areaCopy = buildingAreaCopy[language];
  const queryCopy = customQueryCopy[language];
  const evidence = lessonEvidence(custom || areaLesson ? null : project);
  const areas = buildingAreaEvidence(areaLesson ? project : null);
  const stageCount = custom?.stageCount ?? 3;
  const recap = !custom && !areaLesson && step === 3;
  const done = step >= stageCount && !recap;
  const task = done ? undefined : custom?.task ?? (areaLesson ? areaCopy.tasks[step] : copy.tasks[step]);
  const instructions = !custom && !areaLesson && step === 2 ? copy.clipSteps(evidence.buffer) : task?.steps;

  // Keep only the active lesson's teaching evidence. Never copy a project or query.
  const published = useRef<LabSummary | undefined>(undefined);
  const taskTitle = task?.title ?? custom?.title ?? copy.workspace;
  const visibleHint = hint && open ? instructions?.join(' ').slice(0, 350) : undefined;
  const result = !ready || custom ? undefined : areaLesson
    ? (areas.selectionComplete ? '已完成选择' : '尚未完成选择')
    : [evidence.layers.length + ' 个图层', evidence.buffer ? '有缓冲区' : '未检测到缓冲区',
      evidence.clip ? '有裁剪结果' : '未检测到裁剪结果'].join('，');
  useEffect(() => {
    if (!active || labRef.current?.closest('[hidden]')) return;
    const lab: LabSummary = {
      title: taskTitle.slice(0, 120), step: Math.min(step + 1, stageCount), total: stageCount,
      status: loadError ? 'error' : !ready ? 'loading' : done ? 'complete' : 'ready',
      task: task?.body.slice(0, 360), hint: visibleHint,
      feedback: open && feedback ? feedback.slice(0, 240) : passedStep === step ? '上一步已通过' : undefined,
      query: queryStatus, result,
    };
    published.current = lab;
    updateAgentContext({lab});
  }, [active, step, stageCount, taskTitle, task?.body, done, ready, loadError, open, feedback,
    passedStep, queryStatus, visibleHint, result, generation]);

  useEffect(() => () => {
    if (published.current && getAgentContext().lab === published.current) updateAgentContext({lab:undefined});
  }, [active]);

  function send(message: Record<string, unknown>) {
    frame.current?.contentWindow?.postMessage(message, location.origin);
  }

  function storeProject(updated: RustProject, text = JSON.stringify(updated)) {
    current.current = updated;
    setProject(updated);
    try { localStorage.setItem(projectKey, text); setSaveError(false); }
    catch { setSaveError(true); }
  }

  function postZone() {
    const bar = actions.current, host = frame.current;
    if (!bar || !host) return;
    const a = bar.getBoundingClientRect(), b = host.getBoundingClientRect();
    send({ rustgis: 'hover-zone', left: a.left - b.left - 24, right: a.right - b.left + 24 });
  }

  function showControls(entered = false) {
    clearTimeout(hideTimer.current);
    if (entered || !shownAt.current) shownAt.current = performance.now();
    setShown(true);
  }

  function scheduleHide() {
    clearTimeout(hideTimer.current);
    const { zone, bar, focus } = hold.current;
    if (zone || bar || focus) return;
    const wait = Math.max(350, 3000 - (performance.now() - shownAt.current));
    hideTimer.current = window.setTimeout(() => {
      const held = hold.current;
      if (!held.zone && !held.bar && !held.focus) setShown(false);
    }, wait);
  }

  function resetControls() {
    clearTimeout(hideTimer.current);
    hold.current = { zone: false, bar: false, focus: false };
    shownAt.current = 0;
    if (actions.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    clearTimeout(hideTimer.current);
    send({ rustgis: 'hover-reset', enabled: active });
    setShown(false);
  }

  useEffect(() => {
    function receive(event: MessageEvent) {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return;
      const message = event.data;
      if (message?.rustgis === 'ready') {
        const stored = current.current;
        const initialProject = stored ?? custom?.initialProject ?? seedProject(campus!, lesson);
        send({ rustgis: 'project', text: JSON.stringify(initialProject) });
        receivingProject.current = true;
        current.current = initialProject;
        setProject(initialProject);
        // The mapping belongs to the project created here; a saved project keeps
        // whatever mapping was recorded when it was created.
        if (!stored && custom?.mapping && !storeMapping(projectKey, custom.mapping)) setSaveError(true);
        for (const pane of ['geoprocessing', 'history', 'symbology', 'details', 'design']) {
          send({ rustgis: 'run', id: pane, command: `ui.pane.${pane}`, params: { close: true } });
        }
        clearTimeout(timer);
        setLoadError(false);
        setReady(true);
        postZone();
      } else if (message?.rustgis === 'loading') {
        receivingProject.current = false;
        setReady(false);
        resetControls();
        clearTimeout(timer);
        timer = window.setTimeout(() => setLoadError(true), 45000);
      } else if (message?.rustgis === 'hover-zone' && active && typeof message.inside === 'boolean') {
        hold.current.zone = message.inside;
        if (message.inside) showControls(true); else scheduleHide();
      } else if (message?.rustgis === 'project' && receivingProject.current && typeof message.text === 'string') {
        const updated = parseProject(message.text);
        if (!updated) return;
        storeProject(updated, message.text);
      } else if (message?.rustgis === 'result' && message.id === 'lesson-tool') {
        setToolUnavailable(message.ok === false);
      } else if (message?.rustgis === 'result' && message.id === 'lesson-query') {
        setQueryStatus(message.ok ? 'done' : 'failed');
      } else if (message?.rustgis === 'loadError') {
        clearTimeout(timer);
        setLoadError(true);
      }
    }
    let timer = ready ? 0 : window.setTimeout(() => setLoadError(true), 45000);
    window.addEventListener('message', receive);
    return () => { clearTimeout(timer); window.removeEventListener('message', receive); };
  }, [campus, custom?.initialProject, generation, projectKey, active, lesson]);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try {
      localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ language, dark }));
      localStorage.setItem(SITE_THEME_KEY, dark ? 'dark' : 'light');
    } catch { /* Preferences still apply in this tab. */ }
  }, [language, dark]);

  useEffect(() => {
    setToolUnavailable(false);
    setWhere('');
    setQueryStatus('idle');
    if (active) setHint(false);
    setFeedback('');
    setQueryReset(false);
    setConfirmStageReset(false);
  }, [active, step]);

  useEffect(() => {
    if (ready) send({ rustgis: 'run', id: 'theme', command: 'ui.theme', params: { dark } });
  }, [ready, dark]);

  useEffect(() => {
    if (ready) send({ rustgis: 'run', id: 'language', command: 'ui.language', params: { code: language } });
  }, [ready, language]);

  useEffect(() => {
    const change = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);

  useEffect(() => {
    const bar = actions.current;
    if (!bar) return;
    const observer = new ResizeObserver(postZone);
    observer.observe(bar);
    addEventListener('resize', postZone);
    postZone();
    return () => { observer.disconnect(); removeEventListener('resize', postZone); };
  }, []);

  useEffect(() => {
    resetControls();
    return () => clearTimeout(hideTimer.current);
  }, [generation, active, full]);

  // Draggable expanded task card with viewport clamping & iframe pointer-event shield
  const labRef = useRef<HTMLElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [draggingCard, setDraggingCard] = useState(false);
  const dragStart = useRef<{ px: number; py: number; ox: number; oy: number; baseLeft: number; baseTop: number; cardW: number; cardH: number } | null>(null);

  const clampOverlayToViewport = useRef<() => void>(() => {});
  clampOverlayToViewport.current = () => {
    const lab = labRef.current;
    const box = overlayRef.current;
    if (!lab || !box) return;
    const lr = lab.getBoundingClientRect();
    const br = box.getBoundingClientRect();
    if (lr.width <= 0 || lr.height <= 0 || br.width <= 0 || br.height <= 0) return;
    setDragOffset((prev) => {
      const margin = 12;
      const baseLeft = br.left - lr.left - prev.x;
      const baseTop = br.top - lr.top - prev.y;
      const dxMin = margin - baseLeft;
      const dxMax = Math.max(dxMin, lr.width - margin - br.width - baseLeft);
      const dyMin = margin - baseTop;
      const dyMax = Math.max(dyMin, lr.height - margin - br.height - baseTop);
      const nextX = Math.round(Math.max(dxMin, Math.min(dxMax, prev.x)));
      const nextY = Math.round(Math.max(dyMin, Math.min(dyMax, prev.y)));
      if (nextX === prev.x && nextY === prev.y) return prev;
      return { x: nextX, y: nextY };
    });
  };

  useEffect(() => {
    const onResize = () => clampOverlayToViewport.current();
    window.addEventListener('resize', onResize);
    const observer = new ResizeObserver(onResize);
    if (overlayRef.current) observer.observe(overlayRef.current);
    if (labRef.current) observer.observe(labRef.current);
    return () => {
      window.removeEventListener('resize', onResize);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const raf = requestAnimationFrame(() => clampOverlayToViewport.current());
    return () => cancelAnimationFrame(raf);
  }, [open, step, hint, feedback, full]);

  function startCardDrag(event: React.PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement | null)?.closest('button')) return;
    const lab = labRef.current;
    const box = overlayRef.current;
    if (!lab || !box) return;
    const br = box.getBoundingClientRect();
    const lr = lab.getBoundingClientRect();
    dragStart.current = {
      px: event.clientX,
      py: event.clientY,
      ox: dragOffset.x,
      oy: dragOffset.y,
      baseLeft: br.left - lr.left - dragOffset.x,
      baseTop: br.top - lr.top - dragOffset.y,
      cardW: br.width,
      cardH: br.height,
    };
    setDraggingCard(true);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  function moveCardDrag(event: React.PointerEvent<HTMLDivElement>) {
    const start = dragStart.current;
    const lab = labRef.current;
    if (!start || !lab) return;
    const lr = lab.getBoundingClientRect();
    const margin = 12;
    const rawX = start.ox + (event.clientX - start.px);
    const rawY = start.oy + (event.clientY - start.py);
    const clampedX = Math.max(margin - start.baseLeft, Math.min(lr.width - margin - start.cardW - start.baseLeft, rawX));
    const clampedY = Math.max(margin - start.baseTop, Math.min(lr.height - margin - start.cardH - start.baseTop, rawY));
    setDragOffset({ x: Math.round(clampedX), y: Math.round(clampedY) });
  }

  function endCardDrag() {
    dragStart.current = null;
    setDraggingCard(false);
  }

  function openTool() {
    if (areaLesson) {
      send({ rustgis: 'run', id: 'lesson-tool', command: 'ui.gp.open', params: {
        tool: step === 1 ? 'calculateGeometry' : 'selectByAttributes', values: { input: LAYERS.buildings },
      } });
      return;
    }
    if (step === 2 && !evidence.buffer) {
      setFeedback(copy.restoreBuffer);
      return;
    }
    const params = step === 1
      ? { tool: 'buffer', values: { input: LAYERS.aed, distance: 100, units: 'Meters', output: LAYERS.buffer } }
      : { tool: 'clip', values: { input: LAYERS.paths, clip: evidence.buffer, output: LAYERS.clip } };
    send({ rustgis: 'run', id: 'lesson-tool', command: 'ui.gp.open', params });
  }

  function queryMessage(result: QueryCheck) {
    switch (result.status) {
      case 'ok': return '';
      case 'empty': return queryCopy.empty;
      case 'missing-layer': return queryCopy.missing;
      case 'unknown-mapping': return queryCopy.unknown;
      case 'invalid-snapshot': return queryCopy.invalid;
      case 'count-mismatch': return queryCopy.count(result.actual, result.expected);
      case 'wrong-features': return queryCopy.wrong;
    }
  }

  function checkCustomQuery() {
    const query = custom?.query;
    if (!query) return;
    const mapping = savedMapping(projectKey);
    const result = checkQuerySelection(query, current.current, mapping);
    if (result.status === 'ok') {
      setPassedStep(step + 1);
      setFeedback('');
      setQueryReset(false);
      setConfirmStageReset(false);
      onAdvance(step + 1);
      return;
    }
    setFeedback(custom.describeQueryFailure?.(current.current, mapping) ?? queryMessage(result));
    setConfirmStageReset(false);
    setQueryReset(result.status === 'unknown-mapping' || result.status === 'invalid-snapshot' || result.status === 'missing-layer');
  }

  function openCustomQuery() {
    const query = custom?.query;
    if (!query || !ready) return;
    // Opens the native tool and prefills the layer; the condition stays on the card.
    send({ rustgis: 'run', id: 'lesson-tool', command: 'ui.gp.open', params: {
      tool: 'selectByAttributes', values: { input: query.layerName },
    } });
  }

  async function copyCustomQuery() {
    const query = custom?.query;
    if (!query) return;
    try {
      await navigator.clipboard.writeText(query.where);
      setFeedback(queryCopy.copied);
    } catch {
      setFeedback(queryCopy.copyFailed);
    }
  }

  function runStageReset() {
    custom?.resetStage?.();
    setConfirmStageReset(false);
    setQueryReset(false);
    setFeedback('');
  }

  function check() {
    if (areaLesson) {
      if (step === 0 && !areas.selectionComplete) { setFeedback(areaCopy.selectionMissing); return; }
      if (step > 0 && !areas.complete) { setFeedback(areaCopy.missing); return; }
      if (step === 2 && answer !== BUILDINGS[0]) { setFeedback(areaCopy.think); return; }
      setFeedback('');
      setPassedStep(step + 1);
      onAdvance(step + 1);
      return;
    }
    if (step === 0 && evidence.layers.length < 3) {
      setFeedback(copy.layersMissing([LAYERS.buildings, LAYERS.paths, LAYERS.aed].filter(name => !evidence.layers.includes(name))));
      return;
    }
    if ((step === 1 || step === 2) && !evidence.buffer) {
      setFeedback(copy.checkBuffer);
      return;
    }
    if (step === 2 && !evidence.clip) {
      setFeedback(copy.checkClip(evidence.buffer!));
      return;
    }
    setPassedStep(step + 1);
    onAdvance(step + 1);
  }

  function checkCustomStep() {
    if (!custom?.checkStep) { onAdvance(step + 1); return; }
    const problem = custom.checkStep(step, current.current);
    setFeedback(problem ?? custom.successFeedback?.[step] ?? '');
    if (!problem) { setPassedStep(step + 1); onAdvance(step + 1); }
  }

  function toggleCard(next: boolean) {
    setOpen(next);
    if (!next) setControlsTip(false);
    requestAnimationFrame(() => (next ? closeButton : taskButton).current?.focus());
  }

  function restartFrame() {
    receivingProject.current = false;
    initialLanguage.current = language;
    setReady(false);
    setLoadError(false);
    setGeneration(value => value + 1);
  }

  function resetLab() {
    if (custom) { custom.reset(); return; }
    restartFrame();
    storeProject(seedProject(campus!, lesson));
    setConfirmReset(false);
    setFeedback('');
    setAnswer('');
    setHint(false);
    onAdvance(0);
  }

  return <main ref={labRef} className={`lab${areaLesson ? ' lab--building-area' : ''}${draggingCard ? ' is-dragging-card' : ''}`} data-theme={dark ? 'dark' : 'light'} lang={language === 'zh' ? 'zh-CN' : 'en'} aria-label={copy.workspace}>
    <iframe ref={frame} key={generation} src={assetUrl(`/rustgis/index.html?embed&lang=${initialLanguage.current}&webgl`)} title={copy.iframe} />
    <div ref={actions} className={`lab-actions${shown ? ' is-shown' : ''}`}
      onMouseEnter={() => { hold.current.bar = true; showControls(true); }}
      onMouseLeave={() => { hold.current.bar = false; scheduleHide(); }}
      onFocus={() => { hold.current.focus = true; showControls(); }}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) { hold.current.focus = false; scheduleHide(); } }}>
      <button ref={firstControl} className="button compact" onClick={onReview}>← {custom ? (custom.reviewLabel?.[language === 'zh' ? 0 : 1] ?? (language === 'zh' ? '课程目录' : 'Course library')) : areaLesson ? areaCopy.review : copy.review[step] ?? copy.review[0]}</button>
      <button className="button compact" onClick={() => { if (full) void document.exitFullscreen().catch(() => {}); else requestLabFullscreen(); }}>{full ? copy.exit : copy.fullscreen}</button>
      <select className="button compact" aria-label={copy.language} value={language} onChange={event => {
        setPreferences({ language: event.currentTarget.value === 'en' ? 'en' : 'zh', dark });
        setFeedback('');
      }}><option value="zh">简体中文</option><option value="en">English</option></select>
      <select className="button compact" aria-label={copy.theme} value={dark ? 'dark' : 'light'} onChange={event => setPreferences({ language, dark: event.currentTarget.value === 'dark' })}>
        <option value="light">{copy.light}</option><option value="dark">{copy.dark}</option>
      </select>
    </div>
    <button className="lab-controls-entry button compact" onClick={() => { showControls(true); requestAnimationFrame(() => firstControl.current?.focus()); }}>{copy.controls}</button>
    {(!ready || loadError) && <div className="lab-loading" role="status">
      <strong>{loadError ? copy.loadError : copy.loading}</strong>
      {loadError && <button className="button" onClick={restartFrame}>{copy.retry}</button>}
    </div>}
    <Collapsible.Root
      ref={overlayRef}
      className={`task-overlay${custom?.taskDock === 'left' ? ' task-overlay-left' : ''}${draggingCard ? ' is-dragging' : ''}${open ? ' is-open' : ' is-collapsed'}`}
      style={dragOffset.x !== 0 || dragOffset.y !== 0 ? { translate: `${dragOffset.x}px ${dragOffset.y}px` } : undefined}
      open={open}
      onOpenChange={toggleCard}
    >
      <div className="task-card" onKeyDown={event => { if (event.key === 'Escape' && open && !full) toggleCard(false); }}>
        <div
          className="task-header is-draggable"
          title={language === 'zh' ? '按住拖动可移动任务面板，双击复位' : 'Drag to move panel, double-click to reset'}
          onPointerDown={startCardDrag}
          onPointerMove={moveCardDrag}
          onPointerUp={endCardDrag}
          onPointerCancel={endCardDrag}
          onDoubleClick={() => setDragOffset({ x: 0, y: 0 })}
        >
          <span className="task-header-label">
            <svg className="task-grip" viewBox="0 0 12 16" aria-hidden="true">
              <circle cx="3.5" cy="3.5" r="1.2" /><circle cx="8.5" cy="3.5" r="1.2" />
              <circle cx="3.5" cy="8" r="1.2" /><circle cx="8.5" cy="8" r="1.2" />
              <circle cx="3.5" cy="12.5" r="1.2" /><circle cx="8.5" cy="12.5" r="1.2" />
            </svg>
            <span className="eyebrow">
              {task ? `${copy.practice} · ${Math.min(step + 1, stageCount)}/${stageCount}` : recap ? copy.recap : copy.complete}
            </span>
            {!open && <strong className="task-collapsed-title">{task?.title ?? (recap ? copy.recapTitle : custom?.title ?? copy.task)}</strong>}
          </span>
          <Collapsible.Trigger
            ref={open ? closeButton : taskButton}
            className="icon-button task-toggle-btn"
            aria-label={open ? copy.close : `${custom?.startCollapsed && task ? task.title : copy.task} · ${Math.min(step + 1, stageCount)}/${stageCount}`}
          >
            {open ? '−' : '+'}
          </Collapsible.Trigger>
        </div>
        <Collapsible.Panel className="task-card-body">
        {controlsTip && <p className="small-note controls-tip">{copy.controlsTip}</p>}
        {areaLesson && <ol className="gis-lab-steps" aria-label={language === 'zh' ? '实操步骤' : 'Lab steps'}>
          {(language === 'zh' ? ['按属性查询', '计算占地面积', '比较两栋楼'] : ['Attribute query', 'Footprint area', 'Compare']).map((label, index) => <li key={label} className={done || index < step ? 'is-done' : index === step ? 'is-current' : undefined} aria-current={!done && index === step ? 'step' : undefined}>
            <span>{String(index + 1).padStart(2, '0')}</span>{label}
          </li>)}
        </ol>}
        <h1>{task?.title ?? (recap ? copy.recapTitle : custom?.title ?? (areaLesson ? areaCopy.doneTitle : copy.doneTitle))}</h1>
        {task && <>
          <p>{task.body}</p>
          {!custom && !areaLesson && <p className="small-note">{copy.training}</p>}
          {custom?.query && <div className="task-section query-example">
            <h2>{queryCopy.label}</h2>
            <pre><code>{custom.query.where}</code></pre>
            <div className="task-buttons">
              <button type="button" className="button compact" onClick={() => void copyCustomQuery()}>{queryCopy.copy}</button>
            </div>
            <p>{queryCopy.help(custom.query.layerName, custom.query.expectedFeatureIds.length)}</p>
            <p className="small-note">{queryCopy.path}</p>
          </div>}
          {!custom && (areaLesson || step > 0) && <div className="task-section">
            <h2>{copy.toolPath}</h2><p>{areaLesson ? (step === 1 ? areaCopy.geometryPath : areaCopy.queryPath) : copy.paths[step - 1]}</p>
          </div>}
          {areaLesson && step !== 1 && <div className="task-section query-example">
            <h2>{areaCopy.queryLabel}</h2><pre><code>{areaCopy.query}</code></pre><p>{areaCopy.queryHelp}</p>
          </div>}
          {!!instructions?.length && <div className="task-section">
            <div className="task-section-heading">
              <h2>{language === 'zh' ? (custom || step === 0 ? '操作步骤' : '参数与操作') : (custom || step === 0 ? 'Steps' : 'Parameters and steps')}</h2>
              <button className="text-button" onClick={() => setHint(!hint)} aria-expanded={hint}>{hint ? copy.hideHint : copy.showHint}</button>
            </div>
            {hint && <ol className="hints">{instructions.map((item, index) => <li key={index}>{item}</li>)}</ol>}
          </div>}
          {areaLesson && step === 2 && <fieldset className="quiz"><legend>{areaCopy.quiz}</legend>
            {BUILDINGS.map(name => <label key={name}><input type="radio" name="building-area" checked={answer === name} onChange={() => setAnswer(name)} /> {name}</label>)}
          </fieldset>}
          {ready && !project && <p className="small-note" role="status">{language === 'zh' ? '正在等待 RustGIS 回传工程。' : 'Waiting for the project snapshot from RustGIS.'}</p>}
          {toolUnavailable && (queryLayer ? (
            <form className="task-section lesson-query" onSubmit={event => {
              event.preventDefault();
              if (!where.trim() || queryStatus === 'busy') return;
              setQueryStatus('busy');
              send({ rustgis:'run', id:'lesson-query', command:'select.byAttributes',
                params:{ layer:queryLayer, where:where.trim(), mode:'new' } });
            }}>
              <label htmlFor="lesson-where">{language === 'zh' ? '查询条件' : 'Where clause'} · {queryLayer}</label>
              <input id="lesson-where" autoFocus value={where} disabled={queryStatus === 'busy'}
                onChange={event => { setWhere(event.target.value); setQueryStatus('idle'); }}/>
              <button className="button" disabled={!ready || !where.trim() || queryStatus === 'busy'}>
                {language === 'zh' ? '运行查询' : 'Run query'}
              </button>
              <span role="status" className="small-note">
                {queryStatus === 'failed' && (language === 'zh' ? '查询失败，请检查字段和条件。' : 'Check the fields and condition.')}
                {queryStatus === 'done' && (language === 'zh' ? '查询已执行' : 'Query complete')}
              </span>
            </form>
          ) : <p role="status">{language === 'zh' ? '无法自动打开工具，请按上方路径手动打开。' : 'Open the tool manually using the path above.'}</p>)}
          <div className="task-buttons">
            {custom?.query ? <>
              <button type="button" className="button" disabled={!ready} onClick={openCustomQuery}>{queryCopy.open}</button>
              <button type="button" className="button primary" disabled={!ready || !project} onClick={checkCustomQuery}>{queryCopy.check}</button>
            </> : <>
              {!custom && (areaLesson || step > 0) && <button className="button" disabled={!ready} onClick={openTool}>{areaLesson ? (step === 1 ? areaCopy.openGeometry : areaCopy.openQuery) : `${copy.open} ${step === 1 ? 'Buffer' : 'Clip'}`}</button>}
              <button className="button primary" disabled={!ready || !project || (areaLesson && step === 2 && !answer)} onClick={custom ? checkCustomStep : check}>
                {custom ? (custom.checkStep ? (language === 'zh' ? '检查这一步' : 'Check this step') : (language === 'zh' ? '我已完成这一步' : 'Mark this step complete')) : areaLesson && step === 0 ? areaCopy.found : areaLesson && step === 2 ? copy.submit : copy.check}
              </button>
            </>}
          </div>
          {queryReset && custom?.resetStage && (confirmStageReset ? <>
            <p className="small-note">{queryCopy.resetAsk}</p>
            <div className="task-buttons">
              <button type="button" className="button compact" onClick={runStageReset}>{queryCopy.confirm}</button>
              <button type="button" className="text-button" onClick={() => setConfirmStageReset(false)}>{queryCopy.cancel}</button>
            </div>
          </> : <button type="button" className="text-button" onClick={() => setConfirmStageReset(true)}>{queryCopy.reset}</button>)}
          {areaLesson && step === 2 && !areas.complete && <button className="text-button" onClick={() => { setFeedback(''); onAdvance(1); }}>{areaCopy.back}</button>}
        </>}
        {recap && <>
          <fieldset className="quiz"><legend>{copy.quiz}</legend>
            <label><input type="radio" name="coverage" checked={answer === 'yes'} onChange={() => setAnswer('yes')} /> {copy.yes}</label>
            <label><input type="radio" name="coverage" checked={answer === 'no'} onChange={() => setAnswer('no')} /> {copy.no}</label>
          </fieldset>
          <button className="button primary" disabled={!answer} onClick={() => {
            if (answer === 'no' && evidence.clip) { setFeedback(''); onAdvance(4); }
            else if (answer === 'no') setFeedback(copy.missingResult);
            else setFeedback(copy.think);
          }}>{copy.submit}</button>
          {!evidence.clip && <button className="text-button" onClick={() => { setFeedback(''); onAdvance(evidence.buffer ? 2 : 1); }}>{copy.backIncomplete}</button>}
        </>}
        {done && <>
          {!custom && <><p>{areaLesson ? areaCopy.summary : copy.summary}</p><p className="small-note">{areaLesson ? areaCopy.dataNote : copy.dataNote}</p></>}
          {confirmReset ? <>
            <p className="small-note">{copy.resetMessage}</p>
            <button className="button primary" onClick={resetLab}>{copy.confirm}</button>
            <button className="text-button" onClick={() => setConfirmReset(false)}>{copy.cancel}</button>
          </> : <button className="button" onClick={() => setConfirmReset(true)}>{copy.reset}</button>}
        </>}
        {feedback && <p className="feedback" role="status">{feedback}</p>}
        {!feedback && passedStep === step && <p className="small-note" role="status">{custom?.successFeedback?.[step - 1] ?? (language === 'zh' ? '上一步已通过检查。' : 'The previous check passed.')}</p>}
        {!custom && !areaLesson && step === 2 && feedback && !evidence.buffer && <button className="text-button" onClick={() => { setFeedback(''); setHint(false); onAdvance(1); }}>{copy.backBuffer}</button>}
        {saveError && <p className="feedback" role="status">{copy.saveError}</p>}
        </Collapsible.Panel>
      </div>
    </Collapsible.Root>
    {custom ? (custom.attribution && <span className="map-credit">{custom.attribution}</span>) : <a className="map-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">{ATTRIBUTION}</a>}
  </main>;
}

export function requestLabFullscreen() {
  const root = document.getElementById('root');
  if (!document.fullscreenElement) void root?.requestFullscreen?.().catch(() => {});
}
