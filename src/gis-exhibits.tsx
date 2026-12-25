import type { ReactNode } from 'react';
import {
  CampusArea,
  CampusBuildingShape,
  CampusDot,
  CampusGroundPad,
  CampusLabel,
  CampusPath,
  CampusScenicPlate,
  CampusTree,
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

function GnssAt({ x, y }: { x: number; y: number }) {
  const [baseX, baseY] = iso(x, y, 0);
  const [topX, topY] = iso(x, y, 52);
  return (
    <g>
      <ellipse cx={baseX} cy={baseY + 5} rx={20} ry={8} fill="var(--gis-shade)" opacity="0.42" />
      <line x1={topX} y1={topY} x2={baseX - 26} y2={baseY + 8} stroke="var(--gis-plate-ink)" strokeWidth="4" strokeLinecap="round" />
      <line x1={topX} y1={topY} x2={baseX + 28} y2={baseY + 6} stroke="var(--gis-plate-ink)" strokeWidth="4" strokeLinecap="round" />
      <line x1={topX} y1={topY} x2={baseX + 2} y2={baseY + 12} stroke="var(--gis-plate-muted)" strokeWidth="3.2" strokeLinecap="round" />
      <rect x={topX - 16} y={topY - 32} width={32} height={34} rx={6} fill="var(--gis-sky)" />
      <rect x={topX - 9} y={topY - 48} width={18} height={18} rx={4} fill="var(--gis-wall-l)" stroke="var(--gis-sky)" strokeWidth="2" />
      <circle cx={topX} cy={topY - 52} r={6} fill="var(--gis-amber)" />
      <text x={topX} y={topY - 64} textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--gis-sky)" className="gis-halo">
        GNSS 测站
      </text>
    </g>
  );
}

/** 01 · 五要素各自换主画面构图（不是同一校园贴标签）。 */
export function ComponentsExhibit({ component }: { component: ComponentId }) {
  const captions: Record<ComponentId, string> = {
    hardware: '硬件：测点把实地位置采集为坐标',
    software: '软件：按面积 ≥ 2800 查询位置与记录',
    data: '数据：位置（几何）↔ 属性（表格）绑定',
    people: '人员：提出问题，并判读查询结果',
    method: '方法：坐标基准 → 数据模型 → 查询规则',
  };
  const names: Record<ComponentId, string> = {
    hardware: '硬件',
    software: '软件',
    data: '数据',
    people: '人员',
    method: '方法',
  };

  return (
    <CampusScenicPlate
      className="gis-ex-components"
      meterValue="5"
      meterUnit=" 站"
      meterLabel={`当前 · ${names[component]}`}
      caption={captions[component]}
    >
      {component === 'hardware' && <HardwareScene />}
      {component === 'software' && <SoftwareScene />}
      {component === 'data' && <DataScene />}
      {component === 'people' && <PeopleScene />}
      {component === 'method' && <MethodScene />}
    </CampusScenicPlate>
  );
}

function HardwareScene() {
  return (
    <g>
      <CampusGroundPad x0={8} y0={4} x1={455} y1={300} paths={false} />
      <CampusTree x={70} y={70} s={1.1} />
      <CampusTree x={360} y={80} s={1} />
      <CampusTree x={90} y={220} s={0.95} />
      <CampusTree x={340} y={220} s={1.05} />
      {/* one dim reference building in the back — not the five-building campus */}
      <CampusBuildingShape
        b={{ id: 'B5', name: '实验楼', x: 280, y: 55, w: 70, h: 42 }}
        label="实验楼"
        opacity={0.45}
        dim
      />
      <GnssAt x={200} y={140} />
      {(
        [
          [90, 100],
          [120, 190],
          [260, 100],
          [300, 190],
          [180, 220],
        ] as const
      ).map(([x, y], i) => (
        <g key={i}>
          <CampusDot x={x} y={y} r={8} fill="var(--gis-sky)" ring />
          <CampusLabel x={x} y={y - 16} text={`(${100 + i * 35}, ${60 + i * 28})`} fill="var(--gis-sky)" size={13} />
        </g>
      ))}
      <CampusLabel x={320} y={230} text="实地 → 坐标" fill="var(--gis-sky)" size={15} />
    </g>
  );
}

