import type { ReactNode } from 'react';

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

/** Shared illustrated plate: sky, meter, caption — meet (not slice) to avoid clipping. */
function ExhibitShell({
  className,
  meterValue,
  meterUnit,
  meterLabel,
  caption,
  children,
  ariaLabel,
}: {
  className: string;
  meterValue: string;
  meterUnit?: string;
  meterLabel: string;
  caption: string;
  children: ReactNode;
  ariaLabel?: string;
}) {
  return (
    <div className={`gis-window ${className}`}>
      <svg viewBox="0 0 780 430" preserveAspectRatio="xMidYMid meet" role="img" aria-label={ariaLabel ?? caption}>
        <defs>
          <linearGradient id="gisExSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--gis-air)" />
            <stop offset="1" stopColor="var(--gis-paper)" />
          </linearGradient>
          <linearGradient id="gisPadTop" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--gis-lawn)" />
            <stop offset="1" stopColor="var(--gis-lawn-deep)" />
          </linearGradient>
          <linearGradient id="gisSoilFace" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--gis-soil-band)" />
            <stop offset="0.45" stopColor="var(--gis-soil-l)" />
            <stop offset="1" stopColor="var(--gis-soil-base)" />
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
    </div>
  );
}

/** Isometric ground pad (not the five-building campus). */
function SpecimenPad({
  cx = 400,
  cy = 250,
  rw = 260,
  rh = 118,
  depth = 36,
}: {
  cx?: number;
  cy?: number;
  rw?: number;
  rh?: number;
  depth?: number;
}) {
  const top = `${cx},${cy - rh} ${cx + rw},${cy} ${cx},${cy + rh} ${cx - rw},${cy}`;
  const left = `${cx - rw},${cy} ${cx},${cy + rh} ${cx},${cy + rh + depth} ${cx - rw},${cy + depth}`;
  const right = `${cx + rw},${cy} ${cx},${cy + rh} ${cx},${cy + rh + depth} ${cx + rw},${cy + depth}`;
  return (
    <g filter="url(#gisExSoft)">
      <polygon points={left} fill="url(#gisSoilFace)" />
      <polygon points={right} fill="var(--gis-soil-r)" />
      <polygon points={top} fill="url(#gisPadTop)" stroke="var(--gis-lawn-deep)" strokeWidth="1.2" />
      <polygon
        points={`${cx - rw},${cy + depth * 0.35} ${cx},${cy + rh + depth * 0.35} ${cx},${cy + rh + depth * 0.55} ${cx - rw},${cy + depth * 0.55}`}
        fill="var(--gis-soil-band-2)"
        opacity="0.55"
      />
    </g>
  );
}

function MiniBuilding({
  x,
  y,
  w,
  h,
  z = 28,
  warm = true,
  stroke,
  strokeWidth = 1.4,
  opacity = 1,
  label,
  labelFill = 'var(--gis-plate-ink)',
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  z?: number;
  warm?: boolean;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  label?: string;
  labelFill?: string;
}) {
  const cx = x;
  const cy = y;
  const hw = w / 2;
  const hh = h / 2;
  const t1 = `${cx},${cy - hh - z} ${cx + hw},${cy - z * 0.35} ${cx},${cy + hh - z * 0.15} ${cx - hw},${cy - z * 0.35}`;
  const left = `${cx - hw},${cy - z * 0.35} ${cx},${cy + hh - z * 0.15} ${cx},${cy + hh} ${cx - hw},${cy}`;
  const right = `${cx + hw},${cy - z * 0.35} ${cx},${cy + hh - z * 0.15} ${cx},${cy + hh} ${cx + hw},${cy}`;
  const roofFill = warm ? 'var(--gis-roof)' : 'var(--gis-roof-b)';
  const roofLit = warm ? 'var(--gis-roof-lit)' : 'var(--gis-roof-b-lit)';
  return (
    <g opacity={opacity} filter="url(#gisExSoftSm)">
      <polygon points={left} fill="var(--gis-wall-l)" />
      <polygon points={right} fill="var(--gis-wall-r)" />
      <polygon points={t1} fill={roofFill} stroke={stroke} strokeWidth={strokeWidth} />
      <polygon
        points={`${cx},${cy - hh - z} ${cx + hw * 0.55},${cy - z * 0.5} ${cx},${cy - z * 0.2} ${cx - hw * 0.55},${cy - z * 0.5}`}
        fill={roofLit}
        opacity="0.4"
      />
      {label && (
        <text className="gis-halo" x={cx} y={cy - z * 0.55} textAnchor="middle" fontSize="15" fontWeight="800" fill={labelFill}>
          {label}
        </text>
      )}
    </g>
  );
}

