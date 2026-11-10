import { useEffect, useRef, useState } from 'react';
import * as Collapsible from '@radix-ui/react-collapsible';
import { ATTRIBUTION, LAYERS, lessonEvidence, parseProject, seedProject, type Campus, type RustProject } from './campus';
import { labCopy, type LabLanguage } from './lab-copy';

const PROJECT_KEY = 'agistutor:uc-davis-central-v1:project';
const PREFERENCES_KEY = 'agistutor:lab-preferences';

function savedPreferences(): { language: LabLanguage; dark: boolean } {
  try {
    const value = JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? 'null');
    return { language: value?.language === 'en' ? 'en' : 'zh', dark: value?.dark === true };
  } catch { return { language: 'zh', dark: false }; }
}

function savedProject(key: string) {
  try { return parseProject(localStorage.getItem(key) ?? ''); }
  catch { return null; }
}

type CustomLab = {
  projectKey: string; initialProject: RustProject; title: string; attribution: string; stageCount: number;
  task: { title: string; body: string; steps: string[] }; reset: () => void;
};
type LabProps = ({ campus: Campus; custom?: undefined } | { campus?: undefined; custom: CustomLab }) & {
  step: number; onAdvance: (step: number) => void; onReview: () => void;
};

export default function Lab({ campus, custom, step, onAdvance, onReview }: LabProps) {
  const projectKey = custom?.projectKey ?? PROJECT_KEY;
  const frame = useRef<HTMLIFrameElement>(null);
  const taskButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [project, setProject] = useState(() => savedProject(projectKey));
  const current = useRef(project);
  const receivingProject = useRef(false);
  const [{ language, dark }, setPreferences] = useState(savedPreferences);
  const initialLanguage = useRef(language);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [generation, setGeneration] = useState(0);
  const [open, setOpen] = useState(true);
  const [full, setFull] = useState(Boolean(document.fullscreenElement));
  const [feedback, setFeedback] = useState('');
  const [answer, setAnswer] = useState('');
  const [hint, setHint] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);
  const copy = labCopy[language];
  const evidence = lessonEvidence(custom ? null : project);
  const stageCount = custom?.stageCount ?? 3;
  const recap = !custom && step === 3;
  const done = step >= stageCount && !recap;
  const task = done ? undefined : custom?.task ?? copy.tasks[step];
  const instructions = !custom && step === 2 ? copy.clipSteps(evidence.buffer) : task?.steps;

  function send(message: Record<string, unknown>) {
    frame.current?.contentWindow?.postMessage(message, location.origin);
  }

  function storeProject(updated: RustProject, text = JSON.stringify(updated)) {
    current.current = updated;
    setProject(updated);
    try { localStorage.setItem(projectKey, text); setSaveError(false); }
    catch { setSaveError(true); }
  }

  useEffect(() => {
    function receive(event: MessageEvent) {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return;
      const message = event.data;
      if (message?.rustgis === 'ready') {
        const initialProject = current.current ?? custom?.initialProject ?? seedProject(campus!);
        send({ rustgis: 'project', text: JSON.stringify(initialProject) });
        receivingProject.current = true;
        setProject(initialProject);
        for (const pane of ['geoprocessing', 'history', 'symbology', 'details', 'design']) {
          send({ rustgis: 'run', id: pane, command: `ui.pane.${pane}`, params: { close: true } });
        }
        clearTimeout(timer);
        setLoadError(false);
        setReady(true);
      } else if (message?.rustgis === 'project' && receivingProject.current && typeof message.text === 'string') {
        const updated = parseProject(message.text);
        if (!updated) return;
        storeProject(updated, message.text);
      } else if (message?.rustgis === 'loadError') {
        clearTimeout(timer);
        setLoadError(true);
      }
    }
    const timer = window.setTimeout(() => setLoadError(true), 45000);
    window.addEventListener('message', receive);
    return () => { clearTimeout(timer); window.removeEventListener('message', receive); };
  }, [campus, custom?.initialProject, generation, projectKey]);

  useEffect(() => {
    try { localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ language, dark })); }
    catch { /* Preferences still apply in this tab. */ }
  }, [language, dark]);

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

  function openTool() {
    if (step === 2 && !evidence.buffer) {
      setFeedback(copy.restoreBuffer);
      return;
    }
    const params = step === 1
      ? { tool: 'buffer', values: { input: LAYERS.aed, distance: 100, units: 'Meters', output: LAYERS.buffer } }
      : { tool: 'clip', values: { input: LAYERS.paths, clip: evidence.buffer, output: LAYERS.clip } };
    send({ rustgis: 'run', id: 'lesson-tool', command: 'ui.gp.open', params });
  }

  function check() {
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
    setFeedback('');
    setHint(true);
    onAdvance(step + 1);
  }

  function toggleCard(next: boolean) {
    setOpen(next);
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
    storeProject(seedProject(campus!));
    setConfirmReset(false);
    setFeedback('');
    setAnswer('');
    setHint(true);
    onAdvance(0);
  }

  return <main className="lab" data-theme={dark ? 'dark' : 'light'} lang={language === 'zh' ? 'zh-CN' : 'en'} aria-label={copy.workspace}>
    <iframe ref={frame} key={generation} src={`/rustgis/index.html?embed&lang=${initialLanguage.current}&webgl`} title={copy.iframe} />
    <div className="lab-actions">
      <button className="button compact" onClick={onReview}>← {custom ? (language === 'zh' ? '课程目录' : 'Course library') : copy.review[step] ?? copy.review[0]}</button>
      <button className="button compact" onClick={() => { if (full) void document.exitFullscreen().catch(() => {}); else requestLabFullscreen(); }}>{full ? copy.exit : copy.fullscreen}</button>
      <select className="button compact" aria-label={copy.language} value={language} onChange={event => {
        setPreferences({ language: event.currentTarget.value === 'en' ? 'en' : 'zh', dark });
        setFeedback('');
      }}><option value="zh">简体中文</option><option value="en">English</option></select>
      <select className="button compact" aria-label={copy.theme} value={dark ? 'dark' : 'light'} onChange={event => setPreferences({ language, dark: event.currentTarget.value === 'dark' })}>
        <option value="light">{copy.light}</option><option value="dark">{copy.dark}</option>
      </select>
    </div>
    {(!ready || loadError) && <div className="lab-loading" role="status">
      <strong>{loadError ? copy.loadError : copy.loading}</strong>
      {loadError && <button className="button" onClick={restartFrame}>{copy.retry}</button>}
    </div>}
    <Collapsible.Root className="task-overlay" open={open} onOpenChange={toggleCard}>
      {!open && <Collapsible.Trigger asChild><button ref={taskButton} className="button primary">{copy.task} · {Math.min(step + 1, stageCount)}/{stageCount}</button></Collapsible.Trigger>}
      <Collapsible.Content className="task-card" onKeyDown={event => { if (event.key === 'Escape' && !full) toggleCard(false); }}>
        <div className="task-header">
          <span className="eyebrow">{task ? `${copy.practice} · ${step + 1}/${stageCount}` : recap ? copy.recap : copy.complete}</span>
          <Collapsible.Trigger asChild><button ref={closeButton} className="icon-button" aria-label={copy.close}>×</button></Collapsible.Trigger>
        </div>
        <h1>{task?.title ?? (recap ? copy.recapTitle : custom?.title ?? copy.doneTitle)}</h1>
        {task && <>
          <p>{task.body}</p>
          {!custom && <p className="small-note">{copy.training}</p>}
          {!custom && step > 0 && <p className="tool-path"><strong>{copy.toolPath}</strong><br />{copy.paths[step - 1]}</p>}
          <div className="task-buttons">
            {!custom && step > 0 && <button className="button" disabled={!ready} onClick={openTool}>{copy.open} {step === 1 ? 'Buffer' : 'Clip'}</button>}
            <button className="button primary" disabled={!ready || !project} onClick={custom ? () => onAdvance(step + 1) : check}>
              {custom ? (language === 'zh' ? '我已完成这一步' : 'Mark this step complete') : copy.check}
            </button>
            {!!instructions?.length && <button className="text-button" onClick={() => setHint(!hint)} aria-expanded={hint}>{hint ? copy.hideHint : copy.showHint}</button>}
          </div>
          {hint && <ol className="hints">{instructions?.map(item => <li key={item}>{item}</li>)}</ol>}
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
          {!custom && <><p>{copy.summary}</p><p className="small-note">{copy.dataNote}</p></>}
          {confirmReset ? <>
            <p className="small-note">{copy.resetMessage}</p>
            <button className="button primary" onClick={resetLab}>{copy.confirm}</button>
            <button className="text-button" onClick={() => setConfirmReset(false)}>{copy.cancel}</button>
          </> : <button className="button" onClick={() => setConfirmReset(true)}>{copy.reset}</button>}
        </>}
        {feedback && <p className="feedback" role="status">{feedback}</p>}
        {step === 2 && feedback && !evidence.buffer && <button className="text-button" onClick={() => { setFeedback(''); setHint(true); onAdvance(1); }}>{copy.backBuffer}</button>}
        {saveError && <p className="feedback" role="status">{copy.saveError}</p>}
      </Collapsible.Content>
    </Collapsible.Root>
    {custom ? (custom.attribution && <span className="map-credit">{custom.attribution}</span>) : <a className="map-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">{ATTRIBUTION}</a>}
  </main>;
}

export function requestLabFullscreen() {
  const root = document.getElementById('root');
  if (!document.fullscreenElement) void root?.requestFullscreen?.().catch(() => {});
}
