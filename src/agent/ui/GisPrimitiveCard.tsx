import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { GIS_PRIMITIVE_REGISTRY } from '../gis-primitives/registry';
import type {
  ChoroplethClassifierProps,
  ConceptFlowCardProps,
  GisPrimitiveInstance,
  ProfileCrossSectionProps,
  RasterGridInspectorProps,
  SpatialGeometryLabProps,
  SpatialStructureStepperProps,
  SpectralBandLabProps,
  SurveyGnssGeometryProps,
} from '../gis-primitives/types';
import { useReplyPreferences } from './reply-prefs';
import { ChoroplethPrimitive } from './primitives/ChoroplethPrimitive';
import { ConceptFlowPrimitive } from './primitives/ConceptFlowPrimitive';
import { KbGroundingBar } from './primitives/KbGroundingBar';
import { ProfileCrossSectionPrimitive } from './primitives/ProfileCrossSectionPrimitive';
import { RasterGridPrimitive } from './primitives/RasterGridPrimitive';
import { SpatialGeometryPrimitive } from './primitives/SpatialGeometryPrimitive';
import { SpatialStructurePrimitive } from './primitives/SpatialStructurePrimitive';
import { SpectralBandPrimitive } from './primitives/SpectralBandPrimitive';
import { SurveyGnssPrimitive } from './primitives/SurveyGnssPrimitive';
import './gis-widget-card.css';
import './gis-primitive-card.css';

interface GisPrimitiveCardProps {
  primitive: GisPrimitiveInstance;
  collapsedByDefault?: boolean;
  running?: boolean;
  onAskTutor?: (prompt: string) => void;
}

function renderPrimitiveBody(
  primitive: GisPrimitiveInstance,
  liveProps: GisPrimitiveInstance['props'],
  onChange: (next: GisPrimitiveInstance['props']) => void,
  onAskTutor?: (prompt: string) => void,
) {
  switch (primitive.primitiveId) {
    case 'raster_grid_inspector':
      return (
        <RasterGridPrimitive
          value={liveProps as RasterGridInspectorProps}
          onChange={onChange}
        />
      );
    case 'spatial_geometry_lab':
      return (
        <SpatialGeometryPrimitive
          value={liveProps as SpatialGeometryLabProps}
          onChange={onChange}
        />
      );
    case 'spectral_band_lab':
      return (
        <SpectralBandPrimitive
          value={liveProps as SpectralBandLabProps}
          onChange={onChange}
        />
      );
    case 'survey_gnss_geometry':
      return (
        <SurveyGnssPrimitive
          value={liveProps as SurveyGnssGeometryProps}
          onChange={onChange}
        />
      );
    case 'choropleth_classifier':
      return (
        <ChoroplethPrimitive
          value={liveProps as ChoroplethClassifierProps}
          onChange={onChange}
        />
      );
    case 'spatial_structure_stepper':
      return (
        <SpatialStructurePrimitive
          value={liveProps as SpatialStructureStepperProps}
          onChange={onChange}
        />
      );
    case 'profile_cross_section':
      return (
        <ProfileCrossSectionPrimitive
          value={liveProps as ProfileCrossSectionProps}
          onChange={onChange}
        />
      );
    case 'concept_flow_card':
      return (
        <ConceptFlowPrimitive
          value={liveProps as ConceptFlowCardProps}
          onChange={onChange}
          onAskTutor={onAskTutor}
        />
      );
    default: {
      const _exhaustive: never = primitive.primitiveId;
      return _exhaustive;
    }
  }
}

