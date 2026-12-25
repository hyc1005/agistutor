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
type GeomKind = 'point' | 'line' | 'polygon';

export type QueryBuilding = {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  area: number;
};

const BUILDINGS: readonly (CampusBuilding & { area: number })[] = [
  { id: 'B1', name: '图书馆', x: 72, y: 58, w: 78, h: 52, area: 4056 },
  { id: 'B2', name: '教学楼 A', x: 188, y: 96, w: 64, h: 44, area: 2816 },
  { id: 'B3', name: '食堂', x: 292, y: 148, w: 70, h: 40, area: 2800 },
  { id: 'B4', name: '宿舍楼', x: 98, y: 168, w: 56, h: 48, area: 2688 },
  { id: 'B5', name: '实验楼', x: 250, y: 48, w: 60, h: 36, area: 2160 },
];

const PATHS = [
  { id: 'L1', d: 'M 34 124 L 171 124 L 188 146 L 366 146', label: '东西步道', lx: 250, ly: 118 },
  { id: 'L2', d: 'M 48 36 L 48 224', label: '西侧步道', lx: 22, ly: 120 },
  { id: 'L3', d: 'M 171 36 L 171 224', label: '中轴步道', lx: 188, ly: 80 },
] as const;

const AED_POINTS = [
  { id: 'P1', name: '北门 AED', x: 118, y: 78 },
  { id: 'P2', name: '食堂 AED', x: 310, y: 168 },
  { id: 'P3', name: '宿舍 AED', x: 126, y: 192 },
] as const;

function BindingCallout() {
  const [bx, by] = iso(111, 84, 36);
  const cardX = bx + 70;
  const cardY = by - 52;
  return (
    <g>
      <path
        d={`M ${bx.toFixed(1)} ${by.toFixed(1)} C ${(bx + 36).toFixed(1)} ${(by - 8).toFixed(1)}, ${(cardX - 20).toFixed(1)} ${(cardY + 40).toFixed(1)}, ${cardX.toFixed(1)} ${(cardY + 40).toFixed(1)}`}
        fill="none"
        stroke="var(--gis-teal)"
        strokeWidth="2.8"
        strokeDasharray="6 4"
      />
      <circle cx={bx} cy={by} r={6} fill="var(--gis-teal)" />
      <rect x={cardX} y={cardY} width={128} height={88} rx={12} fill="var(--gis-sheet)" stroke="var(--gis-teal)" strokeWidth="2.4" />
      <text x={cardX + 64} y={cardY + 24} textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--gis-plate-muted)">
        B1 · 属性表
      </text>
      <text x={cardX + 64} y={cardY + 48} textAnchor="middle" fontSize="16" fontWeight="800" fill="var(--gis-plate-ink)">
        图书馆
      </text>
      <text x={cardX + 64} y={cardY + 72} textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--gis-teal)">
        4056 m²
      </text>
    </g>
  );
}

function GnssHero() {
  const x = 210;
  const y = 130;
  const [baseX, baseY] = iso(x, y, 0);
  const [topX, topY] = iso(x, y, 48);
  return (
    <g>
      <ellipse cx={baseX} cy={baseY + 4} rx={18} ry={7} fill="var(--gis-shade)" opacity="0.4" />
      <line x1={topX} y1={topY} x2={baseX - 22} y2={baseY + 6} stroke="var(--gis-plate-ink)" strokeWidth="3.5" strokeLinecap="round" />
      <line x1={topX} y1={topY} x2={baseX + 24} y2={baseY + 4} stroke="var(--gis-plate-ink)" strokeWidth="3.5" strokeLinecap="round" />
      <line x1={topX} y1={topY} x2={baseX + 2} y2={baseY + 10} stroke="var(--gis-plate-muted)" strokeWidth="3" strokeLinecap="round" />
      <rect x={topX - 14} y={topY - 28} width={28} height={30} rx={5} fill="var(--gis-sky)" />
      <rect x={topX - 8} y={topY - 42} width={16} height={16} rx={3} fill="var(--gis-wall-l)" stroke="var(--gis-sky)" strokeWidth="2" />
      <circle cx={topX} cy={topY - 46} r={5} fill="var(--gis-amber)" />
      <text x={topX} y={topY - 58} textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--gis-sky)" className="gis-halo">
        GNSS 测站
      </text>
    </g>
  );
}

