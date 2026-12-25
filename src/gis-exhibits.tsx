import type { ReactNode } from 'react';
import {
  CampusArea,
  CampusBuildingShape,
  CampusDiorama,
  CampusDot,
  CampusLabel,
  CampusPath,
  iso,
  type CampusBuilding,
} from './gis-campus-scene';

type ComponentId = 'hardware' | 'software' | 'data' | 'people' | 'method';

const BUILDINGS: readonly (CampusBuilding & { area: number })[] = [
  { id: 'B1', name: '图书馆', x: 72, y: 58, w: 78, h: 52, area: 4056 },
  { id: 'B2', name: '教学楼 A', x: 188, y: 96, w: 64, h: 44, area: 2816 },
  { id: 'B3', name: '食堂', x: 292, y: 148, w: 70, h: 40, area: 2800 },
  { id: 'B4', name: '宿舍楼', x: 98, y: 168, w: 56, h: 48, area: 2688 },
  { id: 'B5', name: '实验楼', x: 250, y: 48, w: 60, h: 36, area: 2160 },
];

const PATHS = [
  { id: 'L1', d: 'M 34 124 L 171 124 L 188 146 L 366 146', label: '东西步道', lx: 250, ly: 132 },
  { id: 'L2', d: 'M 48 36 L 48 224', label: '西侧步道', lx: 28, ly: 120 },
  { id: 'L3', d: 'M 171 36 L 171 224', label: '中轴步道', lx: 186, ly: 88 },
] as const;

const AED_POINTS = [
  { id: 'P1', name: '北门 AED', x: 118, y: 78 },
  { id: 'P2', name: '食堂 AED', x: 310, y: 168 },
  { id: 'P3', name: '宿舍 AED', x: 126, y: 192 },
] as const;

const COMP_META: Record<ComponentId, { name: string; hue: string; x: number; y: number }> = {
  hardware: { name: '硬件', hue: 'var(--gis-sky)', x: 120, y: 230 },
  software: { name: '软件', hue: 'var(--gis-violet)', x: 300, y: 220 },
  data: { name: '数据', hue: 'var(--gis-teal)', x: 210, y: 210 },
  people: { name: '人员', hue: 'var(--gis-amber)', x: 60, y: 220 },
  method: { name: '方法', hue: 'var(--gis-rose)', x: 340, y: 200 },
};

function StationPost({
  id,
  active,
}: {
  id: ComponentId;
  active: boolean;
}) {
  const meta = COMP_META[id];
  const z = active ? 22 : 12;
  const [px, py] = iso(meta.x, meta.y, z);
  const [baseX, baseY] = iso(meta.x, meta.y, 0);
  return (
    <g opacity={active ? 1 : 0.55}>
      <ellipse cx={baseX} cy={baseY + 3} rx={16} ry={6} fill="var(--gis-shade)" opacity="0.4" />
      <polygon
        points={`${(px - 7).toFixed(1)},${py.toFixed(1)} ${(px + 7).toFixed(1)},${py.toFixed(1)} ${(baseX + 8).toFixed(1)},${baseY.toFixed(1)} ${(baseX - 8).toFixed(1)},${baseY.toFixed(1)}`}
        fill={active ? meta.hue : 'var(--gis-wall-r)'}
        opacity="0.9"
      />
      <rect x={px - 6} y={py - 18} width={12} height={18} rx={2} fill={active ? meta.hue : 'var(--gis-wall-l)'} />
      <circle cx={px} cy={py - 22} r={active ? 7 : 5} fill={meta.hue} stroke="var(--gis-sheet)" strokeWidth="2" />
      <text x={px} y={py - 34} textAnchor="middle" fontSize="14" fontWeight="800" fill={meta.hue} className="gis-halo">
        {meta.name}
      </text>
    </g>
  );
}

