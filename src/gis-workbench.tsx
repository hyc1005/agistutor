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

const PATHS = [
  { id: 'L1', d: 'M 40 120 L 160 120 L 210 150 L 360 150' },
  { id: 'L2', d: 'M 110 40 L 110 220' },
  { id: 'L3', d: 'M 210 60 L 210 200' },
] as const;

const AED_POINTS = [
  { id: 'P1', name: '北门 AED', x: 118, y: 78 },
  { id: 'P2', name: '食堂 AED', x: 310, y: 168 },
  { id: 'P3', name: '宿舍 AED', x: 126, y: 192 },
] as const;

const SOUTH_ZONE = 'M 40 140 L 380 140 L 380 230 L 40 230 Z';
const FLOOD_ZONE = 'M 60 100 L 220 90 L 240 200 L 80 210 Z';
const LANDUSE = 'M 50 40 L 360 40 L 360 130 L 50 130 Z';

function LegendSwatch({ color, label }: { color: string; label: string }) {
  return (
    <span>
      <i className="gis-legend-swatch" style={{ background: color }} aria-hidden="true" />
      {label}
    </span>
  );
}

function CampusBase({ fade = false }: { fade?: boolean }) {
  return (
    <g opacity={fade ? 0.35 : 1}>
      <rect x="24" y="24" width="372" height="220" rx="10" fill="var(--panel)" stroke="var(--line)" strokeWidth="1.2" />
      <text x="36" y="44" fontSize="13" fontWeight="700" fill="var(--gis-muted)">
        校园示意（教学数据）
      </text>
    </g>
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
  const [overlayOn, setOverlayOn] = useState(false);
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
    const b = BUILDINGS[0];
    const step = Math.max(4, cellM * 1.6);
    const cells: { x: number; y: number; s: number; mixed: boolean }[] = [];
    for (let y = b.y - 4; y < b.y + b.h + 4; y += step) {
      for (let x = b.x - 4; x < b.x + b.w + 4; x += step) {
        const cx = x + step / 2;
        const cy = y + step / 2;
        const inside = cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h;
        const nearEdge =
          Math.min(Math.abs(cx - b.x), Math.abs(cx - (b.x + b.w)), Math.abs(cy - b.y), Math.abs(cy - (b.y + b.h))) <
          step * 0.55;
        if (inside || nearEdge) cells.push({ x, y, s: step - 1.2, mixed: nearEdge && !inside ? true : nearEdge });
      }
    }
    return cells;
  }, [cellM]);

  const queryHits = useMemo(() => {
    return BUILDINGS.filter((b) => {
      const attrOk = b.area >= areaMin;
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      const inSouth = cy >= 140;
      const nearFlood = cx >= 60 && cx <= 240 && cy >= 90 && cy <= 210;
      if (pred === 'within') return attrOk && inSouth;
      if (pred === 'intersects') return attrOk && nearFlood;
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
            <svg viewBox="0 0 420 268" role="img" aria-label="GIS 五要素环绕空间数据枢纽的示意图">
              <CampusBase fade />
              {(
                [
                  ['hardware', 70, 70],
                  ['software', 210, 52],
                  ['people', 350, 70],
                  ['method', 120, 200],
                  ['data', 280, 200],
                ] as const
              ).map(([id, x, y]) => {
                const active = component === id;
                return (
                  <g
                    key={id}
                    opacity={active ? 1 : 0.45}
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      setComponent(id);
                      if (id !== 'data') setExploredComponent(true);
                    }}
                  >
                    <rect
                      x={x - 48}
                      y={y - 28}
                      width={96}
                      height={56}
                      rx={12}
                      fill={active ? 'var(--gis-fill)' : 'var(--gis-chip-bg)'}
                      stroke={active ? 'var(--gis-teal)' : 'var(--gis-chip-stroke)'}
                      strokeWidth={active ? 2.2 : 1.2}
                    />
                    <text x={x} y={y - 4} textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--gis-ink)">
                      {COMPONENTS[id].name}
                    </text>
                    <text x={x} y={y + 16} textAnchor="middle" fontSize="13" fill="var(--gis-muted)">
                      {COMPONENTS[id].role}
                    </text>
                  </g>
                );
              })}
              <path
                d="M 210 110 Q 210 140 210 160"
                stroke="var(--gis-teal)"
                strokeWidth="1.6"
                strokeDasharray="5 4"
                fill="none"
                opacity={component === 'data' ? 1 : 0.35}
              />
              <text x="210" y="248" textAnchor="middle" fontSize="13" fill="var(--gis-muted)">
                位置几何 ↔ 属性表 = 可查询对象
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
              {(geom === 'polygon' || showTopo) &&
                BUILDINGS.map((b) => (
                  <rect
                    key={b.id}
                    x={b.x}
                    y={b.y}
                    width={b.w}
                    height={b.h}
                    rx={4}
                    fill="var(--gis-fill)"
                    stroke="var(--gis-teal)"
                    strokeWidth={geom === 'polygon' ? 2 : 1}
                    opacity={geom === 'polygon' ? 1 : 0.35}
                  />
                ))}
              {(geom === 'line' || showTopo) &&
                PATHS.map((p) => (
                  <path
                    key={p.id}
                    d={p.d}
                    fill="none"
                    stroke="var(--gis-amber)"
                    strokeWidth={geom === 'line' ? 3.2 : 1.6}
                    strokeLinecap="round"
                    opacity={geom === 'line' ? 1 : 0.45}
                  />
                ))}
              {(geom === 'point' || showTopo) &&
                AED_POINTS.map((p) => (
                  <g key={p.id} opacity={geom === 'point' ? 1 : 0.55}>
                    <circle cx={p.x} cy={p.y} r={geom === 'point' ? 7 : 5} fill="var(--gis-rose)" />
                    <circle cx={p.x} cy={p.y} r={geom === 'point' ? 11 : 8} fill="none" stroke="var(--gis-rose)" strokeWidth="1.4" />
                  </g>
                ))}
              {showTopo && (
                <g>
                  <path d="M 150 84 L 188 118" stroke="var(--gis-violet)" strokeWidth="1.8" strokeDasharray="4 3" />
                  <text x="156" y="100" fontSize="13" fontWeight="700" fill="var(--gis-violet)">
                    邻接
                  </text>
                  <text x="168" y="136" fontSize="13" fontWeight="700" fill="var(--gis-amber)">
                    连通
                  </text>
                </g>
              )}
            </svg>
            <div className="gis-legend-row">
              <LegendSwatch color="var(--gis-rose)" label="点 · AED" />
              <LegendSwatch color="var(--gis-amber)" label="线 · 步道" />
              <LegendSwatch color="var(--gis-teal)" label="面 · 建筑" />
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
              <CampusBase />
              {rasterCells.map((c, i) => (
                <rect
                  key={i}
                  x={c.x}
                  y={c.y}
                  width={c.s}
                  height={c.s}
                  fill={c.mixed ? 'var(--gis-fill-amber)' : 'var(--gis-fill)'}
                  stroke="var(--gis-grid)"
                  strokeWidth="0.8"
                />
              ))}
              <rect
                x={BUILDINGS[0].x}
                y={BUILDINGS[0].y}
                width={BUILDINGS[0].w}
                height={BUILDINGS[0].h}
                fill="none"
                stroke="var(--gis-violet)"
                strokeWidth="2.4"
              />
              <text x="36" y="248" fontSize="13" fill="var(--gis-violet)" fontWeight="700">
                紫线 = 矢量边界
              </text>
              <text x="200" y="248" fontSize="13" fill="var(--gis-amber)" fontWeight="700">
                暖色格 = 混合像元
              </text>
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
            { label: '混合像元', value: String(rasterCells.filter((c) => c.mixed).length) },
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
                <path d={FLOOD_ZONE} fill="var(--gis-fill-rose)" stroke="var(--gis-rose)" strokeWidth="1.6" strokeDasharray="6 4" />
              )}
              {pred === 'nearby' && (
                <path
                  d="M 40 120 L 160 120 L 210 150 L 360 150"
                  fill="none"
                  stroke="var(--gis-amber)"
                  strokeWidth="14"
                  strokeOpacity="0.25"
                  strokeLinecap="round"
                />
              )}
              {BUILDINGS.map((b) => {
                const hit = queryHits.some((h) => h.id === b.id);
                return (
                  <rect
                    key={b.id}
                    className={hit ? 'gis-hit-row' : undefined}
                    x={b.x}
                    y={b.y}
                    width={b.w}
                    height={b.h}
                    rx={4}
                    fill={hit ? 'var(--gis-fill)' : 'transparent'}
                    stroke={hit ? 'var(--gis-hit)' : 'var(--gis-miss)'}
                    strokeWidth={hit ? 2.4 : 1.4}
                  />
                );
              })}
              <text x="36" y="248" fontSize="13" fontWeight="700" fill="var(--gis-ink)">
                {pred === 'within' ? '紫虚线 = 南区' : pred === 'intersects' ? '红虚线 = 积水区' : '暖色带 = 步道邻近带'}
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
                <path d={LANDUSE} fill="var(--gis-fill)" stroke="var(--gis-teal)" strokeWidth="1.6" opacity={0.85} />
              )}
              {showFlood && (
                <path d={FLOOD_ZONE} fill="var(--gis-fill-rose)" stroke="var(--gis-rose)" strokeWidth="1.8" opacity={0.9} />
              )}
              {showBuildings &&
                BUILDINGS.map((b) => {
                  const hit = overlayHits.some((h) => h.id === b.id);
                  return (
                    <rect
                      key={b.id}
                      x={b.x}
                      y={b.y}
                      width={b.w}
                      height={b.h}
                      rx={4}
                      fill={hit ? 'var(--gis-fill-amber)' : 'var(--panel)'}
                      stroke={hit ? 'var(--gis-amber)' : 'var(--gis-miss)'}
                      strokeWidth={hit ? 2.6 : 1.3}
                    />
                  );
                })}
              {overlayOn && overlayHits.length > 0 && (
                <text x="210" y="248" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--gis-amber)">
                  高亮 = 教学用地 ∩ 积水区上的建筑
                </text>
              )}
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
