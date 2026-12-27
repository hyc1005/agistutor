import type { SurveyGnssGeometryProps } from '../gis-primitives/types';
import { TeachingGlobe } from './TeachingGlobe';
import { setWebglSuspended } from '../../ui/webgl-budget';
import {
  TeachingImageButton,
  TeachingImageConfirmCard,
  type ImageConsent,
  type PendingVisionDraft,
} from './TeachingImage';
import { recipient, visualTurn } from '../teaching-vision';
import { quoteLimit, readLesson, selectedProse } from '../teaching-reading';
import { Keyline } from './Keyline';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { getAgentContext, type AgentAssistRequest, useAgentContext } from '../../agent-context';
import { AgentCore } from '../core';
import { CoursePageAdapter } from '../adapters/course-page-adapter';
import { DirectLlmTransport } from '../transports/direct-llm';
import { getDecisionRouter } from '../decision-router';
import {
  deleteSidebarSession,
  formatRelativeTime,
  loadSidebarHistory,
  upsertSidebarSession,
  type SavedStudioSession,
} from '../history-store';
import { setStudioHandoff, type StudioMapHandoffSpec } from '../session-store';
import { CompactMapResultCard, inferMapCardFromTurn } from './CompactMapResultCard';
import type { AgentEvent } from '../types';
import { ModelManagerModal, ModelPickerBar } from './ModelManagerModal';
import {useReplyScroll} from './useReplyScroll';
import { AgentMarkdown } from './AgentMarkdown';
import { AgentStatus } from './AgentStatus';
import { GisWidgetCard } from './GisWidgetCard';
import { GisPrimitiveCard } from './GisPrimitiveCard';
import { GisDiagramCard } from './GisDiagramCard';
import {
  DEFAULT_ANCHOR_FOLLOW_UP_TEXT,
  formatAnchoredUserInput,
} from '../gis-widgets/registry';
import type { WidgetAnchor, IdwSurfaceProps, VariogramCurveProps } from '../gis-widgets/types';
import { AgisGeoBot } from './AgisGeoBot';
import { canSafelyRegenerate, ReplyActionBar } from './ReplyActionBar';
import { SelectionExplainPopover } from './SelectionExplainPopover';
import { ExecutionTimeline, ToolTraceBundle } from './ToolTraceGroup';
import { describeFailure } from '../diagnostics';
import {
  groupTimelineItems,
  INITIAL_CHAT_TIMELINE,
  reduceAgentEvent,
  type ChatTimelineState,
} from './chat-stream-reducer';
import './agent-ui.css';
import './agent-progress.css';

function isExcludedRoute(hash: string): boolean {
  return hash === '#/studio';
}

// In-memory session-isolated draft store for Teaching Assistant.
const teachingDrafts = new Map<string, string>();

export default function GlobalCompactAgent() {
  const pageCtx = useAgentContext();
  const draftKey = JSON.stringify([pageCtx.route, pageCtx.courseId, pageCtx.chapterId, !!pageCtx.lab]);
  return <TeachingSession draftKey={draftKey} />;
}

