import { RainSection } from './RainSection';
import { readScene, currentHard } from '../gis-diagrams/water';
import { CardAction, CardNotes } from './GisCardTools';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  assembleGisDocument,
  captureHostThemeSnapshot,
} from '../gis-diagrams/assemble-gis-document';
import type { GisDiagramInstance } from '../gis-diagrams/types';
import { useReplyPreferences } from './reply-prefs';
import { KbGroundingBar } from './primitives/KbGroundingBar';
import './gis-widget-card.css';
import './gis-primitive-card.css';

interface GisDiagramCardProps {
  diagram: GisDiagramInstance;
  onHardCommit?: (value:number)=>void;
  /** When true, older historical cards start collapsed to protect browser iframe/rendering resources. */
  collapsedByDefault?: boolean;
  running?: boolean;
  /** Invoked when the user clicks an interactive node inside the diagram (`window.askTutor`). */
  onAskTutor?: (prompt: string, label?: string) => void;
}

const DEFAULT_HEIGHT = 240;
const FORCE_SHOW_MS = 4000;

function makeBridgeToken(callId: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `agis_${callId}_${rand}`;
}

function SandboxedDiagramFrame({
  diagram,
  heightOverride,
  onAskTutor,
}: {
  diagram: GisDiagramInstance;
  heightOverride?: number;
  onAskTutor?: (prompt: string, label?: string) => void;
}) {
  const [fallback,setFallback]=useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const bridgeToken = useMemo(() => makeBridgeToken(diagram.callId), [diagram.callId]);
  const [measuredHeight, setMeasuredHeight] = useState<number>(heightOverride ?? DEFAULT_HEIGHT);
  const [ready, setReady] = useState(false);

  // Assemble document once per diagram + token; subsequent theme switches push CSS vars in-place without reloading.
  const srcDoc = useMemo(
    () => assembleGisDocument(diagram.html, captureHostThemeSnapshot(), bridgeToken),
    [diagram.html, bridgeToken],
  );

  // Force-show fallback so a silent static fragment never stays hidden.
  useEffect(() => {
    setReady(false);
    const timer = window.setTimeout(() => setReady(true), FORCE_SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [srcDoc]);

  // Listen for sandboxed postMessage bridge events (strict source + token check).
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data;
      if (!data || typeof data !== 'object' || data.token !== bridgeToken) return;
      if(data.type==='agis-audit') setFallback(data.status==='fallback');
      if (data.type === 'agis-resize' && typeof data.height === 'number' && Number.isFinite(data.height)) {
        const clamped = Math.max(120, Math.min(640, Math.round(data.height)));
        setMeasuredHeight(clamped);
        setReady(true);
      } else if (data.type === 'agis-ask' && typeof data.prompt === 'string' && data.prompt.trim()) {
        onAskTutor?.(data.prompt.trim(), typeof data.label === 'string' ? data.label : undefined);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [bridgeToken, onAskTutor]);

  // Mirror host data-theme changes into the live iframe in place without reloading.
  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const pushTheme = () => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      const snap = captureHostThemeSnapshot();
      win.postMessage({ type: 'agis-theme', token: bridgeToken, isDark: snap.isDark, vars: snap.vars }, '*');
    };
    const observer = new MutationObserver(pushTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, [bridgeToken]);

  const effectiveHeight = heightOverride ?? measuredHeight;

  return (
    <div className="gis-diagram-frame-wrap">
      {!ready && (
        <div className="gis-diagram-loading" role="status" aria-live="polite">
          正在渲染教学示意…
        </div>
      )}
      {fallback && <p className="gis-widget-summary-text">{diagram.summary}（图中文字或尺寸超出当前阅读范围）</p>}
      <iframe
        ref={iframeRef}
        className={`gis-diagram-iframe${ready ? ' is-ready' : ''}`}
        title={diagram.title}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        srcDoc={srcDoc}
        style={{ position:fallback?'absolute':undefined,visibility:fallback?'hidden':undefined, height: `${effectiveHeight}px` }}
        onLoad={() => {
          const win = iframeRef.current?.contentWindow;
          if (win) {
            const snap = captureHostThemeSnapshot();
            win.postMessage({ type: 'agis-theme', token: bridgeToken, isDark: snap.isDark, vars: snap.vars }, '*');
          }
          window.setTimeout(() => setReady(true), 120);
        }}
      />
    </div>
  );
}

export function GisDiagramCard({
  diagram,
  onHardCommit,
  collapsedByDefault = false,
  running = false,
  onAskTutor,
}: GisDiagramCardProps) {
  const { gisBlocks } = useReplyPreferences();
  const [reactivated, setReactivated] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const water=readScene(diagram.water);
  const initial=water?.hard??20;
  const [hard,setHard]=useState(()=>currentHard(diagram)??initial);
  const rain=water?.focus==='urban'?<RainSection hard={hard} initial={initial} change={setHard} commit={onHardCommit}/>:null;

  useEffect(() => {
    setReactivated(false);
    setShowSource(false);
  }, [diagram.callId]);

  const isCollapsed = collapsedByDefault && !reactivated;

  useEffect(() => {
    if (!zoomOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setZoomOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [zoomOpen]);

  if (!gisBlocks) {
    return (
      <div className="gis-widget-degraded" role="region" aria-label={diagram.title}>
        <div className="gis-widget-degraded-head">
          <span>{diagram.title}</span>
          <span className="gis-widget-muted-hint">已关闭交互图示 · 文本摘要</span>
        </div>
        <p className="gis-widget-summary-text">{diagram.summary}</p>
      </div>
    );
  }

  return (
    <>
      <section
        className="gis-widget-card gis-diagram-card"
        data-diagram-id={diagram.callId}
        data-diagram-module={diagram.module ?? 'general'}
        aria-label={diagram.title}
      >
        <header className="gis-widget-head">
          <div className="gis-widget-title-wrap">
            <h4 className="gis-widget-title">{diagram.title}</h4>
          </div>
          {!isCollapsed && (
            <div className="gis-widget-actions">
              {!rain&&<CardAction icon={showSource ? 'back' : 'source'} label={showSource ? '返回图示' : '查看源码'}
                onClick={() => setShowSource((v) => !v)} />}
              <CardAction icon="zoom" label="放大原图" onClick={() => setZoomOpen(true)} />
            </div>
          )}
        </header>

        {isCollapsed ? (
          <div className="gis-widget-collapsed">
            <p className="gis-widget-summary-text">{diagram.summary}</p>
            <div className="gis-widget-collapsed-bar">
              <span className="gis-widget-muted-hint">历史动态示意已休眠以节省渲染资源</span>
              <button
                type="button"
                className="gis-widget-btn"
                onClick={() => setReactivated(true)}
              >
                重新激活示意
              </button>
            </div>
          </div>
        ) : showSource ? (
          <pre className="gis-diagram-source">{diagram.html}</pre>
        ) : zoomOpen ? (
          <div className="gis-widget-zoom-placeholder">
            <span className="gis-widget-muted-hint">正在独立大图窗口中查看动态示意…</span>
          </div>
        ) : (
          <div className="gis-diagram-body">
            {rain??<SandboxedDiagramFrame
              diagram={diagram}
              onAskTutor={running ? undefined : onAskTutor}
            />}
          </div>
        )}

        <KbGroundingBar
          title={diagram.title}
          summary={diagram.summary}
          explicitTerms={diagram.groundedTerms}
          running={running}
          onAskTutor={onAskTutor}
        />

        <CardNotes evidence="教学示意" summary={diagram.summary} caption={diagram.summary} />
      </section>

      {zoomOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="gis-widget-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={`${diagram.title} · 放大预览`}
            onClick={(e) => {
              if (e.target === e.currentTarget) setZoomOpen(false);
            }}
          >
            <div className="gis-widget-modal">
              <header className="gis-widget-head">
                <div className="gis-widget-title-wrap">
                  <h4 className="gis-widget-title">{diagram.title}</h4>
                  <span className="gis-widget-badge is-illustrative">教学示意</span>
                </div>
                <div className="gis-widget-actions">
                  <button
                    type="button"
                    className="gis-widget-btn"
                    onClick={() => setZoomOpen(false)}
                  >
                    关闭 (Esc)
                  </button>
                </div>
              </header>
              <div className="gis-widget-modal-body">
                <div className="gis-diagram-body">
                  {rain??<SandboxedDiagramFrame
                    diagram={diagram}
                    onAskTutor={
                      running
                        ? undefined
                        : (prompt, label) => {
                            setZoomOpen(false);
                            onAskTutor?.(prompt, label);
                          }
                    }
                  />}
                </div>
              </div>
              <footer className="gis-widget-foot">
                <p className="gis-widget-caption">{diagram.summary}</p>
              </footer>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