function SoftwareScene() {
  const hits = [
    { id: 'B1', name: '图书馆', x: 70, y: 70, w: 100, h: 70, area: '4056' },
    { id: 'B2', name: '教学楼 A', x: 200, y: 95, w: 90, h: 60, area: '2816' },
    { id: 'B3', name: '食堂', x: 310, y: 120, w: 85, h: 55, area: '2800' },
  ];
  return (
    <g>
      <CampusGroundPad x0={2} y0={6} x1={462} y1={296} />
      <CampusTree x={55} y={60} s={0.95} />
      <CampusTree x={380} y={70} s={1} />
      <CampusTree x={100} y={220} s={1.05} />
      {hits.map((b) => (
        <CampusBuildingShape
          key={b.id}
          b={b}
          label={b.name}
          sub={`${b.area} m²`}
          fill="var(--gis-roof)"
          stroke="var(--gis-violet)"
          strokeWidth={3}
          height={b.id === 'B1' ? 40 : 30}
        />
      ))}
      <CampusLabel x={95} y={175} text="AREA ≥ 2800 · 命中 3" fill="var(--gis-violet)" size={16} />
      <CampusLabel x={210} y={235} text="位置 + 属性一并返回" fill="var(--gis-violet)" size={15} />
    </g>
  );
}

function DataScene() {
  const b: CampusBuilding = { id: 'B1', name: '图书馆', x: 90, y: 70, w: 150, h: 110 };
  const [bx, by] = iso(165, 110, 42);
  const cardX = bx + 90;
  const cardY = by - 40;
  return (
    <g>
      <CampusGroundPad x0={10} y0={2} x1={452} y1={302} paths={false} />
      <CampusTree x={70} y={55} s={1.15} />
      <CampusTree x={360} y={200} s={1.1} />
      <CampusTree x={320} y={55} s={0.95} />
      <CampusBuildingShape b={b} label="图书馆" fill="var(--gis-roof)" stroke="var(--gis-teal)" strokeWidth={2.8} height={48} />
      <path
        d={`M ${bx.toFixed(1)} ${by.toFixed(1)} C ${(bx + 40).toFixed(1)} ${(by - 10).toFixed(1)}, ${(cardX - 24).toFixed(1)} ${(cardY + 44).toFixed(1)}, ${cardX.toFixed(1)} ${(cardY + 44).toFixed(1)}`}
        fill="none"
        stroke="var(--gis-teal)"
        strokeWidth="3"
        strokeDasharray="7 5"
      />
      <circle cx={bx} cy={by} r={7} fill="var(--gis-teal)" />
      <rect x={cardX} y={cardY} width={150} height={100} rx={14} fill="var(--gis-sheet)" stroke="var(--gis-teal)" strokeWidth="2.6" />
      <text x={cardX + 75} y={cardY + 28} textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--gis-plate-muted)">
        B1 · 属性表
      </text>
      <text x={cardX + 75} y={cardY + 56} textAnchor="middle" fontSize="18" fontWeight="800" fill="var(--gis-plate-ink)">
        图书馆
      </text>
      <text x={cardX + 75} y={cardY + 84} textAnchor="middle" fontSize="16" fontWeight="800" fill="var(--gis-teal)">
        4056 m²
      </text>
      <CampusLabel x={200} y={235} text="同一对象：几何轮廓 ↔ 表格字段" fill="var(--gis-teal)" size={15} />
    </g>
  );
}

