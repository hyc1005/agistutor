import { useMemo } from 'react';
import { TactileSlider } from '../../../ui/TactileSlider';
import {
  computeSpatialSqlFilter,
  computeVectorOverlay,
  DE9IM_SPECS,
  OVERLAY_LINE_SEG,
  OVERLAY_RECT_A,
  OVERLAY_RECT_B,
  type Pt2,
} from '../../gis-primitives/math/geometry';
import type {
  De9imRelationKind,
  OverlayOpKind,
  SpatialGeometryLabProps,
  SpatialGeometryMode,
  SpatialSqlPredicate,
} from '../../gis-primitives/types';

interface Props {
  value: SpatialGeometryLabProps;
  onChange: (next: SpatialGeometryLabProps) => void;
}

const MODE_TABS: Array<{ id: SpatialGeometryMode; label: string }> = [
  { id: 'spatial_sql_filter', label: 'PostGIS 两阶段过滤' },
  { id: 'de9im_topology', label: 'DE-9IM 九交拓扑' },
  { id: 'overlay_ops', label: '矢量叠加分析' },
];

const OVERLAY_BTNS: Array<{ id: OverlayOpKind; label: string }> = [
  { id: 'intersection', label: '相交' },
  { id: 'union', label: '合并' },
  { id: 'difference', label: '擦除 A\\B' },
  { id: 'sym_difference', label: '对称差' },
  { id: 'clip', label: '裁剪线' },
  { id: 'buffer', label: '缓冲区' },
];

const DE9IM_BTNS: Array<{ id: De9imRelationKind; label: string }> = [
  { id: 'disjoint', label: '相离' },
  { id: 'touches', label: '相接' },
  { id: 'overlaps', label: '重叠' },
  { id: 'within', label: 'Within' },
  { id: 'contains', label: 'Contains' },
  { id: 'covers', label: 'Covers' },
  { id: 'equals', label: '相等' },
  { id: 'crosses', label: '穿越' },
];

function ptsToAttr(pts: Pt2[], scale = 3.2): string {
  return pts.map(([x, y]) => `${(x * scale).toFixed(1)},${(y * scale).toFixed(1)}`).join(' ');
}

