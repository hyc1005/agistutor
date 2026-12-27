import { CardAction } from './GisCardTools';
import { VariogramLesson } from './visual-lab/VariogramLesson';
import { idwPlans, isIdwFocus, variogramPlans, isVariogramFocus } from '../visual-plan';
import { IdwLesson } from './visual-lab/IdwLesson';
import { FieldStudy } from './visual-lab/FieldStudy';
import { GIS_WIDGET_REGISTRY } from '../gis-widgets/registry';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { buildWidgetAnchor, formatWidgetFollowUpPrompt } from '../gis-widgets/registry';
import type {
  GisWidgetInstance,
  IdwSurfaceProps,
  ProjectionAreaStudyProps,
  ProjectionEarthProps,
  VariogramCurveProps,
  WidgetAnchor,
} from '../gis-widgets/types';
import { useReplyPreferences } from './reply-prefs';
import { EmbeddedAreaStudy, EmbeddedEarth } from './visual-lab/Earth';
import { EmbeddedSurface } from './visual-lab/Surface';
import { EmbeddedCurve } from './visual-lab/Curve';
import './visual-lab/visual.css';
import './gis-widget-card.css';

interface GisWidgetCardProps {
  widget: GisWidgetInstance;
  /** When true, older historical cards start collapsed to protect browser WebGL/Canvas context limits. */
  collapsedByDefault?: boolean;
  running?: boolean;
  onAskFollowUp?: (prompt: string, anchor: WidgetAnchor) => void;
  initial?:IdwSurfaceProps;
  onLiveChange?: (props: IdwSurfaceProps | VariogramCurveProps) => void;
  onSuggest?: (question:string,anchor:WidgetAnchor)=>void;
  onPinAnchor?: (anchor: WidgetAnchor) => void;
}

function renderWidgetBody(
  widget: GisWidgetInstance,
  liveProps: GisWidgetInstance['props'],
  zoomed: boolean,
  onChange: (next: GisWidgetInstance['props']) => void,
) {
  if ('power' in liveProps && liveProps.study && isIdwFocus(liveProps.focus)) {
    return <IdwLesson value={liveProps} study={liveProps.study} plan={idwPlans[liveProps.focus]} change={onChange}/>;
  }
  if ('range' in liveProps && liveProps.study && isVariogramFocus(liveProps.focus)) {
    return <VariogramLesson value={liveProps} study={liveProps.study} focus={liveProps.focus} change={onChange}/>;
  }
  if ('study' in liveProps && liveProps.study) return <FieldStudy value={liveProps} change={onChange}/>;
  switch (widget.widgetId) {
    case 'projection_earth':
      return (
        <EmbeddedEarth
          initialProps={liveProps as ProjectionEarthProps}
          onChange={(next) => onChange(next)}
        />
      );
    case 'projection_area_study':
      return (
        <EmbeddedAreaStudy
          initialProps={liveProps as ProjectionAreaStudyProps}
          onChange={(next) => onChange(next)}
        />
      );
    case 'idw_surface':
      return (
        <EmbeddedSurface
          initialProps={liveProps as IdwSurfaceProps}
          zoomed={zoomed}
          onChange={(next) => onChange(next)}
        />
      );
    case 'variogram_curve':
      return (
        <EmbeddedCurve
          initialProps={liveProps as VariogramCurveProps}
          onChange={(next) => onChange(next)}
        />
      );
    default: {
      const _exhaustive: never = widget.widgetId;
      return _exhaustive;
    }
  }
}

