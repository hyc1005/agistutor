import type { ReactNode } from 'react';
/** Shared plate chrome: sky/paper window + meter + caption (same locked-height contract as CampusDiorama). */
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
      <svg viewBox="0 0 780 430" preserveAspectRatio="xMidYMid slice" role="img" aria-label={caption}>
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
        <ellipse cx="150" cy="40" rx="80" ry="14" fill="var(--gis-paper)" opacity="0.45" />
        <ellipse cx="620" cy="56" rx="100" ry="16" fill="var(--gis-paper)" opacity="0.35" />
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

type ComponentId = 'hardware' | 'software' | 'data' | 'people' | 'method';

const COMP_META: Record<ComponentId, { name: string; hue: string; fill: string }> = {
  hardware: { name: '硬件', hue: 'var(--gis-sky)', fill: 'var(--gis-fill)' },
  software: { name: '软件', hue: 'var(--gis-violet)', fill: 'var(--gis-fill-violet)' },
  data: { name: '数据', hue: 'var(--gis-teal)', fill: 'var(--gis-fill)' },
  people: { name: '人员', hue: 'var(--gis-amber)', fill: 'var(--gis-fill-amber)' },
  method: { name: '方法', hue: 'var(--gis-rose)', fill: 'var(--gis-fill-rose)' },
};