const COMP_META: Record<ComponentId, { name: string; hue: string }> = {
  hardware: { name: '硬件', hue: 'var(--gis-sky)' },
  software: { name: '软件', hue: 'var(--gis-violet)' },
  data: { name: '数据', hue: 'var(--gis-teal)' },
  people: { name: '人员', hue: 'var(--gis-amber)' },
  method: { name: '方法', hue: 'var(--gis-rose)' },
};

/** 01 · 五要素各自成为主画面：切换时换标本，而不是同一校园贴标签。 */
export function ComponentsExhibit({ component }: { component: ComponentId }) {
  const captions: Record<ComponentId, string> = {
    hardware: '硬件：测点把实地位置采集为坐标',
    software: '软件：按面积 ≥ 2800 查询位置与记录',
    data: '数据：位置（几何）↔ 属性（表格）绑定',
    people: '人员：提出问题，并判读查询结果',
    method: '方法：坐标基准 → 数据模型 → 查询规则',
  };
  const meta = COMP_META[component];

  return (
    <ExhibitShell
      className="gis-ex-components"
      meterValue="5"
      meterUnit=" 站"
      meterLabel={`当前 · ${meta.name}`}
      caption={captions[component]}
    >
      <SpecimenPad cy={255} rw={340} rh={145} depth={44} />

      {component === 'hardware' && <HardwareHero />}
      {component === 'software' && <SoftwareHero />}
      {component === 'data' && <DataHero />}
      {component === 'people' && <PeopleHero />}
      {component === 'method' && <MethodHero />}

      {(
        [
          ['hardware', 78, 86],
          ['software', 702, 86],
          ['data', 390, 54],
          ['people', 78, 360],
          ['method', 702, 360],
        ] as const
      ).map(([id, x, y]) => {
        const m = COMP_META[id];
        const on = id === component;
        return (
          <g key={id} opacity={on ? 1 : 0.42}>
            <rect
              x={x - 40}
              y={y - 16}
              width={80}
              height={30}
              rx={15}
              fill={on ? m.hue : 'var(--gis-sheet)'}
              stroke={m.hue}
              strokeWidth={on ? 0 : 1.6}
              filter="url(#gisExSoftSm)"
            />
            <text x={x} y={y + 5} textAnchor="middle" fontSize="14" fontWeight="800" fill={on ? 'var(--gis-sheet)' : m.hue}>
              {m.name}
            </text>
          </g>
        );
      })}
    </ExhibitShell>
  );
}