export function GisWidgetCard({
  widget,
  collapsedByDefault = false,
  running = false,
  onAskFollowUp,
  onPinAnchor, onSuggest, onLiveChange, initial,
}: GisWidgetCardProps) {
  const { gisBlocks } = useReplyPreferences();
  const [liveProps, setLiveProps] = useState<GisWidgetInstance['props']>(() => ({
    ...(initial??widget.props),
  }));
  const [resetKey, setResetKey] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [reactivated, setReactivated] = useState(false);

  useEffect(() => {
    setLiveProps({ ...(initial??widget.props) });
    setResetKey((k) => k + 1);
    setReactivated(false);
  }, [widget.callId]);

  const isCollapsed = collapsedByDefault && !reactivated;

  // Close standalone zoom modal on Escape without disturbing parent drawers.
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

  const summary = useMemo(() => 'study' in liveProps
    ? GIS_WIDGET_REGISTRY[widget.widgetId].computeGroundTruthSummary(liveProps as never)
    : widget.summary, [liveProps, widget]);

  // Graceful text-summary degradation when user disables gisBlocks in settings.
  if (!gisBlocks) {
    return (
      <div className="gis-widget-degraded" role="region" aria-label={widget.title}>
        <div className="gis-widget-degraded-head">
          <span>{widget.title}</span>
          <span className="gis-widget-muted-hint">已关闭交互图示 · 文本摘要</span>
        </div>
        <p className="gis-widget-summary-text">{summary}</p>
        {widget.caption && <p className="gis-widget-muted-hint">{widget.caption}</p>}
      </div>
    );
  }

  const study = 'study' in liveProps && liveProps.study;
  const plan = 'power' in liveProps && study && isIdwFocus(liveProps.focus) ? idwPlans[liveProps.focus] :
    'range' in liveProps && study && isVariogramFocus(liveProps.focus) ? variogramPlans[liveProps.focus] : undefined;
  function change(next:GisWidgetInstance['props']){
    setLiveProps(next);
    if ('power' in next || 'range' in next) onLiveChange?.(next);
    if (!onSuggest || running) return;
    const questions={
      idw_surface:'哪些样点对当前估值影响最大？',
      variogram_curve:'这些参数如何改变半变异曲线？',
      projection_earth:'为什么这里的投影变形会变化？',
      projection_area_study:'为什么两地的面积看起来差这么多？',
    };
    onSuggest(('range' in next && isVariogramFocus(next.focus) ? variogramPlans[next.focus] : plan)?.question ?? questions[widget.widgetId],buildWidgetAnchor(widget.callId,widget.widgetId,next as never));
  }
  function handleReset() {
    change(widget.props);
    setResetKey((k) => k + 1);
  }

  function handleFollowUp() {
    if (!onAskFollowUp || running) return;
    const anchor = buildWidgetAnchor(widget.callId, widget.widgetId, liveProps as never);
    const prompt = formatWidgetFollowUpPrompt(widget.widgetId, liveProps as never);
    onAskFollowUp(prompt, anchor);
  }

  function handlePinAnchor() {
    if (!onPinAnchor || running) return;
    const anchor = buildWidgetAnchor(widget.callId, widget.widgetId, liveProps as never);
    onPinAnchor(anchor);
  }

  return (
    <>
      <section
        className={study?"gis-widget-card gis-primitive-card":"gis-widget-card"}
        data-widget-id={widget.widgetId}
        aria-label={widget.title}
      >
        <header className="gis-widget-head">
          <div className="gis-widget-title-wrap">
            <h4 className="gis-widget-title">{plan ? plan.title : study ? (widget.widgetId==='idw_surface'?'IDW · 距离与权重':'从样点到半变异曲线') : widget.title}</h4>
            {!study && <span className="gis-widget-badge" title={`证据分层：${widget.evidenceTier}`}>
              本地权威计算
            </span>}
          </div>
          {!isCollapsed && (
            <div className="gis-widget-actions">
              {plan ? <>
                <CardAction label="复位" icon="reset" onClick={handleReset}/>
                <CardAction label="放大原图" icon="zoom" onClick={()=>setZoomOpen(true)}/>
              </> : <>
              <button
                type="button"
                className="gis-widget-btn"
                onClick={handleReset}
                title="恢复至初始参数"
              >
                复位
              </button>
              <button
                type="button"
                className="gis-widget-btn"
                onClick={() => setZoomOpen(true)}
                title="在独立大图窗口中查看"
              >
                放大原图
              </button></>}
            </div>
          )}
        </header>

        {isCollapsed ? (
          <div className="gis-widget-collapsed">
            <p className="gis-widget-summary-text">{summary}</p>
            <div className="gis-widget-collapsed-bar">
              <span className="gis-widget-muted-hint">
                历史交互图示已休眠以节省渲染资源
              </span>
              <button
                type="button"
                className="gis-widget-btn"
                onClick={() => setReactivated(true)}
              >
                重新激活交互图示
              </button>
            </div>
          </div>
        ) : zoomOpen ? (
          <div className="gis-widget-zoom-placeholder">
            <span className="gis-widget-muted-hint">正在独立大图窗口中查看交互图示…</span>
          </div>
        ) : (
          <div className="gis-widget-island vl" key={`${widget.callId}_${resetKey}`}>
            {renderWidgetBody(widget, liveProps, false, change)}
          </div>
        )}

        <footer className="gis-widget-foot">
          <p className="gis-widget-caption">{plan ? ('study' in liveProps && liveProps.study?.scene==='peak' ? '孤立极值示例 · 模拟含水量' : '模拟含水量 · 本地计算') : 'study' in liveProps ? summary : widget.caption || summary}</p>
          {(onPinAnchor || onAskFollowUp) && (
            <div className="gis-widget-foot-actions">
              {onPinAnchor && (
                <button
                  type="button"
                  className="gis-widget-btn"
                  disabled={running}
                  onClick={handlePinAnchor}
                  title="将当前参数钉选到输入框上方，补充自定义问题后发送"
                >
                  引用参数
                </button>
              )}
              {onAskFollowUp && (
                <button
                  type="button"
                  className="gis-widget-btn is-primary"
                  disabled={running}
                  onClick={handleFollowUp}
                >
                  带当前参数追问
                </button>
              )}
            </div>
          )}
        </footer>
      </section>

      {zoomOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="gis-widget-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={`${widget.title} · 放大预览`}
            onClick={(e) => {
              if (e.target === e.currentTarget) setZoomOpen(false);
            }}
          >
            <div className="gis-widget-modal">
              <header className="gis-widget-head">
                <div className="gis-widget-title-wrap">
                  <h4 className="gis-widget-title">{plan?.title ?? widget.title}</h4>
                  <span className="gis-widget-badge">本地权威计算</span>
                </div>
                <div className="gis-widget-actions">
                  <button type="button" className="gis-widget-btn" onClick={handleReset}>
                    复位
                  </button>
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
                <div className="gis-widget-island vl" key={`zoom_${widget.callId}_${resetKey}`}>
                  {renderWidgetBody(widget, liveProps, true, change)}
                </div>
              </div>
              {(onPinAnchor || onAskFollowUp) && (
                <footer className="gis-widget-foot">
                  <p className="gis-widget-caption">{'study' in liveProps ? summary : widget.caption || summary}</p>
                  <div className="gis-widget-foot-actions">
                    {onPinAnchor && (
                      <button
                        type="button"
                        className="gis-widget-btn"
                        disabled={running}
                        onClick={() => {
                          setZoomOpen(false);
                          handlePinAnchor();
                        }}
                      >
                        引用参数
                      </button>
                    )}
                    {onAskFollowUp && (
                      <button
                        type="button"
                        className="gis-widget-btn is-primary"
                        disabled={running}
                        onClick={() => {
                          setZoomOpen(false);
                          handleFollowUp();
                        }}
                      >
                        带当前参数追问
                      </button>
                    )}
                  </div>
                </footer>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