function PeopleScene() {
  const [px, py] = iso(95, 150, 0);
  return (
    <g>
      <CampusGroundPad x0={4} y0={6} x1={458} y1={296} />
      <CampusTree x={360} y={60} s={1} />
      <CampusTree x={70} y={60} s={0.95} />
      {/* analyst figure */}
      <g>
        <ellipse cx={px} cy={py + 6} rx={18} ry={7} fill="var(--gis-shade)" opacity="0.35" />
        <circle cx={px} cy={py - 48} r={16} fill="var(--gis-amber)" />
        <rect x={px - 14} y={py - 32} width={28} height={42} rx={10} fill="var(--gis-amber)" opacity="0.9" />
        <text x={px} y={py + 28} textAnchor="middle" fontSize="14" fontWeight="800" fill="var(--gis-amber)" className="gis-halo">
          分析人员
        </text>
      </g>
      <CampusBuildingShape
        b={{ id: 'B1', name: '图书馆', x: 200, y: 60, w: 90, h: 60 }}
        label="图书馆"
        stroke="var(--gis-hit)"
        strokeWidth={2.6}
        fill="var(--gis-roof)"
      />
      <CampusBuildingShape
        b={{ id: 'B2', name: '教学楼 A', x: 310, y: 95, w: 75, h: 50 }}
        label="教学楼 A"
        stroke="var(--gis-hit)"
        strokeWidth={2.4}
      />
      <CampusBuildingShape
        b={{ id: 'B3', name: '食堂', x: 230, y: 150, w: 80, h: 50 }}
        label="食堂"
        stroke="var(--gis-hit)"
        strokeWidth={2.4}
      />
      <CampusLabel x={188} y={8} text="哪些楼面积 ≥ 2800？" fill="var(--gis-amber)" size={16} />
      <CampusLabel x={210} y={235} text="提出问题 → 选模型 → 判读结果" fill="var(--gis-amber)" size={14} />
    </g>
  );
}

function MethodScene() {
  const stages = [
    { t: '1 基准', d: '坐标框架', b: { id: 'B5', name: '', x: 50, y: 100, w: 70, h: 50 }, hue: 'var(--gis-sky)' },
    { t: '2 模型', d: '矢量 / 栅格', b: { id: 'B2', name: '', x: 145, y: 95, w: 70, h: 55 }, hue: 'var(--gis-teal)' },
    { t: '3 谓词', d: 'Within…', b: { id: 'B4', name: '', x: 240, y: 100, w: 70, h: 50 }, hue: 'var(--gis-violet)' },
    { t: '4 叠加', d: '求交复现', b: { id: 'B1', name: '', x: 335, y: 95, w: 70, h: 55 }, hue: 'var(--gis-rose)' },
  ];
  return (
    <g>
      <CampusGroundPad x0={0} y0={8} x1={470} y1={292} paths={false} />
      <CampusTree x={60} y={60} s={0.9} />
      <CampusTree x={380} y={60} s={0.9} />
      {stages.map((s, i) => (
        <g key={s.t}>
          <CampusBuildingShape
            b={s.b}
            label={undefined}
            stroke={s.hue}
            strokeWidth={2.8}
            fill={i % 2 === 0 ? 'var(--gis-roof)' : 'var(--gis-roof-b)'}
            height={26}
          />
          <CampusLabel x={s.b.x + s.b.w / 2 - (i === 3 ? 14 : 0)} y={s.b.y - 4} text={s.t} fill={s.hue} size={15} />
          <CampusLabel x={s.b.x + s.b.w / 2} y={s.b.y + s.b.h + 18} text={s.d} fill="var(--gis-plate-ink)" size={13} />
          {i < 3 && (
            <CampusLabel x={s.b.x + s.b.w + 12} y={s.b.y + s.b.h / 2} text="→" fill="var(--gis-plate-muted)" size={18} />
          )}
        </g>
      ))}
      <text className="gis-halo" x={330} y={340} textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--gis-rose)">流程可复现，结果才可解释</text>
    </g>
  );
}