function HardwareHero() {
  const baseX = 400;
  const baseY = 210;
  return (
    <g>
      {(
        [
          [280, 200],
          [470, 175],
          [520, 250],
          [300, 270],
        ] as const
      ).map(([x, y], i) => (
        <g key={i}>
          <ellipse cx={x} cy={y + 6} rx={14} ry={6} fill="var(--gis-shade)" opacity="0.35" />
          <circle cx={x} cy={y} r={8} fill="var(--gis-sky)" />
          <circle cx={x} cy={y} r={14} fill="none" stroke="var(--gis-sky)" strokeWidth="2" opacity="0.7" />
          <text x={x} y={y - 18} textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--gis-sky)" className="gis-halo">
            ({120 + i * 40}, {80 + i * 30})
          </text>
        </g>
      ))}
      <g filter="url(#gisExSoft)">
        <line x1={baseX} y1={baseY - 70} x2={baseX - 48} y2={baseY + 40} stroke="var(--gis-plate-ink)" strokeWidth="4" strokeLinecap="round" />
        <line x1={baseX} y1={baseY - 70} x2={baseX + 52} y2={baseY + 38} stroke="var(--gis-plate-ink)" strokeWidth="4" strokeLinecap="round" />
        <line x1={baseX} y1={baseY - 70} x2={baseX + 4} y2={baseY + 48} stroke="var(--gis-plate-muted)" strokeWidth="3.5" strokeLinecap="round" />
        <rect x={baseX - 18} y={baseY - 108} width={36} height={42} rx={6} fill="var(--gis-sky)" />
        <rect x={baseX - 10} y={baseY - 128} width={20} height={24} rx={4} fill="var(--gis-wall-l)" stroke="var(--gis-sky)" strokeWidth="2" />
        <circle cx={baseX} cy={baseY - 132} r={6} fill="var(--gis-amber)" />
      </g>
      <text x={baseX} y={baseY - 148} textAnchor="middle" fontSize="16" fontWeight="800" fill="var(--gis-sky)" className="gis-halo">
        GNSS 测站
      </text>
      <text x={560} y={320} textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--gis-plate-ink)" className="gis-halo">
        实地 → 坐标
      </text>
    </g>
  );
}

function SoftwareHero() {
  const results = [
    { name: '图书馆', area: '4056', on: true },
    { name: '教学楼 A', area: '2816', on: true },
    { name: '食堂', area: '2800', on: true },
    { name: '实验楼', area: '2160', on: false },
  ];
  return (
    <g>
      <g filter="url(#gisExSoft)">
        <rect x={160} y={110} width={280} height={180} rx={16} fill="var(--gis-sheet)" stroke="var(--gis-violet)" strokeWidth="2.4" />
        <rect x={160} y={110} width={280} height={44} rx={16} fill="var(--gis-violet)" />
        <rect x={160} y={138} width={280} height={16} fill="var(--gis-violet)" />
        <text x={300} y={138} textAnchor="middle" fontSize="16" fontWeight="800" fill="var(--gis-sheet)">
          空间查询控制台
        </text>
        <rect x={178} y={168} width={244} height={36} rx={10} fill="color-mix(in srgb, var(--gis-violet) 14%, var(--gis-sheet))" stroke="var(--gis-violet)" strokeWidth="1.6" />
        <text x={300} y={192} textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--gis-violet)">
          AREA ≥ 2800
        </text>
        <text x={300} y={240} textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--gis-plate-muted)">
          命中 3 条记录
        </text>
        <text x={300} y={268} textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--gis-plate-ink)">
          位置 + 属性一并返回
        </text>
      </g>
      {results.map((r, i) => (
        <g key={r.name} filter="url(#gisExSoftSm)" opacity={r.on ? 1 : 0.4}>
          <rect
            x={480}
            y={120 + i * 52}
            width={200}
            height={44}
            rx={12}
            fill={r.on ? 'color-mix(in srgb, var(--gis-violet) 12%, var(--gis-sheet))' : 'var(--gis-sheet)'}
            stroke={r.on ? 'var(--gis-violet)' : 'var(--gis-sheet-line)'}
            strokeWidth={r.on ? 2.2 : 1.2}
          />
          <text x={500} y={147 + i * 52} textAnchor="start" fontSize="15" fontWeight="800" fill="var(--gis-plate-ink)">
            {r.name}
          </text>
          <text x={660} y={147 + i * 52} textAnchor="end" fontSize="14" fontWeight="700" fill={r.on ? 'var(--gis-violet)' : 'var(--gis-plate-muted)'}>
            {r.area} m²
          </text>
        </g>
      ))}
    </g>
  );
}