export function SpatialGeometryPrimitive({ value, onChange }: Props) {
  const overlay = useMemo(
    () => computeVectorOverlay(value.overlayOp, value.bufferRadius),
    [value.overlayOp, value.bufferRadius],
  );
  const de9im = DE9IM_SPECS[value.de9imRelation];
  const sqlEval = useMemo(
    () =>
      computeSpatialSqlFilter(
        value.queryX,
        value.queryY,
        value.querySize,
        value.sqlPredicate,
        value.dwithinDist,
      ),
    [value.queryX, value.queryY, value.querySize, value.sqlPredicate, value.dwithinDist],
  );

  const S = 3.2; // maps [0..100] -> [0..320]

  return (
    <div className="gis-prim-body" data-primitive="spatial_geometry_lab">
      <div className="gis-prim-toolbar">
        <div className="gis-prim-pills" role="tablist" aria-label="空间几何实验室模式">
          {MODE_TABS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={value.mode === m.id}
              className={`gis-prim-pill${value.mode === m.id ? ' is-active' : ''}`}
              onClick={() => onChange({ ...value, mode: m.id })}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {value.mode === 'spatial_sql_filter' && (
        <div className="gis-prim-split">
          <div className="gis-prim-stage">
            <svg className="gis-prim-svg" viewBox="0 0 320 320" role="img" aria-label="PostGIS 两阶段空间查询图">
              {/* Features + MBR BBoxes */}
              {sqlEval.rows.map((row) => {
                const { feature, bboxHit, exactHit, falsePositive } = row;
                const b = feature.bbox;
                const fill =
                  value.sqlStage === 'bbox_filter'
                    ? bboxHit
                      ? 'var(--gp-ochre-soft)'
                      : 'var(--gp-slate-soft)'
                    : exactHit
                      ? 'var(--gp-teal-soft)'
                      : falsePositive
                        ? 'var(--gp-terracotta-soft)'
                        : 'var(--gp-slate-soft)';
                const stroke =
                  value.sqlStage === 'bbox_filter'
                    ? bboxHit
                      ? 'var(--gp-ochre)'
                      : 'var(--gp-slate)'
                    : exactHit
                      ? 'var(--gp-teal)'
                      : falsePositive
                        ? 'var(--gp-terracotta)'
                        : 'var(--gp-slate)';
                return (
                  <g key={feature.id}>
                    <rect
                      x={b.x0 * S}
                      y={b.y0 * S}
                      width={(b.x1 - b.x0) * S}
                      height={(b.y1 - b.y0) * S}
                      fill="none"
                      stroke={bboxHit ? 'var(--gp-ochre)' : 'var(--gp-border)'}
                      strokeWidth={bboxHit ? 1.6 : 1}
                      strokeDasharray="4 3"
                    />
                    <polygon
                      points={ptsToAttr(feature.polygon, S)}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={exactHit || falsePositive ? 2.2 : 1.4}
                    />
                    <text
                      x={(feature.id === 'F1' ? b.x0 + 7 : (b.x0 + b.x1) / 2) * S}
                      y={(feature.id === 'F1' ? b.y0 + 8 : (b.y0 + b.y1) / 2) * S}
                      textAnchor="middle"
                      fontSize="13.5"
                      fontWeight={600}
                    >
                      {feature.id}
                    </text>
                  </g>
                );
              })}

              {/* Query window Q (+ optional DWithin halo) */}
              {value.sqlPredicate === 'ST_DWithin' && (
                <rect
                  x={Math.max(0, (sqlEval.queryRect.x0 - value.dwithinDist) * S)}
                  y={Math.max(0, (sqlEval.queryRect.y0 - value.dwithinDist) * S)}
                  width={Math.min(320, (sqlEval.queryRect.x1 - sqlEval.queryRect.x0 + 2 * value.dwithinDist) * S)}
                  height={Math.min(320, (sqlEval.queryRect.y1 - sqlEval.queryRect.y0 + 2 * value.dwithinDist) * S)}
                  rx={8}
                  fill="none"
                  stroke="var(--gp-cobalt)"
                  strokeWidth={1.4}
                  strokeDasharray="5 4"
                />
              )}
              <rect
                x={sqlEval.queryRect.x0 * S}
                y={sqlEval.queryRect.y0 * S}
                width={(sqlEval.queryRect.x1 - sqlEval.queryRect.x0) * S}
                height={(sqlEval.queryRect.y1 - sqlEval.queryRect.y0) * S}
                fill="var(--gp-cobalt-soft)"
                stroke="var(--gp-cobalt)"
                strokeWidth={2.2}
              />
              <text
                x={((sqlEval.queryRect.x0 + sqlEval.queryRect.x1) / 2) * S}
                y={((sqlEval.queryRect.y0 + sqlEval.queryRect.y1) / 2) * S + 5}
                textAnchor="middle"
                fontSize="14"
                fontWeight={700}
              >
                查询 Q
              </text>
            </svg>
          </div>

          <div className="gis-prim-controls">
            <div className="gis-prim-pills">
              {(['ST_Intersects', 'ST_Within', 'ST_DWithin'] as SpatialSqlPredicate[]).map((pred) => (
                <button
                  key={pred}
                  type="button"
                  className={`gis-prim-pill${value.sqlPredicate === pred ? ' is-active' : ''}`}
                  onClick={() => onChange({ ...value, sqlPredicate: pred })}
                >
                  {pred}
                </button>
              ))}
            </div>

            <div className="gis-prim-pills">
              <button
                type="button"
                className={`gis-prim-pill${value.sqlStage === 'bbox_filter' ? ' is-active' : ''}`}
                onClick={() => onChange({ ...value, sqlStage: 'bbox_filter' })}
              >
                阶段 1：GiST 外包框粗筛
              </button>
              <button
                type="button"
                className={`gis-prim-pill${value.sqlStage === 'exact_refine' ? ' is-active' : ''}`}
                onClick={() => onChange({ ...value, sqlStage: 'exact_refine' })}
              >
                阶段 2：精确几何过滤
              </button>
            </div>

            <TactileSlider
              label="查询框 X 中心"
              value={value.queryX}
              min={18}
              max={75}
              step={1}
              valueText={`${value.queryX}`}
              onChange={(queryX) => onChange({ ...value, queryX })}
            />
            <TactileSlider
              label="查询框 Y 中心"
              value={value.queryY}
              min={18}
              max={75}
              step={1}
              valueText={`${value.queryY}`}
              onChange={(queryY) => onChange({ ...value, queryY })}
            />
            {value.sqlPredicate === 'ST_DWithin' && (
              <TactileSlider
                label="ST_DWithin 距离"
                value={value.dwithinDist}
                min={4}
                max={28}
                step={1}
                valueText={`${value.dwithinDist} m`}
                onChange={(dwithinDist) => onChange({ ...value, dwithinDist })}
              />
            )}

            <div className="gis-prim-metrics">
              <div className="gis-prim-metric">
                <span className="gis-prim-metric-label">BBox 粗筛候选</span>
                <span className="gis-prim-metric-value">{sqlEval.bboxCandidates} / 6</span>
              </div>
              <div className="gis-prim-metric">
                <span className="gis-prim-metric-label">精确命中</span>
                <span className="gis-prim-metric-value">{sqlEval.exactMatches}</span>
              </div>
              <div className="gis-prim-metric">
                <span className="gis-prim-metric-label">剔除假阳性</span>
                <span className="gis-prim-metric-value">{sqlEval.falsePositives}</span>
              </div>
            </div>

            <pre className="gis-prim-code">{sqlEval.sqlSnippet}</pre>
          </div>
        </div>
      )}

      {value.mode === 'de9im_topology' && (
        <div className="gis-prim-split">
          <div className="gis-prim-stage">
            <svg className="gis-prim-svg" viewBox="0 0 320 220" role="img" aria-label="DE-9IM 空间关系示意图">
              {value.de9imRelation === 'disjoint' && (
                <>
                  <rect x={28} y={54} width={104} height={110} rx={6} fill="var(--gp-teal-soft)" stroke="var(--gp-teal)" strokeWidth={2.4} />
                  <rect x={188} y={54} width={104} height={110} rx={6} fill="var(--gp-cobalt-soft)" stroke="var(--gp-cobalt)" strokeWidth={2.4} />
                  <text x={80} y={114} textAnchor="middle" fontSize="16" fontWeight={700}>A</text>
                  <text x={240} y={114} textAnchor="middle" fontSize="16" fontWeight={700}>B</text>
                </>
              )}
              {value.de9imRelation === 'touches' && (
                <>
                  <rect x={54} y={52} width={106} height={116} fill="var(--gp-teal-soft)" stroke="var(--gp-teal)" strokeWidth={2.4} />
                  <rect x={160} y={52} width={106} height={116} fill="var(--gp-cobalt-soft)" stroke="var(--gp-cobalt)" strokeWidth={2.4} />
                  <line x1={160} y1={52} x2={160} y2={168} stroke="var(--gp-ochre)" strokeWidth={4} />
                  <text x={107} y={115} textAnchor="middle" fontSize="16" fontWeight={700}>A</text>
                  <text x={213} y={115} textAnchor="middle" fontSize="16" fontWeight={700}>B</text>
                </>
              )}
              {value.de9imRelation === 'overlaps' && (
                <>
                  <rect x={46} y={48} width={144} height={120} rx={4} fill="var(--gp-teal-soft)" stroke="var(--gp-teal)" strokeWidth={2.4} />
                  <rect x={130} y={64} width={144} height={116} rx={4} fill="var(--gp-cobalt-soft)" stroke="var(--gp-cobalt)" strokeWidth={2.4} />
                  <text x={92} y={112} textAnchor="middle" fontSize="16" fontWeight={700}>A</text>
                  <text x={228} y={124} textAnchor="middle" fontSize="16" fontWeight={700}>B</text>
                </>
              )}
              {value.de9imRelation === 'within' && (
                <>
                  <rect x={56} y={32} width={208} height={156} rx={6} fill="var(--gp-cobalt-soft)" stroke="var(--gp-cobalt)" strokeWidth={2.4} />
                  <rect x={112} y={70} width={96} height={80} rx={4} fill="var(--gp-teal-soft)" stroke="var(--gp-teal)" strokeWidth={2.4} />
                  <text x={160} y={116} textAnchor="middle" fontSize="16" fontWeight={700}>A</text>
                  <text x={82} y={58} textAnchor="middle" fontSize="16" fontWeight={700}>B</text>
                </>
              )}
              {value.de9imRelation === 'contains' && (
                <>
                  <rect x={56} y={32} width={208} height={156} rx={6} fill="var(--gp-teal-soft)" stroke="var(--gp-teal)" strokeWidth={2.4} />
                  <rect x={112} y={70} width={96} height={80} rx={4} fill="var(--gp-cobalt-soft)" stroke="var(--gp-cobalt)" strokeWidth={2.4} />
                  <text x={82} y={58} textAnchor="middle" fontSize="16" fontWeight={700}>A</text>
                  <text x={160} y={116} textAnchor="middle" fontSize="16" fontWeight={700}>B</text>
                </>
              )}
              {value.de9imRelation === 'covers' && (
                <>
                  <rect x={56} y={32} width={208} height={156} fill="var(--gp-teal-soft)" stroke="var(--gp-teal)" strokeWidth={2.4} />
                  <rect x={56} y={70} width={116} height={80} fill="var(--gp-cobalt-soft)" stroke="var(--gp-cobalt)" strokeWidth={2.4} />
                  <line x1={56} y1={70} x2={56} y2={150} stroke="var(--gp-ochre)" strokeWidth={4} />
                  <text x={224} y={62} textAnchor="middle" fontSize="16" fontWeight={700}>A</text>
                  <text x={114} y={116} textAnchor="middle" fontSize="16" fontWeight={700}>B</text>
                </>
              )}
              {value.de9imRelation === 'equals' && (
                <>
                  <rect x={76} y={44} width={168} height={132} rx={6} fill="var(--gp-teal-soft)" stroke="var(--gp-teal)" strokeWidth={3} />
                  <rect x={76} y={44} width={168} height={132} rx={6} fill="none" stroke="var(--gp-cobalt)" strokeWidth={2} strokeDasharray="8 5" />
                  <text x={160} y={116} textAnchor="middle" fontSize="16" fontWeight={700}>A = B</text>
                </>
              )}
              {value.de9imRelation === 'crosses' && (
                <>
                  <rect x={92} y={46} width={136} height={128} rx={6} fill="var(--gp-cobalt-soft)" stroke="var(--gp-cobalt)" strokeWidth={2.4} />
                  <line x1={32} y1={164} x2={288} y2={58} stroke="var(--gp-teal)" strokeWidth={3.4} />
                  <text x={52} y={134} fontSize="15" fontWeight={700}>线 A</text>
                  <text x={160} y={160} textAnchor="middle" fontSize="15" fontWeight={700}>面 B</text>
                </>
              )}
            </svg>
          </div>

          <div className="gis-prim-controls">
            <div className="gis-prim-pills">
              {DE9IM_BTNS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={`gis-prim-pill${value.de9imRelation === b.id ? ' is-active' : ''}`}
                  onClick={() => onChange({ ...value, de9imRelation: b.id })}
                >
                  {b.label}
                </button>
              ))}
            </div>
            <div className="gis-prim-table-wrap">
              <table className="gis-prim-table">
                <thead>
                  <tr>
                    <th>A \ B</th>
                    <th>内部 I(B)</th>
                    <th>边界 B(B)</th>
                    <th>外部 E(B)</th>
                  </tr>
                </thead>
                <tbody>
                  {(['内部 I(A)', '边界 B(A)', '外部 E(A)'] as const).map((rowLabel, ri) => (
                    <tr key={rowLabel}>
                      <th>{rowLabel}</th>
                      {de9im.matrix[ri].map((val, ci) => (
                        <td
                          key={ci}
                          style={{
                            fontWeight: val !== 'F' ? 700 : 400,
                            color: val !== 'F' ? 'var(--gp-teal)' : 'var(--gp-muted)',
                          }}
                        >
                          {val}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="gis-prim-note">{de9im.note}</p>
          </div>
        </div>
      )}

      {value.mode === 'overlay_ops' && (
        <div className="gis-prim-split">
          <div className="gis-prim-stage">
            <svg className="gis-prim-svg" viewBox="0 0 320 320" role="img" aria-label="矢量叠加分析几何图">
              {value.overlayOp !== 'buffer' && (
                <>
                  {/* Base layer outlines */}
                  <rect
                    x={OVERLAY_RECT_A.x0 * S}
                    y={OVERLAY_RECT_A.y0 * S}
                    width={(OVERLAY_RECT_A.x1 - OVERLAY_RECT_A.x0) * S}
                    height={(OVERLAY_RECT_A.y1 - OVERLAY_RECT_A.y0) * S}
                    fill={
                      value.overlayOp === 'union' ||
                      value.overlayOp === 'difference' ||
                      value.overlayOp === 'sym_difference'
                        ? 'var(--gp-teal-soft)'
                        : 'none'
                    }
                    stroke="var(--gp-teal)"
                    strokeWidth={2}
                  />
                  <rect
                    x={OVERLAY_RECT_B.x0 * S}
                    y={OVERLAY_RECT_B.y0 * S}
                    width={(OVERLAY_RECT_B.x1 - OVERLAY_RECT_B.x0) * S}
                    height={(OVERLAY_RECT_B.y1 - OVERLAY_RECT_B.y0) * S}
                    fill={
                      value.overlayOp === 'union' || value.overlayOp === 'sym_difference'
                        ? 'var(--gp-cobalt-soft)'
                        : 'none'
                    }
                    stroke="var(--gp-cobalt)"
                    strokeWidth={2}
                    strokeDasharray={value.overlayOp === 'clip' ? '6 4' : undefined}
                  />
                  {overlay.intersectionRect && (
                    <rect
                      x={overlay.intersectionRect.x0 * S}
                      y={overlay.intersectionRect.y0 * S}
                      width={(overlay.intersectionRect.x1 - overlay.intersectionRect.x0) * S}
                      height={(overlay.intersectionRect.y1 - overlay.intersectionRect.y0) * S}
                      fill={
                        value.overlayOp === 'intersection' || value.overlayOp === 'union'
                          ? 'var(--gp-ochre-soft)'
                          : value.overlayOp === 'difference' || value.overlayOp === 'sym_difference'
                            ? 'var(--gp-grid-bg)'
                            : 'none'
                      }
                      stroke={value.overlayOp === 'intersection' ? 'var(--gp-ochre)' : 'none'}
                      strokeWidth={2.5}
                    />
                  )}
                  {value.overlayOp === 'clip' && (
                    <>
                      <line
                        x1={OVERLAY_LINE_SEG[0][0] * S}
                        y1={OVERLAY_LINE_SEG[0][1] * S}
                        x2={OVERLAY_LINE_SEG[1][0] * S}
                        y2={OVERLAY_LINE_SEG[1][1] * S}
                        stroke="var(--gp-slate)"
                        strokeWidth={2}
                        strokeDasharray="5 4"
                      />
                      {overlay.clippedLine && (
                        <line
                          x1={overlay.clippedLine[0][0] * S}
                          y1={overlay.clippedLine[0][1] * S}
                          x2={overlay.clippedLine[1][0] * S}
                          y2={overlay.clippedLine[1][1] * S}
                          stroke="var(--gp-ochre)"
                          strokeWidth={4.5}
                        />
                      )}
                    </>
                  )}
                  <text x={82} y={96} fontSize="15" fontWeight={700}>A</text>
                  <text x={246} y={248} fontSize="15" fontWeight={700}>B</text>
                </>
              )}

              {value.overlayOp === 'buffer' && (
                <>
                  <circle
                    cx={160}
                    cy={160}
                    r={value.bufferRadius * S}
                    fill="var(--gp-teal-soft)"
                    stroke="var(--gp-teal)"
                    strokeWidth={2.4}
                  />
                  <line
                    x1={160}
                    y1={160}
                    x2={160 + value.bufferRadius * S}
                    y2={160}
                    stroke="var(--gp-ochre)"
                    strokeWidth={2.2}
                    strokeDasharray="4 3"
                  />
                  <circle cx={160} cy={160} r={5} fill="var(--gp-ochre)" />
                  <text x={160 + (value.bufferRadius * S) / 2} y={148} textAnchor="middle" fontSize="14" fontWeight={650} className="is-mono">
                    r = {value.bufferRadius}m
                  </text>
                </>
              )}
            </svg>
          </div>

          <div className="gis-prim-controls">
            <div className="gis-prim-pills">
              {OVERLAY_BTNS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={`gis-prim-pill${value.overlayOp === b.id ? ' is-active' : ''}`}
                  onClick={() => onChange({ ...value, overlayOp: b.id })}
                >
                  {b.label}
                </button>
              ))}
            </div>
            {value.overlayOp === 'buffer' && (
              <TactileSlider
                label="缓冲半径"
                value={value.bufferRadius}
                min={5}
                max={35}
                step={1}
                valueText={`${value.bufferRadius} m`}
                onChange={(bufferRadius) => onChange({ ...value, bufferRadius })}
              />
            )}
            <div className="gis-prim-metrics">
              <div className="gis-prim-metric">
                <span className="gis-prim-metric-label">
                  {value.overlayOp === 'clip' ? '裁剪保留线长' : '结果几何面积'}
                </span>
                <span className="gis-prim-metric-value">
                  {value.overlayOp === 'clip'
                    ? `${(overlay.clippedLength ?? 0).toFixed(1)} / ${(overlay.totalLineLength ?? 0).toFixed(1)} m`
                    : `${overlay.resultArea.toFixed(1)} m²`}
                </span>
              </div>
              <div className="gis-prim-metric">
                <span className="gis-prim-metric-label">图层 A / B</span>
                <span className="gis-prim-metric-value">
                  {overlay.areaA} / {overlay.areaB} m²
                </span>
              </div>
            </div>
            <p className="gis-prim-note">{overlay.attributeNote}</p>
          </div>
        </div>
      )}
    </div>
  );
}
