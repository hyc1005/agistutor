import { usePreferences } from './preferences';
import { Keyline } from '../agent/ui/Keyline';
import {AgentStatus,PauseCard} from '../agent/ui/AgentStatus';
import {actionLabel,planTurn,type PauseReport} from '../agent/studio-policy';
import { useEffect, useMemo, useRef, useState } from 'react';
import { assetUrl } from '../base-url';
import { useLocale } from '../i18n';
import { AgentCore } from '../agent/core';
import { RustGisBridge, type BridgeStatus, type EngineCapability } from '../agent/adapters/rustgis-bridge';
import { RustGisStudioAdapter } from '../agent/adapters/rustgis-studio-adapter';
import { DirectLlmTransport } from '../agent/transports/direct-llm';
import { getDecisionRouter } from '../agent/decision-router';
import { consumeStudioHandoff } from '../agent/session-store';
import {
  deleteStudioSession,
  formatRelativeTime,
  loadStudioHistory,
  upsertStudioSession,
  type SavedStudioSession,
} from '../agent/history-store';
import {
  buildFileFingerprint,
  findDuplicateAttachment,
  findDuplicateRustGisLayer,
  isSpatialFile,
  normalizeLayerKey,
  type SpatialUploadRecord,
} from '../agent/attachments';
import { getActiveSelection } from '../agent/providers/registry';
import { ModelManagerModal, ModelPickerBar, useProviderState } from '../agent/ui/ModelManagerModal';
import { SessionTelemetryPill } from '../agent/ui/SessionTelemetryPill';
import { AgentMarkdown } from '../agent/ui/AgentMarkdown';
import {
  ReasoningDisclosure,
  ToolTraceBundle,
} from '../agent/ui/ToolTraceGroup';
import type { SharedChatItem } from '../agent/session-store';
import {
  INITIAL_CHAT_TIMELINE,
  reduceAgentEvent,
  type ChatTimelineState,
} from '../agent/ui/chat-stream-reducer';
import type { AgentAttachment, AgentEvent } from '../agent/types';
import { StudioWorkspaceAdapter, type WorkspacePanelId } from './panel-registry';
import '../agent/ui/agent-ui.css';
import '../agent/ui/agent-progress.css';
import './studio.css';

const STARTER_PROMPTS = [
  {
    index: '01',
    label: 'GIS 概念与方案规划',
    text: '我想制作一张中国人口密度分级设色专题图，应该选择什么投影、分类方法和色带？请给我一份制图方案。',
  },
  {
    index: '02',
    label: '按需打开 RustGIS 制图',
    text: '打开 RustGIS 画布，加载示例数据并切换为 Equal Earth 投影，然后全图缩放。',
  },
  {
    index: '03',
    label: '版面布局与整饰',
    text: '在 RustGIS 中新建 A4 横版制图布局，添加地图框、图例、比例尺和指北针。',
  },
];


function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('文件读取失败'));
    reader.readAsText(file);
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('图片读取失败'));
    reader.readAsDataURL(file);
  });
}

function groupTimelineItems(
  items: SharedChatItem[],
): Array<{ kind: 'single'; item: SharedChatItem } | { kind: 'tool-group'; id: string; items: SharedChatItem[] }> {
  const out: Array<
    { kind: 'single'; item: SharedChatItem } | { kind: 'tool-group'; id: string; items: SharedChatItem[] }
  > = [];
  for (const item of items) {
    if (item.kind === 'tool') {
      let index = out.length - 1;
      while (index >= 0) {
        const entry = out[index];
        if (entry.kind !== 'single' || entry.item.kind !== 'assistant' ||
            entry.item.text.trim() || !entry.item.reasoning) break;
        index--;
      }
      const prev = out[index];
      if (prev && prev.kind === 'tool-group') {
        prev.items.push(item);
      } else {
        out.push({ kind: 'tool-group', id: `tg_${item.id}`, items: [item] });
      }
    } else {
      out.push({ kind: 'single', item });
    }
  }
  return out;
}