/** 01 · GIS 五要素枢纽：画面本身是五站 + 中央数据对象，而不是校园贴表。 */
export function ComponentsExhibit({
  component,
}: {
  component: ComponentId;
}) {
  const stations: { id: ComponentId; x: number; y: number; icon: ReactNode }[] = [
    {
      id: 'hardware',
      x: 150,
      y: 96,
      icon: (
        <g>
          <circle cx="0" cy="-6" r="10" fill="none" stroke="currentColor" strokeWidth="2.2" />
          <path d="M0 4 L0 18 M-8 18 H8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="14" cy="-14" r="3.2" fill="currentColor" />
        </g>
      ),
    },
    {
      id: 'software',
      x: 630,
      y: 96,
      icon: (
        <g>
          <rect x="-16" y="-14" width="32" height="22" rx="3" fill="none" stroke="currentColor" strokeWidth="2.2" />
          <path d="M-10 -6 H10 M-10 0 H6 M-10 6 H8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="-8" y="12" width="16" height="4" rx="1" fill="currentColor" opacity="0.55" />
        </g>
      ),
    },
    {
      id: 'people',
      x: 150,
      y: 310,
      icon: (
        <g>
          <circle cx="0" cy="-10" r="7" fill="currentColor" />
          <path d="M-12 16 Q0 4 12 16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      ),
    },
    {
      id: 'method',
      x: 630,
      y: 310,
      icon: (
        <g>
          <rect x="-14" y="-16" width="28" height="10" rx="2" fill="currentColor" opacity="0.35" />
          <rect x="-14" y="-3" width="28" height="10" rx="2" fill="currentColor" opacity="0.55" />
          <rect x="-14" y="10" width="28" height="10" rx="2" fill="currentColor" opacity="0.8" />
          <path d="M0 -6 V-3 M0 7 V10" stroke="currentColor" strokeWidth="2" />
        </g>
      ),
    },
  ];

  const hubCaptions: Record<ComponentId, { title: string; body: string }> = {
    hardware: { title: '采集进坐标', body: '接收机 / 扫描仪把实地位置收成点' },
    software: { title: '查询与叠加', body: '引擎按条件筛位置，并把结果画出来' },
    data: { title: '几何 ↔ 属性', body: '同一对象：屋顶轮廓绑定面积字段' },
    people: { title: '提问与判读', body: '人决定问什么、信不信叠加结果' },
    method: { title: '可复现流程', body: '基准 → 模型 → 谓词 → 叠加规则' },
  };

  const hub = hubCaptions[component];
  const active = COMP_META[component];

  return (
    <GisPlate
      className="gis-ex-components"
      meterValue="5"
      meterUnit=" 站"
      meterLabel="GIS 组成枢纽"
      caption={
        component === 'data'
          ? '数据：位置（几何）↔ 属性（表格）绑定'
          : component === 'hardware'
            ? '硬件：测点把实地位置采集为坐标'
            : component === 'software'
              ? '软件：按面积 ≥ 2800 查询位置与记录'
              : component === 'people'
                ? '人员：提出问题，并判读查询结果'
                : '方法：坐标基准 → 数据模型 → 查询规则'
      }
    >
       {/* ground tray */}
      <ellipse cx="390" cy="360" rx="300" ry="28" fill="var(--gis-shade)" opacity="0.28" />
      <ellipse cx="390" cy="348" rx="310" ry="22" fill="var(--gis-lawn)" opacity="0.55" stroke="var(--gis-pave-edge)" strokeWidth="1.2" />

      {/* spokes */}
      {stations.map((s) => {
        const on = s.id === component;
        return (
          <line
            key={`spoke-${s.id}`}
            x1={s.x}
            y1={s.y}
            x2={390}
            y2={210}
            stroke={on ? COMP_META[s.id].hue : 'var(--gis-pave-edge)'}
            strokeWidth={on ? 3.2 : 1.6}
            strokeDasharray={on ? undefined : '5 6'}
            opacity={on ? 0.85 : 0.35}
          />
        );
      })}

      {/* central hub — spatial object */}
      <g filter="url(#gisExSoft)">
        <rect
          x="260"
          y="118"
          width="260"
          height="196"
          rx="18"
          fill="var(--gis-sheet)"
          stroke={active.hue}
          strokeWidth="2.6"
        />
        <rect x="260" y="118" width="260" height="36" rx="18" fill={active.fill} />
        <rect x="260" y="136" width="260" height="18" fill={active.fill} />
        <text x="390" y="142" textAnchor="middle" className="gis-halo" fontSize="16" fontWeight="800" fill={active.hue}>
          {active.name} · {hub.title}
        </text>

        {component === 'data' ? (
          <g>
            {/* mini building footprint */}
            <polygon
              points="286,200 340,178 394,200 340,222"
              fill="var(--gis-roof)"
              stroke="var(--gis-teal)"
              strokeWidth="2.4"
            />
            <polygon points="286,200 286,228 340,250 340,222" fill="var(--gis-wall-l)" />
            <polygon points="340,222 340,250 394,228 394,200" fill="var(--gis-wall-r)" />
            <text x="340" y="206" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--gis-plate-ink)">
              图书馆
            </text>
            {/* binding beam */}
            <path
              d="M400 210 C430 210, 430 210, 448 210"
              fill="none"
              stroke="var(--gis-teal)"
              strokeWidth="2.4"
              strokeDasharray="4 3"
            />
            <circle cx="400" cy="210" r="4" fill="var(--gis-teal)" />
            <circle cx="448" cy="210" r="4" fill="var(--gis-teal)" />
            {/* attribute card */}
            <rect x="448" y="178" width="62" height="68" rx="6" fill="var(--gis-paper)" stroke="var(--gis-teal)" strokeWidth="1.6" />
            <text x="479" y="196" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--gis-plate-muted)">
              B1
            </text>
            <text x="479" y="214" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--gis-plate-ink)">
              图书馆
            </text>
            <text x="479" y="232" textAnchor="middle" fontSize="12" fontWeight="800" fill="var(--gis-teal)">
              4056 m²
            </text>
          </g>
        ) : component === 'hardware' ? (
          <g>
            {[
              [300, 210],
              [360, 180],
              [420, 230],
              [390, 250],
            ].map(([x, y], i) => (
              <g key={i}>
                <circle cx={x} cy={y} r="7" fill="var(--gis-sky)" />
                <circle cx={x} cy={y} r="13" fill="none" stroke="var(--gis-sky)" strokeWidth="1.6" opacity="0.55" />
              </g>
            ))}
            <text x="390" y="288" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--gis-sky)">
              野外测点 → 坐标
            </text>
          </g>
        ) : component === 'software' ? (
          <g>
            <rect x="286" y="176" width="208" height="100" rx="10" fill="var(--gis-paper)" stroke="var(--gis-violet)" strokeWidth="1.8" />
            <text x="390" y="200" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--gis-violet)">
              AREA ≥ 2800
            </text>
            {['图书馆 4056', '教学楼 A 2816', '食堂 2800'].map((t, i) => (
              <rect key={t} x="304" y={214 + i * 18} width="172" height="15" rx="3" fill="var(--gis-fill-violet)" />
            ))}
            {['图书馆 4056', '教学楼 A 2816', '食堂 2800'].map((t, i) => (
              <text key={`t${t}`} x="390" y={225 + i * 18} textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--gis-plate-ink)">
                {t}
              </text>
            ))}
          </g>
        ) : component === 'people' ? (
          <g>
            <circle cx="340" cy="210" r="22" fill="var(--gis-fill-amber)" stroke="var(--gis-amber)" strokeWidth="2" />
            <circle cx="340" cy="200" r="8" fill="var(--gis-amber)" />
            <path d="M322 236 Q340 220 358 236" fill="none" stroke="var(--gis-amber)" strokeWidth="3" strokeLinecap="round" />
            <rect x="372" y="188" width="126" height="52" rx="10" fill="var(--gis-paper)" stroke="var(--gis-amber)" strokeWidth="1.6" />
            <text x="435" y="210" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--gis-plate-ink)">
              哪些楼 ≥ 2800？
            </text>
            <text x="435" y="228" textAnchor="middle" fontSize="12" fill="var(--gis-plate-muted)">
              再判读命中是否合理
            </text>
          </g>
        ) : (
          <g>
            {['坐标基准', '数据模型', '查询谓词', '叠加规则'].map((t, i) => (
              <g key={t}>
                <rect x={278 + i * 0} y={176 + i * 28} width="224" height="22" rx="6" fill={i === 1 ? 'var(--gis-fill-rose)' : 'var(--gis-paper)'} stroke="var(--gis-rose)" strokeWidth="1.4" opacity={0.55 + i * 0.12} />
                <text x="390" y={192 + i * 28} textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--gis-plate-ink)">
                  {i + 1}. {t}
                </text>
              </g>
            ))}
          </g>
        )}

        <text x="390" y="300" textAnchor="middle" fontSize="12" fill="var(--gis-plate-muted)">
          {hub.body}
        </text>
      </g>

      {/* four corner stations + data as center accent chip */}
      {stations.map((s) => {
        const on = s.id === component;
        const meta = COMP_META[s.id];
        return (
          <g key={s.id} transform={`translate(${s.x} ${s.y})`} opacity={on ? 1 : 0.48} filter={on ? 'url(#gisExSoftSm)' : undefined}>
            <rect
              x="-54"
              y="-42"
              width="108"
              height="84"
              rx="14"
              fill="var(--gis-sheet)"
              stroke={on ? meta.hue : 'var(--gis-pave-edge)'}
              strokeWidth={on ? 2.6 : 1.4}
            />
            <g transform="translate(0 -8)" color={meta.hue} fill={meta.hue} stroke={meta.hue}>
              {s.icon}
            </g>
            <text y="28" textAnchor="middle" fontSize="15" fontWeight="800" fill={on ? meta.hue : 'var(--gis-plate-ink)'}>
              {meta.name}
            </text>
          </g>
        );
      })}

      {/* data station badge under hub when data active is already hub; add floating data chip top */}
      <g transform="translate(390 52)" opacity={component === 'data' ? 1 : 0.55} filter="url(#gisExSoftSm)">
        <rect x="-48" y="-22" width="96" height="40" rx="12" fill="var(--gis-sheet)" stroke="var(--gis-teal)" strokeWidth={component === 'data' ? 2.4 : 1.4} />
        <text y="5" textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--gis-teal)">
          数据
        </text>
      </g>
    </GisPlate>
  );
}