/** 02 · 点 / 线 / 面 / 拓扑：各自不同构图，几何占满板面。 */
export function VectorExhibit({ geom, showTopo }: { geom: GeomKind; showTopo: boolean }) {
  if (showTopo) {
    // Two flat land parcels that share the edge x=210 — not a single building volume
    const e0 = iso(210, 85, 6);
    const e1 = iso(210, 185, 6);
    const n0 = iso(210, 85, 8);
    const n1 = iso(210, 185, 8);
    return (
      <CampusScenicPlate className="gis-ex-vector" meterValue="共边" meterLabel="拓扑关系" caption="拓扑：邻接看共边，连通看节点是否接上">
        <CampusGroundPad x0={8} y0={2} x1={460} y1={300} paths={false} />
        <CampusTree x={70} y={55} s={0.95} />
        <CampusTree x={370} y={55} s={0.95} />
        <CampusTree x={80} y={220} s={1} />
        <CampusTree x={360} y={220} s={1} />
        <CampusArea
          d="M 95 85 L 210 85 L 210 185 L 95 185 Z"
          fill="color-mix(in srgb, var(--gis-amber) 28%, var(--gis-lawn))"
          stroke="var(--gis-teal)"
          width={2.8}
        />
        <CampusArea
          d="M 210 85 L 330 85 L 330 185 L 210 185 Z"
          fill="color-mix(in srgb, var(--gis-sky) 22%, var(--gis-lawn))"
          stroke="var(--gis-sky)"
          width={2.8}
        />
        <line x1={e0[0]} y1={e0[1]} x2={e1[0]} y2={e1[1]} stroke="var(--gis-violet)" strokeWidth="9" strokeLinecap="round" />
        <circle cx={n0[0]} cy={n0[1]} r={9} fill="var(--gis-amber)" stroke="var(--gis-sheet)" strokeWidth="2" />
        <circle cx={n1[0]} cy={n1[1]} r={9} fill="var(--gis-amber)" stroke="var(--gis-sheet)" strokeWidth="2" />
        <CampusLabel x={150} y={130} text="地块 A" fill="var(--gis-teal)" size={16} />
        <CampusLabel x={270} y={130} text="地块 B" fill="var(--gis-sky)" size={16} />
        <CampusLabel x={250} y={52} text="共边 · 邻接" fill="var(--gis-violet)" size={16} />
        <CampusLabel x={168} y={208} text="节点" fill="var(--gis-amber)" size={14} />
        <CampusLabel x={210} y={230} text="拓扑不看形状像不像，而看连接关系" fill="var(--gis-plate-ink)" size={14} />
      </CampusScenicPlate>
    );
  }

  if (geom === 'point') {
    const pts = [
      { name: '北门 AED', x: 130, y: 90 },
      { name: '食堂 AED', x: 280, y: 110 },
      { name: '宿舍 AED', x: 190, y: 190 },
    ];
    return (
      <CampusScenicPlate className="gis-ex-vector" meterValue="3" meterUnit=" 点" meterLabel="AED 点要素" caption="点记位置 · 线记走向 · 面记占地">
        <CampusGroundPad x0={10} y0={4} x1={455} y1={300} />
        <CampusTree x={70} y={60} s={1} />
        <CampusTree x={360} y={70} s={1.05} />
        <CampusTree x={340} y={210} s={0.95} />
        {/* faint path only — no five-building campus */}
        <CampusPath d="M 80 140 L 360 140" stroke="var(--gis-pave)" width={10} opacity={0.7} />
        {pts.map((p) => {
          const [px, py] = iso(p.x, p.y, 4);
          return (
            <g key={p.name}>
              <ellipse cx={px} cy={py + 10} rx={18} ry={7} fill="var(--gis-shade)" opacity="0.4" />
              <path d={`M ${px} ${py + 6} L ${px - 18} ${py - 34} L ${px + 18} ${py - 34} Z`} fill="var(--gis-amber)" />
              <circle cx={px} cy={py - 44} r={20} fill="var(--gis-amber)" stroke="var(--gis-sheet)" strokeWidth="3" />
              <circle cx={px} cy={py - 44} r={7} fill="var(--gis-sheet)" />
              <text x={px} y={py - 72} textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--gis-amber)" className="gis-halo">
                {p.name}
              </text>
            </g>
          );
        })}
        <CampusLabel x={210} y={235} text="点 = 一个坐标位置" fill="var(--gis-amber)" size={15} />
      </CampusScenicPlate>
    );
  }

  if (geom === 'line') {
    const paths = [
      { d: 'M 70 80 L 70 210', label: '西侧步道', lx: 42, ly: 120 },
      { d: 'M 70 140 L 200 140 L 230 170 L 360 170', label: '东西步道', lx: 310, ly: 195 },
      { d: 'M 200 70 L 200 220', label: '中轴步道', lx: 248, ly: 78 },
    ];
    return (
      <CampusScenicPlate className="gis-ex-vector" meterValue="3" meterUnit=" 线" meterLabel="步道线要素" caption="点记位置 · 线记走向 · 面记占地">
        <CampusGroundPad x0={4} y0={2} x1={458} y1={302} paths={false} />
        <CampusTree x={100} y={55} s={0.9} />
        <CampusTree x={340} y={55} s={0.95} />
        <CampusTree x={110} y={225} s={1} />
        <CampusTree x={330} y={225} s={1} />
        {paths.map((p) => (
          <g key={p.label}>
            <CampusPath d={p.d} stroke="var(--gis-shade)" width={22} opacity={0.28} />
            <CampusPath d={p.d} stroke="var(--gis-amber)" width={16} />
            <CampusLabel x={p.lx} y={p.ly} text={p.label} fill="var(--gis-amber)" size={15} />
          </g>
        ))}
        <text className="gis-halo" x={318} y={342} textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--gis-amber)">线 = 有序坐标串，记录走向</text>
      </CampusScenicPlate>
    );
  }

  // polygon — five building faces, matching the right-column 面数 5
  const polys = [
    { id: 'B1', name: '图书馆', x: 55, y: 48, w: 110, h: 78 },
    { id: 'B2', name: '教学楼 A', x: 190, y: 62, w: 92, h: 64 },
    { id: 'B5', name: '实验楼', x: 305, y: 42, w: 78, h: 52 },
    { id: 'B4', name: '宿舍楼', x: 95, y: 150, w: 88, h: 62 },
    { id: 'B3', name: '食堂', x: 230, y: 155, w: 96, h: 58 },
  ];
  return (
    <CampusScenicPlate className="gis-ex-vector" meterValue="5" meterUnit=" 面" meterLabel="建筑面要素" caption="点记位置 · 线记走向 · 面记占地">
      <CampusGroundPad x0={4} y0={2} x1={460} y1={302} />
      <CampusTree x={360} y={60} s={1} />
      <CampusTree x={70} y={220} s={1} />
      {polys.map((b) => (
        <CampusBuildingShape
          key={b.id}
          b={b}
          label={b.name}
          fill="var(--gis-roof)"
          stroke="var(--gis-teal)"
          strokeWidth={3}
          height={b.id === 'B1' ? 44 : 34}
        />
      ))}
      <CampusLabel x={188} y={252} text="面 = 闭合环，记录占地范围" fill="var(--gis-teal)" size={15} />
    </CampusScenicPlate>
  );
}

