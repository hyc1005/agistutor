import { Keyline } from './Keyline';
import { inferMapCardFromTurn, type StudioMapHandoffSpec } from '../session-store';

export { inferMapCardFromTurn };

const DEFAULT_STOPS = [
  { color: '#edf8b1', label: '低值' },
  { color: '#7fcdbb', label: '中低' },
  { color: '#41b6c4', label: '中等' },
  { color: '#2c7fb8', label: '中高' },
  { color: '#253494', label: '高值' },
];

/**
 * Zero-WebGL compact map result card rendered inside the Teaching Assistant drawer.
 * Avoids extra WebGL contexts (preventing Chrome context eviction) while giving
 * immediate color-ramp & parameter preview + one-click `在工作台打开 →` handoff.
 */
export function CompactMapResultCard({
  spec,
  onOpenInStudio,
}: {
  spec: StudioMapHandoffSpec;
  onOpenInStudio: (spec: StudioMapHandoffSpec) => void;
}) {
  const stops = spec.legendStops ?? DEFAULT_STOPS;
  return (
    <div className="compact-map-card" role="region" aria-label={spec.title}>
      <div className="compact-map-card-head">
        <div className="compact-map-card-title-wrap">
          <span className="compact-map-card-badge">
            <Keyline name="map" size={13} /> 专题制图预览
          </span>
          <strong className="compact-map-card-title">{spec.title}</strong>
          {spec.subtitle && <span className="compact-map-card-sub">{spec.subtitle}</span>}
        </div>
      </div>

      <div className="compact-map-ramp" aria-label="色带图例">
        <div className="compact-map-ramp-bar">
          {stops.map((stop, idx) => (
            <span
              key={`${stop.color}_${idx}`}
              className="compact-map-ramp-swatch"
              style={{ backgroundColor: stop.color }}
              title={stop.label}
            />
          ))}
        </div>
        <div className="compact-map-ramp-labels">
          <span>{stops[0]?.label ?? '低'}</span>
          <span>{stops[stops.length - 1]?.label ?? '高'}</span>
        </div>
      </div>

      {spec.highlights && spec.highlights.length > 0 && (
        <div className="compact-map-meta-row">
          {spec.highlights.map((h) => (
            <span key={h.label} className="compact-map-meta-chip">
              <span>{h.label}</span>
              <strong>{h.value}</strong>
            </span>
          ))}
        </div>
      )}

      <button
        type="button"
        className="compact-map-open-btn"
        onClick={() => onOpenInStudio(spec)}
      >
        <span>在工作台打开</span>
        <Keyline name="arrow-up-right" size={14} />
      </button>
    </div>
  );
}