function DataHero() {
  return (
    <g>
      <MiniBuilding x={290} y={210} w={120} h={70} z={56} warm label="图书馆" />
      <path
        d="M 350 168 C 410 140, 450 150, 500 168"
        fill="none"
        stroke="var(--gis-teal)"
        strokeWidth="3"
        strokeDasharray="7 5"
      />
      <circle cx={350} cy={168} r={6} fill="var(--gis-teal)" />
      <g filter="url(#gisExSoft)">
        <rect x={500} y={130} width={170} height={130} rx={14} fill="var(--gis-sheet)" stroke="var(--gis-teal)" strokeWidth="2.6" />
        <text x={585} y={162} textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--gis-plate-muted)">
          B1 · 属性表
        </text>
        <text x={585} y={192} textAnchor="middle" fontSize="18" fontWeight="800" fill="var(--gis-plate-ink)">
          图书馆
        </text>
        <text x={585} y={222} textAnchor="middle" fontSize="16" fontWeight="800" fill="var(--gis-teal)">
          4056 m²
        </text>
        <text x={585} y={248} textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--gis-plate-muted)">
          zone = north
        </text>
      </g>
      <text x={390} y={330} textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--gis-teal)" className="gis-halo">
        同一对象：几何轮廓 ↔ 表格字段
      </text>
    </g>
  );
}

function PeopleHero() {
  return (
    <g>
      <g filter="url(#gisExSoftSm)">
        <circle cx={250} cy={150} r={22} fill="var(--gis-amber)" />
        <rect x={228} y={174} width={44} height={70} rx={14} fill="var(--gis-amber)" opacity="0.85" />
        <rect x={214} y={200} width={20} height={48} rx={8} fill="var(--gis-amber)" opacity="0.75" />
        <rect x={266} y={200} width={20} height={48} rx={8} fill="var(--gis-amber)" opacity="0.75" />
      </g>
      <text x={250} y={280} textAnchor="middle" fontSize="14" fontWeight="800" fill="var(--gis-amber)" className="gis-halo">
        分析人员
      </text>
      <g filter="url(#gisExSoft)">
        <rect x={360} y={100} width={300} height={160} rx={16} fill="var(--gis-sheet)" stroke="var(--gis-amber)" strokeWidth="2.4" />
        <text x={510} y={140} textAnchor="middle" fontSize="16" fontWeight="800" fill="var(--gis-plate-ink)">
          哪些楼面积 ≥ 2800？
        </text>
        <text x={510} y={178} textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--gis-plate-muted)">
          提出问题 → 选模型 → 解释结果
        </text>
        <rect x={390} y={198} width={240} height={40} rx={12} fill="color-mix(in srgb, var(--gis-amber) 14%, var(--gis-sheet))" />
        <text x={510} y={224} textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--gis-amber)">
          判读：3 栋达标，可进入叠加
        </text>
      </g>
    </g>
  );
}

function MethodHero() {
  const steps = [
    { t: '1 基准', d: '坐标框架', hue: 'var(--gis-sky)' },
    { t: '2 模型', d: '矢量 / 栅格', hue: 'var(--gis-teal)' },
    { t: '3 谓词', d: 'Within…', hue: 'var(--gis-violet)' },
    { t: '4 叠加', d: '求交复现', hue: 'var(--gis-rose)' },
  ];
  return (
    <g>
      {steps.map((s, i) => {
        const x = 110 + i * 160;
        const y = 175;
        return (
          <g key={s.t} filter="url(#gisExSoft)">
            <polygon
              points={`${x},${y - 48} ${x + 108},${y - 28} ${x + 108},${y + 52} ${x},${y + 32}`}
              fill="var(--gis-sheet)"
              stroke={s.hue}
              strokeWidth="2.4"
            />
            <polygon
              points={`${x},${y + 32} ${x + 108},${y + 52} ${x + 108},${y + 68} ${x},${y + 48}`}
              fill="var(--gis-soil-l)"
              opacity="0.7"
            />
            <text x={x + 54} y={y - 8} textAnchor="middle" fontSize="16" fontWeight="800" fill={s.hue}>
              {s.t}
            </text>
            <text x={x + 54} y={y + 22} textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--gis-plate-ink)">
              {s.d}
            </text>
            {i < 3 && (
              <polygon points={`${x + 148},${y + 8} ${x + 136},${y} ${x + 136},${y + 16}`} fill="var(--gis-plate-muted)" />
            )}
            {i < 3 && (
              <line x1={x + 118} y1={y + 8} x2={x + 136} y2={y + 8} stroke="var(--gis-plate-muted)" strokeWidth="3" />
            )}
          </g>
        );
      })}
      <text x={390} y={320} textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--gis-rose)" className="gis-halo">
        流程可复现，结果才可解释
      </text>
    </g>
  );
}