/** Visual layout for 04 — compact, centered, all five buildings fully inside the plate. */
const QUERY_VIS: Record<string, CampusBuilding & { warm?: boolean }> = {
  B1: { id: 'B1', name: '图书馆', x: 150, y: 48, w: 78, h: 52 },
  B2: { id: 'B2', name: '教学楼 A', x: 250, y: 68, w: 70, h: 48 },
  B5: { id: 'B5', name: '实验楼', x: 340, y: 45, w: 62, h: 40 },
  B4: { id: 'B4', name: '宿舍楼', x: 145, y: 145, w: 68, h: 52 },
  B3: { id: 'B3', name: '食堂', x: 250, y: 150, w: 78, h: 48 },
};

const WITHIN_VIS = 'M 120 130 L 360 130 L 360 220 L 120 220 Z';
/** Overlaps 教学楼 A + 宿舍楼; stays clear of 图书馆. */
const FLOOD_VIS = 'M 138 108 L 236 100 L 328 78 L 332 142 L 228 146 L 214 206 L 132 198 Z';

const HIT_HEIGHT: Record<string, number> = { B1: 34, B2: 28, B3: 22, B4: 30, B5: 24 };

function HitBadge({ buildingId }: { buildingId: string }) {
  const b = QUERY_VIS[buildingId];
  if (!b) return null;
  const z = HIT_HEIGHT[buildingId] ?? 26;
  const [cx, cy] = iso(b.x + b.w / 2, b.y + b.h / 2, z + 4);
  // sit immediately above roof center — keep on-plate
  const px = cx;
  const py = cy - 22;
  return (
    <g data-hit-for={buildingId}>
      <rect x={px - 34} y={py - 13} width={68} height={26} rx={13} fill="var(--gis-sheet)" stroke="var(--gis-hit)" strokeWidth="2" />
      <text x={px} y={py + 5} textAnchor="middle" fontSize="13" fontWeight="800" fill="var(--gis-hit)">
        ✓ 命中
      </text>
    </g>
  );
}