function TeachingSession({ draftKey }: { draftKey: string }) {
  const pageCtx = useAgentContext();
  const hash = pageCtx.route;
  const [queue, setQueue] = useState<AgentAssistRequest[]>([]);
  const pending = queue[0];
  const dequeue = () => setQueue(list => list.slice(1));
  const [sources, setSources] = useState<Record<string, string[]>>({});
  const [lastImageQuestion, setLastImageQuestion] = useState<{ id:string; text:string }>();
  const [visionDraft, setVisionDraft] = useState<PendingVisionDraft | null>(null);
  const activeMediaKey = pageCtx.activeMedia ? pageCtx.activeMedia.id + pageCtx.activeMedia.src : '';
  useEffect(() => {
    setVisionDraft((prev) => (prev && prev.mediaKey === activeMediaKey ? prev : null));
  }, [activeMediaKey]);
  const [quote, setQuote] = useState('');
  const gnssByCard=useRef(new Map<string,SurveyGnssGeometryProps>());
  const editsByCard = useRef(new Map<string, IdwSurfaceProps | VariogramCurveProps>());
  const [widgetAnchor, setWidgetAnchor] = useState<WidgetAnchor | null>(null);
  const [selection, setSelection] = useState('');
  useEffect(() => {
    const change = () => setSelection(selectedProse());
    document.addEventListener('selectionchange', change);
    return () => document.removeEventListener('selectionchange', change);
  }, []);
  const [open, setOpen] = useState(false);
  const [modelModalOpen, setModelModalOpen] = useState(false);
  type Hint = {callId:string;question:string;summary?:string;anchor?:WidgetAnchor};
  const latestHint=useRef<Hint|null>(null);
  const [suggestion,setSuggestion]=useState<Hint|null>(null);
  function suggest(next:Hint|null){
    latestHint.current=next;
    setSuggestion(prev=>prev && next && prev.callId===next.callId && prev.question===next.question?prev:next);
  }
  const [input, setInput] = useState(() => teachingDrafts.get(draftKey) ?? '');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyList, setHistoryList] = useState<SavedStudioSession[]>(() => loadSidebarHistory());
  const [activeSessionId, setActiveSessionId] = useState<string>(() => `sb_${Date.now().toString(36)}`);
  const historyRef = useRef<HTMLDivElement>(null);
  const [running, setRunning] = useState(false);
  const [turnStartedAt, setTurnStartedAt] = useState<number | undefined>(undefined);
  const [timeline, setTimeline] = useState<ChatTimelineState>(INITIAL_CHAT_TIMELINE);
  const { items, liveStatus } = timeline;
  const abortRef = useRef<AbortController | null>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const {logProps, showLatest, followLatest, scrollToLatest, jumpToLatest} = useReplyScroll();

  useEffect(() => {
    setInput(teachingDrafts.get(draftKey) ?? '');
  }, [draftKey]);

  useEffect(() => {
    if (input) teachingDrafts.set(draftKey, input);
    else teachingDrafts.delete(draftKey);
  }, [draftKey, input]);

  // Persist completed turns to sidebar history
  useEffect(() => {
    if (running || items.length === 0) return;
    setHistoryList((prev) => upsertSidebarSession(prev, activeSessionId, items));
  }, [running, items, activeSessionId]);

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

  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(140, Math.max(44, el.scrollHeight))}px`;
  }, [input, open]);

  const adapter = useMemo(() => new CoursePageAdapter(), []);
  const transport = useMemo(() => new DirectLlmTransport(), []);

  const agent = useMemo(
    () =>
      new AgentCore({
        adapter,
        transport,
        onEvent: (event: AgentEvent) => {
          const now = Date.now();
          setTimeline((prev) => reduceAgentEvent(prev, event, now));
        },
      }),
    [adapter, transport],
  );

  useEffect(() => () => abortRef.current?.abort(), []);

  const excluded = isExcludedRoute(hash);

  useEffect(() => {
    if (excluded) setOpen(false);
  }, [excluded]);

  useEffect(() => {
    const root = document.documentElement;
    if (open && !excluded) {
      root.dataset.agentDrawer = 'open';
    } else {
      delete root.dataset.agentDrawer;
    }
    return () => {
      delete root.dataset.agentDrawer;
    };
  }, [open, excluded]);

  async function submitQuestion(
    text: string,
    page = getAgentContext(),
    consent?: ImageConsent,
    quoteOverride?: string,
    anchorOverride?: WidgetAnchor | null,
  ) {
    suggest(null);
    const effectiveAnchor = anchorOverride !== undefined ? anchorOverride : widgetAnchor;
    const trimmed = text.trim() || (effectiveAnchor ? DEFAULT_ANCHOR_FOLLOW_UP_TEXT : '');
    if (!trimmed || page.route !== (location.hash || '#/')) return;
    if (abortRef.current) {
      if (consent) return;
      setQueue(list => [...list, { intent:'general', prompt:trimmed, context:page }]);
      return;
    }
    if (anchorOverride === undefined && widgetAnchor) {
      setWidgetAnchor(null);
    }
    const effectiveQuote = quoteOverride !== undefined ? quoteOverride : quote;
    const reading = page.lab ? { visible:[], neighbors:[], quote:effectiveQuote || undefined } : page.reading ?? readLesson(trimmed, effectiveQuote || undefined);
    const latest = items.findLast(item => item.kind === 'widget' || item.kind === 'primitive' || item.kind === 'diagram');
    const source = effectiveAnchor ?? latest?.widget;
    const edited = !effectiveAnchor && latest ? editsByCard.current.get(latest.id) : undefined;
    const survey=!effectiveAnchor && latest?.primitive?.primitiveId==='survey_gnss_geometry'
      ? gnssByCard.current.get(latest.id) ?? latest.primitive.props as SurveyGnssGeometryProps : undefined;
    adapter.begin({ ...page, reading }, {
      gnss:survey?.mode==='gnss_trilateration_dop'?survey:undefined,
      question: trimmed,
      previous: source?.widgetId === 'idw_surface' || source?.widgetId === 'variogram_curve' ? (edited ?? source.props as IdwSurfaceProps | VariogramCurveProps) : undefined,
      pinned: !!effectiveAnchor,
    });
    if (page.activeMedia) setLastImageQuestion({ id:page.activeMedia.id, text:trimmed });
    followLatest(true);
    const startedAt = Date.now();
    setTurnStartedAt(startedAt);
    const id = 'question-' + startedAt;
    setTimeline((prev) => ({
      items: [
        ...prev.items,
        { id, kind: 'user', text: trimmed, widgetAnchor: effectiveAnchor ?? undefined },
      ],
      liveStatus: '正在思考…',
      activeAssistantId: null,
    }));
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    try {
      if (consent) {
        agent.setTransport(visualTurn(consent.image, () =>
          recipient()?.key === consent.recipientKey && getAgentContext().activeMedia === page.activeMedia
          && getAgentContext().route === page.route && !controller.signal.aborted));
      }
      const ctx = await adapter.getContext();
      const supplied = ctx.state;
      const evidence: string[] = [
        supplied.quote && '引用 · ' + supplied.quote,
        supplied.activeMedia && (consent ? '申请读图 · ' : '仅图文说明 · ') + supplied.activeMedia.title,
        supplied.lab && '实验 · ' + supplied.lab.title + ' · ' + supplied.lab.step + '/' + supplied.lab.total,
        supplied.lab?.feedback, supplied.lab?.result, supplied.chapterTitle,
        ...supplied.visible, ...supplied.neighbors.map((line:string) => '补充 · ' + line),
      ].filter((line): line is string => Boolean(line));
      setSources(prev => ({...prev, [id]: evidence}));
      const route = consent || effectiveAnchor
        ? { decision: 'llm' as const }
        : await getDecisionRouter().route(trimmed, ctx, controller.signal);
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
        const modelPrompt = effectiveAnchor
          ? formatAnchoredUserInput(trimmed, effectiveAnchor) + '\n仅解释时不要重复调用 render_gis_widget。'
          : trimmed;
        await agent.runTurn(modelPrompt, controller.signal);
        if (consent) setSources(prev => ({...prev, [id]: evidence.map(line => line.replace(/^申请读图 · /, '已发送图片 · '))}));
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      const rawError = err instanceof Error ? err.message : String(err);
      const summary = consent
        ? `本次读图未完成：${describeFailure(rawError, false)}`
        : /^(尚未配置|请先|引用资料过长|鉴权失败|账户余额不足|接口或模型不存在|请求触发限流|无法连接|模型请求失败)/.test(rawError)
          ? rawError.split('\n')[0]
          : describeFailure(rawError, false);
      setTimeline((prev) => ({
        items: [
          ...prev.items.map((item) => (item.streaming ? { ...item, streaming: false } : item)),
          { id: `err_${Date.now()}`, kind: 'tool', text: summary, errorDetail: rawError, isError: true },
        ],
        liveStatus: null,
        activeAssistantId: null,
      }));
    } finally {
      agent.setTransport(transport);
      adapter.end();
      abortRef.current = null;
      setRunning(false);
      const elapsedMs = Date.now() - startedAt;
      setTimeline((prev) => ({
        items: prev.items.map((item) => item.id === id ? {...item, elapsedMs} : (item.streaming ? { ...item, streaming: false } : item)),
        liveStatus: null,
        activeAssistantId: null,
      }));
    }
  }

  const submitRef = useRef(submitQuestion);
  submitRef.current = submitQuestion;

  useEffect(() => {
    setWebglSuspended('teaching-drawer', open);
    return () => setWebglSuspended('teaching-drawer', false);
  }, [open]);

  useEffect(() => {
    window.__AGIS_AGENT_MOUNTED__ = true;
    const onAssist = (evt: Event) => {
      const custom = evt as CustomEvent<AgentAssistRequest>;
      if (isExcludedRoute(window.location.hash || '#/')) return;
      custom.preventDefault();
      setOpen(true);
      const prompt = custom.detail?.prompt?.trim();
      if (prompt) {
        void submitRef.current(prompt, custom.detail.context);
      }
    };
    window.addEventListener('agis:agent-assist', onAssist);
    return () => {
      window.__AGIS_AGENT_MOUNTED__ = false;
      window.removeEventListener('agis:agent-assist', onAssist);
    };
  }, []);

  useEffect(() => {
    scrollToLatest();
  }, [items, open, running, liveStatus]);

  function pinSelection() {
    if (Array.from(selection).length > quoteLimit) {
      toast.warning('请将选区缩短至 1000 字以内');
      return;
    }
    setQuote(selection);
    window.getSelection()?.removeAllRanges();
    setOpen(true);
  }

  if (excluded) return null;
  const explainPopover = (
    <SelectionExplainPopover
      allowLesson={!excluded}
      busy={running}
      onBusyNotice={() => toast.info('当前回复进行中，请等待本轮完成后再解释')}
      onExplain={(sel) => {
        setOpen(true);
        const prompt = sel.kind === 'reply'
          ? `请只读解释这段内容：「${sel.text}」${sel.context ? `\n局部上下文：${sel.context}` : ''}`
          : `请解释一下选中的教材内容：「${sel.text}」`;
        void submitQuestion(prompt, getAgentContext(), undefined, sel.text);
      }}
    />
  );
  const globe = hash === '#/' ? null : (
    <TeachingGlobe open={open} selection={!!selection} lab={!!pageCtx.lab}
      activate={selection ? pinSelection : () => setOpen(true)} />
  );
  if (!open) return <>{explainPopover}{globe}</>;

  const contextLabel =
    pageCtx.activeMedia?.title ??
    (pageCtx.lab && pageCtx.lab.title + ' · ' + pageCtx.lab.step + '/' + pageCtx.lab.total) ??
    pageCtx.chapterTitle ??
    document.querySelector<HTMLElement>('.course-detail h1, .lesson:not([hidden]) .scene-notes h2')?.innerText ??
    (hash === '#/' ? '首页 · 水滴地球' : '当前页暂无可引用内容');

  const visualQuestion = input.trim() ||
    (lastImageQuestion && lastImageQuestion.id === pageCtx.activeMedia?.id ? lastImageQuestion.text : '') ||
    '请根据图片和教材讲解这张图，说明看不清或无法确定的细节。';

  function handleOpenInStudio(mapSpec?: StudioMapHandoffSpec) {
    setStudioHandoff({
      items,
      pendingPrompt: input.trim() || undefined,
      openPanel: mapSpec ? 'rustgis' : undefined,
      mapSpec,
    });
    setOpen(false);
    window.location.hash = '#/studio';
  }

  const lastItemIsError = Boolean(items.at(-1)?.isError);
  const botState = running ? 'thinking' : (selection || pending || lastItemIsError) ? 'notify' : 'idle';
  const hint=!input&&!running&&!widgetAnchor&&!visionDraft&&!quote&&!pending?suggestion:null;
  function offer(next:Hint){
    if(!input&&!running&&!widgetAnchor&&!pending&&!visionDraft&&!quote) suggest(next);
  }
  function accept(){
    const current=latestHint.current;
    if(!hint||!current) return;
    setInput(current.summary?current.question+'（当前实验：'+current.summary+'）':current.question);
    if(current.anchor) setWidgetAnchor(current.anchor);
    suggest(null);
    composerRef.current?.focus();
  }
  const hasComposerTray = Boolean(visionDraft || quote || widgetAnchor || selection || pending);

  return (
    <>
      {explainPopover}
      {globe}
      <aside className="compact-agent-drawer" onKeyDown={event => {
        if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
          event.stopPropagation();
          setOpen(false);
        }
      }} role="dialog" aria-label="AI 地理助教">
        <header className="compact-agent-head">
          <div className="compact-agent-brand">
            <AgisGeoBot
              size={34}
              state={botState}
              showMoon={false}
              showGrid={false}
              focusTargetRef={composerRef}
            />
            <div className="compact-agent-brand-text">
              <h2>AI 地理助教</h2>
              <span className="compact-agent-brand-sub" title={contextLabel}>
                {running ? (liveStatus || '正在思考…') : contextLabel}
              </span>
            </div>
          </div>
          <div className="compact-agent-head-actions">
            <button
              type="button"
              className="agent-ghost-btn"
              disabled={running}
              onClick={() => {
                agent.reset();
                setActiveSessionId(`sb_${Date.now().toString(36)}`);
                setSources({});
                setLastImageQuestion(undefined);
                setVisionDraft(null);
                setQueue([]);
                setQuote('');
                setTimeline(INITIAL_CHAT_TIMELINE);
                setHistoryOpen(false);
              }}
              title="新建对话"
              aria-label="新建对话"
            >
              <Keyline name="plus" size={14} />
            </button>
            <div className="studio-history-wrap" ref={historyRef}>
              <button
                type="button"
                className="agent-ghost-btn"
                aria-expanded={historyOpen}
                aria-label="历史对话"
                title={`历史对话 (${historyList.length})`}
                onClick={() => setHistoryOpen((prev) => !prev)}
              >
                <Keyline name="history" size={14} />
                {historyList.length > 0 && <span className="studio-history-count">{historyList.length}</span>}
              </button>
              {historyOpen && (
                <div className="studio-history-popover" role="dialog" aria-label="侧边栏历史对话">
                  <div className="studio-history-head">
                    <span>历史对话</span>
                  </div>
                  <div className="studio-history-list agent-scroll">
                    {historyList.length === 0 ? (
                      <p className="agent-picker-empty">暂无历史对话</p>
                    ) : (
                      historyList.map((s) => (
                        <div key={s.id} className={`studio-history-item${s.id === activeSessionId ? ' is-active' : ''}`}>
                          <button
                            type="button"
                            className="studio-history-item-btn"
                            disabled={running}
                            onClick={() => {
                              agent.reset();
                              setActiveSessionId(s.id);
                              setTimeline({ items: s.items, liveStatus: null, activeAssistantId: null });
                              setSources({});
                              setHistoryOpen(false);
                            }}
                          >
                            <span className="studio-history-title">{s.title}</span>
                            <span className="studio-history-meta">{formatRelativeTime(s.updatedAt)}</span>
                          </button>
                          <button
                            type="button"
                            className="studio-history-del"
                            aria-label={`删除对话 ${s.title}`}
                            onClick={() => setHistoryList((prev) => deleteSidebarSession(prev, s.id))}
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
            <button type="button" className="agent-ghost-btn" onClick={() => handleOpenInStudio()} title="在独立工作台继续对话">
              工作台 <Keyline name="arrow-up-right" size={13} />
            </button>
            <button type="button" className="agent-ghost-btn compact-agent-close-btn" onClick={() => setOpen(false)} aria-label="关闭" title="关闭 (Esc)">
              <Keyline name="x" size={14} />
            </button>
          </div>
        </header>

        <div className="compact-agent-subbar">
          <ModelPickerBar onOpenManager={() => setModelModalOpen(true)} popoverAlign="left" />
        </div>

        <div className="compact-agent-messages-wrap">
        <div {...logProps} className="compact-agent-messages agent-scroll" role="log" aria-live="polite">
          {items.length === 0 ? (
            <div className="compact-agent-empty">
              <p className="agent-muted-note">
                直接询问当前内容，或选中教材中的一段文字，点击“引用到助教”。发送后可展开问题下方的资料。
              </p>
            </div>
          ) : (() => {
            const entries = groupTimelineItems(items, running);
            const activeWidgetIds = new Set(
              items
                .filter((i) => i.kind === 'widget' || i.kind === 'primitive' || i.kind === 'diagram')
                .slice(-2)
                .map((i) => i.id),
            );
            const hasActiveChain = entries.some((e) => e.kind === 'chain' && e.active);
            const lastItem = items.at(-1);
            const hasVisibleReply = Boolean(lastItem?.kind === 'assistant' && lastItem.streaming && lastItem.text.trim());
            const runningTools = items.filter((i) => i.toolTrace?.status === 'running');
            const showWaiting = running && liveStatus && !hasActiveChain && !hasVisibleReply;
            return <>
              {entries.map(entry => {
                if (entry.kind === 'chain') return <div className="studio-msg" key={entry.id}>
                  <ExecutionTimeline chain={entry} />
                </div>;
                const item = entry.item;
                return (
                  <div key={item.streamKey ?? item.id} className="studio-msg">
                    {item.kind === 'user' && (
                      <div className="studio-msg-user">
                        {item.widgetAnchor && (
                          <div className="gis-widget-anchor-badge" title={item.widgetAnchor.truth}>
                            图示参数 · {item.widgetAnchor.label}
                          </div>
                        )}
                        {item.text}
                      </div>
                    )}
                    {item.kind === 'user' && sources[item.id] && <details className="teaching-sources">
                      <summary>{sources[item.id][0]?.slice(0,45) || '暂无正文引用'}</summary>
                      {sources[item.id].map((line,i) => <p key={i}>{line}</p>)}
                    </details>}
                    {item.kind === 'assistant' && (() => {
                      const idx = items.findIndex((i) => i.id === item.id);
                      let turnUser: typeof item | undefined;
                      let turnStartIdx = 0;
                      for (let k = idx - 1; k >= 0; k--) {
                        if (items[k].kind === 'user') { turnUser = items[k]; turnStartIdx = k; break; }
                      }
                      const turnItems = items.slice(turnStartIdx, idx + 1);
                      const usedVision = Boolean(turnUser && sources[turnUser.id]?.some((s) => s.startsWith('已发送图片 · ') || s.startsWith('申请读图 · ')));
                      const regenAllowed = canSafelyRegenerate(items, item.id, usedVision);
                      const isLatestAssistant = !items.slice(idx + 1).some((it) => it.kind === 'assistant' && Boolean(it.text));
                      const mapCard = isLatestAssistant && !item.streaming && item.text && turnUser
                        ? inferMapCardFromTurn(turnUser.text, item.text)
                        : null;
                      return (
                        <div className="studio-msg-assistant">
                          {(item.text || item.streaming) && (
                            <AgentMarkdown
                              content={item.text}
                              onProgress={scrollToLatest}
                              streaming={Boolean(item.streaming)}
                              citations={item.citations}
                            />
                          )}
                          {mapCard && (
                            <CompactMapResultCard
                              spec={mapCard}
                              onOpenInStudio={(spec) => handleOpenInStudio(spec)}
                            />
                          )}
                          {!item.streaming && item.text && (
                            <ReplyActionBar
                              item={item}
                              turnUser={turnUser}
                              turnItems={turnItems}
                              canRegenerate={regenAllowed}
                              running={running}
                              onRegenerate={
                                turnUser
                                  ? () =>
                                      void submitQuestion(
                                        turnUser.text,
                                        getAgentContext(),
                                        undefined,
                                        undefined,
                                        turnUser.widgetAnchor ?? null,
                                      )
                                  : undefined
                              }
                              onQuote={(excerpt) => setQuote(excerpt)}
                            />
                          )}
                        </div>
                      );
                    })()}
                    {item.kind === 'widget' && item.widget && (
                      <GisWidgetCard
                        widget={item.widget}
                        collapsedByDefault={!activeWidgetIds.has(item.id)}
                        running={running}
                        onLiveChange={props=>editsByCard.current.set(item.id,props)}
                        onSuggest={(question,anchor)=>offer({question,anchor,callId:anchor.callId})}
                        onPinAnchor={(anchor) => {
                          suggest(null);setWidgetAnchor(anchor);
                          composerRef.current?.focus();
                        }}
                      />
                    )}
                    {item.kind === 'primitive' && item.primitive && (
                      <GisPrimitiveCard
                        primitive={item.primitive}
                        onSurveyChange={props=>gnssByCard.current.set(item.id,props)}
                        onSuggest={(question,summary)=>offer({callId:item.id,question,summary})}
                        collapsedByDefault={!activeWidgetIds.has(item.id)}
                        running={running}
                        onAskTutor={(prompt) => {
                          if(input || running) return;
                          suggest(null);setInput(prompt);
                          composerRef.current?.focus();
                        }}
                      />
                    )}
                    {item.kind === 'diagram' && item.diagram && (
                      <GisDiagramCard
                        diagram={item.diagram}
                        collapsedByDefault={!activeWidgetIds.has(item.id)}
                        running={running}
                        onAskTutor={(prompt) => {
                          if(input || running) return;
                          suggest(null);setInput(prompt);
                          composerRef.current?.focus();
                        }}
                      />
                    )}
                    {item.kind === 'tool' && (
                      <ToolTraceBundle items={[item]} />
                    )}
                  </div>
                );
              })}
              {showWaiting && (
                <AgentStatus
                  phase={runningTools.length > 0 ? 'working' : 'thinking'}
                  label={runningTools.length > 1 ? `并行执行 ${runningTools.length} 项操作…` : liveStatus}
                  startedAt={turnStartedAt}
                  delayMs={0}
                />
              )}
            </>;
          })()}
        </div>
        {showLatest && (
          <button
            type="button"
            className="agent-return-latest"
            aria-label="回到最新"
            title="回到最新"
            onClick={jumpToLatest}
          >
            <Keyline name="chevron-down" size={16} />
          </button>
        )}
        </div>

        <form
          className="compact-agent-composer"
          onSubmit={(e) => {
            e.preventDefault();
            const text = input;
            setInput('');
            void submitQuestion(text);
          }}
        >
          {hasComposerTray && (
            <div className="compact-agent-composer-tray">
              {visionDraft && !running && (
                <TeachingImageConfirmCard
                  draft={visionDraft}
                  question={visualQuestion}
                  onConfirm={(consent) => {
                    setVisionDraft(null);
                    void submitQuestion(visualQuestion, pageCtx, consent);
                    setInput('');
                  }}
                  onCancel={() => setVisionDraft(null)}
                />
              )}
              {quote && (
                <div className="compact-agent-chip-bar">
                  <span className="compact-agent-chip-text">引用：{quote}</span>
                  <button type="button" className="compact-agent-inline-btn" onClick={() => setQuote('')}>移除</button>
                </div>
              )}
              {widgetAnchor && (
                <div className="compact-agent-chip-bar gis-widget-anchor-chip" title={widgetAnchor.truth}>
                  <span className="compact-agent-chip-text">引用图示 · {widgetAnchor.label}</span>
                  <button
                    type="button"
                    className="compact-agent-inline-btn"
                    aria-label="移除图示引用"
                    onClick={() => setWidgetAnchor(null)}
                  >
                    ×
                  </button>
                </div>
              )}
              {selection && (
                <div className="compact-agent-chip-bar">
                  <span className="compact-agent-chip-text">已选中教材片段</span>
                  <button
                    type="button"
                    className="compact-agent-inline-btn is-accent"
                    onMouseDown={e => e.preventDefault()}
                    onClick={pinSelection}
                  >
                    引用到助教
                  </button>
                </div>
              )}
              {pending && (
                <div className="compact-agent-chip-bar" role="status">
                  <span className="compact-agent-chip-text">
                    待发送（{queue.length}）：{pending.context.activeMedia?.title ?? pending.prompt}
                  </span>
                  <div className="compact-agent-chip-actions">
                    <button
                      type="button"
                      className="compact-agent-inline-btn is-accent"
                      disabled={running}
                      onClick={() => {
                        dequeue();
                        void submitQuestion(pending.prompt!, pending.context);
                      }}
                    >
                      立即发送
                    </button>
                    <button type="button" className="compact-agent-inline-btn" onClick={dequeue}>取消</button>
                  </div>
                </div>
              )}
            </div>
          )}
          <div className="gis-composer-field">
          <textarea
            ref={composerRef}
            aria-label="向助教提问"
            className="agent-scroll"
            rows={1}
            value={input}
            onChange={(e) => {suggest(null);setInput(e.target.value)}}
            onKeyDown={(e) => {
              if(hint && !e.nativeEvent.isComposing && e.keyCode!==229){
                if(e.key==='Escape'){e.preventDefault();e.stopPropagation();suggest(null);return}
                if(e.key==='Tab'&&!e.shiftKey&&!e.ctrlKey&&!e.altKey&&!e.metaKey){e.preventDefault();accept();return}
              }
              if (!e.nativeEvent.isComposing && e.keyCode !== 229 && e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (running) return;
                const text = input;
                setInput('');
                void submitQuestion(text);
              }
            }}
            placeholder={hint?'':running ? '可先编辑下一条草稿，停止或完成后发送…' : '输入你的问题…'}
          />
          {hint && <button type="button" className="gis-suggest" onClick={accept} aria-label={'采用建议：'+hint.question}>
            {hint.question} <kbd>Tab</kbd></button>}
          </div>
          <div className="compact-agent-composer-bar">
            <div className="compact-agent-composer-left">
              <span className="agent-muted-note">Enter 发送</span>
              {pageCtx.activeMedia && (
                <TeachingImageButton
                  key={activeMediaKey}
                  media={pageCtx.activeMedia}
                  disabled={running}
                  active={Boolean(visionDraft)}
                  onReady={(draft) => setVisionDraft(draft)}
                />
              )}
            </div>
            {running ? (
              <button
                type="button"
                className="agent-primary-btn"
                onClick={() => abortRef.current?.abort()}
              >
                <Keyline name="square" /> 停止
              </button>
            ) : (
              <button type="submit" className="agent-primary-btn" disabled={!input.trim() && !widgetAnchor}>
                <Keyline name="send" /> 发送
              </button>
            )}
          </div>
        </form>
      </aside>

      <ModelManagerModal open={modelModalOpen} onClose={() => setModelModalOpen(false)} />
    </>
  );
}