/** 02 · 点 / 线 / 面 / 拓扑：几何本身占满主画面。 */
export function VectorExhibit({ geom, showTopo }: { geom: GeomKind; showTopo: boolean }) {
  const mode = showTopo ? 'topology' : geom;
  const meter =
    mode === 'point'
      ? { v: '3', u: ' 点', l: 'AED 点要素' }
      : mode === 'line'
        ? { v: '3', u: ' 线', l: '步道线要素' }
        : mode === 'topology'
          ? { v: '共边', u: '', l: '拓扑关系' }
          : { v: '3', u: ' 面', l: '建筑面要素' };
  const caption =
    mode === 'topology' ? '拓扑：邻接看共边，连通看节点是否接上' : '点记位置 · 线记走向 · 面记占地';

  return (
    <ExhibitShell
      className="gis-ex-vector"
      meterValue={meter.v}
      meterUnit={meter.u || undefined}
      meterLabel={meter.l}
      caption={caption}
    >
      <SpecimenPad cy={250} rw={350} rh={148} depth={42} />
      {mode === 'point' && <PointHero />}
      {mode === 'line' && <LineHero />}
      {mode === 'polygon' && <PolygonHero />}
      {mode === 'topology' && <TopologyHero />}
    </ExhibitShell>
  );
}

function PointHero() {
  const pts = [
    { name: '北门 AED', x: 260, y: 180 },
    { name: '食堂 AED', x: 480, y: 200 },
    { name: '宿舍 AED', x: 360, y: 290 },
  ];
  return (
    <g>
      {pts.map((p) => (
        <g key={p.name} filter="url(#gisExSoft)">
          <ellipse cx={p.x} cy={p.y + 10} rx={22} ry={9} fill="var(--gis-shade)" opacity="0.4" />
          <path d={`M ${p.x} ${p.y + 8} L ${p.x - 22} ${p.y - 36} L ${p.x + 22} ${p.y - 36} Z`} fill="var(--gis-amber)" />
          <circle cx={p.x} cy={p.y - 48} r={22} fill="var(--gis-amber)" stroke="var(--gis-sheet)" strokeWidth="3" />
          <circle cx={p.x} cy={p.y - 48} r={8} fill="var(--gis-sheet)" />
          <text x={p.x} y={p.y - 82} textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--gis-amber)" className="gis-halo">
            {p.name}
          </text>
        </g>
      ))}
      <text x={390} y={360} textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--gis-plate-ink)" className="gis-halo">
        点 = 一个坐标位置
      </text>
    </g>
  );
}

function LineHero() {
  const paths = [
    { d: 'M 160 220 C 260 180, 360 180, 460 210', label: '东西步道', lx: 310, ly: 160 },
    { d: 'M 220 140 L 250 300', label: '西侧步道', lx: 170, ly: 220 },
    { d: 'M 520 150 L 500 310', label: '中轴步道', lx: 560, ly: 230 },
  ];
  return (
    <g>
      {paths.map((p) => (
        <g key={p.label}>
          <path
            d={p.d}
            fill="none"
            stroke="var(--gis-shade)"
            strokeWidth="22"
            strokeLinecap="round"
            opacity="0.25"
            transform="translate(0 6)"
          />
          <path d={p.d} fill="none" stroke="var(--gis-amber)" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
          <path d={p.d} fill="none" stroke="var(--gis-roof-lit)" strokeWidth="5" strokeLinecap="round" opacity="0.55" />
          <text x={p.lx} y={p.ly} textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--gis-amber)" className="gis-halo">
            {p.label}
          </text>
        </g>
      ))}
      <text x={390} y={360} textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--gis-plate-ink)" className="gis-halo">
        线 = 有序坐标串，记录走向
      </text>
    </g>
  );
}