function BindingCallout() {
  const [bx, by] = iso(111, 84, 36);
  const cardX = bx + 78;
  const cardY = by - 48;
  return (
    <g>
      <path
        d={`M ${bx.toFixed(1)} ${by.toFixed(1)} C ${(bx + 36).toFixed(1)} ${(by - 8).toFixed(1)}, ${(cardX - 20).toFixed(1)} ${(cardY + 36).toFixed(1)}, ${cardX.toFixed(1)} ${(cardY + 36).toFixed(1)}`}
        fill="none"
        stroke="var(--gis-teal)"
        strokeWidth="2.4"
        strokeDasharray="5 4"
      />
      <circle cx={bx} cy={by} r={5} fill="var(--gis-teal)" />
      <g>
        <rect x={cardX} y={cardY} width={118} height={78} rx={10} fill="var(--gis-sheet)" stroke="var(--gis-teal)" strokeWidth="2.2" />
        <text x={cardX + 59} y={cardY + 24} textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--gis-plate-muted)">
          B1 · 属性
        </text>
        <text x={cardX + 59} y={cardY + 46} textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--gis-plate-ink)">
          图书馆
        </text>
        <text x={cardX + 59} y={cardY + 66} textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--gis-teal)">
          4056 m²
        </text>
      </g>
    </g>
  );
}

/** 01 · 校园作为 GIS 枢纽：五站立柱环绕，激活站点点亮对应概念。 */
export function ComponentsExhibit({ component }: { component: ComponentId }) {
  const captions: Record<ComponentId, string> = {
    hardware: '硬件：测点把实地位置采集为坐标',
    software: '软件：按面积 ≥ 2800 查询位置与记录',
    data: '数据：位置（几何）↔ 属性（表格）绑定',
    people: '人员：提出问题，并判读查询结果',
    method: '方法：坐标基准 → 数据模型 → 查询规则',
  };

  return (
    <CampusDiorama meterValue="5" meterUnit=" 站" meterLabel="GIS 组成枢纽" caption={captions[component]}>
      <StationPost id={component} active />

      {BUILDINGS.map((b) => {
        const focus = b.id === 'B1' && (component === 'data' || component === 'software' || component === 'people');
        const queried = component === 'software' && b.area >= 2800;
        const dim = component === 'hardware' || (component === 'software' && !queried && b.id !== 'B1');
        return (
          <CampusBuildingShape
            key={b.id}
            b={b}
            label={b.name}
            fill={focus || queried ? 'var(--gis-roof)' : undefined}
            stroke={focus || queried ? 'var(--gis-teal)' : undefined}
            strokeWidth={focus || queried ? 2.8 : 1.1}
            opacity={dim ? 0.45 : 1}
          />
        );
      })}

      {component === 'hardware' &&
        (
          [
            [30, 150],
            [400, 40],
            [160, 250],
            [390, 240],
          ] as const
        ).map(([x, y], i) => <CampusDot key={i} x={x} y={y} r={6} fill="var(--gis-sky)" ring />)}

      {component === 'hardware' && <CampusLabel x={320} y={250} text="野外测点 → 坐标" fill="var(--gis-sky)" />}

      {component === 'software' && (
        <CampusLabel x={300} y={18} text="AREA ≥ 2800 · 命中 3" fill="var(--gis-violet)" />
      )}

      {component === 'data' && <BindingCallout />}

      {component === 'people' && <CampusLabel x={210} y={18} text="哪些楼面积 ≥ 2800？" fill="var(--gis-amber)" />}

      {component === 'method' && (
        <>
          <CampusLabel x={300} y={18} text="1 基准 → 2 模型 → 3 谓词 → 4 叠加" fill="var(--gis-rose)" />
        </>
      )}
    </CampusDiorama>
  );
}

type GeomKind = 'point' | 'line' | 'polygon';