/** 01 · 在密实校园剖面上切换五要素焦点；画面内不再重复五个组成药丸。 */
export function ComponentsExhibit({ component }: { component: ComponentId }) {
  const captions: Record<ComponentId, string> = {
    hardware: '硬件：测点把实地位置采集为坐标',
    software: '软件：按面积 ≥ 2800 查询位置与记录',
    data: '数据：位置（几何）↔ 属性（表格）绑定',
    people: '人员：提出问题，并判读查询结果',
    method: '方法：坐标基准 → 数据模型 → 查询规则',
  };

  return (
    <CampusDiorama meterValue="5" meterUnit=" 站" meterLabel={`当前 · ${{ hardware: '硬件', software: '软件', data: '数据', people: '人员', method: '方法' }[component]}`} caption={captions[component]}>
      {BUILDINGS.map((b) => {
        const focus = b.id === 'B1' && (component === 'data' || component === 'people');
        const queried = component === 'software' && b.area >= 2800;
        const dim =
          component === 'hardware' ||
          (component === 'software' && !queried) ||
          (component === 'method' && b.id === 'B5');
        return (
          <CampusBuildingShape
            key={b.id}
            b={b}
            label={b.name}
            fill={focus || queried ? 'var(--gis-roof)' : undefined}
            stroke={focus || queried ? 'var(--gis-teal)' : undefined}
            strokeWidth={focus || queried ? 2.8 : 1.1}
            opacity={dim ? 0.42 : 1}
          />
        );
      })}

      {component === 'hardware' && (
        <>
          <GnssHero />
          {(
            [
              [30, 150],
              [400, 40],
              [160, 250],
              [390, 240],
              [100, 40],
            ] as const
          ).map(([x, y], i) => (
            <g key={i}>
              <CampusDot x={x} y={y} r={7} fill="var(--gis-sky)" ring />
            </g>
          ))}
          <CampusLabel x={320} y={250} text="野外测点 → 坐标" fill="var(--gis-sky)" />
        </>
      )}

      {component === 'software' && (
        <>
          <CampusLabel x={300} y={18} text="AREA ≥ 2800 · 命中 3" fill="var(--gis-violet)" size={16} />
          <CampusLabel x={300} y={250} text="位置 + 属性一并返回" fill="var(--gis-violet)" />
        </>
      )}

      {component === 'data' && <BindingCallout />}

      {component === 'people' && (
        <>
          <CampusLabel x={210} y={16} text="哪些楼面积 ≥ 2800？" fill="var(--gis-amber)" size={16} />
          <CampusLabel x={300} y={250} text="提出问题 → 选模型 → 判读" fill="var(--gis-amber)" />
        </>
      )}

      {component === 'method' && (
        <>
          <CampusLabel x={80} y={20} text="1 基准" fill="var(--gis-sky)" />
          <CampusLabel x={160} y={20} text="2 模型" fill="var(--gis-teal)" />
          <CampusLabel x={250} y={20} text="3 谓词" fill="var(--gis-violet)" />
          <CampusLabel x={340} y={20} text="4 叠加" fill="var(--gis-rose)" />
          <CampusLabel x={210} y={250} text="流程可复现，结果才可解释" fill="var(--gis-rose)" />
        </>
      )}
    </CampusDiorama>
  );
}