export default function StudioPage() {
  const prefs = usePreferences();
  const [locale] = useLocale();
  const en = locale === 'en';
  const initialLocale = useRef(locale === 'en' ? 'en' : 'zh');
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const historyRef = useRef<HTMLDivElement>(null);

  const [mountedPanel, setMountedPanel] = useState<WorkspacePanelId | null>(null);
  const [panelVisible, setPanelVisible] = useState(false);
  const mountedPanelRef = useRef<WorkspacePanelId | null>(mountedPanel);
  mountedPanelRef.current = mountedPanel;

  const bridge = useMemo(() => new RustGisBridge(), []);
  const rustgisAdapter = useMemo(() => new RustGisStudioAdapter(bridge), [bridge]);

  function waitForBridgeReady(timeoutMs = 20000, signal?: AbortSignal): Promise<void> {
    if (bridge.status === 'ready') return Promise.resolve();
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        window.clearTimeout(timer);
        off();
        reject(new Error('已取消等待 RustGIS 引擎就绪'));
      };
      const timer = window.setTimeout(() => {
        off();
        signal?.removeEventListener('abort', onAbort);
        reject(new Error('RustGIS 引擎加载超时，请稍后重试'));
      }, timeoutMs);
      const off = bridge.onStatusChange((next) => {
        if (next === 'ready') {
          window.clearTimeout(timer);
          off();
          signal?.removeEventListener('abort', onAbort);
          resolve();
        } else if (next === 'error') {
          window.clearTimeout(timer);
          off();
          signal?.removeEventListener('abort', onAbort);
          reject(new Error('RustGIS 引擎加载失败'));
        }
      });
      signal?.addEventListener('abort', onAbort, { once: true });
    });
  }

  const waitForBridgeRef = useRef(waitForBridgeReady);
  waitForBridgeRef.current = waitForBridgeReady;

  const workspaceAdapter = useMemo(
    () =>
      new StudioWorkspaceAdapter({
        getActivePanel: () => mountedPanelRef.current,
        setActivePanel: (next) => {
          if (next) {
            // Update ref synchronously so AgentCore's next loop step immediately sees RustGIS tools!
            mountedPanelRef.current = next;
            setMountedPanel(next);
            setPanelVisible(true);
          } else {
            setPanelVisible(false);
          }
        },
        getPanelAdapter: (panel) => (panel === 'rustgis' ? rustgisAdapter : null),
        onPanelOpened: async (panel, signal) => {
          if (panel === 'rustgis') {
            await waitForBridgeRef.current(25000, signal);
          }
        },
      }),
    [rustgisAdapter],
  );
  const transport = useMemo(() => new DirectLlmTransport(), []);

  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus>('loading');
  const [capability, setCapability] = useState<EngineCapability>('unknown');
  const [rustgisLayers, setRustgisLayers] = useState<string[]>([]);
  const [modelModalOpen, setModelModalOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyList, setHistoryList] = useState<SavedStudioSession[]>(() => loadStudioHistory());
  const [input, setInput] = useState('');
  const [pause,setPause]=useState<PauseReport>();
  const [outcome,setOutcome]=useState<'done'|'error'>();
  const editor=useRef<HTMLTextAreaElement>(null);
  useEffect(()=>{
    if(!outcome)return;
    const timer=setTimeout(()=>setOutcome(undefined),1800);
    return ()=>clearTimeout(timer);
  },[outcome]);
  const [running, setRunning] = useState(false);
  const [timeline, setTimeline] = useState<ChatTimelineState>(INITIAL_CHAT_TIMELINE);
  const [pendingAttachments, setPendingAttachments] = useState<AgentAttachment[]>([]);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const { items, liveStatus } = timeline;
  const abortRef = useRef<AbortController | null>(null);
  const spatialUploadsRef = useRef<SpatialUploadRecord[]>([]);
  const listEndRef = useRef<HTMLDivElement>(null);

  const agent = useMemo(
    () =>
      new AgentCore({
        adapter: workspaceAdapter,
        transport,
        onEvent: (event: AgentEvent) => {
          if(event.type==='paused'&&event.report)setPause(event.report);
          if(event.type==='done')setOutcome(/有操作未能完成|执行失败/.test(event.finalText)?'error':'done');
          if(event.type==='tool_end'&&!event.result.ok)setOutcome('error');
          setTimeline((prev) => reduceAgentEvent(prev, event));
        },
      }),
    [workspaceAdapter, transport],
  );
  const [activeSessionId, setActiveSessionId] = useState<string>(() => agent.getSessionId());

  // Consume optional handoff from compact teaching-page Agent
  useEffect(() => {
    const handoff = consumeStudioHandoff();
    if (!handoff) return;
    if (handoff.items.length > 0) {
      setTimeline({ items: handoff.items, liveStatus: null, activeAssistantId: null });
    }
    if (handoff.openPanel === 'rustgis') {
      setMountedPanel('rustgis');
      setPanelVisible(true);
    }
    if (handoff.pendingPrompt) setInput(handoff.pendingPrompt);
  }, []);

  useEffect(() => {
    if (bridgeStatus === 'ready') void bridge.runCommand('ui.theme', { dark: prefs.dark }).catch(() => flashNotice('画布主题未同步'));
  }, [bridge, bridgeStatus, prefs.dark]);

  // Persist session to local history whenever idle with messages
  useEffect(() => {
    if (!prefs.history || running || items.length === 0) return;
    setHistoryList((prev) => upsertStudioSession(prev, activeSessionId, items));
  }, [running, items, activeSessionId, prefs.history]);

  // Close history popover on outside click / Escape
  useEffect(() => {
    if (!historyOpen) return;
    const onDown = (e: MouseEvent) => {
      if (historyRef.current && !historyRef.current.contains(e.target as Node)) {
        setHistoryOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHistoryOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [historyOpen]);

  // Attach RustGisBridge whenever the RustGIS panel is mounted
  useEffect(() => {
    if (mountedPanel !== 'rustgis') {
      setBridgeStatus('loading');
      setCapability('unknown');
      setRustgisLayers([]);
      spatialUploadsRef.current = [];
      return;
    }
    const el = iframeRef.current;
    if (!el) return;
    const detach = bridge.attach(el);
    const offStatus = bridge.onStatusChange((next) => {
      setBridgeStatus(next);

    });
    const offCap = bridge.onCapabilityChange(setCapability);
    const offProj = bridge.onProjectChange((proj) => {
      const map = proj?.maps?.[proj.active_map ?? 0];
      const names = (map?.layers ?? [])
        .map((l) => (typeof l.name === 'string' ? l.name : ''))
        .filter(Boolean);
      setRustgisLayers(names);
    });
    return () => {
      offStatus();
      offCap();
      offProj();
      detach();
    };
  }, [mountedPanel, bridge]);

  useEffect(() => {
    if (mountedPanel === 'rustgis' && bridgeStatus === 'ready') {
      void bridge.runCommand('ui.language', {code: locale === 'en' ? 'en' : 'zh'}).catch(() => {});
    }
  }, [mountedPanel, bridge, bridgeStatus, locale]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: running ? 'auto' : 'smooth' });
  }, [items, running, liveStatus,pause]);

  function flashNotice(msg: string) {
    setUploadNotice(msg);
    window.setTimeout(() => {
      setUploadNotice((cur) => (cur === msg ? null : cur));
    }, 4500);
  }

  async function handleFileSelection(files: FileList | null) {
    if (!files || files.length === 0) return;

    const imported = new Set<string>();
    for (const file of Array.from(files)) {
      if (file.size > 15 * 1024 * 1024) {
        flashNotice(`「${file.name}」超过 15 MB 上限，请先精简数据。`);
        continue;
      }

      if (file.type.startsWith('image/')) {
        try {
          const dataUrl = await readFileAsDataUrl(file);
          const fingerprint = buildFileFingerprint(file.name, file.size, dataUrl);
          if (findDuplicateAttachment(fingerprint, pendingAttachments)) {
            flashNotice(`图片「${file.name}」已在当前对话附件中，未重复添加。`);
            continue;
          }
          setPendingAttachments((prev) => [
            ...prev,
            {
              id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              name: file.name,
              kind: 'image',
              mimeType: file.type,
              size: file.size,
              fingerprint,
              dataUrl,
            },
          ]);
          flashNotice(`已添加参考图片：${file.name}（仅随本次对话发送）`);
        } catch (err) {
          flashNotice(`读取图片失败：${err instanceof Error ? err.message : String(err)}`);
        }
        continue;
      }

      try {
        const text = await readFileAsText(file);
        const fingerprint = buildFileFingerprint(file.name, file.size, text);

        if (/\.rgis\.json$/i.test(file.name)) {
          const data = JSON.parse(text);
          if (!Array.isArray(data?.maps) || !data.maps.length || !data.format ||
            !data.maps.every((m: { layers?: unknown }) => Array.isArray(m?.layers))) {
            throw new Error('无效的 RustGIS 工程文件');
          }
          if (mountedPanelRef.current && !window.confirm('打开工程会替换当前画布，包括未保存的编辑。确定继续吗？')) continue;
          setMountedPanel('rustgis');
          setPanelVisible(true);
          await waitForBridgeReady(60000);
          bridge.sendProjectText(text);
          spatialUploadsRef.current = [];
          imported.clear();
          rustgisAdapter.resetProject();
          agent.endTask();
          setPause(undefined);
          flashNotice('已将工程发送至本地画布，请核对图层与视野。');
          continue;
        }
        if (isSpatialFile(file.name, text)) {
          const {project} = bridge.getProjectSnapshot();
          const dupLayer = imported.has(fingerprint) ? file.name : findDuplicateRustGisLayer(
            file.name,
            fingerprint,
            project?.maps?.[project.active_map ?? 0]?.layers?.map(l => l.name ?? '') ?? rustgisLayers,
            spatialUploadsRef.current,
          );
          if (dupLayer) {
            flashNotice(`「${dupLayer}」已在 RustGIS 画布中，未重复导入。`);
            continue;
          }

          setMountedPanel('rustgis');
          setPanelVisible(true);
          flashNotice(`正在将空间数据「${file.name}」导入 RustGIS 画布…`);
          await waitForBridgeReady();
          await bridge.runCommand('layer.addDataText', {
            fileName: file.name,
            text,
          });
          imported.add(fingerprint);
          spatialUploadsRef.current.push({
            fileName: file.name,
            layerKey: normalizeLayerKey(file.name),
            fingerprint,
          });
          flashNotice(`已导入 RustGIS 画布：${file.name}（Agent 可直接读取其图层结构，原始坐标不出本机）`);
        } else {
          if (findDuplicateAttachment(fingerprint, pendingAttachments)) {
            flashNotice(`文档「${file.name}」已在当前对话附件中，未重复添加。`);
            continue;
          }
          setPendingAttachments((prev) => [
            ...prev,
            {
              id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              name: file.name,
              kind: 'text',
              mimeType: file.type || 'text/plain',
              size: file.size,
              fingerprint,
              textContent: text,
            },
          ]);
          flashNotice(`已添加对话参考文档：${file.name}`);
        }
      } catch (err) {
        flashNotice(`导入「${file.name}」失败：${err instanceof Error ? err.message : String(err)}`);
      }
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function handleNewConversation() {
    if(running)return;
    setPause(undefined);setOutcome(undefined);
    agent.reset();
    setActiveSessionId(agent.getSessionId());
    setTimeline(INITIAL_CHAT_TIMELINE);
    setPendingAttachments([]);
    setHistoryOpen(false);
  }

  function handleLoadSession(session: SavedStudioSession) {
    if (running) return;
    const turns = session.items
      .filter((i): i is typeof i & { kind: 'user' | 'assistant' } =>
        (i.kind === 'user' || i.kind === 'assistant') && Boolean(i.text.trim()),
      )
      .map((i) => ({ role: i.kind, content: i.text }));
    setPause(undefined);setOutcome(undefined);
    agent.restoreHistory(turns, session.id);
    setActiveSessionId(session.id);
    setTimeline({ items: session.items, liveStatus: null, activeAssistantId: null });
    setPendingAttachments([]);
    setHistoryOpen(false);
  }

  function handleOpenOrRestoreRustGis() {
    mountedPanelRef.current = 'rustgis';
    setMountedPanel('rustgis');
    setPanelVisible(true);
  }

  function handleHideRustGis() {
    setPanelVisible(false);
  }

  function handleReleaseRustGis() {
    mountedPanelRef.current = null;
    setPanelVisible(false);
    setMountedPanel(null);
  }

  function finishPausedTask(){
    agent.endTask();setPause(undefined);setOutcome(undefined);
    setTimeline(prev=>({...prev,items:[...prev.items,{id:'end_'+Date.now(),kind:'assistant',text:'任务已结束，已保留当前成果。'}]}));
  }

  async function handleSend(textOverride?: string) {
    const text = (textOverride ?? input).trim();
    const attachmentsToSend = textOverride ? [] : pendingAttachments;
    if ((!text && attachmentsToSend.length === 0) || running) return;
    if(pause && /^(算了|结束任务|取消任务|就这样吧|算了，就这样吧)[。！!， ]*$/.test(text)){
      finishPausedTask();setInput('');return;
    }
    setOutcome(undefined);
    if(pause && planTurn(text,pause).resume)setPause(undefined);
    if (!textOverride) {
      setInput('');
      setPendingAttachments([]);
    }

    const displayText = text || `已发送 ${attachmentsToSend.length} 个附件，请帮我分析。`;
    setTimeline((prev) => ({
      items: [
        ...prev.items,
        {
          id: `u_${Date.now()}`,
          kind: 'user',
          text: displayText,
          attachmentNames: attachmentsToSend.length > 0 ? attachmentsToSend.map((a) => a.name) : undefined,
        },
      ],
      liveStatus: '正在思考…',
      activeAssistantId: null,
    }));
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    try {
      const ctx = await workspaceAdapter.getContext();
      const route = await getDecisionRouter().route(displayText, ctx, controller.signal);
      if (route.decision === 'local_kb') {
        setTimeline((prev) => ({
          items: [
            ...prev.items,
            {
              id: `kb_${Date.now()}`,
              kind: 'assistant',
              text: route.answer,
              source: 'local_kb',
              citations: route.citations,
            },
          ],
          liveStatus: null,
          activeAssistantId: null,
        }));
      } else {
        await agent.runTurn(displayText, controller.signal, attachmentsToSend);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      setOutcome("error");
      const msg = err instanceof Error ? err.message : String(err);
      const { provider, modelId } = getActiveSelection();
      const detail = JSON.stringify(
        {
          timestamp: new Date().toISOString(),
          provider: provider?.name ?? 'unknown',
          baseUrl: provider?.baseUrl ?? '',
          modelId,
          error: msg,
        },
        null,
        2,
      );
      setTimeline((prev) => ({
        items: [
          ...prev.items.map((item) => (item.streaming ? { ...item, streaming: false } : item)),
          { id: `err_${Date.now()}`, kind: 'tool', text: msg, isError: true, errorDetail: detail },
        ],
        liveStatus: null,
        activeAssistantId: null,
      }));
    } finally {
      if(controller.signal.aborted){
        setTimeline(prev=>reduceAgentEvent(prev,{type:'paused',reason:'aborted'}));
        setOutcome(undefined);
      }
      abortRef.current = null;
      setRunning(false);
      setTimeline((prev) => ({
        items: prev.items.map((item) => (item.streaming ? { ...item, streaming: false } : item)),
        liveStatus: null,
        activeAssistantId: null,
      }));
    }
  }

  function downloadProject() {
    const {project, raw} = bridge.getProjectSnapshot();
    if (!project || !raw) return flashNotice('暂时没有可导出的工程，请等待画布更新。');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([raw], {type: 'application/json'}));
    link.download = 'AGISTutor.rgis.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }

  async function handleUndoRedo(action: 'undo' | 'redo') {
    try {
      await bridge.runCommand(action === 'undo' ? 'edit.undo' : 'edit.redo', {});
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setTimeline((prev) => ({
        ...prev,
        items: [...prev.items, { id: `ur_${Date.now()}`, kind: 'tool', text: msg, isError: true }],
      }));
    }
  }

  const providerState = useProviderState();
  const activeSelection = getActiveSelection(providerState);
  const currentModel = activeSelection.provider?.models.find(m=>m.id===activeSelection.modelId);
  const isSplitOpen = mountedPanel === 'rustgis' && panelVisible;
  const isRustGisHidden = mountedPanel === 'rustgis' && !panelVisible;

  const prompts = en ? [
    {index:'01',label:'Plan a thematic map',text:'Recommend a projection, classification and color scheme for mapping population density in China.'},
    {index:'02',label:'Open RustGIS',text:'Open RustGIS, load the countries sample, switch to Equal Earth and fit the map.'},
    {index:'03',label:'Design a print layout',text:'Create an A4 landscape layout with a map frame, legend, scale bar and north arrow.'},
  ] : STARTER_PROMPTS;
  const turnTools = running ? items.slice(items.findLastIndex(i=>i.kind==='user')+1).filter(i=>i.toolTrace) : [];
  const runningLabel = en ? (turnTools.at(-1)?.toolTrace?.status==='running' ? 'Working…' : 'Thinking…') : liveStatus;
  const iframeSrc = `${assetUrl('/rustgis/index.html')}?embed&lang=${initialLocale.current}&webgl`;
  const statusDotClass =
    bridgeStatus === 'error'
      ? 'is-error'
      : capability === 'route-b-full'
        ? 'is-ready'
        : bridgeStatus === 'ready'
          ? 'is-warn'
          : '';
  const statusText =
    bridgeStatus === 'loading'
      ? '加载引擎…'
      : bridgeStatus === 'error'
        ? '引擎失败'
        : capability === 'route-b-full'
          ? '路线 B 同源引擎已就绪'
          : capability === 'ui-only'
            ? '受限版 WASM'
            : '探测引擎…';

  return (
    <main className={`studio-shell${isSplitOpen ? ' has-panel' : ''}`}>
      <section className="studio-agent-pane" aria-label="AGISTutor AI 工作台">
        <header className="studio-header">
          <div className="studio-title-group">
            <a href="#/" className="studio-back-link">
              <Keyline name="arrow-left"/> {en?'Home':'首页'}
            </a>
            <span className="studio-header-sep" aria-hidden="true" />
            <h1 className="studio-title">AGISTutor Agent 工作台</h1>
          </div>

          <div className="studio-header-right">
            <ModelPickerBar onOpenManager={() => setModelModalOpen(true)} popoverAlign="right" />

            <div ref={historyRef} className="studio-history-wrap">
              <button
                type="button"
                className="agent-ghost-btn"
                aria-expanded={historyOpen}
                onClick={() => setHistoryOpen((prev) => !prev)}
              >
                <Keyline name="history"/> {en?'History':'历史'}{historyList.length > 0 ? ` (${historyList.length})` : ''}
              </button>
              {historyOpen && (
                <div className="studio-history-popover" role="dialog" aria-label="历史会话">
                  <div className="studio-history-head">
                    <span>{en?'Local history':'本地历史会话'}</span>
                    <button
                      type="button"
                      className="agent-picker-inline-btn"
                      onClick={handleNewConversation}
                    >
                      <Keyline name="plus"/> {en?'New chat':'新对话'}
                    </button>
                  </div>
                  <div className="studio-history-list agent-scroll">
                    {historyList.length === 0 ? (
                      <p className="agent-picker-empty">{en?'No conversations yet':'暂无历史会话记录'}</p>
                    ) : (
                      historyList.map((s) => (
                        <div
                          key={s.id}
                          className={`studio-history-item${s.id === activeSessionId ? ' is-active' : ''}`}
                        >
                          <button
                            type="button"
                            className="studio-history-item-btn"
                            onClick={() => handleLoadSession(s)}
                          >
                            <span className="studio-history-title">{s.title}</span>
                            <span className="studio-history-meta">
                              {s.items.filter((i) => i.kind === 'user').length} 轮 ·{' '}
                              {formatRelativeTime(s.updatedAt)}
                            </span>
                          </button>
                          <button
                            type="button"
                            className="studio-history-del"
                            aria-label={`删除会话 ${s.title}`}
                            onClick={() => {
                              setHistoryList((prev) => deleteStudioSession(prev, s.id));
                              if (s.id === activeSessionId) {
                                handleNewConversation();
                              }
                            }}
                          >
                            <Keyline name="bin" size={14} />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {!isSplitOpen && (
              <button
                type="button"
                className={`agent-ghost-btn${isRustGisHidden ? ' is-mint' : ''}`}
                onClick={handleOpenOrRestoreRustGis}
                title={
                  isRustGisHidden
                    ? '恢复已隐藏的 RustGIS 画布（保留当前地图资料）'
                    : '按需挂载同源 RustGIS 制图画布'
                }
              >
                {isRustGisHidden && <span className="agent-dot is-ok" aria-hidden="true" />}
                <Keyline name="map"/> {en ? (isRustGisHidden ? 'Restore RustGIS' : 'Open RustGIS canvas') : isRustGisHidden ? '恢复 RustGIS' : '打开 RustGIS 画布'}
              </button>
            )}
            {items.length > 0 && (
              <button type="button" className="agent-ghost-btn" onClick={handleNewConversation}>
                <Keyline name="plus"/> 新对话
              </button>
            )}
          </div>
        </header>

        <div className="studio-chat-container">
          <div className="studio-messages agent-scroll" role="log" aria-live="polite">
            {items.length === 0 ? (
              <div className="studio-empty">
                <span className="studio-eyebrow">AGISTUTOR · CARTOGRAPHIC STUDIO</span>
                <h2>{en?'What would you like to map or explore?':'有什么地理或制图任务需要一起完成？'}</h2>
                <p>
                  {en?'Ask a question or upload spatial data. The canvas opens when a map needs editing.':'直接提问，或上传空间数据开始制图。需要编辑地图时，工作台会自动打开画布。'}
                </p>
                <div className="studio-prompts">
                  {prompts.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      className="studio-prompt-chip"
                      onClick={() => void handleSend(item.text)}
                    >
                      <span className="studio-prompt-index">{item.index}</span>
                      <strong>{item.label}</strong>
                      <span>{item.text}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              groupTimelineItems(items).map((entry) => {
                if (entry.kind === 'tool-group') {
                  return (
                    <div key={entry.id} className="studio-msg">
                      <ToolTraceBundle items={entry.items} />
                    </div>
                  );
                }
                const item = entry.item;
                return (
                  <div key={item.id} className="studio-msg">
                    {item.kind === 'user' && (
                      <div className="studio-msg-user">
                        {item.attachmentNames && item.attachmentNames.length > 0 && (
                          <div className="studio-msg-att-tags">
                            {item.attachmentNames.map((name) => (
                              <span key={name} className="studio-msg-att-tag">
                                <Keyline name="paperclip"/> {name}
                              </span>
                            ))}
                          </div>
                        )}
                        {item.text}
                      </div>
                    )}
                    {item.kind === 'assistant' && (
                      <div className="studio-msg-assistant">
                        {item.reasoning && (
                          <ReasoningDisclosure
                            reasoning={item.reasoning}
                            streaming={Boolean(item.streaming && !item.text)}
                          />
                        )}
                        {(item.text || item.streaming) && (
                          <AgentMarkdown
                            content={item.text}
                            streaming={Boolean(item.streaming)}
                            citations={item.citations}
                          />
                        )}

                      </div>
                    )}
                  </div>
                );
              })
            )}
            {!running && pause && <PauseCard report={pause} onContinue={()=>void handleSend('继续执行剩余任务，先核对当前画布，保留手动修改。')}
              onEdit={()=>{setInput(value=>value||'调整任务：');editor.current?.focus();}} onEnd={finishPausedTask}/>}
            {!running && !pause && outcome && <AgentStatus phase={outcome} label={en?(outcome==='error'?'Execution error':'Turn finished'):outcome==='error'?'执行出现错误':'本轮已结束'}/>}

            <div ref={listEndRef} />
          </div>

          <form
            className="studio-composer"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
          >
            {running && runningLabel && (
              <details className="studio-turn-progress">
                <summary>
                  <AgentStatus phase={liveStatus?.includes('未完成')?'error':turnTools.at(-1)?.toolTrace?.status==='running'?'working':'thinking'} label={runningLabel}/>
                  <span>{turnTools.length} {en?'tools':'次工具调用'} ▾</span>
                </summary>
                <ol>
                  {turnTools.map(({id,toolTrace:t})=>t && <li key={id}>
                    {t.status==='ok'?'✓':t.status==='running'?'…':'!'} {en?t.name:actionLabel(t.name,t.args)}
                    {!!t.commands?.length && <small> · {t.commands.length} {en?'commands':'条命令'}</small>}
                  </li>)}
                  {!turnTools.length && <li>{en?'Waiting for the first operation':'等待首个操作'}</li>}
                </ol>
              </details>
            )}
            <div className="studio-composer-box">
              {(rustgisLayers.length > 0 || pendingAttachments.length > 0 || uploadNotice) && (
                <div className="studio-context-strip">
                  {rustgisLayers.length > 0 && (
                    <span
                      className="studio-ctx-chip is-canvas"
                      title={`画布当前图层：${rustgisLayers.join('、')}（Agent 通过脱敏摘要自动读取）`}
                    >
                      <span className="agent-dot is-ok" aria-hidden="true" />
                      {en?'Layers':'画布图层'} · {rustgisLayers.slice(0, 2).join('、')}
                      {rustgisLayers.length > 2 ? ` 等 ${rustgisLayers.length} 个` : ''}
                    </span>
                  )}
                  {pendingAttachments.map((att) => (
                    <span key={att.id} className="studio-ctx-chip">
                      <span>
                        {att.kind === 'image' ? '参考图' : '文档'} · {att.name}
                      </span>
                      <button
                        type="button"
                        className="studio-ctx-chip-del"
                        aria-label={`移除附件 ${att.name}`}
                        onClick={() =>
                          setPendingAttachments((prev) => prev.filter((a) => a.id !== att.id))
                        }
                      >
                        <Keyline name="x" size={13} />
                      </button>
                    </span>
                  ))}
                  {uploadNotice && <span className="studio-upload-notice">{uploadNotice}</span>}
                </div>
              )}

              <textarea ref={editor}
                className="agent-scroll"
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                  if (e.key === 'Enter' && !e.shiftKey && (prefs.enter || e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder={en?'Ask a question or describe a map…':running ? '可先输入调整要求，停止后发送…' : prefs.enter ? '输入地理问题或制图指令…（Enter 发送 · Shift+Enter 换行）' : '输入地理问题或制图指令…（Ctrl / ⌘ + Enter 发送）'}
              />

              <div className="studio-composer-bar">
                <div className="studio-composer-left">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    hidden
                    accept=".geojson,.json,.kml,.gpx,.csv,.wkt,.md,.txt,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => void handleFileSelection(e.target.files)}
                  />
                  <button
                    type="button"
                    className="studio-composer-tool-btn"
                    disabled={running}
                    onClick={() => fileInputRef.current?.click()}
                    title="工程（.rgis.json）和空间文件（GeoJSON/KML/CSV）自动导入 RustGIS 画布；文档与图片作为本次对话参考附件"
                  >
                    <Keyline name="paperclip"/> {en?'Upload data':'上传数据'}
                  </button>
                  <SessionTelemetryPill
                    items={items}
                    modelId={activeSelection.modelId}
                    contextLimit={currentModel?.contextOverride??currentModel?.context}
                    providerName={activeSelection.provider?.name ?? ''}
                    sessionId={activeSessionId}
                  />
                </div>

                <div className="studio-composer-right">

                  {running ? (
                    <button
                      type="button"
                      className="studio-send-btn is-stop"
                      key="stop"
                      onClick={event => {
                        event.preventDefault();
                        abortRef.current?.abort();
                      }}
                    >
                      <Keyline name="square"/> {en?'Stop':'停止'}
                    </button>
                  ) : (
                    <button
                      key="send" type="submit"
                      className="studio-send-btn"
                      disabled={!input.trim() && pendingAttachments.length === 0}
                    >
                      <Keyline name="send"/> {en?'Send':'发送'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </form>
        </div>
      </section>

      {mountedPanel === 'rustgis' && (
        <section
          className={`studio-canvas-pane${panelVisible ? '' : ' is-hidden'}`}
          aria-label="RustGIS 制图画布"
          aria-hidden={!panelVisible}
        >
          <div className="studio-canvas-float-bar" role="toolbar" aria-label="RustGIS 画布控制">
            <span className="studio-status-bar" title={statusText}>
              <span className={`studio-status-dot ${statusDotClass}`} />
              <span>{statusText}</span>
            </span>
            <span className="studio-float-sep" aria-hidden="true" />
            <button
              type="button"
              className="studio-float-btn"
              disabled={bridgeStatus !== 'ready' || running}
              onClick={() => void handleUndoRedo('undo')}
            >
              <Keyline name="undo"/> {en?'Undo edit':'撤销编辑'}
            </button>
            <button
              type="button"
              className="studio-float-btn"
              disabled={bridgeStatus !== 'ready' || running}
              onClick={() => void handleUndoRedo('redo')}
            >
              <Keyline name="redo"/> {en?'Redo':'重做'}
            </button>
            <button type="button" className="studio-float-btn" disabled={bridgeStatus !== 'ready' || running}
              onClick={() => void bridge.runCommand('map.prevExtent', {}).catch(() => flashNotice('没有可恢复的上一视图'))}>
              <Keyline name="arrow-left"/> {en?'Previous view':'上一视图'}
            </button>
            <button type="button" className="studio-float-btn" disabled={bridgeStatus !== 'ready' || running}
              onClick={downloadProject} title="下载可重新打开的 RustGIS 工程">
              <Keyline name="database"/> {en?'Export project':'导出工程'}
            </button>
            <span className="studio-float-sep" aria-hidden="true" />
            <button
              type="button"
              className="studio-float-btn"
              onClick={handleHideRustGis}
              title="暂时隐藏画布，保留当前地图数据与状态"
            >
              {en?'Hide':'关闭'}
            </button>
            <button
              type="button"
              className="studio-float-btn is-danger"
              onClick={handleReleaseRustGis}
              title="彻底卸载画布并释放内存，下次重新打开将不保留当前数据"
            >
              {en?'Unload':'释放'}
            </button>
          </div>

          <div className="studio-canvas-wrap">
            <iframe
              ref={iframeRef}
              className="studio-iframe"
              src={iframeSrc}
              title="RustGIS 制图画布"
              allow="clipboard-read; clipboard-write"
            />
          </div>
        </section>
      )}

      <ModelManagerModal open={modelModalOpen} onClose={() => setModelModalOpen(false)} />
    </main>
  );
}