/** 02 · 点 / 线 / 面在同一校园标本上轮流成为主视觉。 */
export function VectorExhibit({ geom, showTopo }: { geom: GeomKind; showTopo: boolean }) {
  return (
    <CampusDiorama
      meterValue={geom === 'point' ? '3' : geom === 'line' ? '3' : '5'}
      meterUnit={geom === 'point' ? ' 点' : geom === 'line' ? ' 线' : ' 面'}
      meterLabel={geom === 'point' ? 'AED 点要素' : geom === 'line' ? '步道线要素' : '建筑面要素'}
      caption={showTopo ? '拓扑：邻接看共边，连通看节点是否接上' : '点记位置 · 线记走向 · 面记占地'}
    >
      {/* buildings: hero in polygon mode */}
      {BUILDINGS.map((b) => {
        const focus = geom === 'polygon';
        return (
          <CampusBuildingShape
            key={b.id}
            b={b}
            label={focus || showTopo ? b.name : undefined}
            fill={focus ? 'var(--gis-roof)' : undefined}
            stroke={focus ? 'var(--gis-teal)' : undefined}
            strokeWidth={focus ? 3 : 1}
            opacity={focus ? 1 : geom === 'point' || geom === 'line' ? 0.28 : 0.55}
            dim={!focus}
          />
        );
      })}

      {/* lines */}
      {(geom === 'line' || showTopo) &&
        PATHS.map((p) => (
          <CampusPath
            key={p.id}
            d={p.d}
            stroke="var(--gis-amber)"
            width={geom === 'line' ? 14 : 5}
            opacity={geom === 'line' ? 0.95 : 0.55}
          />
        ))}
      {geom === 'line' &&
        PATHS.map((p) => <CampusLabel key={`lab-${p.id}`} x={p.lx} y={p.ly} text={p.label} fill="var(--gis-amber)" size={14} />)}
      {geom === 'line' &&
        (
          [
            [48, 124],
            [171, 124],
            [188, 146],
          ] as const
        ).map(([x, y], i) => <CampusDot key={`n${i}`} x={x} y={y} r={5} fill="var(--gis-amber)" ring />)}

      {/* points */}
      {AED_POINTS.map((p) => (
        <g key={p.id} opacity={geom === 'point' ? 1 : 0.2}>
          <CampusDot x={p.x} y={p.y} r={geom === 'point' ? 8 : 4} fill="var(--gis-sky)" ring={geom === 'point'} />
          {geom === 'point' && <CampusLabel x={p.x + 18} y={p.y - 8} text={p.name} fill="var(--gis-sky)" size={14} anchor="start" />}
        </g>
      ))}

      {/* topology annotations */}
      {showTopo && (
        <>
          <CampusPath d="M 150 110 L 188 118" stroke="var(--gis-violet)" width={3} dash="6 4" opacity={0.9} />
          <CampusPath d="M 220 140 L 292 160" stroke="var(--gis-violet)" width={3} dash="6 4" opacity={0.9} />
          <CampusPath d="M 126 192 L 171 160" stroke="var(--gis-violet)" width={3} dash="6 4" opacity={0.9} />
          <CampusLabel x={168} y={100} text="邻接" fill="var(--gis-violet)" />
          <CampusLabel x={250} y={150} text="邻接" fill="var(--gis-violet)" />
          <CampusLabel x={48} y={124} text="连通" fill="var(--gis-amber)" />
        </>
      )}
    </CampusDiorama>
  );
}

export type QueryBuilding = {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  area: number;
};

function HitPill({ x, y }: { x: number; y: number }) {
  const [px, py] = iso(x, y, 8);
  return (
    <g>
      <rect x={px - 34} y={py - 14} width={68} height={26} rx={13} fill="var(--gis-sheet)" stroke="var(--gis-hit)" strokeWidth="1.8" />
      <text x={px} y={py + 4} textAnchor="middle" fontSize="13" fontWeight="800" fill="var(--gis-hit)">
        ✓ 命中
      </text>
    </g>
  );
}

