import { useEffect, useMemo, useState } from 'react';
import { getAgentContext, setAgentActivity, updateAgentContext } from './agent-context';
import { gisQuiz } from './gis-quiz';
import { ChapterReadout, CourseChapterDeck, type CourseChapter } from './ui/CourseChapterDeck';
import { ExercismQuiz } from './ui/ExercismQuiz';
import { ExhibitFrame } from './ui/ExhibitFrame';
import { TactileSlider } from './ui/TactileSlider';
import './styles/stage-gis.css';

type GisComponent = 'hardware' | 'software' | 'data' | 'people' | 'method';
type GeomKind = 'point' | 'line' | 'polygon';
type SpatialPred = 'intersects' | 'within' | 'nearby';

const COMPONENTS: Record<
  GisComponent,
  { name: string; role: string; summary: string }
> = {
  hardware: {
    name: '硬件',
    role: '采集与算力',
    summary: '接收机、扫描仪、服务器与显示设备，负责把现实世界收进来、把结果画出去。',
  },
  software: {
    name: '软件',
    role: '处理与交互',
    summary: '桌面 GIS、空间数据库与 Web 地图引擎，提供查询、叠加、符号化与发布能力。',
  },
  data: {
    name: '数据',
    role: '几何 + 属性',
    summary: '位置与表格字段一一绑定后，地图才从“挂图”变成可检索的空间数据库。',
  },
  people: {
    name: '人员',
    role: '问题与判读',
    summary: '提出地理问题、选模型、解释结果；没有人把关，叠加结果也只是漂亮的色块。',
  },
  method: {
    name: '方法',
    role: '模型与流程',
    summary: '坐标基准、数据模型、查询谓词与叠加规则，决定“算得对不对、别人能不能复现”。',
  },
};

const BUILDINGS = [
  { id: 'B1', name: '图书馆', x: 72, y: 58, w: 78, h: 52, area: 4056, zone: 'north' },
  { id: 'B2', name: '教学楼 A', x: 188, y: 96, w: 64, h: 44, area: 2816, zone: 'central' },
  { id: 'B3', name: '食堂', x: 292, y: 148, w: 70, h: 40, area: 2800, zone: 'south' },
  { id: 'B4', name: '宿舍楼', x: 98, y: 168, w: 56, h: 48, area: 2688, zone: 'south' },
  { id: 'B5', name: '实验楼', x: 250, y: 48, w: 60, h: 36, area: 2160, zone: 'north' },
] as const;

// 步道走在楼间空隙：L2 贴西侧、L3 走图书馆/宿舍楼与教学楼 A 之间，避免竖线穿过楼名与点名
const PATHS = [
  { id: 'L1', d: 'M 34 124 L 171 124 L 188 146 L 366 146' },
  { id: 'L2', d: 'M 48 36 L 48 224' },
  { id: 'L3', d: 'M 171 36 L 171 224' },
] as const;

const AED_POINTS = [
  { id: 'P1', name: '北门 AED', x: 118, y: 78 },
  { id: 'P2', name: '食堂 AED', x: 310, y: 168 },
  { id: 'P3', name: '宿舍 AED', x: 126, y: 192 },
] as const;

const SOUTH_ZONE = 'M 40 140 L 380 140 L 380 230 L 40 230 Z';
const FLOOD_ZONE = 'M 60 100 L 220 90 L 240 200 L 80 210 Z';
// 04 Intersects 专用积水区：上边压到图书馆底边之下，再在图书馆与教学楼 A 之间抬起，
// 绕开教学楼 A 上方，右边落在教学楼 A 与食堂之间，底边在宿舍楼之下。
// 边界不穿过任何建筑的名称与「命中 / 未命中」文字；与图书馆不相交，与教学楼 A、宿舍楼相交。
const QUERY_FLOOD_ZONE = 'M 54 118 L 174 118 L 174 90 L 262 90 L 262 226 L 54 226 Z';
const QUERY_FLOOD_POLY: readonly (readonly [number, number])[] = [
  [54, 118],
  [174, 118],
  [174, 90],
  [262, 90],
  [262, 226],
  [54, 226],
];

function pointInPoly(px: number, py: number, poly: readonly (readonly [number, number])[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function segmentsCross(
  a: readonly [number, number],
  b: readonly [number, number],
  c: readonly [number, number],
  d: readonly [number, number],
) {
  const cross = (p: readonly [number, number], q: readonly [number, number], r: readonly [number, number]) =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  const onSeg = (p: readonly [number, number], q: readonly [number, number], r: readonly [number, number]) =>
    Math.min(p[0], q[0]) <= r[0] && r[0] <= Math.max(p[0], q[0]) && Math.min(p[1], q[1]) <= r[1] && r[1] <= Math.max(p[1], q[1]);
  if (d1 === 0 && onSeg(c, d, a)) return true;
  if (d2 === 0 && onSeg(c, d, b)) return true;
  if (d3 === 0 && onSeg(a, b, c)) return true;
  if (d4 === 0 && onSeg(a, b, d)) return true;
  return false;
}

/** Intersects：建筑矩形与积水区多边形有公共部分（含触边）即为相交 */
function rectIntersectsPoly(b: { x: number; y: number; w: number; h: number }, poly: readonly (readonly [number, number])[]) {
  const corners: [number, number][] = [
    [b.x, b.y],
    [b.x + b.w, b.y],
    [b.x + b.w, b.y + b.h],
    [b.x, b.y + b.h],
  ];
  if (corners.some(([x, y]) => pointInPoly(x, y, poly))) return true;
  if (poly.some(([x, y]) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)) return true;
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i];
    const c = corners[(i + 1) % corners.length];
    for (let k = 0; k < poly.length; k++) {
      if (segmentsCross(a, c, poly[k], poly[(k + 1) % poly.length])) return true;
    }
  }
  return false;
}
const LANDUSE = 'M 50 40 L 360 40 L 360 130 L 50 130 Z';