export function GisPrimitiveCard({
  primitive,
  collapsedByDefault = false,
  running = false,
  onAskTutor,
}: GisPrimitiveCardProps) {
  const { gisBlocks } = useReplyPreferences();
  const [liveProps, setLiveProps] = useState<GisPrimitiveInstance['props']>(() =>
    structuredClone(primitive.props),
  );
  const [reactivated, setReactivated] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);

  useEffect(() => {
    setLiveProps(structuredClone(primitive.props));
    setReactivated(false);
  }, [primitive.callId]);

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

  const spec = GIS_PRIMITIVE_REGISTRY[primitive.primitiveId];
  const liveSummary = useMemo(
    () => spec.computeGroundTruthSummary(liveProps as never),
    [spec, liveProps],
  );
  const liveTier = useMemo(
    () => spec.getEvidenceTier(liveProps as never),
    [spec, liveProps],
  );
  const groundingExtraText = useMemo(
    () => spec.extractGroundingText(liveProps as never),
    [spec, liveProps],
  );

  if (!gisBlocks) {
    return (
      <div className="gis-widget-degraded" role="region" aria-label={primitive.title}>
        <div className="gis-widget-degraded-head">
          <span>{primitive.title}</span>
          <span className="gis-widget-muted-hint">已关闭交互图示 · 文本摘要</span>
        </div>
        <p className="gis-widget-summary-text">{liveSummary}</p>
        {primitive.caption && <p className="gis-widget-muted-hint">{primitive.caption}</p>}
      </div>
    );
  }

  const badgeLabel = liveTier === 'local-authoritative' ? '本地权威计算' : '结构化图解';
  const badgeClass =
    liveTier === 'local-authoritative' ? 'gis-widget-badge' : 'gis-widget-badge is-structured';

  function handleReset() {
    setLiveProps(structuredClone(primitive.props));
  }

  function handleFillFollowUp() {
    if (!onAskTutor || running) return;
    onAskTutor(`基于上方「${primitive.title}」当前状态（${liveSummary}），请解释背后的 GIS 原理与关键变化。`);
  }

  return (
    <>
      <section
        className="gis-widget-card gis-primitive-card"
        data-primitive-id={primitive.primitiveId}
        data-evidence-tier={liveTier}
        aria-label={primitive.title}
      >
        <header className="gis-widget-head">
          <div className="gis-widget-title-wrap">
            <h4 className="gis-widget-title">{primitive.title}</h4>
            <span className={badgeClass} title={`证据分层：${liveTier}`}>
              {badgeLabel}
            </span>
          </div>
          {!isCollapsed && (
            <div className="gis-widget-actions">
              {primitive.primitiveId !== 'concept_flow_card' && (
                <button
                  type="button"
                  className="gis-widget-btn"
                  onClick={handleReset}
                  title="恢复至初始参数"
                >
                  复位
                </button>
              )}
              <button
                type="button"
                className="gis-widget-btn"
                onClick={() => setZoomOpen(true)}
                title="在独立大图窗口中查看"
              >
                放大原图
              </button>
            </div>
          )}
        </header>

        {isCollapsed ? (
          <div className="gis-widget-collapsed">
            <p className="gis-widget-summary-text">{liveSummary}</p>
            <div className="gis-widget-collapsed-bar">
              <span className="gis-widget-muted-hint">历史交互原语已休眠以节省渲染资源</span>
              <button
                type="button"
                className="gis-widget-btn"
                onClick={() => setReactivated(true)}
              >
                重新激活交互图解
              </button>
            </div>
          </div>
        ) : zoomOpen ? (
          <div className="gis-widget-zoom-placeholder">
            <span className="gis-widget-muted-hint">正在独立大图窗口中查看 GIS 原语图解…</span>
          </div>
        ) : (
          renderPrimitiveBody(
            primitive,
            liveProps,
            setLiveProps,
            running ? undefined : onAskTutor,
          )
        )}

        <KbGroundingBar
          title={primitive.title}
          summary={liveSummary}
          explicitTerms={primitive.groundedTerms}
          extraText={groundingExtraText}
          running={running}
          onAskTutor={onAskTutor}
        />

        <footer className="gis-widget-foot">
          <p className="gis-widget-caption" title={primitive.caption || liveSummary}>
            {primitive.caption || liveSummary}
          </p>
          {onAskTutor && (
            <div className="gis-widget-foot-actions">
              <button
                type="button"
                className="gis-widget-btn is-primary"
                disabled={running}
                onClick={handleFillFollowUp}
                title="将当前参数真值填入输入框，确认后发送追问"
              >
                按当前状态追问
              </button>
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
            aria-label={`${primitive.title} · 放大预览`}
            onClick={(e) => {
              if (e.target === e.currentTarget) setZoomOpen(false);
            }}
          >
            <div className="gis-widget-modal">
              <header className="gis-widget-head">
                <div className="gis-widget-title-wrap">
                  <h4 className="gis-widget-title">{primitive.title}</h4>
                  <span className={badgeClass}>{badgeLabel}</span>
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
                {renderPrimitiveBody(
                  primitive,
                  liveProps,
                  setLiveProps,
                  running
                    ? undefined
                    : (prompt) => {
                        setZoomOpen(false);
                        onAskTutor?.(prompt);
                      },
                )}
              </div>
              <footer className="gis-widget-foot">
                <p className="gis-widget-caption">{primitive.caption || liveSummary}</p>
              </footer>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
