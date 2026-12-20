import { Keyline } from './Keyline';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type AgentAssistRequest, useAgentContext } from '../../agent-context';
import { AgentCore } from '../core';
import { CoursePageAdapter } from '../adapters/course-page-adapter';
import { DirectLlmTransport } from '../transports/direct-llm';
import { getDecisionRouter } from '../decision-router';
import { setStudioHandoff } from '../session-store';
import type { AgentEvent } from '../types';
import { ModelManagerModal, ModelPickerBar } from './ModelManagerModal';
import { AgentMarkdown } from './AgentMarkdown';
import { AgentThinkingIndicator, ReasoningDisclosure, ToolTraceRow } from './ToolTraceGroup';
import {
  INITIAL_CHAT_TIMELINE,
  reduceAgentEvent,
  type ChatTimelineState,
} from './chat-stream-reducer';
import './agent-ui.css';

function isExcludedRoute(hash: string): boolean {
  if (hash === '#/studio') return true;
  if (/^#\/lab(\/|$)/.test(hash)) return true;
  if (/^#\/(remote|software|database|projection|cartography)\/lab/.test(hash)) return true;
  if (/^#\/course\/[\w-]+\/lab$/.test(hash)) return true;
  return false;
}

export default function GlobalCompactAgent() {
  const pageCtx = useAgentContext();
  const [hash, setHash] = useState(() => (typeof window !== 'undefined' ? window.location.hash || '#/' : '#/'));
  const [open, setOpen] = useState(false);
  const [modelModalOpen, setModelModalOpen] = useState(false);
  const [input, setInput] = useState('');
  const [running, setRunning] = useState(false);
  const [timeline, setTimeline] = useState<ChatTimelineState>(INITIAL_CHAT_TIMELINE);
  const { items, liveStatus } = timeline;
  const abortRef = useRef<AbortController | null>(null);
  const listEndRef = useRef<HTMLDivElement>(null);

  const adapter = useMemo(() => new CoursePageAdapter(), []);
  const transport = useMemo(() => new DirectLlmTransport(), []);

  const agent = useMemo(
    () =>
      new AgentCore({
        adapter,
        transport,
        onEvent: (event: AgentEvent) => {
          setTimeline((prev) => reduceAgentEvent(prev, event));
        },
      }),
    [adapter, transport],
  );

  useEffect(() => {
    const onHash = () => setHash(window.location.hash || '#/');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const excluded = isExcludedRoute(hash);

  useEffect(() => {
    if (excluded) setOpen(false);
  }, [excluded]);

  async function submitQuestion(text: string) {
    const trimmed = text.trim();
    if (!trimmed || running) return;
    setTimeline((prev) => ({
      items: [...prev.items, { id: `u_${Date.now()}`, kind: 'user', text: trimmed }],
      liveStatus: '正在思考…',
      activeAssistantId: null,
    }));
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    try {
      const ctx = await adapter.getContext();
      const route = await getDecisionRouter().route(trimmed, ctx, controller.signal);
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
        await agent.runTurn(trimmed, controller.signal);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      const msg = err instanceof Error ? err.message : String(err);
      setTimeline((prev) => ({
        items: [
          ...prev.items.map((item) => (item.streaming ? { ...item, streaming: false } : item)),
          { id: `err_${Date.now()}`, kind: 'tool', text: msg, isError: true },
        ],
        liveStatus: null,
        activeAssistantId: null,
      }));
    } finally {
      abortRef.current = null;
      setRunning(false);
      setTimeline((prev) => ({
        items: prev.items.map((item) => (item.streaming ? { ...item, streaming: false } : item)),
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
        void submitRef.current(prompt);
      }
    };
    window.addEventListener('agis:agent-assist', onAssist);
    return () => {
      window.__AGIS_AGENT_MOUNTED__ = false;
      window.removeEventListener('agis:agent-assist', onAssist);
    };
  }, []);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: running ? 'auto' : 'smooth' });
  }, [items, open, running, liveStatus]);

  if (excluded || !open) return null;

  const contextLabel =
    pageCtx.activeMedia?.title ??
    pageCtx.chapterTitle ??
    (hash === '#/' ? '首页 · 水滴地球' : '当前教学页面');

  function handleOpenInStudio() {
    setStudioHandoff({ items, pendingPrompt: input.trim() || undefined });
    setOpen(false);
    window.location.hash = '#/studio';
  }

  return (
    <>
      <aside className="compact-agent-drawer" role="dialog" aria-label="AI 地理助教">
        <header className="compact-agent-head">
          <h2>AI 地理助教</h2>
          <div className="compact-agent-head-actions">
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

        <div className="compact-agent-context">当前上下文：{contextLabel}</div>

        <div className="compact-agent-messages agent-scroll" role="log" aria-live="polite">
          {items.length === 0 ? (
            <p className="agent-muted-note">
              围绕当前页面或图板直接提问；如需实际制图或空间分析，可点击右上角进入独立工作台。
            </p>
          ) : (
            items.map((item) => (
              <div key={item.id} className="studio-msg">
                {item.kind === 'user' && <div className="studio-msg-user">{item.text}</div>}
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
                {item.kind === 'tool' && (
                  <ToolTraceRow
                    trace={item.toolTrace}
                    fallbackText={item.text}
                    isError={item.isError}
                  />
                )}
              </div>
            ))
          )}
          {running && liveStatus && <AgentThinkingIndicator label={liveStatus} />}
          <div ref={listEndRef} />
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
          <textarea
            className="agent-scroll"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (!e.nativeEvent.isComposing && e.keyCode !== 229 && e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                const text = input;
                setInput('');
                void submitQuestion(text);
              }
            }}
            placeholder="输入你的问题…"
            disabled={running}
          />
          <div className="compact-agent-composer-bar">
            {items.length > 0 ? (
              <button
                type="button"
                className="agent-ghost-btn"
                onClick={() => {
                  agent.reset();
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
              <button type="submit" className="agent-primary-btn" disabled={!input.trim()}>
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
