import { Keyline } from '../../agent/ui/Keyline';
import { formatCompactNumber, type FeatureProfile } from '../../agent/adapters/rustgis-layer-data';

export function FeatureInspectorCard({
  profile,
  index,
  total,
  busy,
  onPrev,
  onNext,
  onFocus,
  onAssignCompare,
  onAskTutor,
}: {
  profile: FeatureProfile | null;
  index: number;
  total: number;
  busy: boolean;
  onPrev: () => void;
  onNext: () => void;
  onFocus: (keyValue: string) => void;
  onAssignCompare: (slot: 'left' | 'right', keyValue: string) => void;
  onAskTutor: (profile: FeatureProfile) => void;
}) {
  if (!profile) {
    return (
      <div className="sw-empty">
        <p className="sw-empty-title">暂无可检查要素</p>
        <p className="sw-empty-desc">在地图中点选要素或加载矢量图层后，此处展示结构化指标卡。</p>
      </div>
    );
  }

  const primary = profile.primaryMetric;
  const secondaryMetrics = profile.metrics.filter((m) => m.field !== primary?.field);

  return (
    <div className="sw-card-body">
      <div className="sw-inspector-nav">
        <div className="sw-pager" aria-label="要素翻页">
          <button
            type="button"
            className="sw-pager-btn"
            aria-label="上一个要素"
            disabled={total <= 1}
            onClick={onPrev}
          >
            <Keyline name="arrow-left" size={14} />
          </button>
          <span className="sw-pager-count">
            {index + 1} / {total}
          </span>
          <button
            type="button"
            className="sw-pager-btn"
            aria-label="下一个要素"
            disabled={total <= 1}
            onClick={onNext}
          >
            <Keyline name="chevron-right" size={14} />
          </button>
        </div>
        <button
          type="button"
          className="sw-secondary-btn is-compact"
          onClick={() => onFocus(profile.keyValue)}
        >
          <Keyline name="map" size={14} /> 居中定位
        </button>
      </div>

      <div className="sw-inspector-hero">
        <div className="sw-inspector-title-row">
          <h3 className="sw-inspector-title">{profile.keyValue}</h3>
          {profile.subtitle && <span className="sw-inspector-sub">{profile.subtitle}</span>}
        </div>

        {primary && (
          <div className="sw-primary-metric">
            <div className="sw-primary-head">
              <span className="sw-primary-label">{primary.label}</span>
              <span className="sw-primary-rank">第 {primary.rank} / {primary.total}</span>
            </div>
            <div className="sw-primary-value">{primary.formatted}</div>
            <div className="sw-bar-track is-tall" aria-hidden="true">
              <span className="sw-bar-fill" style={{ transform: `scaleX(${primary.ratio})` }} />
            </div>
            <div className="sw-range-labels">
              <span>最低 {formatCompactNumber(primary.min)}</span>
              <span>最高 {formatCompactNumber(primary.max)}</span>
            </div>
          </div>
        )}
      </div>

      <div className="sw-inspector-scroll agent-scroll">
        {secondaryMetrics.length > 0 && (
          <div className="sw-sub-metrics">
            {secondaryMetrics.map((m) => (
              <div key={m.field} className="sw-sub-metric-row">
                <div className="sw-sub-metric-top">
                  <span className="sw-sub-metric-label">{m.label}</span>
                  <span className="sw-sub-metric-val">{m.formatted}</span>
                </div>
                <span className="sw-bar-track" aria-hidden="true">
                  <span className="sw-bar-fill is-soft" style={{ transform: `scaleX(${m.ratio})` }} />
                </span>
              </div>
            ))}
          </div>
        )}

        {profile.attributes.length > 0 && (
          <dl className="sw-attr-grid">
            {profile.attributes.map((attr) => (
              <div key={attr.field} className="sw-attr-cell">
                <dt>{attr.label}</dt>
                <dd title={attr.value}>{attr.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      <div className="sw-card-footer sw-footer-stack">
        <div className="sw-footer-row">
          <button
            type="button"
            className="sw-secondary-btn"
            onClick={() => onAssignCompare('left', profile.keyValue)}
          >
            设为对比 A
          </button>
          <button
            type="button"
            className="sw-secondary-btn"
            onClick={() => onAssignCompare('right', profile.keyValue)}
          >
            设为对比 B
          </button>
        </div>
        <button
          type="button"
          className="sw-ask-btn"
          disabled={busy}
          onClick={() => onAskTutor(profile)}
        >
          <Keyline name="send" size={14} /> 问助教：解读该要素
        </button>
      </div>
    </div>
  );
}