/** 04 · 紧凑查询剧场：五栋全在板内，角标贴在对应楼顶。 */
export function QueryExhibit({
  buildings,
  hits,
  pred,
  southZone: _southZone,
  floodZone: _floodZone,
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
    <CampusScenicPlate
      className="gis-ex-query"
      meterValue={String(hits.length)}
      meterUnit={` / ${buildings.length}`}
      meterLabel="命中建筑"
      caption={caption}
    >
      <CampusGroundPad x0={36} y0={-8} x1={478} y1={286} />
      <CampusTree x={90} y={45} s={0.9} />
      <CampusTree x={400} y={50} s={0.95} />
      <CampusTree x={100} y={215} s={1} />
      <CampusTree x={390} y={210} s={0.9} />

      {pred === 'within' && (
        <CampusArea d={WITHIN_VIS} fill="color-mix(in srgb, var(--gis-violet) 30%, transparent)" stroke="var(--gis-violet)" width={3} />
      )}
      {pred === 'intersects' && (
        <CampusArea d={FLOOD_VIS} fill="color-mix(in srgb, var(--gis-rose) 32%, transparent)" stroke="var(--gis-rose)" width={3} />
      )}
      {pred === 'nearby' && (
        <CampusPath d="M 100 140 L 380 140" stroke="var(--gis-amber)" width={26} opacity={0.4} />
      )}

      {buildings.map((raw) => {
        const b = QUERY_VIS[raw.id];
        if (!b) return null;
        const hit = hitIds.has(raw.id);
        return (
          <CampusBuildingShape
            key={raw.id}
            b={b}
            label={b.name}
            fill={hit ? 'var(--gis-roof)' : undefined}
            stroke={hit ? 'var(--gis-hit)' : 'var(--gis-miss)'}
            strokeWidth={hit ? 3 : 1.2}
            opacity={hit ? 1 : 0.82}
            labelFill={hit ? 'var(--gis-plate-ink)' : 'var(--gis-plate-muted)'}
          />
        );
      })}

      {hits.map((h) => (
        <HitBadge key={`hit-${h.id}`} buildingId={h.id} />
      ))}
    </CampusScenicPlate>
  );
}

function platePoly(cx: number, cy: number, rw: number, rh: number, depth: number) {
  const top = `${cx},${cy - rh} ${cx + rw},${cy} ${cx},${cy + rh} ${cx - rw},${cy}`;
  const left = `${cx - rw},${cy} ${cx},${cy + rh} ${cx},${cy + rh + depth} ${cx - rw},${cy + depth}`;
  const right = `${cx + rw},${cy} ${cx},${cy + rh} ${cx},${cy + rh + depth} ${cx + rw},${cy + depth}`;
  return { top, left, right };
}

/** Screen-space isometric building matching chapter-03 material (roof + walls + windows). */
function PlateBuilding({
  x,
  y,
  w,
  d,
  z,
  name,
  hit,
  warm = true,
}: {
  x: number;
  y: number;
  w: number;
  d: number;
  z: number;
  name: string;
  hit?: boolean;
  warm?: boolean;
}) {
  const x0 = x;
  const y0 = y;
  // Project a tiny local iso for the brick
  const p = (lx: number, ly: number, lz: number): [number, number] => [x0 + (lx - ly) * 0.9, y0 + (lx + ly) * 0.42 - lz];
  const roof = [p(0, 0, z), p(w, 0, z), p(w, d, z), p(0, d, z)];
  const leftWall = [p(0, d, z), p(w, d, z), p(w, d, 0), p(0, d, 0)];
  const rightWall = [p(w, 0, z), p(w, d, z), p(w, d, 0), p(w, 0, 0)];
  const pts = (arr: [number, number][]) => arr.map((q) => q.map((n) => n.toFixed(1)).join(',')).join(' ');
  const roofFill = hit ? 'var(--gis-roof)' : warm ? 'var(--gis-roof)' : 'var(--gis-roof-b)';
  const roofLit = warm ? 'var(--gis-roof-lit)' : 'var(--gis-roof-b-lit)';
  const cx = roof.reduce((s, q) => s + q[0], 0) / 4;
  const cy = roof.reduce((s, q) => s + q[1], 0) / 4;
  return (
    <g>
      <polygon points={pts(leftWall)} fill="var(--gis-wall-l)" stroke="var(--gis-pave-edge)" strokeWidth="0.6" />
      <polygon points={pts(rightWall)} fill="var(--gis-wall-r)" stroke="var(--gis-pave-edge)" strokeWidth="0.6" />
      <polygon
        points={pts(roof)}
        fill={roofFill}
        stroke={hit ? 'var(--gis-hit)' : 'color-mix(in srgb, var(--gis-plate-ink) 35%, transparent)'}
        strokeWidth={hit ? 2.8 : 1.2}
      />
      <polygon
        points={pts([roof[0], roof[1], [(roof[1][0] + roof[2][0]) / 2, (roof[1][1] + roof[2][1]) / 2], [(roof[0][0] + roof[3][0]) / 2, (roof[0][1] + roof[3][1]) / 2]])}
        fill={roofLit}
        opacity="0.35"
      />
      {/* windows on front wall */}
      <polygon
        points={pts([p(w * 0.18, d, z * 0.62), p(w * 0.38, d, z * 0.62), p(w * 0.38, d, z * 0.28), p(w * 0.18, d, z * 0.28)])}
        fill="var(--gis-window)"
        opacity="0.85"
      />
      <polygon
        points={pts([p(w * 0.55, d, z * 0.62), p(w * 0.75, d, z * 0.62), p(w * 0.75, d, z * 0.28), p(w * 0.55, d, z * 0.28)])}
        fill="var(--gis-window)"
        opacity="0.85"
      />
      <text x={cx} y={hit ? cy - 14 : cy + 4} textAnchor="middle" fontSize={hit ? 14 : 12} fontWeight="800" fill={hit ? 'var(--gis-hit)' : 'var(--gis-plate-ink)'} className="gis-halo">
        {name}
      </text>
    </g>
  );
}

