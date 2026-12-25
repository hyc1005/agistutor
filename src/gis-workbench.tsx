import { useEffect, useMemo, useState } from 'react';
import { getAgentContext, setAgentActivity, updateAgentContext } from './agent-context';
import { gisQuiz } from './gis-quiz';
import { ChapterReadout, CourseChapterDeck, type CourseChapter } from './ui/CourseChapterDeck';
import { ExercismQuiz } from './ui/ExercismQuiz';
import { ExhibitFrame } from './ui/ExhibitFrame';
import { TactileSlider } from './ui/TactileSlider';
import {
  CampusArea,
  CampusBuildingShape,
  CampusDiorama,
  CampusDot,
  CampusLabel,
  CampusPath,
  CampusPoly,
  iso,
} from './gis-campus-scene';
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
// 05 积水区：上边落到图书馆底边之下，再在图书馆与教学楼 A 之间抬起，边界不穿过图书馆。
const FLOOD_ZONE = 'M 56 116 L 168 116 L 168 92 L 246 92 L 246 214 L 70 214 Z';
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

const MINI_BUILDINGS = [
  { id: 'B1', name: '图书馆', x: 20, y: 40, w: 70, h: 42, area: 4056 },
  { id: 'B2', name: '教学楼 A', x: 112, y: 104, w: 66, h: 40, area: 2816 },
  { id: 'B5', name: '实验楼', x: 182, y: 108, w: 56, h: 36, area: 2160 },
  { id: 'B4', name: '宿舍楼', x: 22, y: 160, w: 64, h: 42, area: 2688 },
  { id: 'B3', name: '食堂', x: 150, y: 168, w: 72, h: 40, area: 2800 },
] as const;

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


