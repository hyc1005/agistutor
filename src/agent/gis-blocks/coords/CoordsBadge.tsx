import { useEffect, useRef, useState } from 'react';
import type { GisBlockRenderContext, GisInlineMatch } from '../types';
import type { ParsedCoordsData } from './parser';

export function CoordsDetailCard({
  cardId,
  data,
  onClose,
}: {
  cardId: string;
  data: ParsedCoordsData;
  onClose: () => void;
}) {
  const [copiedKind, setCopiedKind] = useState<'geojson' | 'wkt' | null>(null);

  async function handleCopy(kind: 'geojson' | 'wkt', text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKind(kind);
      window.setTimeout(() => setCopiedKind(null), 1400);
    } catch {
      // Ignore clipboard permission errors.
    }
  }

  return (
    <div
      id={cardId}
      role="region"
      aria-label={`${data.ddLabel} 经纬度坐标说明`}
      className="gis-block-card gis-coords-card"
      data-gis-block-ui="true"
    >
      <div className="gis-epsg-card-head">
        <div className="gis-epsg-card-title-row">
          <span className="gis-epsg-card-code">经纬度</span>
          <span className="gis-epsg-card-name">{data.ddLabel}</span>
        </div>
        <button
          type="button"
          className="gis-block-close"
          aria-label="收起经纬度说明"
          onClick={onClose}
        >
          ×
        </button>
      </div>

      <div className="gis-epsg-card-body">
        <div className="gis-epsg-grid">
          <div className="gis-epsg-field">
            <span className="gis-epsg-label">十进制度（纬, 经）</span>
            <span className="gis-epsg-val gis-mono-val">
              {data.lat}, {data.lon}
            </span>
          </div>
          <div className="gis-epsg-field">
            <span className="gis-epsg-label">度分秒（DMS）</span>
            <span className="gis-epsg-val gis-mono-val">{data.dmsLabel}</span>
          </div>
          <div className="gis-epsg-field">
            <span className="gis-epsg-label">原文轴顺序</span>
            <span className="gis-epsg-val">
              {data.inputOrder === 'lat-lon' ? '纬度在前 (lat, lon)' : '经度在前 (lon, lat)'}
            </span>
          </div>
          <div className="gis-epsg-field">
            <span className="gis-epsg-label">小数精度估算</span>
            <span className="gis-epsg-val">{data.precisionNote}</span>
          </div>
        </div>

        <p className="gis-epsg-note">
          GeoJSON、PostGIS 与 WKT 均要求<strong>经度在前</strong>（<code>{data.geojsonText}</code>）。未注明坐标基准时通常按 WGS 84 / CGCS2000 理解，请以图层元数据为准；分享具体点位前注意个人位置隐私。
        </p>

        <div className="gis-epsg-card-foot">
          <span className="gis-epsg-source">本地实时换算 · 未调用外部定位服务</span>
          <span className="gis-coords-actions">
            <button
              type="button"
              className="gis-epsg-copy-btn"
              onClick={() => void handleCopy('geojson', data.geojsonText)}
            >
              {copiedKind === 'geojson' ? '已复制 [lon, lat]' : '复制 [lon, lat]'}
            </button>
            <button
              type="button"
              className="gis-epsg-copy-btn"
              onClick={() => void handleCopy('wkt', data.wktText)}
            >
              {copiedKind === 'wkt' ? '已复制 WKT' : '复制 WKT'}
            </button>
          </span>
        </div>
      </div>
    </div>
  );
}

export function CoordsBadge({
  match,
  occurrenceIndex,
  instanceId,
  context,
}: {
  match: GisInlineMatch<ParsedCoordsData>;
  occurrenceIndex: number;
  instanceId: string;
  context: GisBlockRenderContext;
}) {
  const expanded = context.activeInstanceId === instanceId;
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        context.setActiveInstanceId(null);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [expanded, context]);

  if (occurrenceIndex > 0) {
    return <>{match.rawText}</>;
  }

  const cardId = `gis-coords-card-${instanceId}`;

  return (
    <button
      ref={triggerRef}
      type="button"
      className={`gis-epsg-badge gis-coords-badge${expanded ? ' is-open' : ''}`}
      aria-expanded={expanded}
      aria-controls={expanded ? cardId : undefined}
      title={`${match.data.ddLabel}（点击查看度分秒换算与轴顺序提示）`}
      onClick={() => context.setActiveInstanceId(expanded ? null : instanceId)}
    >
      {match.rawText}
      <svg
        className="gis-epsg-chevron"
        width="9"
        height="9"
        viewBox="0 0 10 10"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M2.25 3.75L5 6.5L7.75 3.75"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