/** 05 · 三层叠板；顶层用与 03 同质的立体楼块，五栋均有名。 */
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
    { x: 330, y: 108, w: 52, d: 34, z: 22, name: '图书馆', hit: false, warm: true },
    { x: 405, y: 120, w: 58, d: 36, z: 26, name: '教学楼 A', hit: true, warm: false },
    { x: 500, y: 105, w: 48, d: 30, z: 20, name: '实验楼', hit: false, warm: true },
    { x: 350, y: 160, w: 48, d: 32, z: 22, name: '宿舍楼', hit: false, warm: false },
    { x: 455, y: 165, w: 52, d: 30, z: 18, name: '食堂', hit: false, warm: true },
  ];

  return (
    <div className="gis-window gis-ex-overlay">
      <svg viewBox="118 -28 632 529" preserveAspectRatio="xMidYMid meet" role="img" aria-label={caption}>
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
        <rect x="118" y="-28" width="632" height="529" fill="url(#gisExSky)" />
        <ellipse cx="150" cy="42" rx="78" ry="14" fill="var(--gis-paper)" opacity="0.5" />
        <ellipse cx="620" cy="58" rx="96" ry="16" fill="var(--gis-paper)" opacity="0.4" />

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
                  cx={cx - 18}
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
                  <PlateBuilding
                    key={b.name}
                    x={b.x}
                    y={b.y}
                    w={b.w}
                    d={b.d}
                    z={b.z}
                    name={b.name}
                    hit={overlayOn && b.hit}
                    warm={b.warm}
                  />
                ))}
            </g>
          );
        })}

        {visible.map((layer, i) => (
          <g key={`leg-${layer.id}`}>
            <rect
              x={142}
              y={108 + i * 46}
              width={122}
              height={36}
              rx={10}
              fill="var(--gis-sheet)"
              stroke={layer.hue}
              strokeWidth="1.8"
              filter="url(#gisExSoftSm)"
            />
            <circle cx={162} cy={126 + i * 46} r={8} fill={layer.hue} />
            <text x={178} y={131 + i * 46} textAnchor="start" fontSize="14" fontWeight="800" fill={layer.hue}>
              {layer.label}
            </text>
          </g>
        ))}

        {overlayOn && (
          <g filter="url(#gisExSoftSm)">
            <rect x={462} y={8} width={180} height={54} rx={14} fill="var(--gis-sheet)" stroke="var(--gis-hit)" strokeWidth="2.2" />
            <text x={552} y={30} textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--gis-plate-muted)">
              求交结果
            </text>
            <text x={552} y={50} textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--gis-hit)">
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
