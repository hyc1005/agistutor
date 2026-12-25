import { TeachingGlobe } from './TeachingGlobe';
import { TeachingImage, type ImageConsent } from './TeachingImage';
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
import { setStudioHandoff } from '../session-store';
import type { AgentEvent } from '../types';
import { ModelManagerModal, ModelPickerBar } from './ModelManagerModal';
import {ReplyLabButton} from './ReplyLabButton';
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
import type { WidgetAnchor } from '../gis-widgets/types';
import { canSafelyRegenerate, ReplyActionBar } from './ReplyActionBar';
import { SelectionExplainPopover } from './SelectionExplainPopover';
import { ExecutionTimeline, ToolTraceRow } from './ToolTraceGroup';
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
  const sessionKey = JSON.stringify([pageCtx.route, pageCtx.courseId, pageCtx.chapterId, !!pageCtx.lab]);
  return <TeachingSession key={sessionKey} sessionKey={sessionKey} />;
}

function TeachingSession({ sessionKey }: { sessionKey: string }) {
  const pageCtx = useAgentContext();
  const hash = pageCtx.route;
  const [queue, setQueue] = useState<AgentAssistRequest[]>([]);
  const pending = queue[0];
  const dequeue = () => setQueue(list => list.slice(1));
  const [sources, setSources] = useState<Record<string, string[]>>({});
  const [lastImageQuestion, setLastImageQuestion] = useState<{ id:string; text:string }>();
  const [quote, setQuote] = useState('');
  const [widgetAnchor, setWidgetAnchor] = useState<WidgetAnchor | null>(null);
  const [selection, setSelection] = useState('');
  useEffect(() => {
    const change = () => setSelection(selectedProse());
    document.addEventListener('selectionchange', change);
    return () => document.removeEventListener('selectionchange', change);
  }, []);
  const [open, setOpen] = useState(false);
  const [modelModalOpen, setModelModalOpen] = useState(false);
  const [input, setInput] = useState(() => teachingDrafts.get(sessionKey) ?? '');
  const [running, setRunning] = useState(false);
  const [turnStartedAt, setTurnStartedAt] = useState<number | undefined>(undefined);
  const [timeline, setTimeline] = useState<ChatTimelineState>(INITIAL_CHAT_TIMELINE);
  const { items, liveStatus } = timeline;
  const abortRef = useRef<AbortController | null>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const {logProps, showLatest, followLatest, scrollToLatest, jumpToLatest} = useReplyScroll();

  useEffect(() => {
    if (input) teachingDrafts.set(sessionKey, input);
    else teachingDrafts.delete(sessionKey);
  }, [sessionKey, input]);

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
    adapter.begin({ ...page, reading });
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
          ? formatAnchoredUserInput(trimmed, effectiveAnchor)
          : trimmed;
        await agent.runTurn(modelPrompt, controller.signal);
        if (consent) setSources(prev => ({...prev, [id]: evidence.map(line => line.replace(/^申请读图 · /, '已发送图片 · '))}));
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      const msg = consent ? '本次读图未完成，无法核实图像细节。可继续依据图注提问。'
        : err instanceof Error && /^(尚未配置|请先|引用资料过长)/.test(err.message) ? err.message
        : '未能完成回答，请检查模型配置或网络后重试。';
      setTimeline((prev) => ({
        items: [
          ...prev.items.map((item) => (item.streaming ? { ...item, streaming: false } : item)),
          { id: `err_${Date.now()}`, kind: 'tool', text: msg, isError: true },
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

  function handleOpenInStudio() {
    setStudioHandoff({ items, pendingPrompt: input.trim() || undefined });
    setOpen(false);
    window.location.hash = '#/studio';
  }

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
          <h2>AI 地理助教</h2>
          <div className="compact-agent-head-actions">
            {import.meta.env.DEV && <ReplyLabButton compact/>}
            <button type="button" className="agent-ghost-btn" onClick={handleOpenInStudio}>
              工作台继续 <Keyline name="arrow-up-right" />
            </button>
            <button type="button" className="agent-ghost-btn" onClick={() => setOpen(false)}>
              <Keyline name="x" /> 关闭
            </button>
          </div>
        </header>

        <div className="compact-agent-subbar">
          <ModelPickerBar onOpenManager={() => setModelModalOpen(true)} popoverAlign="left" />
        </div>

        <div className="compact-agent-context">当前上下文：{contextLabel}
          {pageCtx.activeMedia && !running && <TeachingImage
            key={pageCtx.activeMedia.id + pageCtx.activeMedia.src}
            question={visualQuestion}
            media={pageCtx.activeMedia}
            onConfirm={consent => {
              void submitQuestion(visualQuestion, pageCtx, consent);
              setInput('');
            }} />}
          {quote && <div>引用：{quote}<button type="button" onClick={() => setQuote('')}>移除引用</button></div>}
          {widgetAnchor && (
            <div className="gis-widget-anchor-chip" title={widgetAnchor.truth}>
              <span>引用图示 · {widgetAnchor.label}</span>
              <button
                type="button"
                aria-label="移除图示引用"
                onClick={() => setWidgetAnchor(null)}
              >
                ×
              </button>
            </div>
          )}
          {selection && <button type="button" onMouseDown={e => e.preventDefault()}
            onClick={pinSelection}>引用到助教</button>}
          {pending && <div role="status">另有提问待发送（{queue.length}） · {pending.context.activeMedia?.title ?? pending.prompt}
            <button type="button" disabled={running} onClick={() => {
              dequeue();
              void submitQuestion(pending.prompt!, pending.context);
            }}>发送待提问</button>
            <button type="button" onClick={dequeue}>取消</button>
          </div>}
        </div>

        <div {...logProps} className="compact-agent-messages agent-scroll" role="log" aria-live="polite">
          {items.length === 0 ? (
            <p className="agent-muted-note">
              直接询问当前内容，或选中教材中的一段文字，点击“引用到助教”。发送后可展开问题下方的资料。
            </p>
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
                      for (let k = idx - 1; k >= 0; k--) {
                        if (items[k].kind === 'user') { turnUser = items[k]; break; }
                      }
                      const usedVision = Boolean(turnUser && sources[turnUser.id]?.some((s) => s.startsWith('已发送图片 · ') || s.startsWith('申请读图 · ')));
                      const regenAllowed = canSafelyRegenerate(items, item.id, usedVision);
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
                          {!item.streaming && item.text && (
                            <ReplyActionBar
                              item={item}
                              turnUser={turnUser}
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
                        onAskFollowUp={(prompt, anchor) =>
                          void submitQuestion(prompt, getAgentContext(), undefined, undefined, anchor)
                        }
                        onPinAnchor={(anchor) => {
                          setWidgetAnchor(anchor);
                          composerRef.current?.focus();
                        }}
                      />
                    )}
                    {item.kind === 'primitive' && item.primitive && (
                      <GisPrimitiveCard
                        primitive={item.primitive}
                        collapsedByDefault={!activeWidgetIds.has(item.id)}
                        running={running}
                        onAskTutor={(prompt) => {
                          setInput(prompt);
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
                          setInput(prompt);
                          composerRef.current?.focus();
                        }}
                      />
                    )}
                    {item.kind === 'tool' && (
                      <ToolTraceRow
                        trace={item.toolTrace}
                        fallbackText={item.text}
                        isError={item.isError}
                      />
                    )}
                  </div>
                );
              })}
              {showWaiting && (
                <AgentStatus
                  phase={runningTools.length > 0 ? 'working' : 'thinking'}
                  label={runningTools.length > 1 ? `并行执行 ${runningTools.length} 项操作…` : liveStatus}
                  startedAt={turnStartedAt}
                />
              )}
            </>;
          })()}
        </div>
        {showLatest && <button type="button" className="agent-return-latest"
          onClick={jumpToLatest}>
          <Keyline name="chevron-down" size={14}/> 回到最新
        </button>}

        <form
          className="compact-agent-composer"
          onSubmit={(e) => {
            e.preventDefault();
            const text = input;
            setInput('');
            void submitQuestion(text);
          }}
        >
          <textarea
            ref={composerRef}
            aria-label="向助教提问"
            className="agent-scroll"
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (!e.nativeEvent.isComposing && e.keyCode !== 229 && e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (running) return;
                const text = input;
                setInput('');
                void submitQuestion(text);
              }
            }}
            placeholder={running ? '可先编辑下一条草稿，停止或完成后发送…' : '输入你的问题…'}
          />
          <div className="compact-agent-composer-bar">
            {items.length > 0 ? (
              <button
                type="button"
                className="agent-ghost-btn" disabled={running}
                onClick={() => {
                  agent.reset();
                  setSources({});
                  setLastImageQuestion(undefined);
                  setQueue([]);
                  setQuote('');
                  setWidgetAnchor(null);
                  setTimeline(INITIAL_CHAT_TIMELINE);
                }}
              >
                <Keyline name="bin" /> 清空
              </button>
            ) : (
              <span className="agent-muted-note">Enter 发送</span>
            )}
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