function PolygonHero() {
  const buildings = [
    { name: '图书馆', x: 240, y: 200, w: 170, h: 100, warm: true },
    { name: '教学楼 A', x: 460, y: 185, w: 150, h: 90, warm: false },
    { name: '宿舍楼', x: 360, y: 300, w: 140, h: 85, warm: false },
  ];
  return (
    <g>
      {buildings.map((b) => (
        <MiniBuilding
          key={b.name}
          x={b.x}
          y={b.y}
          w={b.w}
          h={b.h}
          z={42}
          warm={b.warm}
          stroke="var(--gis-teal)"
          strokeWidth={2.6}
          label={b.name}
        />
      ))}
      <text x={390} y={372} textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--gis-teal)" className="gis-halo">
        面 = 闭合环，记录占地范围
      </text>
    </g>
  );
}

function TopologyHero() {
  return (
    <g>
      <MiniBuilding x={300} y={210} w={140} h={90} z={36} warm stroke="var(--gis-teal)" strokeWidth={2.2} label="地块 A" />
      <MiniBuilding x={470} y={210} w={140} h={90} z={36} warm={false} stroke="var(--gis-sky)" strokeWidth={2.2} label="地块 B" />
      <line x1={385} y1={155} x2={385} y2={265} stroke="var(--gis-violet)" strokeWidth="6" strokeLinecap="round" />
      <text x={385} y={140} textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--gis-violet)" className="gis-halo">
        共边 · 邻接
      </text>
      {(
        [
          [385, 155],
          [385, 265],
          [230, 175],
          [540, 175],
        ] as const
      ).map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={9} fill="var(--gis-amber)" stroke="var(--gis-sheet)" strokeWidth="2" />
      ))}
      <text x={230} y={155} textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--gis-amber)" className="gis-halo">
        节点
      </text>
      <text x={390} y={340} textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--gis-plate-ink)" className="gis-halo">
        拓扑不看形状像不像，而看连接关系
      </text>
    </g>
  );
}

function HitPillScreen({ x, y }: { x: number; y: number }) {
  return (
    <g filter="url(#gisExSoftSm)">
      <rect x={x - 36} y={y - 14} width={72} height={28} rx={14} fill="var(--gis-sheet)" stroke="var(--gis-hit)" strokeWidth="2" />
      <text x={x} y={y + 5} textAnchor="middle" fontSize="13" fontWeight="800" fill="var(--gis-hit)">
        ✓ 命中
      </text>
    </g>
  );
}

/** Screen-space layout for query theater (not campus iso stickers). */
const QUERY_LAYOUT: Record<string, { x: number; y: number; w: number; h: number; pillX: number; pillY: number }> = {
  B1: { x: 210, y: 145, w: 110, h: 68, pillX: 210, pillY: 68 },
  B2: { x: 390, y: 150, w: 105, h: 64, pillX: 390, pillY: 72 },
  B5: { x: 560, y: 140, w: 95, h: 58, pillX: 560, pillY: 68 },
  B4: { x: 250, y: 295, w: 105, h: 66, pillX: 118, pillY: 265 },
  B3: { x: 470, y: 300, w: 110, h: 64, pillX: 600, pillY: 270 },
};