/** 04 · 谓词区填色成为主视觉，命中用楼外角标。 */
export function QueryExhibit({
  buildings,
  hits,
  pred,
  southZone,
  floodZone,
}: {
  buildings: readonly QueryBuilding[];
  hits: readonly QueryBuilding[];
  pred: 'within' | 'intersects' | 'nearby';
  southZone: string;
  floodZone: string;
}) {
  const hitIds = new Set(hits.map((h) => h.id));
  const callouts: Record<string, { x: number; y: number }> = {
    B1: { x: 40, y: 40 },
    B2: { x: 280, y: 70 },
    B3: { x: 360, y: 200 },
    B4: { x: 40, y: 200 },
    B5: { x: 330, y: 30 },
  };

  return (
    <CampusDiorama
      meterValue={String(hits.length)}
      meterUnit={` / ${buildings.length}`}
      meterLabel="命中建筑"
      caption={pred === 'within' ? '紫区 = Within 南区' : pred === 'intersects' ? '红区 = Intersects 积水' : '暖色带 = 邻近步道'}
    >
      {pred === 'within' && (
        <CampusArea d={southZone} fill="color-mix(in srgb, var(--gis-violet) 32%, transparent)" stroke="var(--gis-violet)" width={3} />
      )}
      {pred === 'intersects' && (
        <CampusArea d={floodZone} fill="color-mix(in srgb, var(--gis-rose) 34%, transparent)" stroke="var(--gis-rose)" width={3} />
      )}
      {pred === 'nearby' && (
        <CampusPath d="M 34 124 L 171 124 L 188 146 L 366 146" stroke="var(--gis-amber)" width={28} opacity={0.42} />
      )}

      {buildings.map((b) => {
        const hit = hitIds.has(b.id);
        return (
          <CampusBuildingShape
            key={b.id}
            b={b}
            label={b.name}
            fill={hit ? 'var(--gis-roof)' : undefined}
            stroke={hit ? 'var(--gis-hit)' : 'var(--gis-miss)'}
            strokeWidth={hit ? 3.2 : 1.1}
            opacity={hit ? 1 : 0.34}
            labelFill={hit ? 'var(--gis-plate-ink)' : 'var(--gis-plate-muted)'}
          />
        );
      })}
      {hits.map((b) => {
        const tip = callouts[b.id] ?? { x: b.x - 12, y: b.y - 18 };
        // Prefer left of western buildings, right of eastern ones so pills never sit under roofs.
        const x = tip.x;
        const y = tip.y;
        return <HitPill key={`hit-${b.id}`} x={x} y={y} />;
      })}
    </CampusDiorama>
  );
}

function platePoly(cx: number, cy: number, rw: number, rh: number, depth: number) {
  const top = `${cx},${cy - rh} ${cx + rw},${cy} ${cx},${cy + rh} ${cx - rw},${cy}`;
  const left = `${cx - rw},${cy} ${cx},${cy + rh} ${cx},${cy + rh + depth} ${cx - rw},${cy + depth}`;
  const right = `${cx + rw},${cy} ${cx},${cy + rh} ${cx},${cy + rh + depth} ${cx + rw},${cy + depth}`;
  return { top, left, right };
}