type GeomKind = 'point' | 'line' | 'polygon';

const SPEC_BUILDINGS = [
  { id: 'B1', name: '图书馆', x: 210, y: 120, w: 110, h: 70 },
  { id: 'B2', name: '教学楼 A', x: 360, y: 175, w: 95, h: 60 },
  { id: 'B4', name: '宿舍楼', x: 150, y: 230, w: 90, h: 65 },
  { id: 'B3', name: '食堂', x: 420, y: 250, w: 100, h: 55 },
  { id: 'B5', name: '实验楼', x: 500, y: 130, w: 85, h: 50 },
] as const;

const SPEC_PATHS = [
  { id: 'L1', d: 'M120 220 H560' },
  { id: 'L2', d: 'M200 100 V320' },
  { id: 'L3', d: 'M340 100 V320' },
] as const;

const SPEC_POINTS = [
  { id: 'P1', name: '北门 AED', x: 250, y: 145 },
  { id: 'P2', name: '食堂 AED', x: 470, y: 270 },
  { id: 'P3', name: '宿舍 AED', x: 190, y: 260 },
] as const;

/** 02 · 矢量标本盘：点/线/面各自成为主画面，拓扑画在旁边。 */
export function VectorExhibit({ geom, showTopo }: { geom: GeomKind; showTopo: boolean }) {
  const tray = 'M90 70 H690 L720 340 H60 Z';
  return (
    <GisPlate
      className="gis-ex-vector"
      meterValue={geom === 'point' ? '3' : geom === 'line' ? '3' : '5'}
      meterUnit={geom === 'point' ? ' 点' : geom === 'line' ? ' 线' : ' 面'}
      meterLabel={geom === 'point' ? 'AED 点要素' : geom === 'line' ? '步道线要素' : '建筑面要素'}
      caption={showTopo ? '拓扑：邻接看共边，连通看节点是否接上' : '点记位置 · 线记走向 · 面记占地'}
    >
      {/* specimen tray */}
      <path d={tray} fill="var(--gis-lawn)" stroke="var(--gis-pave-edge)" strokeWidth="2" filter="url(#gisExSoft)" />
      <path d="M90 70 H690 L705 120 H75 Z" fill="var(--gis-lawn-deep)" opacity="0.35" />
      <path d="M60 340 H720 L700 360 H80 Z" fill="var(--gis-soil-l)" opacity="0.55" />

      {/* faint buildings as context */}
      {SPEC_BUILDINGS.map((b) => {
        const focus = geom === 'polygon';
        return (
          <g key={b.id} opacity={focus ? 1 : showTopo ? 0.4 : 0.16}>
            <rect
              x={b.x}
              y={b.y}
              width={b.w}
              height={b.h}
              rx="6"
              fill={focus ? 'color-mix(in srgb, var(--gis-roof) 70%, var(--gis-paper))' : 'var(--gis-building)'}
              stroke={focus ? 'var(--gis-teal)' : 'var(--gis-pave-edge)'}
              strokeWidth={focus ? 3 : 1.2}
            />
            {focus && (
              <text x={b.x + b.w / 2} y={b.y + b.h / 2 + 5} textAnchor="middle" fontSize="15" fontWeight="800" fill="var(--gis-plate-ink)" className="gis-halo">
                {b.name}
              </text>
            )}
          </g>
        );
      })}

      {/* lines */}
      {SPEC_PATHS.map((p) => (
        <path
          key={p.id}
          d={p.d}
          fill="none"
          stroke="var(--gis-amber)"
          strokeWidth={geom === 'line' ? 14 : showTopo ? 5 : 0}
          strokeLinecap="round"
          opacity={geom === 'line' ? 0.95 : showTopo ? 0.7 : 0}
        />
      ))}
      {geom === 'line' && (
        <>
          <text x="430" y="208" fontSize="15" fontWeight="800" fill="var(--gis-amber)" className="gis-halo">
            L1 东西步道
          </text>
          <text x="208" y="96" fontSize="14" fontWeight="800" fill="var(--gis-amber)" className="gis-halo">
            L2
          </text>
          <text x="348" y="96" fontSize="14" fontWeight="800" fill="var(--gis-amber)" className="gis-halo">
            L3
          </text>
          {/* nodes */}
          {[
            [200, 220],
            [340, 220],
          ].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="8" fill="var(--gis-paper)" stroke="var(--gis-amber)" strokeWidth="2.4" />
          ))}
        </>
      )}

      {/* points */}
      {SPEC_POINTS.map((p) => {
        const focus = geom === 'point';
        return (
          <g key={p.id} opacity={focus ? 1 : 0.25}>
            <ellipse cx={p.x} cy={p.y + 6} rx={focus ? 14 : 6} ry={focus ? 5 : 2.5} fill="var(--gis-shade)" opacity="0.35" />
            <circle cx={p.x} cy={p.y} r={focus ? 12 : 5} fill="var(--gis-rose)" />
            {focus && <circle cx={p.x} cy={p.y} r="20" fill="none" stroke="var(--gis-rose)" strokeWidth="2" />}
            {focus && (
              <text x={p.x + (p.id === 'P2' ? 18 : -12)} y={p.y - 22} textAnchor={p.id === 'P2' ? 'start' : 'end'} fontSize="15" fontWeight="800" fill="var(--gis-rose)" className="gis-halo">
                {p.name}
              </text>
            )}
          </g>
        );
      })}

      {showTopo && (
        <g>
          {/* adjacency between nearby building pairs */}
          <path d="M320 155 Q355 160 360 175" fill="none" stroke="var(--gis-violet)" strokeWidth="2.4" strokeDasharray="5 4" />
          <path d="M210 250 Q280 210 360 205" fill="none" stroke="var(--gis-violet)" strokeWidth="2.4" strokeDasharray="5 4" />
          <text x="300" y="148" fontSize="16" fontWeight="800" fill="var(--gis-violet)" className="gis-halo">
            邻接
          </text>
          <circle cx="200" cy="220" r="6" fill="var(--gis-amber)" />
          <circle cx="340" cy="220" r="6" fill="var(--gis-amber)" />
          <text x="270" y="248" fontSize="16" fontWeight="800" fill="var(--gis-amber)" className="gis-halo">
            连通
          </text>
        </g>
      )}
    </GisPlate>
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