/** 04 · 查询剧场：谓词范围是主视觉，每栋命中楼外侧都有角标。 */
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
    <ExhibitShell
      className="gis-ex-query"
      meterValue={String(hits.length)}
      meterUnit={` / ${buildings.length}`}
      meterLabel="命中建筑"
      caption={caption}
    >
      <SpecimenPad cy={248} rw={360} rh={150} depth={44} />

      {pred === 'within' && (
        <g>
          <ellipse
            cx={360}
            cy={290}
            rx={210}
            ry={78}
            fill="color-mix(in srgb, var(--gis-violet) 28%, transparent)"
            stroke="var(--gis-violet)"
            strokeWidth="3"
            strokeDasharray="8 5"
          />
          <text x={360} y={365} textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--gis-violet)" className="gis-halo">
            Within · 南区
          </text>
        </g>
      )}
      {pred === 'intersects' && (
        <g>
          <path
            d="M 200 160 L 360 140 L 420 160 L 430 300 L 210 310 Z"
            fill="color-mix(in srgb, var(--gis-rose) 30%, transparent)"
            stroke="var(--gis-rose)"
            strokeWidth="3"
            strokeDasharray="8 5"
          />
          <text x={320} y={125} textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--gis-rose)" className="gis-halo">
            Intersects · 积水区
          </text>
        </g>
      )}
      {pred === 'nearby' && (
        <g>
          <path
            d="M 150 240 C 280 210, 420 210, 600 250"
            fill="none"
            stroke="var(--gis-amber)"
            strokeWidth="36"
            strokeLinecap="round"
            opacity="0.35"
          />
          <path
            d="M 150 240 C 280 210, 420 210, 600 250"
            fill="none"
            stroke="var(--gis-amber)"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <text x={390} y={200} textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--gis-amber)" className="gis-halo">
            邻近步道缓冲
          </text>
        </g>
      )}

      {buildings.map((b) => {
        const layout = QUERY_LAYOUT[b.id];
        if (!layout) return null;
        const hit = hitIds.has(b.id);
        return (
          <MiniBuilding
            key={b.id}
            x={layout.x}
            y={layout.y}
            w={layout.w}
            h={layout.h}
            z={hit ? 40 : 28}
            warm={b.id === 'B1' || b.id === 'B3' || b.id === 'B5'}
            stroke={hit ? 'var(--gis-hit)' : 'var(--gis-miss)'}
            strokeWidth={hit ? 3 : 1.2}
            opacity={hit ? 1 : 0.32}
            label={b.name}
            labelFill={hit ? 'var(--gis-plate-ink)' : 'var(--gis-plate-muted)'}
          />
        );
      })}

      {hits.map((b) => {
        const layout = QUERY_LAYOUT[b.id];
        if (!layout) return null;
        return <HitPillScreen key={`hit-${b.id}`} x={layout.pillX} y={layout.pillY} />;
      })}
    </ExhibitShell>
  );
}

function platePoly(cx: number, cy: number, rw: number, rh: number, depth: number) {
  const top = `${cx},${cy - rh} ${cx + rw},${cy} ${cx},${cy + rh} ${cx - rw},${cy}`;
  const left = `${cx - rw},${cy} ${cx},${cy + rh} ${cx},${cy + rh + depth} ${cx - rw},${cy + depth}`;
  const right = `${cx + rw},${cy} ${cx},${cy + rh} ${cx},${cy + rh + depth} ${cx + rw},${cy + depth}`;
  return { top, left, right };
}

