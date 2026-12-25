import type { ReactNode } from 'react';

/** 校园教学坐标（与查询、叠加判定共用）投影到斜视剖面。 */
const KX = 0.90;
const KY = 0.50;
const OX = 248;
const OY = 30;

export function iso(x: number, y: number, z = 0): [number, number] {
  return [OX + (x - y) * KX, OY + (x + y) * KY - z];
}

function poly(points: readonly (readonly [number, number])[], z = 0) {
  return points.map(([x, y]) => iso(x, y, z).map((n) => n.toFixed(1)).join(',')).join(' ');
}

function pathFrom(d: string, z = 0) {
  const nums = d.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  const cmds = d.match(/[MLZ]/g) ?? [];
  let i = 0;
  let out = '';
  for (const c of cmds) {
    if (c === 'Z') {
      out += 'Z ';
      continue;
    }
    const [px, py] = iso(nums[i], nums[i + 1], z);
    out += `${c} ${px.toFixed(1)} ${py.toFixed(1)} `;
    i += 2;
  }
  return out.trim();
}

export type CampusBuilding = {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

const HEIGHT: Record<string, number> = {
  B1: 34,
  B2: 28,
  B3: 22,
  B4: 30,
  B5: 24,
};

const ROOF: Record<string, 'warm' | 'cool'> = {
  B1: 'warm',
  B2: 'cool',
  B3: 'warm',
  B4: 'cool',
  B5: 'warm',
};

function Tree({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  const [px, py] = iso(x, y);
  return (
    <g transform={`translate(${px.toFixed(1)} ${py.toFixed(1)}) scale(${s})`}>
      <ellipse cx="0" cy="3" rx="9" ry="3.2" fill="var(--gis-shade)" opacity="0.35" />
      <rect x="-1.4" y="-8" width="2.8" height="10" rx="1" fill="var(--gis-trunk)" />
      <ellipse cx="0" cy="-16" rx="9" ry="11" fill="var(--gis-tree)" />
      <ellipse cx="-2.5" cy="-19" rx="5" ry="6" fill="var(--gis-tree-lit)" opacity="0.85" />
    </g>
  );
}

function Ground() {
  const top = poly([
    [0, 0],
    [420, 0],
    [420, 270],
    [0, 270],
  ]);
  const depth = 34;
  const leftA = iso(0, 0);
  const leftB = iso(0, 270);
  const rightA = iso(420, 0);
  const rightB = iso(420, 270);
  const side = (a: [number, number], b: [number, number], fill: string) => (
    <polygon
      points={`${a[0]},${a[1]} ${b[0]},${b[1]} ${b[0]},${b[1] + depth} ${a[0]},${a[1] + depth}`}
      fill={fill}
    />
  );
  const band = (a: [number, number], b: [number, number], y0: number, y1: number, fill: string) => (
    <polygon
      points={`${a[0]},${a[1] + y0} ${b[0]},${b[1] + y0} ${b[0]},${b[1] + y1} ${a[0]},${a[1] + y1}`}
      fill={fill}
    />
  );
  return (
    <g>
      <ellipse cx="390" cy="392" rx="250" ry="18" fill="var(--gis-shade)" opacity="0.55" />
      {side(leftB, rightB, 'var(--gis-soil-l)')}
      {side(rightA, rightB, 'var(--gis-soil-r)')}
      {band(leftB, rightB, 8, 14, 'var(--gis-soil-band)')}
      {band(leftB, rightB, 20, 25, 'var(--gis-soil-band-2)')}
      {band(rightA, rightB, 8, 14, 'var(--gis-soil-band)')}
      {band(rightA, rightB, 20, 25, 'var(--gis-soil-band-2)')}
      {band(leftB, rightB, 28, 34, 'var(--gis-soil-base)')}
      {band(rightA, rightB, 28, 34, 'var(--gis-soil-base)')}
      <polygon points={top} fill="var(--gis-lawn)" />
      <rect x="0" y="0" width="780" height="460" filter="url(#gisGrain)" opacity="0.16" clipPath="url(#gisLawnClip)" style={{ mixBlendMode: 'multiply' }} />
      <polygon points={poly([[18, 16], [150, 16], [150, 108], [18, 108]])} fill="var(--gis-lawn-deep)" opacity="0.55" />
      <polygon points={poly([[250, 150], [400, 150], [400, 250], [250, 250]])} fill="var(--gis-lawn-deep)" opacity="0.4" />
      <path d={pathFrom('M 34 124 L 171 124 L 188 146 L 366 146')} fill="none" stroke="var(--gis-pave)" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
      <path d={pathFrom('M 48 36 L 48 224')} fill="none" stroke="var(--gis-pave)" strokeWidth="13" strokeLinecap="round" />
      <path d={pathFrom('M 171 36 L 171 224')} fill="none" stroke="var(--gis-pave)" strokeWidth="13" strokeLinecap="round" />
      <path d={pathFrom('M 34 124 L 171 124 L 188 146 L 366 146')} fill="none" stroke="var(--gis-pave-edge)" strokeWidth="1.2" strokeLinecap="round" opacity="0.7" />
    </g>
  );
}


function windows(x0: number, x1: number, y0: number, y1: number, z: number) {
  const pts = (arr: [number, number][]) => arr.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ');
  const out: ReactNode[] = [];
  const cols = Math.max(2, Math.round((x1 - x0) / 22));
  for (let i = 0; i < cols; i++) {
    const a = x0 + 8 + ((x1 - x0 - 16) * i) / cols;
    const b = a + Math.min(10, (x1 - x0 - 16) / cols - 4);
    if (b <= a) continue;
    const z1 = z * 0.62;
    const z0 = z * 0.28;
    out.push(
      <polygon
        key={`l${i}`}
        points={pts([iso(a, y1, z1), iso(b, y1, z1), iso(b, y1, z0), iso(a, y1, z0)])}
        fill="var(--gis-window)"
        opacity="0.85"
      />,
    );
  }
  const rows = Math.max(2, Math.round((y1 - y0) / 20));
  for (let i = 0; i < rows; i++) {
    const a = y0 + 6 + ((y1 - y0 - 12) * i) / rows;
    const b = a + Math.min(9, (y1 - y0 - 12) / rows - 3);
    if (b <= a) continue;
    const z1 = z * 0.62;
    const z0 = z * 0.28;
    out.push(
      <polygon
        key={`r${i}`}
        points={pts([iso(x1, a, z1), iso(x1, b, z1), iso(x1, b, z0), iso(x1, a, z0)])}
        fill="var(--gis-window)"
        opacity="0.7"
      />,
    );
  }
  return <g>{out}</g>;
}

function Building({
  b,
  fill,
  stroke,
  strokeWidth = 1.2,
  dashed,
  opacity = 1,
  label,
  sub,
  labelFill = 'var(--gis-plate-ink)',
  dim = false,
  height,
}: {
  b: CampusBuilding;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  dashed?: boolean;
  opacity?: number;
  label?: string;
  sub?: string;
  labelFill?: string;
  dim?: boolean;
  height?: number;
}) {
  const z = height ?? HEIGHT[b.id] ?? 26;
  const x0 = b.x;
  const y0 = b.y;
  const x1 = b.x + b.w;
  const y1 = b.y + b.h;
  const roof = [
    iso(x0, y0, z),
    iso(x1, y0, z),
    iso(x1, y1, z),
    iso(x0, y1, z),
  ];
  const leftWall = [iso(x0, y1, z), iso(x1, y1, z), iso(x1, y1, 0), iso(x0, y1, 0)];
  const rightWall = [iso(x1, y0, z), iso(x1, y1, z), iso(x1, y1, 0), iso(x1, y0, 0)];
  const warm = ROOF[b.id] !== 'cool';
  const roofFill = fill ?? (warm ? 'var(--gis-roof)' : 'var(--gis-roof-b)');
  const cx = roof.reduce((s, p) => s + p[0], 0) / 4;
  const cy = roof.reduce((s, p) => s + p[1], 0) / 4;
  const pts = (arr: [number, number][]) => arr.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ');
  return (
    <g opacity={opacity}>
      <polygon points={pts(leftWall)} fill="var(--gis-wall-l)" stroke="var(--gis-pave-edge)" strokeWidth="0.6" />
      <polygon points={pts(rightWall)} fill="var(--gis-wall-r)" stroke="var(--gis-pave-edge)" strokeWidth="0.6" />
      <polygon
        points={pts(roof)}
        fill={roofFill}
        stroke={stroke ?? 'color-mix(in srgb, var(--gis-plate-ink) 35%, transparent)'}
        strokeWidth={strokeWidth}
        strokeDasharray={dashed ? '5 3' : undefined}
        opacity={dim ? 0.72 : 1}
      />
      <polygon points={pts([roof[0], roof[1], [(roof[1][0] + roof[2][0]) / 2, (roof[1][1] + roof[2][1]) / 2], [(roof[0][0] + roof[3][0]) / 2, (roof[0][1] + roof[3][1]) / 2]])} fill={warm ? 'var(--gis-roof-lit)' : 'var(--gis-roof-b-lit)'} opacity="0.35" />

      {windows(x0, x1, y0, y1, z)}
      {label && (
        <text className="gis-halo gis-plate-label" x={cx} y={cy + (sub ? -2 : 5)} textAnchor="middle" fill={labelFill}>
          {label}
        </text>
      )}
      {sub && (
        <text className="gis-halo" x={cx} y={cy + 15} textAnchor="middle" fontSize="14" fontWeight="700" fill={labelFill}>
          {sub}
        </text>
      )}
    </g>
  );
}


export function CampusTree(props: { x: number; y: number; s?: number }) {
  return <Tree {...props} />;
}

/** Flexible isometric ground pad (soil edge + lawn), for concept-specific compositions. */
export function CampusGroundPad({
  x0 = 40,
  y0 = 30,
  x1 = 380,
  y1 = 240,
  depth = 34,
  paths = true,
}: {
  x0?: number;
  y0?: number;
  x1?: number;
  y1?: number;
  depth?: number;
  paths?: boolean;
}) {
  const top = poly([
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ]);
  const leftA = iso(x0, y0);
  const leftB = iso(x0, y1);
  const rightA = iso(x1, y0);
  const rightB = iso(x1, y1);
  const side = (a: [number, number], b: [number, number], fill: string) => (
    <polygon
      points={`${a[0]},${a[1]} ${b[0]},${b[1]} ${b[0]},${b[1] + depth} ${a[0]},${a[1] + depth}`}
      fill={fill}
    />
  );
  const band = (a: [number, number], b: [number, number], yA: number, yB: number, fill: string) => (
    <polygon
      points={`${a[0]},${a[1] + yA} ${b[0]},${b[1] + yA} ${b[0]},${b[1] + yB} ${a[0]},${a[1] + yB}`}
      fill={fill}
    />
  );
  const midX = (x0 + x1) / 2;
  const midY = (y0 + y1) / 2;
  return (
    <g>
      <ellipse cx={(iso(midX, y1)[0] + iso(x1, midY)[0]) / 2} cy={iso(midX, y1)[1] + depth + 18} rx={210} ry={16} fill="var(--gis-shade)" opacity="0.5" />
      {side(leftB, rightB, 'var(--gis-soil-l)')}
      {side(rightA, rightB, 'var(--gis-soil-r)')}
      {band(leftB, rightB, 8, 14, 'var(--gis-soil-band)')}
      {band(leftB, rightB, 20, 25, 'var(--gis-soil-band-2)')}
      {band(rightA, rightB, 8, 14, 'var(--gis-soil-band)')}
      {band(rightA, rightB, 20, 25, 'var(--gis-soil-band-2)')}
      {band(leftB, rightB, 28, depth, 'var(--gis-soil-base)')}
      {band(rightA, rightB, 28, depth, 'var(--gis-soil-base)')}
      <polygon points={top} fill="var(--gis-lawn)" />
      <polygon
        points={poly([
          [x0 + 16, y0 + 14],
          [x0 + 110, y0 + 14],
          [x0 + 110, y0 + 80],
          [x0 + 16, y0 + 80],
        ])}
        fill="var(--gis-lawn-deep)"
        opacity="0.5"
      />
      {paths && (
        <>
          <path
            d={pathFrom(`M ${x0 + 20} ${midY} L ${x1 - 20} ${midY}`)}
            fill="none"
            stroke="var(--gis-pave)"
            strokeWidth="14"
            strokeLinecap="round"
          />
          <path
            d={pathFrom(`M ${midX} ${y0 + 16} L ${midX} ${y1 - 16}`)}
            fill="none"
            stroke="var(--gis-pave)"
            strokeWidth="12"
            strokeLinecap="round"
          />
        </>
      )}
    </g>
  );
}

/** Concept plate: same material language as chapter 03, meet (not slice) to avoid clipping. */
export function CampusScenicPlate({
  meterValue,
  meterUnit,
  meterLabel,
  caption,
  children,
  className,
}: {
  meterValue: string;
  meterUnit?: string;
  meterLabel: string;
  caption: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`gis-window${className ? ` ${className}` : ''}`}>
      <svg viewBox="8 4 640 418" preserveAspectRatio="xMidYMid slice" role="img" aria-label={caption}>
        <defs>
          <linearGradient id="gisScenicSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--gis-air)" />
            <stop offset="1" stopColor="var(--gis-paper)" />
          </linearGradient>
          <filter id="gisScenicGrain" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n" />
            <feColorMatrix in="n" type="saturate" values="0" />
          </filter>
        </defs>
        <rect x="0" y="0" width="780" height="430" fill="url(#gisScenicSky)" />
        <ellipse cx="150" cy="40" rx="70" ry="12" fill="var(--gis-paper)" opacity="0.5" />
        <ellipse cx="620" cy="56" rx="90" ry="14" fill="var(--gis-paper)" opacity="0.4" />
        {className === 'gis-ex-query' ? children : (
          <g transform="translate(328 213) scale(1.07) translate(-328 -213)">{children}</g>
        )}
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

export function CampusDiorama({

  buildings,
  children,
  meterValue,
  meterUnit,
  meterLabel,
  caption,
  overlay,
}: {
  buildings?: ReactNode;
  children?: ReactNode;
  overlay?: ReactNode;
  meterValue: string;
  meterUnit?: string;
  meterLabel: string;
  caption: string;
}) {
  return (
    <div className="gis-window">
      <svg viewBox="20 -10 760 430" preserveAspectRatio="xMidYMid slice" role="img" aria-label={caption}>
        <defs>
          <linearGradient id="gisSkyFade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--gis-air)" />
            <stop offset="1" stopColor="var(--gis-paper)" />
          </linearGradient>
          <filter id="gisGrain" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n" />
            <feColorMatrix in="n" type="saturate" values="0" />
          </filter>
          <clipPath id="gisLawnClip">
            <polygon points={poly([[0, 0], [420, 0], [420, 270], [0, 270]])} />
          </clipPath>
        </defs>
        <rect x="0" y="0" width="780" height="460" fill="url(#gisSkyFade)" />
        <g opacity="0.55">
          <ellipse cx="150" cy="36" rx="70" ry="12" fill="var(--gis-paper)" opacity="0.55" />
          <ellipse cx="620" cy="58" rx="90" ry="14" fill="var(--gis-paper)" opacity="0.45" />
        </g>
        <Ground />
        <Tree x={28} y={70} s={1.05} />
        <Tree x={62} y={236} s={0.95} />
        <Tree x={200} y={28} s={0.9} />
        <Tree x={392} y={78} s={1} />
        <Tree x={214} y={236} s={1.05} />
        <Tree x={350} y={228} s={0.85} />
        {children}
        {buildings}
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

export function CampusBuildingShape(props: Parameters<typeof Building>[0]) {
  return <Building {...props} />;
}

export function CampusPath({ d, stroke, width, opacity = 1, dash }: { d: string; stroke: string; width: number; opacity?: number; dash?: string }) {
  return (
    <path
      d={pathFrom(d)}
      fill="none"
      stroke={stroke}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={opacity}
      strokeDasharray={dash}
    />
  );
}

export function CampusArea({ d, fill, stroke, width = 2, dash, opacity = 1 }: { d: string; fill: string; stroke: string; width?: number; dash?: string; opacity?: number }) {
  return (
    <path
      d={pathFrom(d, 1)}
      fill={fill}
      stroke={stroke}
      strokeWidth={width}
      strokeDasharray={dash}
      opacity={opacity}
      strokeLinejoin="round"
    />
  );
}

export function CampusPoly({ points, fill, stroke, width, opacity = 1 }: { points: readonly (readonly [number, number])[]; fill: string; stroke?: string; width?: number; opacity?: number }) {
  return (
    <polygon
      points={poly(points, 1.2)}
      fill={fill}
      stroke={stroke}
      strokeWidth={width}
      opacity={opacity}
    />
  );
}

export function CampusLabel({
  x,
  y,
  text,
  fill,
  anchor = 'middle',
  size = 15,
}: {
  x: number;
  y: number;
  text: string;
  fill: string;
  anchor?: 'start' | 'middle' | 'end';
  size?: number;
}) {
  const [px, py] = iso(x, y, 2);
  return (
    <text className="gis-halo" x={px} y={py} textAnchor={anchor} fontSize={size} fontWeight="700" fill={fill}>
      {text}
    </text>
  );
}

export function CampusDot({ x, y, r, fill, ring }: { x: number; y: number; r: number; fill: string; ring?: boolean }) {
  const [px, py] = iso(x, y, 3);
  return (
    <g>
      <ellipse cx={px} cy={py + 2} rx={r * 1.1} ry={r * 0.45} fill="var(--gis-shade)" opacity="0.35" />
      <circle cx={px} cy={py} r={r} fill={fill} />
      {ring && <circle cx={px} cy={py} r={r + 5} fill="none" stroke={fill} strokeWidth="1.6" />}
    </g>
  );
}