/** 02 · 点 / 线 / 面 / 拓扑：在密实校园上让几何本身成为主视觉。 */
export function VectorExhibit({ geom, showTopo }: { geom: GeomKind; showTopo: boolean }) {
  const mode = showTopo ? 'topology' : geom;

  if (mode === 'topology') {
    // Two parcels that actually share the east/west wall at x = 200
    const A: CampusBuilding = { id: 'TA', name: '地块 A', x: 100, y: 90, w: 100, h: 90 };
    const B: CampusBuilding = { id: 'TB', name: '地块 B', x: 200, y: 90, w: 100, h: 90 };
    const edgeTop = iso(200, 90, 30);
    const edgeBot = iso(200, 180, 30);
    const nodeN = iso(200, 90, 32);
    const nodeS = iso(200, 180, 32);
    return (
      <CampusDiorama meterValue="共边" meterLabel="拓扑关系" caption="拓扑：邻接看共边，连通看节点是否接上">
        <CampusBuildingShape b={A} label="地块 A" fill="var(--gis-roof)" stroke="var(--gis-teal)" strokeWidth={2.4} />
        <CampusBuildingShape b={B} label="地块 B" fill="var(--gis-roof-b)" stroke="var(--gis-sky)" strokeWidth={2.4} />
        <line
          x1={edgeTop[0]}
          y1={edgeTop[1]}
          x2={edgeBot[0]}
          y2={edgeBot[1]}
          stroke="var(--gis-violet)"
          strokeWidth="7"
          strokeLinecap="round"
        />
        <circle cx={nodeN[0]} cy={nodeN[1]} r={8} fill="var(--gis-amber)" stroke="var(--gis-sheet)" strokeWidth="2" />
        <circle cx={nodeS[0]} cy={nodeS[1]} r={8} fill="var(--gis-amber)" stroke="var(--gis-sheet)" strokeWidth="2" />
        <CampusLabel x={200} y={70} text="共边 · 邻接" fill="var(--gis-violet)" size={16} />
        <CampusLabel x={70} y={90} text="节点" fill="var(--gis-amber)" />
        <CampusLabel x={330} y={90} text="节点" fill="var(--gis-amber)" />
      </CampusDiorama>
    );
  }

  const meter =
    geom === 'point'
      ? { v: '3', u: ' 点', l: 'AED 点要素' }
      : geom === 'line'
        ? { v: '3', u: ' 线', l: '步道线要素' }
        : { v: '5', u: ' 面', l: '建筑面要素' };

  return (
    <CampusDiorama
      meterValue={meter.v}
      meterUnit={meter.u}
      meterLabel={meter.l}
      caption="点记位置 · 线记走向 · 面记占地"
    >
      {BUILDINGS.map((b) => {
        const focus = geom === 'polygon';
        return (
          <CampusBuildingShape
            key={b.id}
            b={b}
            label={focus ? b.name : undefined}
            fill={focus ? 'var(--gis-roof)' : undefined}
            stroke={focus ? 'var(--gis-teal)' : undefined}
            strokeWidth={focus ? 3 : 1}
            opacity={focus ? 1 : 0.28}
            dim={!focus}
          />
        );
      })}

      {(geom === 'line' || geom === 'point') &&
        PATHS.map((p) => (
          <CampusPath
            key={p.id}
            d={p.d}
            stroke={geom === 'line' ? 'var(--gis-amber)' : 'var(--gis-pave-edge)'}
            width={geom === 'line' ? 16 : 5}
            opacity={geom === 'line' ? 0.95 : 0.45}
          />
        ))}

      {geom === 'line' &&
        PATHS.map((p) => (
          <CampusLabel key={`lb-${p.id}`} x={p.lx} y={p.ly} text={p.label} fill="var(--gis-amber)" />
        ))}

      {geom === 'point' &&
        AED_POINTS.map((p) => (
          <g key={p.id}>
            <CampusDot x={p.x} y={p.y} r={11} fill="var(--gis-amber)" ring />
            <CampusLabel x={p.x} y={p.y - 18} text={p.name} fill="var(--gis-amber)" size={14} />
          </g>
        ))}

      {geom === 'polygon' && <CampusLabel x={210} y={250} text="面 = 闭合环，记录占地范围" fill="var(--gis-teal)" />}
      {geom === 'line' && <CampusLabel x={210} y={250} text="线 = 有序坐标串，记录走向" fill="var(--gis-amber)" />}
      {geom === 'point' && <CampusLabel x={210} y={250} text="点 = 一个坐标位置" fill="var(--gis-amber)" />}
    </CampusDiorama>
  );
}

function HitPillAt(px: number, py: number) {
  return (
    <g>
      <rect x={px - 34} y={py - 14} width={68} height={26} rx={13} fill="var(--gis-sheet)" stroke="var(--gis-hit)" strokeWidth="1.8" />
      <text x={px} y={py + 4} textAnchor="middle" fontSize="13" fontWeight="800" fill="var(--gis-hit)">
        ✓ 命中
      </text>
    </g>
  );
}

/** Screen-space offsets from each building's roof center so pills never sit under roofs or off-plate. */
const HIT_SCREEN_OFFSET: Record<string, { dx: number; dy: number }> = {
  B1: { dx: -78, dy: -40 },
  B2: { dx: 72, dy: -48 },
  B3: { dx: 40, dy: -48 },
  B4: { dx: 48, dy: -52 },
  B5: { dx: 68, dy: -42 },
};

const BUILDING_HEIGHT: Record<string, number> = {
  B1: 34,
  B2: 28,
  B3: 22,
  B4: 30,
  B5: 24,
};

