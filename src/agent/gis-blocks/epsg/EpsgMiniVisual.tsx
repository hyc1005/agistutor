import type { EpsgEntry } from './dictionary';

export interface ZoneBandGeometry {
  kind: 'zone-band';
  centralMeridian: number;
  lonMin: number;
  lonMax: number;
  bandWidthDeg: 3 | 6;
  hemisphere: 'N' | 'S';
}

export type EpsgSchematic =
  | ZoneBandGeometry
  | { kind: 'web-mercator' }
  | { kind: 'equal-area' }
  | { kind: 'geographic' };

function fmtLon(deg: number): string {
  if (deg === 0) return '0°';
  if (Math.abs(deg) === 180) return '180°';
  return deg > 0 ? `${deg}°E` : `${Math.abs(deg)}°W`;
}

export function resolveEpsgSchematic(entry: EpsgEntry): EpsgSchematic {
  const { code } = entry;
  if (code === 3857) return { kind: 'web-mercator' };
  if (entry.areaCalculation === 'direct') return { kind: 'equal-area' };
  if (entry.kind === 'geographic') return { kind: 'geographic' };

  if (code >= 32601 && code <= 32660) {
    const zone = code - 32600;
    const lonMin = (zone - 1) * 6 - 180;
    return { kind: 'zone-band', centralMeridian: lonMin + 3, lonMin, lonMax: lonMin + 6, bandWidthDeg: 6, hemisphere: 'N' };
  }
  if (code >= 32701 && code <= 32760) {
    const zone = code - 32700;
    const lonMin = (zone - 1) * 6 - 180;
    return { kind: 'zone-band', centralMeridian: lonMin + 3, lonMin, lonMax: lonMin + 6, bandWidthDeg: 6, hemisphere: 'S' };
  }
  if (code >= 4523 && code <= 4529) {
    const cm = (code - 4488) * 3;
    return { kind: 'zone-band', centralMeridian: cm, lonMin: cm - 1.5, lonMax: cm + 1.5, bandWidthDeg: 3, hemisphere: 'N' };
  }
  if (code >= 4544 && code <= 4550) {
    const cm = (code - 4544) * 3 + 105;
    return { kind: 'zone-band', centralMeridian: cm, lonMin: cm - 1.5, lonMax: cm + 1.5, bandWidthDeg: 3, hemisphere: 'N' };
  }
  if (code === 4498 || code === 4499) {
    const cm = code === 4498 ? 117 : 123;
    return { kind: 'zone-band', centralMeridian: cm, lonMin: cm - 3, lonMax: cm + 3, bandWidthDeg: 6, hemisphere: 'N' };
  }

  return { kind: 'geographic' };
}