function MiniCampusGlyphs({ mode }: { mode: 'land' | 'flood' | 'build' }) {
  const footprints = [
    { x: -78, y: -22, w: 50, h: 30, name: '图书馆', warm: true },
    { x: -14, y: -8, w: 42, h: 26, name: '教学楼 A', warm: false },
    { x: 42, y: -20, w: 38, h: 24, name: '实验楼', warm: true },
    { x: -56, y: 24, w: 36, h: 24, name: '宿舍楼', warm: false },
    { x: 24, y: 28, w: 42, h: 22, name: '食堂', warm: true },
  ];
  if (mode === 'land') {
    return (
      <g>
        <ellipse cx={-8} cy={0} rx={110} ry={42} fill="color-mix(in srgb, var(--gis-teal) 28%, transparent)" stroke="var(--gis-teal)" strokeWidth="2" strokeDasharray="6 4" />
      </g>
    );
  }
  if (mode === 'flood') {
    return (
      <g>
        <ellipse cx={-24} cy={8} rx={72} ry={34} fill="color-mix(in srgb, var(--gis-rose) 35%, transparent)" stroke="var(--gis-rose)" strokeWidth="2.2" strokeDasharray="5 4" />
      </g>
    );
  }
  return (
    <g>
      {footprints.map((f) => {
        const roof = f.warm ? 'var(--gis-roof)' : 'var(--gis-roof-b)';
        return (
          <g key={f.name}>
            <rect x={f.x + 3} y={f.y + 4} width={f.w} height={f.h} rx={3} fill="var(--gis-wall-r)" opacity="0.9" />
            <rect x={f.x} y={f.y} width={f.w} height={f.h} rx={3} fill={roof} stroke="var(--gis-plate-ink)" strokeWidth="1.2" />
            <rect x={f.x + 4} y={f.y + 5} width={f.w - 8} height={5} rx={1} fill="var(--gis-window)" opacity="0.7" />
            <text x={f.x + f.w / 2} y={f.y + f.h / 2 + 5} textAnchor="middle" fontSize="13" fontWeight="800" fill="var(--gis-plate-ink)" className="gis-halo">
              {f.name}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/** 05 · 三层具名叠板：名称写在板面内，求交结果落在底栏，避免裁切。 */
export function OverlayExhibit({
  showLanduse,
  showFlood,
  showBuildings,
  overlayOn,
  hitCount,
  hitName,
}: {
  showLanduse: boolean;
  showFlood: boolean;
  showBuildings: boolean;
  overlayOn: boolean;
  hitCount: number;
  hitName?: string;
}) {
  const layers = [
    {
      id: 'land',
      show: showLanduse,
      label: '教学用地',
      hue: 'var(--gis-teal)',
      fill: 'color-mix(in srgb, var(--gis-teal) 18%, var(--gis-lawn))',
      cx: 400,
      cy: 292,
      mode: 'land' as const,
    },
    {
      id: 'flood',
      show: showFlood,
      label: '积水风险区',
      hue: 'var(--gis-rose)',
      fill: 'color-mix(in srgb, var(--gis-rose) 14%, var(--gis-lawn))',
      cx: 400,
      cy: 214,
      mode: 'flood' as const,
    },
    {
      id: 'build',
      show: showBuildings,
      label: '建筑轮廓',
      hue: 'var(--gis-amber)',
      fill: 'color-mix(in srgb, var(--gis-amber) 10%, var(--gis-lawn))',
      cx: 400,
      cy: 136,
      mode: 'build' as const,
    },
  ];

  return (
    <div className="gis-window gis-ex-overlay">
      <svg viewBox="0 0 780 430" preserveAspectRatio="xMidYMid meet" role="img" aria-label={overlayOn ? `求交 ${hitCount} 栋` : '图层叠加'}>
        <defs>
          <linearGradient id="gisOvSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--gis-air)" />
            <stop offset="1" stopColor="var(--gis-paper)" />
          </linearGradient>
          <filter id="gisOvSoft" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="0" dy="5" stdDeviation="6" floodColor="var(--gis-shade)" floodOpacity="0.4" />
          </filter>
        </defs>
        <rect width="780" height="430" fill="url(#gisOvSky)" />
        <ellipse cx="160" cy="40" rx="70" ry="12" fill="var(--gis-paper)" opacity="0.4" />
        <ellipse cx="620" cy="56" rx="90" ry="14" fill="var(--gis-paper)" opacity="0.35" />
        <ellipse cx="390" cy="378" rx="210" ry="16" fill="var(--gis-shade)" opacity="0.35" />

        {layers.map((layer) => {
          if (!layer.show) return null;
          const { top, left, right } = platePoly(layer.cx, layer.cy, 198, 74, 16);
          return (
            <g key={layer.id} filter="url(#gisOvSoft)">
              <polygon points={left} fill="var(--gis-soil-l)" />
              <polygon points={right} fill="var(--gis-soil-r)" />
              <polygon points={top} fill={layer.fill} stroke={layer.hue} strokeWidth="2.4" />
              {/* front-edge soil band for material depth */}
              <polygon
                points={`${layer.cx - 198},${layer.cy} ${layer.cx},${layer.cy + 74} ${layer.cx},${layer.cy + 82} ${layer.cx - 198},${layer.cy + 8}`}
                fill="var(--gis-soil-band)"
                opacity="0.55"
              />
              <g transform={`translate(${layer.cx} ${layer.cy})`}>
                <MiniCampusGlyphs mode={layer.mode} />
              </g>
              {/* layer name ON the plate, upper-left inset — never outside the diamond */}
              <rect
                x={layer.cx - 170}
                y={layer.cy - 18}
                width={108}
                height={28}
                rx={8}
                fill="var(--gis-sheet)"
                stroke={layer.hue}
                strokeWidth="1.8"
              />
              <text x={layer.cx - 116} y={layer.cy + 2} textAnchor="middle" fontSize="14" fontWeight="800" fill={layer.hue}>
                {layer.label}
              </text>
              {overlayOn && layer.id === 'build' && hitCount > 0 && (
                <g>
                  <rect x={layer.cx + 20} y={layer.cy - 34} width={128} height={50} rx={10} fill="var(--gis-sheet)" stroke="var(--gis-amber)" strokeWidth="2.2" />
                  <text x={layer.cx + 84} y={layer.cy - 12} textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--gis-amber)">
                    求交命中
                  </text>
                  <text x={layer.cx + 84} y={layer.cy + 8} textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--gis-plate-ink)">
                    {hitName ?? '建筑'} · {hitCount} 栋
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* bottom result strip — fully inside viewBox */}
        <g>
          <rect x="200" y="368" width="380" height="36" rx="18" fill="var(--gis-sheet)" stroke={overlayOn ? 'var(--gis-amber)' : 'var(--gis-pave-edge)'} strokeWidth="1.8" />
          <text x="390" y="392" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--gis-plate-ink)">
            {overlayOn
              ? `高亮 = 教学用地 ∩ 积水区上的建筑（${hitCount} 栋）`
              : '三层叠置中，尚未执行求交'}
          </text>
        </g>
      </svg>
      <div className="gis-meter" aria-hidden="true">
        <strong>
          {overlayOn ? String(hitCount) : '—'}
          {overlayOn ? <small> 栋</small> : null}
        </strong>
        <span>{overlayOn ? '叠加命中' : '尚未求交'}</span>
      </div>
      <div className="gis-caption" aria-hidden="true">
        <span>
          {overlayOn
            ? `高亮 = 教学用地 ∩ 积水区上的建筑（${hitCount} 栋）`
            : '三层叠置中，尚未执行求交'}
        </span>
      </div>
    </div>
  );
}

/** Kept for extension plates / any leftover imports. */
export function GisPlate({
  children,
  meterValue,
  meterUnit,
  meterLabel,
  caption,
  overlay,
  className,
}: {
  children: ReactNode;
  meterValue: string;
  meterUnit?: string;
  meterLabel: string;
  caption: string;
  overlay?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`gis-window${className ? ` ${className}` : ''}`}>
      <svg viewBox="0 0 780 430" preserveAspectRatio="xMidYMid meet" role="img" aria-label={caption}>
        <defs>
          <linearGradient id="gisExSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--gis-air)" />
            <stop offset="1" stopColor="var(--gis-paper)" />
          </linearGradient>
          <filter id="gisExSoft" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="var(--gis-shade)" floodOpacity="0.45" />
          </filter>
          <filter id="gisExSoftSm" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="var(--gis-shade)" floodOpacity="0.4" />
          </filter>
        </defs>
        <rect width="780" height="430" fill="url(#gisExSky)" />
        {children}
      </svg>
      <div className="gis-meter" aria-hidden="true">
        <strong>
          {meterValue}
          {meterUnit ? <small>{meterUnit}</small> : null}
        </strong>
        <span>{meterLabel}</span>
      </div>
      <div className="gis-caption" aria-hidden="true">
        <span>{caption}</span>
      </div>
      {overlay}
    </div>
  );
}