function LegendSwatch({ color, label }: { color: string; label: string }) {
  return (
    <span>
      <i className="gis-legend-swatch" style={{ background: color }} aria-hidden="true" />
      {label}
    </span>
  );
}

/** 底图框：标题放在框外上方，避免被图层边线穿过 */
function CampusBase({ fade = false }: { fade?: boolean }) {
  return (
    <g opacity={fade ? 0.35 : 1}>
      <text x="26" y="15" fontSize="13" fontWeight="700" fill="var(--gis-muted)">
        校园示意（教学数据）
      </text>
      <rect x="24" y="22" width="372" height="222" rx="10" fill="var(--panel)" stroke="var(--line)" strokeWidth="1.2" />
    </g>
  );
}


const MINI_BUILDINGS = [
  { id: 'B1', name: '图书馆', x: 20, y: 40, w: 70, h: 42, area: 4056 },
  { id: 'B2', name: '教学楼 A', x: 112, y: 104, w: 66, h: 40, area: 2816 },
  { id: 'B5', name: '实验楼', x: 182, y: 108, w: 56, h: 36, area: 2160 },
  { id: 'B4', name: '宿舍楼', x: 22, y: 160, w: 64, h: 42, area: 2688 },
  { id: 'B3', name: '食堂', x: 150, y: 168, w: 72, h: 40, area: 2800 },
] as const;

function BuildingName({
  b,
  fill,
  weight = 600,
  dy = 5,
}: {
  b: (typeof BUILDINGS)[number];
  fill: string;
  weight?: number;
  dy?: number;
}) {
  return (
    <text
      className="gis-halo"
      x={b.x + b.w / 2}
      y={b.y + b.h / 2 + dy}
      textAnchor="middle"
      fontSize="13"
      fontWeight={weight}
      fill={fill}
    >
      {b.name}
    </text>
  );
}

// 03 栅格：图书馆轮廓放大为斜边多边形，便于看出台阶边界与混合像元
const RASTER_POLY: readonly (readonly [number, number])[] = [
  [104, 70],
  [318, 52],
  [344, 206],
  [84, 216],
];
const RASTER_AREA = { x0: 30, y0: 28, x1: 390, y1: 238 };