/** 04 · 密实校园 + 谓词区填色；楼体落在地面上，每栋命中都有外侧角标。 */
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
  const caption =
    pred === 'within' ? '紫区 = Within 南区' : pred === 'intersects' ? '红区 = Intersects 积水' : '暖色带 = 邻近步道';

  return (
    <CampusDiorama
      meterValue={String(hits.length)}
      meterUnit={` / ${buildings.length}`}
      meterLabel="命中建筑"
      caption={caption}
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

      {pred === 'nearby' && <CampusLabel x={210} y={110} text="邻近步道缓冲" fill="var(--gis-amber)" />}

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
            opacity={hit ? 1 : 0.55}
            labelFill={hit ? 'var(--gis-plate-ink)' : 'var(--gis-plate-muted)'}
          />
        );
      })}

      {hits.map((b) => {
        const z = BUILDING_HEIGHT[b.id] ?? 26;
        const [cx, cy] = iso(b.x + b.w / 2, b.y + b.h / 2, z + 6);
        const off = HIT_SCREEN_OFFSET[b.id] ?? { dx: 0, dy: -36 };
        return <g key={`hit-${b.id}`}>{HitPillAt(cx + off.dx, cy + off.dy)}</g>;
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

/** Small isometric building brick (roof + two walls), for overlay top plate. */
function MiniBrick({
  x,
  y,
  w,
  d,
  z,
  name,
  hit,
  showLabel,
}: {
  x: number;
  y: number;
  w: number;
  d: number;
  z: number;
  name: string;
  hit?: boolean;
  showLabel: boolean;
}) {
  const x0 = x;
  const y0 = y;
  const hw = w / 2;
  const hd = d / 2;
  const top = `${x0},${y0 - z} ${x0 + hw},${y0 - z * 0.25} ${x0},${y0 + hd} ${x0 - hw},${y0 - z * 0.25}`;
  const left = `${x0 - hw},${y0 - z * 0.25} ${x0},${y0 + hd} ${x0},${y0 + hd + z * 0.55} ${x0 - hw},${y0 + z * 0.3}`;
  const right = `${x0 + hw},${y0 - z * 0.25} ${x0},${y0 + hd} ${x0},${y0 + hd + z * 0.55} ${x0 + hw},${y0 + z * 0.3}`;
  const roofFill = hit ? 'var(--gis-roof)' : 'var(--gis-roof-b)';
  return (
    <g>
      <polygon points={left} fill="var(--gis-wall-l)" />
      <polygon points={right} fill="var(--gis-wall-r)" />
      <polygon
        points={top}
        fill={roofFill}
        stroke={hit ? 'var(--gis-hit)' : 'var(--gis-pave-edge)'}
        strokeWidth={hit ? 2.6 : 1.1}
      />
      {showLabel && (
        <text
          x={x0}
          y={hit ? y0 - z - 10 : y0 - z * 0.35}
          textAnchor="middle"
          fontSize={hit ? 14 : 12}
          fontWeight="800"
          fill={hit ? 'var(--gis-hit)' : 'var(--gis-plate-ink)'}
          className="gis-halo"
        >
          {name}
        </text>
      )}
    </g>
  );
}

/** 05 · 三层具名叠板：层名在左侧图例；顶层建筑为可识别砖块并全部有名。 */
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
      fill: 'color-mix(in srgb, var(--gis-teal) 22%, var(--gis-lawn))',
      cy: 328,
      mode: 'land' as const,
    },
    {
      id: 'flood',
      show: showFlood,
      label: '积水风险区',
      hue: 'var(--gis-rose)',
      fill: 'color-mix(in srgb, var(--gis-rose) 18%, var(--gis-lawn))',
      cy: 236,
      mode: 'flood' as const,
    },
    {
      id: 'build',
      show: showBuildings,
      label: '建筑轮廓',
      hue: 'var(--gis-amber)',
      fill: 'color-mix(in srgb, var(--gis-amber) 12%, var(--gis-lawn))',
      cy: 144,
      mode: 'build' as const,
    },
  ];

  const caption = overlayOn
    ? `高亮 = 教学用地 ∩ 积水区上的建筑（${hitCount} 栋）`
    : '三层叠置中，尚未执行求交';

  const visible = layers.filter((l) => l.show);

  const bricks = [
    { x: 348, y: 118, w: 64, d: 42, z: 28, name: '图书馆', hit: false },
    { x: 428, y: 138, w: 72, d: 46, z: 32, name: '教学楼 A', hit: true },
    { x: 528, y: 114, w: 58, d: 38, z: 26, name: '实验楼', hit: false },
    { x: 362, y: 180, w: 58, d: 38, z: 28, name: '宿舍楼', hit: false },
    { x: 498, y: 184, w: 60, d: 36, z: 24, name: '食堂', hit: false },
  ];

  return (
    <div className="gis-window gis-ex-overlay">
      <svg viewBox="0 0 780 430" preserveAspectRatio="xMidYMid meet" role="img" aria-label={caption}>
        <defs>
          <linearGradient id="gisExSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--gis-air)" />
            <stop offset="1" stopColor="var(--gis-paper)" />
          </linearGradient>
          <filter id="gisExSoft" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="var(--gis-shade)" floodOpacity="0.42" />
          </filter>
          <filter id="gisExSoftSm" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="var(--gis-shade)" floodOpacity="0.38" />
          </filter>
        </defs>
        <rect width="780" height="430" fill="url(#gisExSky)" />
        <ellipse cx="150" cy="42" rx="78" ry="14" fill="var(--gis-paper)" opacity="0.5" />
        <ellipse cx="620" cy="58" rx="96" ry="16" fill="var(--gis-paper)" opacity="0.4" />

        {visible.map((layer, i) => (
          <g key={`leg-${layer.id}`}>
            <rect
              x={28}
              y={108 + i * 46}
              width={122}
              height={36}
              rx={10}
              fill="var(--gis-sheet)"
              stroke={layer.hue}
              strokeWidth="1.8"
              filter="url(#gisExSoftSm)"
            />
            <circle cx={48} cy={126 + i * 46} r={8} fill={layer.hue} />
            <text x={64} y={131 + i * 46} textAnchor="start" fontSize="14" fontWeight="800" fill={layer.hue}>
              {layer.label}
            </text>
          </g>
        ))}

        {layers.map((layer) => {
          if (!layer.show) return null;
          const rw = 268;
          const rh = 98;
          const depth = 24;
          const cx = 460;
          const { top, left, right } = platePoly(cx, layer.cy, rw, rh, depth);
          return (
            <g key={layer.id} filter="url(#gisExSoft)">
              <polygon points={left} fill="var(--gis-soil-l)" opacity="0.88" />
              <polygon points={right} fill="var(--gis-soil-r)" opacity="0.92" />
              <polygon points={top} fill={layer.fill} stroke={layer.hue} strokeWidth="2.4" />

              {layer.mode === 'land' && (
                <ellipse
                  cx={cx - 12}
                  cy={layer.cy}
                  rx={155}
                  ry={50}
                  fill="color-mix(in srgb, var(--gis-teal) 26%, transparent)"
                  stroke="var(--gis-teal)"
                  strokeWidth="2"
                  strokeDasharray="6 4"
                />
              )}
              {layer.mode === 'flood' && (
                <ellipse
                  cx={cx - 20}
                  cy={layer.cy + 4}
                  rx={120}
                  ry={44}
                  fill="color-mix(in srgb, var(--gis-rose) 34%, transparent)"
                  stroke="var(--gis-rose)"
                  strokeWidth="2.2"
                  strokeDasharray="5 4"
                />
              )}
              {layer.mode === 'build' &&
                bricks.map((b) => (
                  <MiniBrick
                    key={b.name}
                    x={b.x}
                    y={b.y}
                    w={b.w}
                    d={b.d}
                    z={b.z}
                    name={b.name}
                    hit={overlayOn && b.hit}
                    showLabel={true}
                  />
                ))}
            </g>
          );
        })}

        {overlayOn && (
          <g filter="url(#gisExSoftSm)">
            <rect x={560} y={40} width={180} height={54} rx={14} fill="var(--gis-sheet)" stroke="var(--gis-hit)" strokeWidth="2.2" />
            <text x={650} y={62} textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--gis-plate-muted)">
              求交结果
            </text>
            <text x={650} y={82} textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--gis-hit)">
              {hitName ?? '建筑'} · {hitCount} 栋
            </text>
          </g>
        )}
      </svg>
      <div className="gis-meter" aria-hidden="true">
        <strong>
          {overlayOn ? hitCount : 3}
          <small>{overlayOn ? ' 栋' : ' 层'}</small>
        </strong>
        <span>{overlayOn ? '叠加命中' : '专题图层'}</span>
      </div>
      <div className="gis-caption" aria-hidden="true">
        <span>{caption}</span>
      </div>
    </div>
  );
}

/** Kept for extension plates. */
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
          <linearGradient id="gisExSky2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--gis-air)" />
            <stop offset="1" stopColor="var(--gis-paper)" />
          </linearGradient>
        </defs>
        <rect width="780" height="430" fill="url(#gisExSky2)" />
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