function AttributeSheet({ component }: { component: GisComponent }) {
  return (
    <div className="gis-sheet" aria-label="属性表与图书馆位置绑定">
      {component !== 'people' && <span className="gis-sheet-same">同一对象</span>}
      <table>
        <caption>属性 · 建筑表</caption>
        <thead>
          <tr><th>ID</th><th>名称</th><th>面积 m²</th></tr>
        </thead>
        <tbody>
          {BUILDINGS.map((b) => {
            const focus = b.id === 'B1';
            const queried = component === 'software' && b.area >= 2800;
            return (
              <tr key={b.id} className={focus || queried ? 'is-hit' : undefined}>
                <td>{b.id}</td>
                <td>{b.name}</td>
                <td>{b.area}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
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
        <ExhibitFrame
          code="01"
          title="GIS 五要素"
          meta="组成 · 空间数据枢纽"
          variant="diorama"
          footer={
            <div className="chapter-readout-buttons gis-modes" role="group" aria-label="切换 GIS 组成">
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
        >
          <CampusDiorama
            overlay={<AttributeSheet component={component} />}
            meterValue="5"
            meterUnit=" 栋"
            meterLabel="校园建筑 · 教学数据"
            caption={
              component === 'hardware'
                ? '硬件：测点把实地位置采集为坐标'
                : component === 'software'
                  ? '软件：按面积 ≥ 2800 查询位置与记录'
                  : component === 'people'
                    ? '人员：提出问题，并判读查询结果'
                    : component === 'method'
                      ? '方法：坐标基准 → 数据模型 → 查询规则'
                      : '数据：位置（几何）↔ 属性（表格）绑定'
            }
          >
            {MINI_BUILDINGS.map((b) => {
              const src = BUILDINGS.find((item) => item.id === b.id) ?? BUILDINGS[0];
              const focus = b.id === 'B1';
              const queried = component === 'software' && src.area >= 2800;
              return (
                <CampusBuildingShape
                  key={b.id}
                  b={src}
                  label={src.name}
                  fill={focus || queried ? 'var(--gis-roof)' : undefined}
                  stroke={focus || queried ? 'var(--gis-teal)' : undefined}
                  strokeWidth={focus || queried ? 2.6 : 1.1}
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
              ).map(([x, y], i) => <CampusDot key={i} x={x} y={y} r={5} fill="var(--gis-sky)" ring />)}
            {component === 'people' && <CampusLabel x={210} y={18} text="哪些楼面积 ≥ 2800？" fill="var(--gis-violet)" />}

          </CampusDiorama>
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
        <ExhibitFrame
          code="02"
          title="点 · 线 · 面"
          meta="矢量 · 拓扑示意"
          variant="diorama"
          footer={
            <div className="chapter-readout-buttons gis-modes" role="group" aria-label="切换矢量几何类型">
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
              <button
                type="button"
                className="button compact"
                aria-pressed={showTopo}
                onClick={() => setShowTopo((v) => !v)}
              >
                {showTopo ? '隐藏拓扑示意' : '显示拓扑示意'}
              </button>
            </div>
          }
        >
          <CampusDiorama
            meterValue={geom === 'point' ? String(AED_POINTS.length) : geom === 'line' ? String(PATHS.length) : String(BUILDINGS.length)}
            meterUnit={geom === 'point' ? ' 点' : geom === 'line' ? ' 线' : ' 面'}
            meterLabel={geom === 'point' ? 'AED 点要素' : geom === 'line' ? '步道线要素' : '建筑面要素'}
            caption={showTopo ? '拓扑：邻接看共边，连通看节点是否接上' : '点记位置 · 线记走向 · 面记占地'}
          >
            {PATHS.map((p) => (
              <CampusPath
                key={p.id}
                d={p.d}
                stroke="var(--gis-amber)"
                width={geom === 'line' ? 7 : 3}
                opacity={geom === 'line' ? 0.95 : showTopo ? 0.55 : 0.0}
              />
            ))}
            {BUILDINGS.map((b) => (
              <CampusBuildingShape
                key={b.id}
                b={b}
                label={geom === 'polygon' ? b.name : undefined}
                fill={geom === 'polygon' ? undefined : 'color-mix(in srgb, var(--gis-roof) 55%, var(--gis-lawn))'}
                stroke={geom === 'polygon' ? 'var(--gis-teal)' : undefined}
                strokeWidth={geom === 'polygon' ? 2.4 : 1}
                opacity={geom === 'polygon' ? 1 : showTopo ? 0.78 : 0.62}
                dim={geom !== 'polygon'}
              />
            ))}
            {AED_POINTS.map((p) => (
              <CampusDot
                key={p.id}
                x={p.x}
                y={p.y}
                r={geom === 'point' ? 7 : 4.5}
                fill="var(--gis-rose)"
                ring={geom === 'point'}
              />
            ))}
            {geom === 'point' &&
              AED_POINTS.map((p) => (
                <CampusLabel
                  key={p.id}
                  x={p.id === 'P2' ? p.x + 18 : p.x - 8}
                  y={p.y - 16}
                  text={p.name}
                  fill="var(--gis-rose)"
                />
              ))}
            {geom === 'line' && (
              <>
                <CampusLabel x={250} y={168} text="L1 东西步道" fill="var(--gis-amber)" />
                <CampusLabel x={28} y={70} text="L2 西侧步道" fill="var(--gis-amber)" anchor="start" />
                <CampusLabel x={186} y={28} text="L3 中央步道" fill="var(--gis-amber)" anchor="start" />
              </>
            )}
            {showTopo && (
              <>
                <CampusLabel x={168} y={78} text="邻接" fill="var(--gis-violet)" />
                <CampusLabel x={70} y={150} text="连通" fill="var(--gis-amber)" />
              </>
            )}
          </CampusDiorama>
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
          <CampusDiorama
            meterValue={String(cellM)}
            meterUnit=" m"
            meterLabel="像元边长"
            caption={`混合像元 ${rasterCells.filter((c) => c.kind === 'mixed').length} 格 · 约 ${rasterCells.length} 格`}
          >
            {rasterCells.map((c, i) => (
              <CampusPoly
                key={i}
                points={[
                  [c.x, c.y],
                  [c.x + c.s, c.y],
                  [c.x + c.s, c.y + c.s],
                  [c.x, c.y + c.s],
                ]}
                fill={c.kind === 'mixed' ? 'var(--gis-cell-mixed)' : c.kind === 'in' ? 'var(--gis-cell-in)' : 'rgba(255,255,255,0.08)'}
                stroke="var(--gis-grid)"
                width={1}
                opacity={0.92}
              />
            ))}
            <CampusPoly
              points={RASTER_POLY}
              fill="none"
              stroke="var(--gis-violet)"
              width={3}
            />
            <CampusLabel x={210} y={128} text="图书馆" fill="var(--gis-plate-ink)" />
            <CampusLabel x={210} y={150} text="矢量边界" fill="var(--gis-violet)" />
          </CampusDiorama>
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
          <CampusDiorama
            meterValue={String(queryHits.length)}
            meterUnit={` / ${BUILDINGS.length}`}
            meterLabel="命中建筑"
            caption={pred === 'within' ? '紫虚线 = 南区' : pred === 'intersects' ? '红虚线 = 积水区' : '暖色带 = 步道邻近带'}
          >
            {pred === 'within' && (
              <CampusArea d={SOUTH_ZONE} fill="var(--gis-fill-violet)" stroke="var(--gis-violet)" width={2} dash="7 5" />
            )}
            {pred === 'intersects' && (
              <CampusArea d={QUERY_FLOOD_ZONE} fill="var(--gis-fill-rose)" stroke="var(--gis-rose)" width={2} dash="7 5" />
            )}
            {pred === 'nearby' && (
              <CampusPath d="M 40 120 L 160 120 L 210 150 L 360 150" stroke="var(--gis-amber)" width={22} opacity={0.38} />
            )}
            {BUILDINGS.map((b) => {
              const hit = queryHits.some((h) => h.id === b.id);
              return (
                <CampusBuildingShape
                  key={b.id}
                  b={b}
                  label={b.name}
                  sub={hit ? '✓ 命中' : '未命中'}
                  stroke={hit ? 'var(--gis-hit)' : 'var(--gis-miss)'}
                  strokeWidth={hit ? 2.8 : 1.4}
                  dashed={!hit}
                  labelFill={hit ? 'var(--gis-plate-ink)' : 'var(--gis-plate-muted)'}
                  opacity={hit ? 1 : 0.78}
                />
              );
            })}
          </CampusDiorama>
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
          <CampusDiorama
            meterValue={overlayOn ? String(overlayHits.length) : '—'}
            meterUnit={overlayOn ? ' 栋' : undefined}
            meterLabel={overlayOn ? '叠加命中' : '尚未求交'}
            caption={
              overlayOn
                ? `高亮 = 教学用地 ∩ 积水区上的建筑（${overlayHits.length} 栋）`
                : '三层叠置中，尚未执行求交'
            }
          >
            {showLanduse && (
              <CampusArea d={LANDUSE} fill="var(--gis-fill)" stroke="var(--gis-teal)" width={2} opacity={0.85} />
            )}
            {showFlood && (
              <CampusArea d={FLOOD_ZONE} fill="var(--gis-fill-rose)" stroke="var(--gis-rose)" width={2.2} opacity={0.9} />
            )}
            {showLanduse && <CampusLabel x={300} y={18} text="教学用地" fill="var(--gis-teal)" />}
            {showFlood && <CampusLabel x={292} y={248} text="积水风险区" fill="var(--gis-rose)" />}
            {showBuildings &&
              BUILDINGS.map((b) => {
                const hit = overlayHits.some((h) => h.id === b.id);
                return (
                  <CampusBuildingShape
                    key={b.id}
                    b={b}
                    label={b.name}
                    sub={hit ? '叠加命中' : undefined}
                    fill={hit ? 'var(--gis-roof)' : undefined}
                    stroke={hit ? 'var(--gis-amber)' : undefined}
                    strokeWidth={hit ? 3 : 1.1}
                  />
                );
              })}
          </CampusDiorama>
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