function inRasterPoly(px: number, py: number) {
  let inside = false;
  for (let i = 0, j = RASTER_POLY.length - 1; i < RASTER_POLY.length; j = i++) {
    const [xi, yi] = RASTER_POLY[i];
    const [xj, yj] = RASTER_POLY[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function GisWorkbench() {
  const [chapterIdx, setChapterIdx] = useState(0);

  // 01
  const [component, setComponent] = useState<GisComponent>('data');
  const [exploredComponent, setExploredComponent] = useState(false);

  // 02
  const [geom, setGeom] = useState<GeomKind>('polygon');
  const [showTopo, setShowTopo] = useState(false);
  const [exploredGeom, setExploredGeom] = useState(false);

  // 03
  const [cellM, setCellM] = useState(8);
  const [exploredRaster, setExploredRaster] = useState(false);

  // 04
  const [areaMin, setAreaMin] = useState(2500);
  const [pred, setPred] = useState<SpatialPred>('within');
  const [exploredQuery, setExploredQuery] = useState(false);

  // 05
  const [showLanduse, setShowLanduse] = useState(true);
  const [showFlood, setShowFlood] = useState(true);
  const [showBuildings, setShowBuildings] = useState(true);
  const [overlayOn, setOverlayOn] = useState(true);
  const [exploredOverlay, setExploredOverlay] = useState(false);

  // 06
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const quizItems = useMemo(() => gisQuiz(setChapterIdx), []);
  const quizAnsweredCount = Object.keys(answers).length;
  const quizWrongIds = quizItems
    .filter((q) => answers[q.id] && answers[q.id] !== q.answer)
    .map((q) => q.id)
    .join(',');

  const activeComponent = COMPONENTS[component];

  const rasterCells = useMemo(() => {
    const step = cellM * 2.1;
    const cells: { x: number; y: number; s: number; kind: 'in' | 'mixed' | 'out' }[] = [];
    const n = 6;
    for (let y = RASTER_AREA.y0; y < RASTER_AREA.y1 - 0.5; y += step) {
      for (let x = RASTER_AREA.x0; x < RASTER_AREA.x1 - 0.5; x += step) {
        const w = Math.min(step, RASTER_AREA.x1 - x);
        const h = Math.min(step, RASTER_AREA.y1 - y);
        let hit = 0;
        for (let j = 0; j < n; j++) {
          for (let i = 0; i < n; i++) {
            if (inRasterPoly(x + ((i + 0.5) * w) / n, y + ((j + 0.5) * h) / n)) hit++;
          }
        }
        const kind = hit === n * n ? 'in' : hit === 0 ? 'out' : 'mixed';
        cells.push({ x, y, s: step, kind });
      }
    }
    return cells;
  }, [cellM]);

  const queryHits = useMemo(() => {
    return BUILDINGS.filter((b) => {
      const attrOk = b.area >= areaMin;
      const cy = b.y + b.h / 2;
      const inSouth = cy >= 140;
      if (pred === 'within') return attrOk && inSouth;
      if (pred === 'intersects') return attrOk && rectIntersectsPoly(b, QUERY_FLOOD_POLY);
      // nearby: south buildings within ~40m conceptual buffer of path L1 (y≈150)
      return attrOk && Math.abs(cy - 150) <= 40;
    });
  }, [areaMin, pred]);

  const overlayHits = useMemo(() => {
    if (!overlayOn || !showLanduse || !showFlood || !showBuildings) return [];
    // Teaching landuse ≈ north strip; flood ≈ NW blob; buildings whose center in both.
    return BUILDINGS.filter((b) => {
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      const inLand = cy <= 130 && cx >= 50 && cx <= 360;
      const inFlood = cx >= 60 && cx <= 240 && cy >= 90 && cy <= 210;
      return inLand && inFlood;
    });
  }, [overlayOn, showLanduse, showFlood, showBuildings]);

  useEffect(() => {
    setAgentActivity('gis', {
      chapterIdx,
      component,
      geom,
      showTopo,
      cellM,
      areaMin,
      pred,
      showLanduse,
      showFlood,
      showBuildings,
      overlayOn,
      queryHitCount: queryHits.length,
      overlayHitCount: overlayHits.length,
      quizAnsweredCount,
      quizWrongIds,
    });
  }, [
    chapterIdx,
    component,
    geom,
    showTopo,
    cellM,
    areaMin,
    pred,
    showLanduse,
    showFlood,
    showBuildings,
    overlayOn,
    queryHits.length,
    overlayHits.length,
    quizAnsweredCount,
    quizWrongIds,
  ]);

  useEffect(() => {
    return () => {
      if (getAgentContext().courseId === 'gis') {
        updateAgentContext({
          courseId: undefined,
          chapterId: undefined,
          chapterCode: undefined,
          chapterTitle: undefined,
          activityState: undefined,
          activeMedia: null,
        });
      }
    };
  }, []);

  const chapters: CourseChapter[] = [
    {
      id: 'components',
      code: '01',
      title: 'GIS 组成与空间数据',
      mission: {
        prompt: '切换五个组成，看看“数据”为什么是枢纽。',
        done: exploredComponent,
        doneLabel: '已对比硬件、软件、数据、人员与方法。',
      },
      canvas: () => (
        <ExhibitFrame code="01" title="GIS 五要素" meta="组成 · 空间数据枢纽" variant="diorama">
          <div className="gis-canvas-pane">
            <svg viewBox="0 0 420 268" role="img" aria-label="校园建筑位置与属性表绑定，五个组成围绕空间数据">
              <defs>
                <marker id="gis-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 Z" fill="var(--gis-teal)" />
                </marker>
              </defs>
              <rect x="8" y="6" width="236" height="222" rx="10" fill="var(--panel)" stroke="var(--line)" strokeWidth="1.2" />
              <text x="18" y="24" fontSize="13" fontWeight="700" fill="var(--gis-muted)">
                位置 · 校园建筑
              </text>
              <path d="M 16 132 L 110 132 L 140 150 L 232 150" fill="none" stroke="var(--gis-grid)" strokeWidth="5" strokeLinecap="round" />
              <path d="M 104 34 L 104 216" fill="none" stroke="var(--gis-grid)" strokeWidth="5" strokeLinecap="round" />
              {MINI_BUILDINGS.map((b) => {
                const focus = b.id === 'B1';
                const queried = component === 'software' && b.area >= 2800;
                return (
                  <g key={b.id}>
                    <rect
                      x={b.x}
                      y={b.y}
                      width={b.w}
                      height={b.h}
                      rx={4}
                      fill={focus || queried ? 'var(--gis-cell-in)' : 'var(--gis-fill)'}
                      stroke={focus || queried ? 'var(--gis-teal)' : 'var(--gis-chip-stroke)'}
                      strokeWidth={focus ? 2.6 : 1.6}
                    />
                    <text
                      className="gis-halo"
                      x={b.x + b.w / 2}
                      y={b.y + b.h / 2 + 5}
                      textAnchor="middle"
                      fontSize="13"
                      fontWeight={focus ? 700 : 600}
                      fill="var(--gis-ink)"
                    >
                      {b.name}
                    </text>
                  </g>
                );
              })}
              {component === 'hardware' &&
                [
                  [16, 118],
                  [232, 92],
                  [128, 214],
                  [232, 206],
                ].map(([x, y], i) => (
                  <g key={i}>
                    <path d={`M ${x} ${y - 7} L ${x + 6} ${y + 5} L ${x - 6} ${y + 5} Z`} fill="var(--gis-sky)" />
                    <circle cx={x} cy={y} r="10" fill="none" stroke="var(--gis-sky)" strokeWidth="1.2" strokeDasharray="3 2" />
                  </g>
                ))}
              {component === 'people' && (
                <g>
                  <rect x="112" y="36" width="124" height="24" rx="8" fill="var(--gis-chip-bg)" stroke="var(--gis-violet)" strokeWidth="1.4" />
                  <text x="174" y="53" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--gis-violet)">
                    哪些楼面积 ≥ 2800？
                  </text>
                </g>
              )}

              <rect className="gis-ch01-table-bg" x="262" y="6" width="150" height="222" rx="10" fill="var(--panel)" stroke="var(--line)" strokeWidth="1.2" />
              <text x="272" y="24" fontSize="13" fontWeight="700" fill="var(--gis-muted)">
                属性 · 建筑表
              </text>
              <text x="272" y="46" fontSize="13" fill="var(--gis-muted)">
                ID
              </text>
              <text x="300" y="46" fontSize="13" fill="var(--gis-muted)">
                名称
              </text>
              <text className="gis-ch01-area" x="404" y="46" textAnchor="end" fontSize="13" fill="var(--gis-muted)">
                面积 m²
              </text>
              <line className="gis-ch01-rule" x1="270" y1="52" x2="404" y2="52" stroke="var(--line)" strokeWidth="1" />
              {BUILDINGS.map((b, i) => {
                const y = 72 + i * 30;
                const focus = b.id === 'B1';
                const queried = component === 'software' && b.area >= 2800;
                return (
                  <g key={b.id}>
                    {(focus || queried) && <rect className="gis-ch01-hit" x="266" y={y - 19} width="142" height="27" rx="5" fill="var(--gis-fill)" />}
                    <text x="272" y={y} fontSize="13" fontWeight={focus ? 700 : 500} fill="var(--gis-ink)">
                      {b.id}
                    </text>
                    <text x="300" y={y} fontSize="13" fontWeight={focus ? 700 : 500} fill="var(--gis-ink)">
                      {b.name}
                    </text>
                    <text className="gis-ch01-area" x="404" y={y} textAnchor="end" fontSize="13" fontWeight={focus ? 700 : 500} fill="var(--gis-ink)">
                      {b.area}
                    </text>
                  </g>
                );
              })}
              <path
                d="M 90 50 C 110 30, 236 30, 264 62"
                fill="none"
                stroke="var(--gis-teal)"
                strokeWidth={component === 'data' ? 2.4 : 1.4}
                strokeDasharray={component === 'data' ? undefined : '5 4'}
                markerEnd="url(#gis-arrow)"
                opacity={component === 'data' ? 1 : 0.55}
              />
              {component !== 'people' && (
                <text className="gis-halo" x="150" y="27" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--gis-teal)">
                  同一对象
                </text>
              )}
              <text x="210" y="256" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--gis-ink)">
                {component === 'hardware'
                  ? '硬件：三角测点把实地位置采集为坐标'
                  : component === 'software'
                    ? '软件：按面积 ≥ 2800 查询，高亮匹配的位置与记录'
                    : component === 'people'
                      ? '人员：提出问题，并判读位置与属性的查询结果'
                      : component === 'method'
                        ? '方法：坐标基准 → 数据模型 → 查询规则'
                        : '数据：位置（几何）↔ 属性（表格）绑定为可查询对象'}
              </text>
            </svg>
          </div>
        </ExhibitFrame>
      ),
      readout: () => (
        <ChapterReadout
          groupExplanation
          question="GIS 凭什么把挂在墙上的地图变成能查、能算的系统？"
          title={activeComponent.name}
          tag={activeComponent.role}
          conclusion={activeComponent.summary}
          steadyConclusion
          steadyMetrics
          metrics={[
            { label: '当前焦点', value: activeComponent.name },
            { label: '数据形态', value: '几何 + 属性' },
            { label: '本课重点', value: '矢量 / 栅格 / 查询 / 叠加' },
          ]}
          controls={
            <div className="gis-side-buttons" role="group" aria-label="切换 GIS 组成">
              {(Object.keys(COMPONENTS) as GisComponent[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  className="button compact"
                  aria-pressed={component === id}
                  onClick={() => {
                    setComponent(id);
                    if (id !== component) setExploredComponent(true);
                  }}
                >
                  {COMPONENTS[id].name}
                </button>
              ))}
            </div>
          }
        />
      ),
    },
    {
      id: 'vector',
      code: '02',
      title: '矢量数据模型',
      mission: {
        prompt: '在点、线、面之间切换，并打开拓扑示意。',
        done: exploredGeom && showTopo,
        doneLabel: '已对照点线面与邻接/连通关系。',
      },
      canvas: () => (
        <ExhibitFrame code="02" title="点 · 线 · 面" meta="矢量 · 拓扑示意" variant="diorama">
          <div className="gis-canvas-pane">
            <svg viewBox="0 0 420 268" role="img" aria-label="校园矢量点线面与拓扑邻接示意">
              <CampusBase />
              {BUILDINGS.map((b) => (
                <rect
                  key={b.id}
                  x={b.x}
                  y={b.y}
                  width={b.w}
                  height={b.h}
                  rx={4}
                  fill={geom === 'polygon' ? 'var(--gis-fill)' : 'none'}
                  stroke="var(--gis-teal)"
                  strokeWidth={geom === 'polygon' ? 2.2 : 1.2}
                  opacity={geom === 'polygon' ? 1 : showTopo ? 0.4 : 0.22}
                />
              ))}
              {geom === 'polygon' &&
                BUILDINGS.map((b) => <BuildingName key={b.id} b={b} fill="var(--gis-ink)" weight={700} />)}
              {PATHS.map((p) => (
                <path
                  key={p.id}
                  d={p.d}
                  fill="none"
                  stroke="var(--gis-amber)"
                  strokeWidth={geom === 'line' ? 3.6 : 1.8}
                  strokeLinecap="round"
                  opacity={geom === 'line' ? 1 : showTopo ? 0.5 : 0.28}
                />
              ))}
              {geom === 'line' && (
                <g>
                  <circle cx="34" cy="124" r="4" fill="var(--panel)" stroke="var(--gis-amber)" strokeWidth="2" />
                  <circle cx="366" cy="146" r="4" fill="var(--panel)" stroke="var(--gis-amber)" strokeWidth="2" />
                  <text className="gis-halo" x="262" y="166" fontSize="13" fontWeight="700" fill="var(--gis-amber)">
                    L1 东西步道
                  </text>
                  <text className="gis-halo" x="56" y="52" fontSize="13" fontWeight="700" fill="var(--gis-amber)">
                    L2 西侧步道
                  </text>
                  <text className="gis-halo" x="180" y="52" fontSize="13" fontWeight="700" fill="var(--gis-amber)">
                    L3 中央步道
                  </text>
                </g>
              )}
              {AED_POINTS.map((p) => (
                <g key={p.id} opacity={geom === 'point' ? 1 : showTopo ? 0.6 : 0.3}>
                  <circle cx={p.x} cy={p.y} r={geom === 'point' ? 7 : 5} fill="var(--gis-rose)" />
                  <circle cx={p.x} cy={p.y} r={geom === 'point' ? 11 : 8} fill="none" stroke="var(--gis-rose)" strokeWidth="1.4" />
                </g>
              ))}
              {geom === 'point' &&
                AED_POINTS.map((p) => (
                  // 北门、宿舍两点的名称放到点左侧，避开 L3（x=171）
                  <text
                    key={p.id}
                    className="gis-halo"
                    x={p.id === 'P2' ? p.x + 16 : p.x - 16}
                    y={p.y + 5}
                    textAnchor={p.id === 'P2' ? 'start' : 'end'}
                    fontSize="13"
                    fontWeight="700"
                    fill="var(--gis-rose)"
                  >
                    {p.name}
                  </text>
                ))}
              {showTopo && (
                <g>
                  <path d="M 150 84 L 188 112" stroke="var(--gis-violet)" strokeWidth="1.8" strokeDasharray="4 3" />
                  <text className="gis-halo" x="181" y="76" fontSize="13" fontWeight="700" fill="var(--gis-violet)">
                    邻接
                  </text>
                  <text className="gis-halo" x="92" y="146" fontSize="13" fontWeight="700" fill="var(--gis-amber)">
                    连通
                  </text>
                </g>
              )}
            </svg>
            <div className="gis-legend-row">
              {(
                [
                  ['point', 'var(--gis-rose)', '点 · AED'],
                  ['line', 'var(--gis-amber)', '线 · 步道'],
                  ['polygon', 'var(--gis-teal)', '面 · 建筑'],
                ] as const
              ).map(([id, color, label]) => (
                <span key={id} className={geom === id ? 'is-current' : 'is-muted'}>
                  <i className="gis-legend-swatch" style={{ background: color }} aria-hidden="true" />
                  {label}
                  {geom === id ? '（当前）' : ''}
                </span>
              ))}
            </div>
          </div>
        </ExhibitFrame>
      ),
      readout: () => (
        <ChapterReadout
          groupExplanation
          question="同一片校园，为什么急救点、步道和楼房不能塞进同一种几何？"
          title={geom === 'point' ? '点要素' : geom === 'line' ? '线要素' : '面要素'}
          tag={showTopo ? '拓扑开' : '拓扑关'}
          conclusion={
            geom === 'point'
              ? '点只记离散位置，适合设施、采样点；属性表一行对应一个点。'
              : geom === 'line'
                ? '线记走向与连通，适合道路与管线；拓扑关心节点是否接得上。'
                : '面记占地范围，适合建筑与用地；拓扑关心谁与谁共边、谁包含谁。'
          }
          steadyConclusion
          steadyMetrics
          metrics={[
            { label: '点数', value: String(AED_POINTS.length) },
            { label: '线数', value: String(PATHS.length) },
            { label: '面数', value: String(BUILDINGS.length) },
          ]}
          controls={
            <>
              <div className="gis-side-buttons" role="group" aria-label="切换矢量几何类型">
                {(
                  [
                    ['point', '点'],
                    ['line', '线'],
                    ['polygon', '面'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className="button compact"
                    aria-pressed={geom === id}
                    onClick={() => {
                      setGeom(id);
                      setExploredGeom(true);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="gis-side-buttons" style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className="button compact"
                  aria-pressed={showTopo}
                  onClick={() => setShowTopo((v) => !v)}
                >
                  {showTopo ? '隐藏拓扑示意' : '显示拓扑示意'}
                </button>
              </div>
            </>
          }
        />
      ),
    },
    {
      id: 'raster',
      code: '03',
      title: '栅格数据模型',
      mission: {
        prompt: '拖动像元边长，观察边界台阶与混合像元。',
        done: exploredRaster,
        doneLabel: '已对比不同分辨率下的栅格边界。',
      },
      canvas: () => (
        <ExhibitFrame code="03" title="矢量轮廓 ↔ 栅格格网" meta={`像元 ${cellM} m`} variant="diorama">
          <div className="gis-canvas-pane">
            <svg viewBox="0 0 420 268" role="img" aria-label={`图书馆建筑矢量轮廓与 ${cellM} 米栅格化对比`}>
              <defs>
                <clipPath id="gis-raster-clip">
                  <rect x={RASTER_AREA.x0} y={RASTER_AREA.y0} width={RASTER_AREA.x1 - RASTER_AREA.x0} height={RASTER_AREA.y1 - RASTER_AREA.y0} rx="6" />
                </clipPath>
              </defs>
              <text x="26" y="15" fontSize="13" fontWeight="700" fill="var(--gis-muted)">
                校园示意（教学数据）
              </text>
              <g clipPath="url(#gis-raster-clip)">
                {rasterCells.map((c, i) => (
                  <rect
                    key={i}
                    x={c.x}
                    y={c.y}
                    width={c.s}
                    height={c.s}
                    fill={c.kind === 'mixed' ? 'var(--gis-cell-mixed)' : c.kind === 'in' ? 'var(--gis-cell-in)' : 'var(--gis-cell-out)'}
                    stroke="var(--gis-grid)"
                    strokeWidth="1"
                  />
                ))}
                <polygon
                  points={RASTER_POLY.map((p) => p.join(',')).join(' ')}
                  fill="none"
                  stroke="var(--gis-violet)"
                  strokeWidth="3"
                  strokeLinejoin="round"
                />
              </g>
              <rect
                x={RASTER_AREA.x0}
                y={RASTER_AREA.y0}
                width={RASTER_AREA.x1 - RASTER_AREA.x0}
                height={RASTER_AREA.y1 - RASTER_AREA.y0}
                rx="6"
                fill="none"
                stroke="var(--line)"
                strokeWidth="1.2"
              />
              <text className="gis-halo" x="214" y="140" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--gis-ink)">
                图书馆
              </text>
              <text className="gis-halo" x="214" y="160" textAnchor="middle" fontSize="13" fill="var(--gis-violet)">
                矢量边界
              </text>
              <g className="gis-raster-legend">
                <rect x="30" y="250" width="12" height="12" rx="2" fill="var(--gis-cell-in)" stroke="var(--gis-grid)" />
                <text x="47" y="261" fontSize="13" fill="var(--gis-ink)">
                  内部像元
                </text>
                <rect x="118" y="250" width="12" height="12" rx="2" fill="var(--gis-cell-mixed)" stroke="var(--gis-grid)" />
                <text x="135" y="261" fontSize="13" fontWeight="700" fill="var(--gis-amber)">
                  混合像元
                </text>
                <line x1="206" y1="256" x2="228" y2="256" stroke="var(--gis-violet)" strokeWidth="3" />
                <text x="233" y="261" fontSize="13" fontWeight="700" fill="var(--gis-violet)">
                  矢量边界
                </text>
                <text x="390" y="261" textAnchor="end" fontSize="13" fill="var(--gis-muted)">
                  像元 {cellM} m
                </text>
              </g>
            </svg>
          </div>
        </ExhibitFrame>
      ),
      readout: () => (
        <ChapterReadout
          groupExplanation
          question="栅格不是“低配矢量”，它为什么仍是遥感与地形分析的主力？"
          title={`像元边长 ${cellM} m`}
          tag={`约 ${rasterCells.length} 格`}
          conclusion="栅格用规则格网存连续场（高程、影像反射率）。格越粗，边界越呈台阶，混合像元越多；拓扑邻接不靠节点表，而靠行列邻域。"
          steadyConclusion
          steadyMetrics
          metrics={[
            { label: '分辨率', value: `${cellM} m` },
            { label: '像元数', value: String(rasterCells.length) },
            { label: '混合像元', value: String(rasterCells.filter((c) => c.kind === 'mixed').length) },
          ]}
          controls={
            <TactileSlider
              label="像元边长"
              min={4}
              max={20}
              step={2}
              value={cellM}
              valueText={`${cellM} m`}
              onChange={(v) => {
                setCellM(v);
                if (v !== 8) setExploredRaster(true);
              }}
            />
          }
        />
      ),
    },
    {
      id: 'query',
      code: '04',
      title: '空间查询',
      mission: {
        prompt: '调整面积阈值，并切换 Within / Intersects / 邻近。',
        done: exploredQuery,
        doneLabel: '已组合属性条件与空间谓词。',
      },
      canvas: () => (
        <ExhibitFrame code="04" title="属性 × 空间谓词" meta={`命中 ${queryHits.length} 栋`} variant="diorama">
          <div className="gis-canvas-pane">
            <svg viewBox="0 0 420 268" role="img" aria-label="按面积与空间关系筛选建筑的查询示意">
              <CampusBase />
              {pred === 'within' && (
                <path d={SOUTH_ZONE} fill="var(--gis-fill-violet)" stroke="var(--gis-violet)" strokeWidth="1.6" strokeDasharray="6 4" />
              )}
              {pred === 'intersects' && (
                <path d={QUERY_FLOOD_ZONE} fill="var(--gis-fill-rose)" stroke="var(--gis-rose)" strokeWidth="1.6" strokeDasharray="6 4" />
              )}
              {pred === 'nearby' && (
                <path
                  d="M 40 120 L 160 120 L 210 150 L 360 150"
                  fill="none"
                  stroke="var(--gis-amber)"
                  strokeWidth="16"
                  strokeOpacity="0.28"
                  strokeLinecap="round"
                />
              )}
              {BUILDINGS.map((b) => {
                const hit = queryHits.some((h) => h.id === b.id);
                return (
                  <g key={b.id}>
                    <rect
                      x={b.x}
                      y={b.y}
                      width={b.w}
                      height={b.h}
                      rx={4}
                      fill={hit ? 'var(--gis-cell-in)' : 'none'}
                      stroke={hit ? 'var(--gis-hit)' : 'var(--gis-miss)'}
                      strokeWidth={hit ? 2.8 : 1.4}
                      strokeDasharray={hit ? undefined : '5 3'}
                    />
                    <text
                      className="gis-halo"
                      x={b.x + b.w / 2}
                      y={b.y + b.h / 2 - 2}
                      textAnchor="middle"
                      fontSize="13"
                      fontWeight={hit ? 700 : 500}
                      fill={hit ? 'var(--gis-ink)' : 'var(--gis-muted)'}
                    >
                      {b.name}
                    </text>
                    <text
                      className="gis-halo"
                      x={b.x + b.w / 2}
                      y={b.y + b.h / 2 + 15}
                      textAnchor="middle"
                      fontSize="13"
                      fontWeight={hit ? 700 : 500}
                      fill={hit ? 'var(--gis-teal)' : 'var(--gis-muted)'}
                    >
                      {hit ? '✓ 命中' : '未命中'}
                    </text>
                  </g>
                );
              })}
              <text x="26" y="261" fontSize="13" fontWeight="700" fill="var(--gis-ink)">
                {pred === 'within' ? '紫虚线 = 南区' : pred === 'intersects' ? '红虚线 = 积水区' : '暖色带 = 步道邻近带'}
              </text>
              <text x="394" y="261" textAnchor="end" fontSize="13" fill="var(--gis-muted)">
                实线填充 = 命中 · 灰虚线 = 未命中
              </text>
            </svg>
          </div>
        </ExhibitFrame>
      ),
      readout: () => (
        <ChapterReadout
          groupExplanation
          question="只写面积条件够不够？空间关系条件解决什么问题？"
          title={`命中 ${queryHits.length} / ${BUILDINGS.length}`}
          tag={pred === 'within' ? 'Within' : pred === 'intersects' ? 'Intersects' : 'Nearby'}
          conclusion="属性条件筛“有多大/叫什么”；空间谓词筛“在哪片区、是否相交、是否邻近”。真实问题几乎总是两者组合。"
          steadyConclusion
          steadyMetrics
          metrics={[
            { label: '面积阈值', value: `≥ ${areaMin} m²` },
            { label: '空间谓词', value: pred === 'within' ? 'Within 南区' : pred === 'intersects' ? 'Intersects 积水' : '邻近步道' },
            { label: '命中', value: String(queryHits.length) },
          ]}
          controls={
            <>
              <TactileSlider
                label="占地面积下限"
                min={2000}
                max={4000}
                step={100}
                value={areaMin}
                valueText={`${areaMin} m²`}
                onChange={(v) => {
                  setAreaMin(v);
                  setExploredQuery(true);
                }}
              />
              <div className="gis-side-buttons" role="group" aria-label="空间谓词" style={{ marginTop: 8 }}>
                {(
                  [
                    ['within', 'Within 南区'],
                    ['intersects', 'Intersects 积水'],
                    ['nearby', '邻近步道'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className="button compact"
                    aria-pressed={pred === id}
                    onClick={() => {
                      setPred(id);
                      setExploredQuery(true);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <table className="gis-attr-table">
                <thead>
                  <tr>
                    <th scope="col">ID</th>
                    <th scope="col">名称</th>
                    <th scope="col">面积 m²</th>
                  </tr>
                </thead>
                <tbody>
                  {BUILDINGS.map((b) => {
                    const hit = queryHits.some((h) => h.id === b.id);
                    return (
                      <tr key={b.id} className={hit ? 'is-hit' : 'is-miss'}>
                        <td>
                          <code>{b.id}</code>
                        </td>
                        <td>{b.name}</td>
                        <td>{b.area}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </>
          }
        />
      ),
    },
    {
      id: 'overlay',
      code: '05',
      title: '图层叠加',
      mission: {
        prompt: '打开用地与积水图层，执行求交叠加。',
        done: exploredOverlay && overlayOn,
        doneLabel: '已看到叠加求交后的风险建筑。',
      },
      canvas: () => (
        <ExhibitFrame
          code="05"
          title="用地 ∩ 积水 ∩ 建筑"
          meta={overlayOn ? `求交 ${overlayHits.length} 栋` : '叠置示意'}
          variant="diorama"
        >
          <div className="gis-canvas-pane">
            <svg viewBox="0 0 420 268" role="img" aria-label="教学用地与积水区叠加后筛选建筑">
              <CampusBase />
              {showLanduse && (
                <path d={LANDUSE} fill="var(--gis-fill)" stroke="var(--gis-teal)" strokeWidth="1.6" opacity={0.9} />
              )}
              {showLanduse && (
                <text className="gis-halo" x="352" y="58" textAnchor="end" fontSize="13" fontWeight="700" fill="var(--gis-teal)">
                  教学用地
                </text>
              )}
              {showFlood && (
                <path d={FLOOD_ZONE} fill="var(--gis-fill-rose)" stroke="var(--gis-rose)" strokeWidth="1.8" opacity={0.95} />
              )}
              {showFlood && (
                <text className="gis-halo" x="30" y="236" fontSize="13" fontWeight="700" fill="var(--gis-rose)">
                  积水风险区
                </text>
              )}
              {showBuildings &&
                BUILDINGS.map((b) => {
                  const hit = overlayHits.some((h) => h.id === b.id);
                  return (
                    <g key={b.id}>
                      <rect
                        x={b.x}
                        y={b.y}
                        width={b.w}
                        height={b.h}
                        rx={4}
                        fill={hit ? 'var(--gis-cell-mixed)' : 'var(--gis-building)'}
                        stroke={hit ? 'var(--gis-amber)' : 'var(--gis-ink)'}
                        strokeWidth={hit ? 3 : 1.5}
                      />
                      <BuildingName b={b} fill="var(--gis-ink)" weight={hit ? 700 : 600} dy={hit ? -2 : 5} />
                      {hit && (
                        <text
                          className="gis-halo"
                          x={b.x + b.w / 2}
                          y={b.y + b.h / 2 + 15}
                          textAnchor="middle"
                          fontSize="13"
                          fontWeight="700"
                          fill="var(--gis-amber)"
                        >
                          叠加命中
                        </text>
                      )}
                    </g>
                  );
                })}
              <text x="26" y="261" fontSize="13" fontWeight="700" fill={overlayOn ? 'var(--gis-amber)' : 'var(--gis-muted)'}>
                {overlayOn
                  ? `高亮 = 教学用地 ∩ 积水区上的建筑（${overlayHits.length} 栋）`
                  : '三层叠置中，尚未执行求交'}
              </text>
            </svg>
            <div className="gis-legend-row">
              <LegendSwatch color="var(--gis-teal)" label="教学用地" />
              <LegendSwatch color="var(--gis-rose)" label="积水风险区" />
              <LegendSwatch color="var(--gis-amber)" label="叠加命中" />
            </div>
          </div>
        </ExhibitFrame>
      ),
      readout: () => (
        <ChapterReadout
          groupExplanation
          question="多张专题图叠在一起，怎样回答“同时满足”的问题？"
          title={overlayOn ? '叠加求交已执行' : '先开图层，再求交'}
          tag={`命中 ${overlayHits.length}`}
          conclusion="图层叠加把多源范围与属性带到同一结果几何上。求交保留同时落在教学用地与积水区内的建筑，适合风险筛查与选址约束。"
          steadyConclusion
          steadyMetrics
          metrics={[
            { label: '用地层', value: showLanduse ? '开' : '关' },
            { label: '积水层', value: showFlood ? '开' : '关' },
            { label: '求交结果', value: overlayOn ? `${overlayHits.length} 栋` : '未执行' },
          ]}
          controls={
            <>
              <div className="gis-layer-toggles" role="group" aria-label="图层开关">
                <label>
                  <input
                    type="checkbox"
                    checked={showLanduse}
                    onChange={(e) => {
                      setShowLanduse(e.target.checked);
                      setExploredOverlay(true);
                    }}
                  />
                  教学用地
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={showFlood}
                    onChange={(e) => {
                      setShowFlood(e.target.checked);
                      setExploredOverlay(true);
                    }}
                  />
                  积水风险区
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={showBuildings}
                    onChange={(e) => {
                      setShowBuildings(e.target.checked);
                      setExploredOverlay(true);
                    }}
                  />
                  建筑轮廓
                </label>
              </div>
              <div className="gis-side-buttons" style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className="button compact primary"
                  aria-pressed={overlayOn}
                  disabled={!showLanduse || !showFlood || !showBuildings}
                  onClick={() => {
                    setOverlayOn((v) => !v);
                    setExploredOverlay(true);
                  }}
                >
                  {overlayOn ? '取消求交高亮' : '执行叠加求交'}
                </button>
              </div>
            </>
          }
        />
      ),
    },
    {
      id: 'quiz',
      code: '06',
      title: '章节自测',
      render: () => (
        <ExercismQuiz
          items={quizItems}
          answers={answers}
          onAnswer={(qId, choiceId) => setAnswers((prev) => ({ ...prev, [qId]: choiceId }))}
          onReset={() => setAnswers({})}
          practiceHref="#/lab/building-area"
          practiceLabel="进入校园建筑占地面积实操 →"
        />
      ),
    },
  ];

  return (
    <CourseChapterDeck
      courseId="gis"
      chapters={chapters}
      activeIndex={chapterIdx}
      onChapterChange={setChapterIdx}
      practiceHref="#/lab/building-area"
      practiceLabel="校园建筑占地面积实操 →"
    />
  );
}