/** Project teaching coords into a clearer top-tilted map for query readability. */
function qXform(x: number, y: number): [number, number] {
  // teaching space ~ 0..420 x 0..270 → plate 120..660 x 90..340
  return [120 + x * 1.28, 90 + y * 0.92];
}

function qRect(b: QueryBuilding) {
  const [x0, y0] = qXform(b.x, b.y);
  const [x1, y1] = qXform(b.x + b.w, b.y + b.h);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}

function polyXform(points: readonly (readonly [number, number])[]) {
  return points.map(([x, y]) => qXform(x, y).join(',')).join(' ');
}

/** 04 · 空间查询图：谓词区是填色主视觉，命中用楼外角标，不再在屋顶堆「未命中」。 */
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
  const callouts: Record<string, { dx: number; dy: number }> = {
    B1: { dx: -70, dy: -36 },
    B2: { dx: 78, dy: -28 },
    B3: { dx: 80, dy: 36 },
    B4: { dx: -78, dy: 40 },
    B5: { dx: 70, dy: -30 },
  };

  // Convert path d in teaching coords to screen via regex
  const mapPath = (d: string) => {
    const nums = d.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
    const cmds = d.match(/[MLZ]/g) ?? [];
    let i = 0;
    let out = '';
    for (const c of cmds) {
      if (c === 'Z') {
        out += 'Z ';
        continue;
      }
      const [px, py] = qXform(nums[i], nums[i + 1]);
      out += `${c} ${px.toFixed(1)} ${py.toFixed(1)} `;
      i += 2;
    }
    return out.trim();
  };

  return (
    <GisPlate
      className="gis-ex-query"
      meterValue={String(hits.length)}
      meterUnit={` / ${buildings.length}`}
      meterLabel="命中建筑"
      caption={pred === 'within' ? '紫区 = Within 南区' : pred === 'intersects' ? '红区 = Intersects 积水' : '暖色带 = 邻近步道'}
    >
      {/* map plate */}
      <rect x="120" y="78" width="540" height="290" rx="16" fill="var(--gis-lawn)" stroke="var(--gis-pave-edge)" strokeWidth="2" filter="url(#gisExSoft)" />
      <rect x="120" y="78" width="540" height="34" fill="var(--gis-lawn-deep)" opacity="0.3" />

      {/* predicate region as filled hero */}
      {pred === 'within' && (
        <path d={mapPath(southZone)} fill="color-mix(in srgb, var(--gis-violet) 28%, transparent)" stroke="var(--gis-violet)" strokeWidth="3" opacity="1" />
      )}
      {pred === 'intersects' && (
        <path d={mapPath(floodZone)} fill="color-mix(in srgb, var(--gis-rose) 30%, transparent)" stroke="var(--gis-rose)" strokeWidth="3" opacity="1" />
      )}
      {pred === 'nearby' && (
        <path
          d={mapPath('M 40 120 L 160 120 L 210 150 L 360 150')}
          fill="none"
          stroke="var(--gis-amber)"
          strokeWidth="28"
          opacity="0.42"
          strokeLinecap="round"
        />
      )}

      {/* paths faint */}
      <path d={mapPath('M 34 124 L 171 124 L 188 146 L 366 146')} fill="none" stroke="var(--gis-pave)" strokeWidth="10" strokeLinecap="round" />
      <path d={mapPath('M 48 36 L 48 224')} fill="none" stroke="var(--gis-pave)" strokeWidth="8" strokeLinecap="round" />
      <path d={mapPath('M 171 36 L 171 224')} fill="none" stroke="var(--gis-pave)" strokeWidth="8" strokeLinecap="round" />

      {buildings.map((b) => {
        const hit = hitIds.has(b.id);
        const r = qRect(b);
        const tip = callouts[b.id] ?? { dx: 0, dy: -30 };
        return (
          <g key={b.id} opacity={hit ? 1 : 0.32}>
            <rect
              x={r.x}
              y={r.y}
              width={r.w}
              height={r.h}
              rx="5"
              fill={hit ? 'color-mix(in srgb, var(--gis-roof) 75%, white)' : 'var(--gis-building)'}
              stroke={hit ? 'var(--gis-hit)' : 'var(--gis-miss)'}
              strokeWidth={hit ? 3 : 1.2}
            />
            <text x={r.cx} y={r.cy + 5} textAnchor="middle" fontSize="14" fontWeight="700" fill={hit ? 'var(--gis-plate-ink)' : 'var(--gis-plate-muted)'} className="gis-halo">
              {b.name}
            </text>
            {hit && (
              <g transform={`translate(${r.cx + tip.dx} ${r.cy + tip.dy})`} filter="url(#gisExSoftSm)">
                <rect x="-36" y="-14" width="72" height="28" rx="14" fill="var(--gis-sheet)" stroke="var(--gis-hit)" strokeWidth="1.8" />
                <text y="5" textAnchor="middle" fontSize="13" fontWeight="800" fill="var(--gis-hit)">
                  ✓ 命中
                </text>
              </g>
            )}
          </g>
        );
      })}
    </GisPlate>
  );
}