/** 05 · 三层具名叠板：层名用左侧图例，楼名只在顶层且求交时只标命中。 */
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
      cy: 330,
      mode: 'land' as const,
    },
    {
      id: 'flood',
      show: showFlood,
      label: '积水风险区',
      hue: 'var(--gis-rose)',
      fill: 'color-mix(in srgb, var(--gis-rose) 18%, var(--gis-lawn))',
      cy: 235,
      mode: 'flood' as const,
    },
    {
      id: 'build',
      show: showBuildings,
      label: '建筑轮廓',
      hue: 'var(--gis-amber)',
      fill: 'color-mix(in srgb, var(--gis-amber) 12%, var(--gis-lawn))',
      cy: 140,
      mode: 'build' as const,
    },
  ];

  const caption = overlayOn
    ? `高亮 = 教学用地 ∩ 积水区上的建筑（${hitCount} 栋）`
    : '三层叠置中，尚未执行求交';

  const visible = layers.filter((l) => l.show);

  return (
    <ExhibitShell
      className="gis-ex-overlay"
      meterValue={overlayOn ? String(hitCount) : '3'}
      meterUnit={overlayOn ? ' 栋' : ' 层'}
      meterLabel={overlayOn ? '叠加命中' : '专题图层'}
      caption={caption}
    >
      {/* left legend — never overlaps plate labels */}
      <g>
        {visible.map((layer, i) => (
          <g key={`leg-${layer.id}`}>
            <rect
              x={36}
              y={120 + i * 44}
              width={118}
              height={34}
              rx={10}
              fill="var(--gis-sheet)"
              stroke={layer.hue}
              strokeWidth="1.8"
              filter="url(#gisExSoftSm)"
            />
            <circle cx={54} cy={137 + i * 44} r={7} fill={layer.hue} />
            <text x={68} y={142 + i * 44} textAnchor="start" fontSize="14" fontWeight="800" fill={layer.hue}>
              {layer.label}
            </text>
          </g>
        ))}
      </g>

      {layers.map((layer) => {
        if (!layer.show) return null;
        const rw = 270;
        const rh = 100;
        const depth = 24;
        const cx = 455;
        const { top, left, right } = platePoly(cx, layer.cy, rw, rh, depth);
        return (
          <g key={layer.id} filter="url(#gisExSoft)">
            <polygon points={left} fill="var(--gis-soil-l)" opacity="0.85" />
            <polygon points={right} fill="var(--gis-soil-r)" opacity="0.9" />
            <polygon points={top} fill={layer.fill} stroke={layer.hue} strokeWidth="2.4" />

            {layer.mode === 'land' && (
              <ellipse
                cx={cx - 10}
                cy={layer.cy}
                rx={150}
                ry={48}
                fill="color-mix(in srgb, var(--gis-teal) 25%, transparent)"
                stroke="var(--gis-teal)"
                strokeWidth="2"
                strokeDasharray="6 4"
              />
            )}
            {layer.mode === 'flood' && (
              <ellipse
                cx={cx - 36}
                cy={layer.cy + 4}
                rx={110}
                ry={40}
                fill="color-mix(in srgb, var(--gis-rose) 32%, transparent)"
                stroke="var(--gis-rose)"
                strokeWidth="2.2"
                strokeDasharray="5 4"
              />
            )}
            {layer.mode === 'build' && (
              <g>
                {(
                  [
                    { x: cx - 130, y: layer.cy - 22, w: 64, h: 36, name: '图书馆', hit: false },
                    { x: cx - 28, y: layer.cy - 8, w: 76, h: 40, name: '教学楼 A', hit: true },
                    { x: cx + 78, y: layer.cy - 24, w: 58, h: 34, name: '实验楼', hit: false },
                    { x: cx - 100, y: layer.cy + 30, w: 56, h: 32, name: '宿舍', hit: false },
                    { x: cx + 40, y: layer.cy + 32, w: 60, h: 32, name: '食堂', hit: false },
                  ] as const
                ).map((f) => {
                  const isHit = overlayOn && f.hit;
                  return (
                    <g key={f.name}>
                      <rect
                        x={f.x}
                        y={f.y}
                        width={f.w}
                        height={f.h}
                        rx={5}
                        fill={isHit ? 'var(--gis-roof)' : 'var(--gis-wall-l)'}
                        stroke={isHit ? 'var(--gis-hit)' : 'var(--gis-pave-edge)'}
                        strokeWidth={isHit ? 3 : 1.1}
                      />
                      {(!overlayOn || isHit) && (
                        <text
                          x={f.x + f.w / 2}
                          y={isHit ? f.y - 10 : f.y + f.h / 2 + 5}
                          textAnchor="middle"
                          fontSize={isHit ? 15 : 13}
                          fontWeight="800"
                          fill={isHit ? 'var(--gis-hit)' : 'var(--gis-plate-ink)'}
                          className="gis-halo"
                        >
                          {f.name}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            )}
          </g>
        );
      })}

      {overlayOn && (
        <g filter="url(#gisExSoftSm)">
          <rect x={560} y={42} width={180} height={54} rx={14} fill="var(--gis-sheet)" stroke="var(--gis-hit)" strokeWidth="2.2" />
          <text x={650} y={64} textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--gis-plate-muted)">
            求交结果
          </text>
          <text x={650} y={84} textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--gis-hit)">
            {hitName ?? '建筑'} · {hitCount} 栋
          </text>
        </g>
      )}
    </ExhibitShell>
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