export function EpsgMiniVisual({ entry }: { entry: EpsgEntry }) {
  const schematic = resolveEpsgSchematic(entry);

  if (schematic.kind === 'zone-band') {
    const { centralMeridian, lonMin, lonMax, bandWidthDeg, hemisphere } = schematic;
    const viewHalfSpan = bandWidthDeg * 1.8;
    const viewMin = centralMeridian - viewHalfSpan;
    const viewMax = centralMeridian + viewHalfSpan;
    const mapX = (lon: number) => 16 + ((lon - viewMin) / (viewMax - viewMin)) * 388;
    const xMin = mapX(lonMin);
    const xMax = mapX(lonMax);
    const xCm = mapX(centralMeridian);
    const leftNeighbor = lonMin - bandWidthDeg;
    const rightNeighbor = lonMax + bandWidthDeg;

    return (
      <div className="gis-epsg-visual" data-gis-block-ui="true">
        <svg
          className="gis-epsg-svg"
          viewBox="0 0 420 110"
          role="img"
          aria-label={`${entry.canonical} 分带与中央经线 ${fmtLon(centralMeridian)} 示意图`}
        >
          <rect x="16" y="20" width="388" height="62" rx="5" className="gis-svg-frame" />

          {/* Latitude reference lines */}
          <line x1="16" y1="41" x2="404" y2="41" className="gis-svg-grid" />
          <line x1="16" y1="62" x2="404" y2="62" className="gis-svg-grid" />

          {/* Adjacent band boundaries */}
          <line x1={mapX(leftNeighbor)} y1="20" x2={mapX(leftNeighbor)} y2="82" className="gis-svg-grid" />
          <line x1={mapX(rightNeighbor)} y1="20" x2={mapX(rightNeighbor)} y2="82" className="gis-svg-grid" />

          {/* Highlighted target zone band */}
          <rect x={xMin} y="20" width={xMax - xMin} height="62" className="gis-svg-zone-fill" />
          <line x1={xMin} y1="20" x2={xMin} y2="82" className="gis-svg-zone-edge" />
          <line x1={xMax} y1="20" x2={xMax} y2="82" className="gis-svg-zone-edge" />

          {/* Central Meridian dashed line */}
          <line x1={xCm} y1="15" x2={xCm} y2="86" className="gis-svg-cm" />
          <circle cx={xCm} cy="51" r="3.5" className="gis-svg-cm-dot" />

          <text x={xCm} y="12" textAnchor="middle" className="gis-svg-cm-label">
            中央经线 {fmtLon(centralMeridian)}
          </text>
          <text x={xMin} y="99" textAnchor="middle" className="gis-svg-tick">
            {fmtLon(lonMin)}
          </text>
          <text x={xMax} y="99" textAnchor="middle" className="gis-svg-tick">
            {fmtLon(lonMax)}
          </text>
          <text x="26" y="34" className="gis-svg-subtle">
            {hemisphere === 'N' ? '北半球' : '南半球'} · {bandWidthDeg}° 分带
          </text>
          <text x="394" y="34" textAnchor="end" className="gis-svg-subtle">
            邻带（跨带变形递增）
          </text>
        </svg>
        <p className="gis-epsg-visual-cap">
          高亮带为有效投影范围（{fmtLon(lonMin)}–{fmtLon(lonMax)}），沿中央经线 {fmtLon(centralMeridian)} 变形最小。
        </p>
      </div>
    );
  }

  if (schematic.kind === 'web-mercator') {
    return (
      <div className="gis-epsg-visual" data-gis-block-ui="true">
        <svg
          className="gis-epsg-svg"
          viewBox="0 0 420 110"
          role="img"
          aria-label="EPSG:3857 Web 墨卡托高纬度面积放大畸变示意图"
        >
          <rect x="16" y="10" width="388" height="82" rx="5" className="gis-svg-frame" />
          {/* Non-uniform Mercator parallels */}
          <line x1="16" y1="78" x2="404" y2="78" className="gis-svg-grid-strong" />
          <line x1="16" y1="64" x2="404" y2="64" className="gis-svg-grid" />
          <line x1="16" y1="45" x2="404" y2="45" className="gis-svg-grid" />
          <line x1="16" y1="22" x2="404" y2="22" className="gis-svg-grid" />
          {/* Meridians */}
          <line x1="113" y1="10" x2="113" y2="92" className="gis-svg-grid" />
          <line x1="210" y1="10" x2="210" y2="92" className="gis-svg-grid" />
          <line x1="307" y1="10" x2="307" y2="92" className="gis-svg-grid" />

          {/* Equal-ground-area circles: 0° (r=7.5) vs 60°N (r=15 -> 4x area) */}
          <circle cx="152" cy="78" r="7.5" className="gis-svg-circle-ok" />
          <circle cx="268" cy="31" r="15" className="gis-svg-circle-warn" />

          <text x="26" y="74" className="gis-svg-subtle">0° 赤道</text>
          <text x="26" y="21" className="gis-svg-subtle">60°N</text>
          <text x="166" y="82" className="gis-svg-tick">1× 实地面积</text>
          <text x="290" y="35" className="gis-svg-warn-label">≈ 4× 放大</text>
        </svg>
        <p className="gis-epsg-visual-cap">
          两个实地面积相同的圆，在北纬 60° 处投影面积被放大约 4 倍（sec²φ），严禁直接用于面积量算。
        </p>
      </div>
    );
  }

  if (schematic.kind === 'equal-area') {
    return (
      <div className="gis-epsg-visual" data-gis-block-ui="true">
        <svg
          className="gis-epsg-svg"
          viewBox="0 0 420 110"
          role="img"
          aria-label={`${entry.canonical} 等面积投影面积保持 1:1 示意图`}
        >
          <rect x="16" y="10" width="388" height="82" rx="5" className="gis-svg-frame" />
          <line x1="16" y1="74" x2="404" y2="74" className="gis-svg-grid-strong" />
          <line x1="16" y1="52" x2="404" y2="52" className="gis-svg-grid" />
          <line x1="16" y1="34" x2="404" y2="34" className="gis-svg-grid" />
          <line x1="16" y1="21" x2="404" y2="21" className="gis-svg-grid" />
          <line x1="113" y1="10" x2="113" y2="92" className="gis-svg-grid" />
          <line x1="210" y1="10" x2="210" y2="92" className="gis-svg-grid" />
          <line x1="307" y1="10" x2="307" y2="92" className="gis-svg-grid" />

          <circle cx="152" cy="74" r="9" className="gis-svg-circle-ok" />
          <ellipse cx="268" cy="31" rx="12.7" ry="6.35" className="gis-svg-circle-ok" />

          <text x="26" y="70" className="gis-svg-subtle">低纬</text>
          <text x="26" y="29" className="gis-svg-subtle">高纬</text>
          <text x="168" y="78" className="gis-svg-ok-label">面积 1:1</text>
          <text x="288" y="35" className="gis-svg-ok-label">面积 1:1</text>
        </svg>
        <p className="gis-epsg-visual-cap">
          高纬度虽有形状拉伸，但面积比例严格保持 1:1，可直接用于大尺度面积统计。
        </p>
      </div>
    );
  }

  return (
    <div className="gis-epsg-visual" data-gis-block-ui="true">
      <svg
        className="gis-epsg-svg"
        viewBox="0 0 420 110"
        role="img"
        aria-label={`${entry.canonical} 经纬度网格单位示意`}
      >
        <rect x="16" y="10" width="388" height="74" rx="5" className="gis-svg-frame" />
        <line x1="16" y1="35" x2="404" y2="35" className="gis-svg-grid" />
        <line x1="16" y1="60" x2="404" y2="60" className="gis-svg-grid" />
        <line x1="113" y1="10" x2="113" y2="84" className="gis-svg-grid" />
        <line x1="210" y1="10" x2="210" y2="84" className="gis-svg-grid" />
        <line x1="307" y1="10" x2="307" y2="84" className="gis-svg-grid" />

        <line x1="113" y1="72" x2="210" y2="72" className="gis-svg-cm" />
        <line x1="113" y1="24" x2="210" y2="24" className="gis-svg-warn-line" />

        <text x="162" y="67" textAnchor="middle" className="gis-svg-cm-label">0°：1° ≈ 111 km</text>
        <text x="162" y="20" textAnchor="middle" className="gis-svg-warn-label">60°N：1° ≈ 55.5 km</text>
        <text x="210" y="101" textAnchor="middle" className="gis-svg-tick">横轴：经度 λ (°) · 纵轴：纬度 φ (°)</text>
      </svg>
      <p className="gis-epsg-visual-cap">
        经纬度单位为「度」，相同 1° 经度随 cos φ 收缩，不可直接按平面度²算面积。
      </p>
    </div>
  );
}