/** Diamond plate helper for exploded overlay stack. */
function diamond(cx: number, cy: number, rw: number, rh: number) {
  return `${cx},${cy - rh} ${cx + rw},${cy} ${cx},${cy + rh} ${cx - rw},${cy}`;
}

/** 05 · 图层叠加：三层爆开叠板，求交结果单独成层，不再在校园屋顶堆标注。 */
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
  const cx = 260;
  const layers = [
    {
      id: 'land',
      label: '教学用地',
      cy: 300,
      show: showLanduse,
      stroke: 'var(--gis-teal)',
      fill: 'var(--gis-fill)',
      body: (
        <g>
          <polygon points={diamond(cx, 300, 150, 70)} fill="color-mix(in srgb, var(--gis-teal) 22%, var(--gis-paper))" stroke="var(--gis-teal)" strokeWidth="2.2" />
          <text x={cx - 168} y="304" textAnchor="end" fontSize="15" fontWeight="800" fill="var(--gis-teal)">
            教学用地
          </text>
        </g>
      ),
    },
    {
      id: 'flood',
      label: '积水风险区',
      cy: 230,
      show: showFlood,
      stroke: 'var(--gis-rose)',
      fill: 'var(--gis-fill-rose)',
      body: (
        <g>
          <polygon points={diamond(cx, 230, 150, 70)} fill="color-mix(in srgb, var(--gis-rose) 18%, var(--gis-paper))" stroke="var(--gis-rose)" strokeWidth="2.2" />
          {/* flood blob on plate */}
          <ellipse cx={cx - 20} cy="238" rx="70" ry="32" fill="var(--gis-fill-rose)" stroke="var(--gis-rose)" strokeWidth="1.6" strokeDasharray="5 4" />
          <text x={cx - 168} y="234" textAnchor="end" fontSize="15" fontWeight="800" fill="var(--gis-rose)">
            积水风险区
          </text>
        </g>
      ),
    },
    {
      id: 'build',
      label: '建筑轮廓',
      cy: 160,
      show: showBuildings,
      stroke: 'var(--gis-amber)',
      fill: 'var(--gis-fill-amber)',
      body: (
        <g>
          <polygon points={diamond(cx, 160, 150, 70)} fill="color-mix(in srgb, var(--gis-amber) 12%, var(--gis-paper))" stroke="var(--gis-amber)" strokeWidth="2.2" />
          {/* five small footprints */}
          {[
            [-60, -10, 36, 22],
            [-10, 8, 30, 18],
            [40, -6, 28, 16],
            [-40, 22, 26, 16],
            [20, 24, 32, 16],
          ].map(([x, y, w, h], i) => (
            <rect key={i} x={cx + Number(x)} y={160 + Number(y)} width={w} height={h} rx="3" fill="var(--gis-roof)" stroke="var(--gis-plate-ink)" strokeWidth="1" opacity="0.85" />
          ))}
          <text x={cx - 168} y="164" textAnchor="end" fontSize="15" fontWeight="800" fill="var(--gis-amber)">
            建筑轮廓
          </text>
        </g>
      ),
    },
  ] as const;

  return (
    <GisPlate
      className="gis-ex-overlay"
      meterValue={overlayOn ? String(hitCount) : '—'}
      meterUnit={overlayOn ? ' 栋' : undefined}
      meterLabel={overlayOn ? '叠加命中' : '尚未求交'}
      caption={
        overlayOn
          ? `高亮 = 教学用地 ∩ 积水区上的建筑（${hitCount} 栋）`
          : '三层叠置中，尚未执行求交'
      }
    >
      {/* ground shadow */}
      <ellipse cx="300" cy="372" rx="180" ry="14" fill="var(--gis-shade)" opacity="0.45" />

      {layers.map((layer) =>
        layer.show ? (
          <g key={layer.id} filter="url(#gisExSoft)">
            {layer.body}
          </g>
        ) : null,
      )}

      {/* result card on the right */}
      <g filter="url(#gisExSoft)" transform="translate(470 115)">
        <rect x="0" y="0" width="190" height="210" rx="16" fill="var(--gis-sheet)" stroke={overlayOn ? 'var(--gis-amber)' : 'var(--gis-pave-edge)'} strokeWidth="2.4" />
        <text x="95" y="36" textAnchor="middle" fontSize="16" fontWeight="800" fill="var(--gis-plate-muted)">
          求交结果
        </text>
        {overlayOn ? (
          <g>
            <rect x="35" y="54" width="120" height="72" rx="10" fill="var(--gis-roof)" stroke="var(--gis-amber)" strokeWidth="3.2" />
            <text x="95" y="98" textAnchor="middle" fontSize="16" fontWeight="800" fill="var(--gis-plate-ink)" className="gis-halo">
              {hitName ?? '命中建筑'}
            </text>
            <text x="95" y="158" textAnchor="middle" fontSize="34" fontWeight="800" fill="var(--gis-amber)">
              {hitCount}
            </text>
            <text x="95" y="186" textAnchor="middle" fontSize="14" fill="var(--gis-plate-muted)">
              栋同时满足
            </text>
          </g>
        ) : (
          <text x="95" y="125" textAnchor="middle" fontSize="14" fill="var(--gis-plate-muted)">
            打开三层后执行求交
          </text>
        )}
      </g>
    </GisPlate>
  );
}

