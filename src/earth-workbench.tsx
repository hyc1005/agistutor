import { useEffect, useState, type KeyboardEvent } from 'react';
import { getAgentContext, setAgentActivity, updateAgentContext } from './agent-context';
import { OUTER_SPHERES, EARTH_LAYERS, ROCK_STATE_INFO } from './earth-content';
import { earthQuiz } from './earth-quiz';
import { EarthRockPreview } from './earth-rock-preview';
import { earthAge, timeSelection } from './earth-geologic-time';
import { EarthTimeGallery, EarthTimeScale } from './earth-time-gallery';
import {
  EarthCutaway3D,
  EarthTectonics3D,
  type EarthLayerId,
  type FeaturedQuake,
  type PlateBoundaryFilter,
  type SeismicDepthFilter,
} from './earth-3d';
import {
  getCachedEarthSeismicData,
  loadEarthSeismicData,
  summarizeQuakes,
  type QuakeTuple,
} from './earth-seismic-data';
import {
  OuterSpheresSim,
  ROCK_TRANSITIONS,
  RockCycleStage,
  SubductionSim,
  type OuterSphereId,
  type RockProcessId,
  type RockStateId,
  type TectonicSimMode,
} from './earth-interactive-stages';
import { tectonics, waterCycle } from './earth-model';
import { pickText, useLocale } from './i18n';
import { ChapterReadout, CourseChapterDeck, type CourseChapter } from './ui/CourseChapterDeck';
import { ExhibitFrame } from './ui/ExhibitFrame';
import { ExercismQuiz } from './ui/ExercismQuiz';
import { TactileSlider } from './ui/TactileSlider';
import './styles/stage-earth.css';
import './styles/earth-time.css';

export function EarthWorkbench() {
  const [locale] = useLocale();
  const [chapterIdx, setChapterIdx] = useState(0);

  // 01 · 外部圈层状态
  const [sphere, setSphere] = useState<OuterSphereId>('cycle');
  const [solarPower, setSolarPower] = useState(65);
  const [exploredOuter, setExploredOuter] = useState(false);

  // 02 · 内部圈层状态
  const [layer, setLayer] = useState<EarthLayerId>('crust');
  const [foundGutenberg, setFoundGutenberg] = useState(false);

  // 03 · 岩石圈物质循环分支状态机（含喷出/侵入与碎屑/碳酸盐原岩血统）
  const [rockState, setRockState] = useState<RockStateId>('magma');
  const [lastRockProcess, setLastRockProcess] = useState<RockProcessId | null>(null);
  const [rockHistory, setRockHistory] = useState<RockStateId[]>(['magma']);
  const [igneousMode, setIgneousMode] = useState<'basalt' | 'gabbro'>('basalt');
  const [carbonateProtolith, setCarbonateProtolith] = useState(false);
  const [didDirectMeta, setDidDirectMeta] = useState(false);

  // 04 · 板块俯冲与喜马拉雅造山状态（一级 3 场景直达 + 2025 USGS 真实震源深度筛选）
  const [plateScene, setPlateScene] = useState<'globe' | TectonicSimMode>('globe');
  const [boundaryFilter, setBoundaryFilter] = useState<PlateBoundaryFilter>('all');
  const [depthFilter, setDepthFilter] = useState<SeismicDepthFilter>('all');
  const [showBoundaries, setShowBoundaries] = useState(true);
  const [selectedQuake, setSelectedQuake] = useState<FeaturedQuake | null>(null);
  const [seismicQuakes, setSeismicQuakes] = useState<readonly QuakeTuple[]>(
    () => getCachedEarthSeismicData()?.usgs.quakes ?? [],
  );
  const [subductionPct, setSubductionPct] = useState(72);
  const [exploredPlates, setExploredPlates] = useState(false);

  useEffect(() => {
    if (chapterIdx !== 3 || seismicQuakes.length > 0) return;
    let alive = true;
    void loadEarthSeismicData().then(({ usgs }) => {
      if (alive) setSeismicQuakes(usgs.quakes);
    }).catch(() => {});
    return () => { alive = false; };
  }, [chapterIdx, seismicQuakes.length]);

  // 05 · ICS v2024/12 纵向国际地质年代表状态（默认选中寒武纪）
  const [eraId, setEraId] = useState('cambrian');
  const [exploredTime, setExploredTime] = useState(false);

  // 06 · 章节自测状态
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const activeSphere = OUTER_SPHERES.find((s) => s.id === sphere) ?? OUTER_SPHERES[0];
  const activeLayer = EARTH_LAYERS.find((l) => l.id === layer) ?? EARTH_LAYERS[0];
  const activeRock = ROCK_STATE_INFO[rockState];
  const validRockTransitions = ROCK_TRANSITIONS.filter((tr) => tr.from === rockState);
  const activeEra = timeSelection(eraId);
  const durationMa = Number(activeEra.baseMa) - activeEra.topMa;
  const durationLabel =
    durationMa < 10
      ? durationMa.toFixed(2)
      : Number(durationMa.toFixed(1)).toLocaleString();
  const selectEra = (id: string) => {
    setEraId(id);
    if (id !== eraId && !('members' in timeSelection(id))) setExploredTime(true);
  };

  // 06 章节自测题（严格 1-对-1 对应 01–05 节）
  const quizItems = earthQuiz(locale, setChapterIdx);
  const quizAnsweredCount = Object.keys(answers).length;
  const quizWrongIds = quizItems
    .filter((q) => answers[q.id] && answers[q.id] !== q.answer)
    .map((q) => q.id)
    .join(',');

  useEffect(() => {
    setAgentActivity('earth', {
      chapterIdx,
      sphere,
      sphereName: activeSphere.name,
      solarPower,
      layer,
      rockState,
      igneousMode,
      carbonateProtolith,
      plateScene,
      boundaryFilter,
      depthFilter,
      showBoundaries,
      subductionPct,
      selectedQuakeId: selectedQuake?.id ?? '',
      selectedQuakeSummary: selectedQuake
        ? `M${selectedQuake.mag.toFixed(1)} ${selectedQuake.placeZh} ${selectedQuake.depth}km`
        : '',
      eraId: activeEra.id,
      eraName: activeEra.subEra,
      quizAnsweredCount,
      quizWrongIds,
    });
  }, [
    chapterIdx,
    sphere,
    solarPower,
    layer,
    rockState,
    igneousMode,
    carbonateProtolith,
    plateScene,
    boundaryFilter,
    depthFilter,
    showBoundaries,
    subductionPct,
    selectedQuake,
    activeEra.id,
    quizAnsweredCount,
    quizWrongIds,
  ]);

  useEffect(() => {
    return () => {
      if (getAgentContext().courseId === 'earth') {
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

  const applyRockTransition = (process: RockProcessId, nextState: RockStateId) => {
    if (rockState === 'igneous' && nextState === 'metamorphic') setDidDirectMeta(true);
    // Clastic lithification from weathered sediment produces clastic (non-carbonate) sedimentary rock
    if (process === 'lithify') setCarbonateProtolith(false);
    if (rockState === 'igneous' && nextState === 'metamorphic') setCarbonateProtolith(false);
    setRockState(nextState);
    setLastRockProcess(process);
    setRockHistory((prev) => [...prev, nextState]);
  };

  const resetRockOrigin = (origin: RockStateId) => {
    setRockState(origin);
    setLastRockProcess(null);
    setRockHistory([origin]);
    setCarbonateProtolith(origin === 'sedimentary');
  };

  const selectLayer = (next: EarthLayerId) => {
    setLayer(next);
    if (next === 'gutenberg' || next === 'outer-core') setFoundGutenberg(true);
  };

  const onSvgLayerKey = (next: EarthLayerId) => (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      selectLayer(next);
    }
  };

  const { evapRate, snowlineM } = waterCycle(solarPower);
  const { slabDepthKm, volcProg, trenchDepthKm, upliftMeters, himalayaMa, fossilElevM, crustRootKm } = tectonics(subductionPct);
  const quakeStats = summarizeQuakes(seismicQuakes, boundaryFilter, depthFilter);
  const hasPlateFilters = depthFilter !== 'all' || boundaryFilter !== 'all' || !showBoundaries;

  const chapters: readonly CourseChapter[] = [
    /* ------------------------------ 01 外部圈层 ------------------------------ */
    {
      id: 'outer-spheres',
      code: '01',
      title: pickText(locale, '地球外部圈层', 'Outer Spheres'),
      mission: {
        prompt: pickText(
          locale,
          '调节太阳辐射，或选一个圈层看看水往哪里走。',
          'Adjust sunlight or select a sphere to trace the water.',
        ),
        done: exploredOuter,
        doneLabel: pickText(
          locale,
          '阳光让水蒸发，重力让水流回海洋。',
          'Sunlight drives evaporation. Gravity brings water back to the ocean.',
        ),
      },
      canvas: () => (
        <OuterSpheresSim
          activeSphere={sphere}
          solarPower={solarPower}
          onSelectSphere={(id) => {
            setSphere(id);
            setExploredOuter(true);
          }}
        />
      ),
      readout: () => (
        <ChapterReadout
          groupExplanation
          question={pickText(
            locale,
            '水如何连接大气、海洋、生物与岩石？',
            'How do air, oceans, life, and surface rock link into one dynamic system?',
          )}
          title={pickText(locale, activeSphere.name, activeSphere.enName)}
          tag={pickText(locale, activeSphere.driver, activeSphere.enDriver)}
          conclusion={pickText(locale, activeSphere.summary, activeSphere.enSummary)}
          steadyConclusion
          metrics={sphere === 'biosphere' ? [
            { label: '吸水部位', value: '根系' }, { label: '水汽出口', value: '叶片气孔' },
          ] : sphere === 'lithosphere' ? [
            { label: '下渗通道', value: '孔隙与裂隙' }, { label: '补给对象', value: '地下水' },
          ] : [
            { label: '模拟蒸发', value: evapRate + ' 千 km³/年' },
            sphere === 'atmosphere' ? { label: '主要天气层', value: activeSphere.range }
              : sphere === 'hydrosphere' ? { label: '回海路径', value: '地表与地下' }
              : { label: '高山雪线', value: snowlineM.toLocaleString() + ' m' },
          ]}
          controls={
              <TactileSlider
                label={pickText(locale, '太阳辐射强度', 'Solar Radiation Drive')}
                min={20}
                max={100}
                step={1}
                value={solarPower}
                valueText={`${solarPower}%`}
                onChange={(v) => {
                  setSolarPower(v);
                  setExploredOuter(true);
                }}
              />
          }
          extra={sphere === 'cycle' || sphere === 'hydrosphere' ? (
            <div className="earth-water-bar" aria-label={pickText(locale, '全球水体储量比例', 'Global water reservoir share')}>
              <div className="earth-water-bar-track">
                <span className="is-ocean" style={{ width: '96.5%' }} />
                <span className="is-saline" style={{ width: '1%' }} />
                <span className="is-fresh" style={{ width: '2.5%' }} />
              </div>
              <div className="earth-water-bar-meta">
                <span>{pickText(locale, '海洋 96.5%', 'Oceans 96.5%')}</span>
                <span>{pickText(locale, '其他咸水 1%', 'Other saline 1%')}</span>
                <span>{pickText(locale, '淡水 2.5%', 'Freshwater 2.5%')}</span>
              </div>
            </div>
          ) : undefined}
        />
      ),
    },

    /* ------------------------------ 02 内部圈层 ------------------------------ */
    {
      id: 'interior',
      code: '02',
      title: pickText(locale, '地球内部圈层', 'Earth’s Interior'),
      mission: {
        prompt: pickText(
          locale,
          '选中古登堡面或外核，看看横波在哪里消失。',
          'Select the Gutenberg boundary or outer core to trace S-waves.',
        ),
        done: foundGutenberg,
        doneLabel: pickText(
          locale,
          '横波无法穿过液态外核。',
          'S-waves cannot pass through the liquid outer core.',
        ),
      },
      canvas: () => (
        <ExhibitFrame
          code="02"
          title={pickText(locale, '地球内部圈层', 'Earth’s Interior')}
          meta={pickText(locale, '3D 剖切 · 圈层结构', '3D Cutaway · Internal Layers')}
          variant="globe"
        >
          <div className="earth-canvas-pane">
            <EarthCutaway3D activeLayer={layer} />
          </div>
        </ExhibitFrame>
      ),
      readout: () => (
        <ChapterReadout
          groupExplanation
          question={pickText(locale, '地震波怎样揭示地球内部的结构？', 'How do seismic waves reveal Earth’s hidden interior?')}
          title={pickText(locale, activeLayer.name, activeLayer.enName)}
          conclusion={pickText(locale, activeLayer.summary, activeLayer.enSummary)}
          steadyConclusion
          steadyMetrics
          metrics={[
            {
              label: pickText(locale, '深度 / 厚度', 'Depth / Thickness'),
              value: pickText(locale, activeLayer.depth, activeLayer.enDepth),
            },
            {
              label: pickText(locale, '物态', 'Physical State'),
              value: pickText(locale, activeLayer.state, activeLayer.enState),
            },
          ]}
          controls={
            <svg
              className="earth-depth-profile"
              viewBox="0 0 380 104"
              role="group"
              aria-label={pickText(locale, '地球径向深度剖面选择器', 'Radial Earth depth profile selector')}
            >
              <g className="earth-depth-hit" role="button" tabIndex={0} aria-pressed={layer === 'crust'} onClick={() => selectLayer('crust')} onKeyDown={onSvgLayerKey('crust')}>
                <rect className="earth-depth-band" x="12" y="30" width="44" height="42" rx="4" fill={layer === 'crust' ? 'var(--earth-crust)' : 'var(--earth-crust-muted)'} stroke={layer === 'crust' ? 'var(--ink)' : 'none'} strokeWidth="2" />
                <text x="34" y="56" textAnchor="middle" fontSize="13" fontWeight="700" fill={layer === 'crust' ? 'var(--earth-band-ink-light)' : 'var(--ink)'} pointerEvents="none">
                  {pickText(locale, '地壳', 'Crust')}
                </text>
              </g>
              <g className="earth-depth-hit" role="button" tabIndex={0} aria-pressed={layer === 'mantle'} onClick={() => selectLayer('mantle')} onKeyDown={onSvgLayerKey('mantle')}>
                <rect className="earth-depth-band" x="60" y="30" width="128" height="42" fill={layer === 'mantle' ? 'var(--earth-mantle)' : 'var(--earth-mantle-muted)'} stroke={layer === 'mantle' ? 'var(--ink)' : 'none'} strokeWidth="2" />
                <text x="124" y="56" textAnchor="middle" fontSize="13.5" fontWeight="700" fill={layer === 'mantle' ? 'var(--earth-band-ink-light)' : 'var(--ink)'} pointerEvents="none">
                  {pickText(locale, '地幔', 'Mantle')}
                </text>
              </g>
              <g className="earth-depth-hit" role="button" tabIndex={0} aria-pressed={layer === 'outer-core'} onClick={() => selectLayer('outer-core')} onKeyDown={onSvgLayerKey('outer-core')}>
                <rect className="earth-depth-band" x="192" y="30" width="94" height="42" fill={layer === 'outer-core' ? 'var(--earth-outer-core)' : 'var(--earth-outer-core-muted)'} stroke={layer === 'outer-core' ? 'var(--ink)' : 'none'} strokeWidth="2" />
                <text x="239" y="56" textAnchor="middle" fontSize="13" fontWeight="700" fill={layer === 'outer-core' ? 'var(--earth-band-ink-dark)' : 'var(--ink)'} pointerEvents="none">
                  {pickText(locale, '外核', 'Outer')}
                </text>
              </g>
              <g className="earth-depth-hit" role="button" tabIndex={0} aria-pressed={layer === 'inner-core'} onClick={() => selectLayer('inner-core')} onKeyDown={onSvgLayerKey('inner-core')}>
                <rect className="earth-depth-band" x="288" y="30" width="80" height="42" rx="4" fill={layer === 'inner-core' ? 'var(--earth-inner-core)' : 'var(--earth-inner-core-muted)'} stroke={layer === 'inner-core' ? 'var(--ink)' : 'none'} strokeWidth="2" />
                <text x="328" y="56" textAnchor="middle" fontSize="13" fontWeight="700" fill={layer === 'inner-core' ? 'var(--earth-band-ink-dark)' : 'var(--ink)'} pointerEvents="none">
                  {pickText(locale, '内核', 'Inner')}
                </text>
              </g>
              <g className="earth-depth-hit" role="button" tabIndex={0} aria-pressed={layer === 'moho'} onClick={() => selectLayer('moho')} onKeyDown={onSvgLayerKey('moho')}>
                <rect x="46" y="2" width="24" height="82" fill="transparent" pointerEvents="all" />
                <line x1="58" y1="22" x2="58" y2="82" stroke="var(--earth-moho)" strokeWidth={layer === 'moho' ? 3 : 2} />
                <text x="58" y="16" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--earth-moho)">
                  {pickText(locale, '莫霍面', 'Moho')}
                </text>
              </g>
              <g className="earth-depth-hit" role="button" tabIndex={0} aria-pressed={layer === 'gutenberg'} onClick={() => selectLayer('gutenberg')} onKeyDown={onSvgLayerKey('gutenberg')}>
                <rect x="178" y="2" width="24" height="82" fill="transparent" pointerEvents="all" />
                <line x1="190" y1="22" x2="190" y2="82" stroke="var(--earth-gutenberg)" strokeWidth={layer === 'gutenberg' ? 3 : 2} />
                <text x="190" y="16" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--earth-gutenberg)">
                  {pickText(locale, '古登堡面', 'Gutenberg')}
                </text>
              </g>
              <text x="12" y="98" fontSize="13" fontFamily="var(--mono)" fill="var(--muted)">0</text>
              <text x="58" y="98" textAnchor="middle" fontSize="13" fontFamily="var(--mono)" fill="var(--earth-moho)">33</text>
              <text x="190" y="98" textAnchor="middle" fontSize="13" fontFamily="var(--mono)" fill="var(--earth-gutenberg)">2891</text>
              <text x="288" y="98" textAnchor="middle" fontSize="13" fontFamily="var(--mono)" fill="var(--muted)">5150</text>
              <text x="368" y="98" textAnchor="end" fontSize="13" fontFamily="var(--mono)" fill="var(--muted)">6371</text>
              <text x="368" y="16" textAnchor="end" fontSize="13" fill="var(--muted)">深度 km</text>
            </svg>
          }
          extra={layer === 'outer-core' || layer === 'gutenberg' ? (
            <p className="earth-evidence"><strong>地震学证据</strong>横波无法穿过液态外核，纵波进入外核时速度骤降。</p>
          ) : undefined}
        />
      ),
    },

    /* ------------------------- 03 岩浆与三大岩转化 ------------------------- */
    {
      id: 'rocks',
      code: '03',
      title: pickText(locale, '岩浆与三大岩转化', 'Rock Cycle'),
      mission: {
        prompt: pickText(
          locale,
          '让岩浆岩直接变成变质岩。',
          'Turn igneous rock directly into metamorphic rock.',
        ),
        done: didDirectMeta,
        doneLabel: pickText(
          locale,
          '岩浆岩可以跳过沉积阶段，直接变质。',
          'Igneous rock can change without first becoming sediment.',
        ),
      },
      canvas: () => (
        <RockCycleStage
          currentState={rockState}
          lastProcess={lastRockProcess}
          history={rockHistory}
          carbonateProtolith={carbonateProtolith}
          onApplyTransition={applyRockTransition}
          onSelectState={resetRockOrigin}
        />
      ),
      readout: () => (
        <ChapterReadout
          groupExplanation
          question={pickText(
            locale,
            '岩浆岩能直接变质吗？',
            'Must every rock follow a rigid one-way Igneous → Sedimentary → Metamorphic loop?',
          )}
          title={pickText(locale, activeRock.title, activeRock.enTitle)}
          conclusion={pickText(locale, activeRock.summary, activeRock.enSummary)}
          steadyConclusion
          controls={
            <div className="chapter-readout-buttons earth-rock-actions" role="group" aria-label={pickText(locale, '选择下一步地质作用', 'Choose next geological process')}>
              {validRockTransitions.map((tr) => (
                <button
                  key={`${tr.from}-${tr.process}-${tr.to}`}
                  type="button"
                  className="button compact"
                  onClick={() => applyRockTransition(tr.process, tr.to)}
                >
                  {pickText(locale, tr.label, tr.enLabel)} →
                </button>
              ))}
              <button
                type="button"
                className="button compact earth-rock-reset"
                disabled={rockHistory.length <= 1 && rockState === 'magma'}
                onClick={() => resetRockOrigin('magma')}
              >
                {pickText(locale, '重置', 'Reset')}
              </button>
            </div>
          }
          extra={
            <>
              <EarthRockPreview
                rockState={rockState}
                igneousMode={igneousMode}
                setIgneousMode={setIgneousMode}
                carbonateProtolith={carbonateProtolith}
                setCarbonateProtolith={setCarbonateProtolith}
              />
            </>
          }
        />
      ),
    },

    /* --------------------------- 04 板块俯冲与动力 --------------------------- */
    {
      id: 'plates',
      code: '04',
      title: pickText(locale, '板块俯冲与动力', 'Plate Subduction'),
      mission: {
        prompt: pickText(
          locale,
          '选择安第斯或喜马拉雅，观察山脉怎样形成。',
          'Select the Andes or Himalayas to see how mountains form.',
        ),
        done: exploredPlates,
        doneLabel: pickText(
          locale,
          '安第斯山脉源于洋陆俯冲，喜马拉雅山脉源于大陆碰撞。',
          'Subduction formed the Andes. Continental collision formed the Himalayas.',
        ),
      },
      canvas: () =>
        plateScene === 'globe' ? (
          <ExhibitFrame
            code="04"
            title={pickText(locale, '全球地震带与板块边界', 'Global Seismicity & Plate Margins')}
            meta={pickText(locale, 'USGS 2025 (M≥5) · PB2002', 'USGS 2025 (M≥5) · PB2002')}
            variant="globe"
          >
            <div className="earth-canvas-pane">
              <EarthTectonics3D
                boundaryFilter={boundaryFilter}
                depthFilter={depthFilter}
                showBoundaries={showBoundaries}
                selectedQuake={selectedQuake}
                onSelectQuake={setSelectedQuake}
              />
            </div>
          </ExhibitFrame>
        ) : (
          <SubductionSim mode={plateScene} subductionPct={subductionPct} />
        ),
      readout: () => (
        <ChapterReadout
          groupExplanation
          question={pickText(
            locale,
            '板块运动怎样塑造地表？',
            'Why do earthquakes cluster in narrow belts, and how do subduction and collision sculpt Earth’s relief?',
          )}
          title={
            plateScene === 'globe'
              ? pickText(locale, '全球地震分布', 'Global Seismicity & Plate Margins')
              : plateScene === 'subduction'
                ? pickText(locale, '安第斯洋陆俯冲', 'Andean Oceanic Subduction')
                : pickText(locale, '喜马拉雅碰撞造山', 'Himalayan 70 Ma Collision')
          }
          conclusion={
            plateScene === 'globe'
              ? depthFilter === 'deep'
                ? pickText(
                    locale,
                    '深源地震集中在俯冲带。洋中脊附近的地震通常很浅。',
                    'Deep earthquakes (≥300 km) cluster exclusively along convergent subduction zones; hot, thin mid-ocean ridges produce none.',
                  )
                : depthFilter === 'intermediate'
                  ? pickText(
                      locale,
                      '中源地震沿下沉的板片分布，勾勒出倾斜的贝尼奥夫带。',
                      'Intermediate quakes (70–300 km) trace cold oceanic slabs descending into the mantle along Wadati–Benioff zones.',
                    )
                  : pickText(
                      locale,
                      '地震多沿板块边界分布。洋中脊以浅源地震为主，俯冲带还会发生深源地震。',
                      'The 2,129 real M≥5 earthquakes in 2025 cluster tightly along plate margins (85.6% shallow); filter by depth to isolate subduction.',
                    )
              : plateScene === 'subduction'
                ? pickText(
                    locale,
                    '大洋板块向下弯曲，形成海沟。板片释放的水促使上方地幔部分熔融，岩浆上升形成火山弧。',
                    'A cold oceanic slab bends into the mantle, deepening the trench and triggering flux melting beneath the volcanic arc.',
                  )
                : pickText(
                    locale,
                    '印度板块向北移动，特提斯洋逐渐闭合。大陆碰撞使地壳增厚，古海底的菊石化石也随之升高。',
                    'From 70 Ma to present, Tethys closure thickens continental crust and uplifts marine ammonite beds to alpine peaks.',
                  )
          }
          steadyConclusion
          metrics={
            plateScene === 'subduction'
              ? [
                  { label: pickText(locale, '海沟深度', 'Trench Depth'), value: `-${trenchDepthKm} km` },
                  { label: pickText(locale, '造山抬升', 'Arc Uplift'), value: `+${upliftMeters.toLocaleString()} m` },
                  {
                    label: pickText(locale, '火山弧', 'Volcanic Arc'),
                    value:
                      volcProg < 0.1
                        ? pickText(locale, '尚未触发', 'Dormant')
                        : volcProg < 0.5
                          ? pickText(locale, '岩浆上涌', 'Magma Rising')
                          : pickText(locale, '高耸喷发', 'Active Arc'),
                  },
                ]
              : plateScene === 'collision'
                ? [
                    {
                      label: pickText(locale, '地质时钟', 'Geologic Clock'),
                      value: himalayaMa === 0 ? pickText(locale, '0 Ma（今日）', '0 Ma (Present)') : `${himalayaMa} Ma`,
                    },
                    {
                      label: pickText(locale, '菊石海拔', 'Ammonite Elev.'),
                      value: fossilElevM >= 0 ? `+${fossilElevM.toLocaleString()} m` : `${fossilElevM.toLocaleString()} m`,
                    },
                    { label: pickText(locale, '地壳厚度', 'Crustal Root'), value: `${crustRootKm} km` },
                  ]
                : quakeStats.total > 0
                  ? [
                      {
                        label: pickText(locale, '2025 震次', '2025 Quakes'),
                        value: `${quakeStats.count.toLocaleString()} 次`,
                      },
                      {
                        label:
                          depthFilter === 'all'
                            ? pickText(locale, '浅源占比', 'Shallow Share')
                            : pickText(locale, '当前占比', 'Filter Share'),
                        value:
                          depthFilter === 'all'
                            ? `${quakeStats.shallowSharePct.toFixed(1)}%`
                            : `${quakeStats.sharePct.toFixed(1)}%`,
                      },
                      {
                        label: pickText(locale, '最强 / 最深', 'Max Mag / Depth'),
                        value: quakeStats.count > 0 ? `M${quakeStats.maxMag.toFixed(1)} · ${Math.round(quakeStats.maxDepthKm)} km` : '—',
                      },
                    ]
                  : undefined
          }
          controls={
            <>
              <div className="chapter-readout-buttons" role="group" aria-label={pickText(locale, '切换构造场景', 'Switch tectonic scene')}>
                {(
                  [
                    ['globe', pickText(locale, '全球地震带', 'Global Quakes')],
                    ['subduction', pickText(locale, '安第斯俯冲', 'Andean Subduction')],
                    ['collision', pickText(locale, '喜马拉雅碰撞', 'Himalayan Collision')],
                  ] as const
                ).map(([sceneId, label]) => (
                  <button
                    key={sceneId}
                    type="button"
                    className="button compact"
                    aria-pressed={plateScene === sceneId}
                    onClick={() => {
                      setPlateScene(sceneId);
                      if (sceneId !== 'globe') setExploredPlates(true);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {plateScene === 'globe' ? (
                <details className="earth-filters">
                  <summary>{pickText(locale, '按边界与震源深度筛选', 'Filter by margin & depth')}
                    {hasPlateFilters && pickText(locale, ' · 已调整', ' · Modified')}
                  </summary>
                  <div className="chapter-readout-buttons" role="group" aria-label={pickText(locale, '按板块边界类型高亮', 'Highlight by plate boundary type')}>
                    {(
                      [
                        ['all', pickText(locale, '全部边界', 'All Margins')],
                        ['subduction', pickText(locale, '汇聚俯冲带', 'Convergent')],
                        ['ridge', pickText(locale, '离散生长带', 'Divergent')],
                        ['transform', pickText(locale, '转换断层带', 'Transform')],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        className="button compact"
                        aria-pressed={boundaryFilter === key}
                        onClick={() => {
                          setBoundaryFilter(key);
                          setSelectedQuake(null);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="chapter-readout-buttons" role="group" aria-label={pickText(locale, '按震源深度筛选', 'Filter by focal depth')}>
                    {(
                      [
                        ['all', pickText(locale, '全部深度', 'All Depths')],
                        ['shallow', pickText(locale, '浅源 <70', 'Shallow')],
                        ['intermediate', pickText(locale, '中源', 'Mid')],
                        ['deep', pickText(locale, '深源 ≥300', 'Deep ≥300')],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        className="button compact"
                        aria-pressed={depthFilter === key}
                        onClick={() => {
                          setDepthFilter(key);
                          setSelectedQuake(null);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="button compact"
                      onClick={() => {
                        setShowBoundaries((v) => !v);
                      }}
                    >
                      {showBoundaries
                        ? pickText(locale, '隐藏边界线', 'Hide boundaries')
                        : pickText(locale, '显示边界线', 'Show boundaries')}
                    </button>
                    {hasPlateFilters && (
                      <button
                        type="button"
                        className="button compact"
                        onClick={() => {
                          setBoundaryFilter('all');
                          setDepthFilter('all');
                          setShowBoundaries(true);
                          setSelectedQuake(null);
                        }}
                      >
                        {pickText(locale, '重置筛选', 'Reset filters')}
                      </button>
                    )}
                  </div>
                </details>
              ) : (
                <TactileSlider
                  label={
                    plateScene === 'subduction'
                      ? pickText(locale, '俯冲深度', 'Subducting Slab Depth')
                      : pickText(locale, '距今', 'Geologic Clock (70 Ma → 0 Ma)')
                  }
                  min={10}
                  max={100}
                  step={1}
                  value={subductionPct}
                  valueText={
                    plateScene === 'subduction'
                      ? `${slabDepthKm} km`
                      : himalayaMa === 0
                        ? pickText(locale, '今日', 'Present')
                        : `${himalayaMa} Ma`
                  }
                  onChange={(v) => {
                    setSubductionPct(v);
                    setExploredPlates(true);
                  }}
                />
              )}
            </>
          }
          extra={
            plateScene === 'globe' ? (
              <div className="earth-quake-legend" aria-hidden="true">
                <span><i className="is-shallow" />{pickText(locale, '浅源 <70 km', 'Shallow <70')}</span>
                <span><i className="is-mid" />{pickText(locale, '中源 70–300', 'Mid 70–300')}</span>
                <span><i className="is-deep" />{pickText(locale, '深源 ≥300 km', 'Deep ≥300')}</span>
              </div>
            ) : undefined
          }
        />
      ),
    },

    /* --------------------------- 05 交互式国际地质年代表 --------------------------- */
    {
      id: 'geologic-time',
      code: '05',
      title: pickText(locale, '地质年代', 'Geologic Time'),
      mission: {
        prompt: pickText(
          locale,
          '选一个纪，看看当时有哪些生物。',
          'Choose a period to see what lived then.',
        ),
        done: exploredTime,
        doneLabel: pickText(
          locale,
          '已查看不同时期的古环境。',
          'You explored another period.',
        ),
      },
      canvas: () => <EarthTimeGallery active={activeEra} select={selectEra} />,
      readout: () => (
        <ChapterReadout
          groupExplanation
          question={pickText(
            locale,
            '这段时期占地球历史的多少？',
            'How is Earth’s 4.56-billion-year history divided into eons, eras, and periods?',
          )}
          title={pickText(locale, activeEra.subEra, activeEra.enSubEra)}
          conclusion={pickText(locale, activeEra.summary, activeEra.enSummary)}
          steadyConclusion
          metrics={[
            { label: pickText(locale, '持续时间', 'Duration'), value: durationLabel + pickText(locale, ' 百万年', ' Myr') },
            { label: pickText(locale, '占地球历史', 'Share of Earth history'), value: (durationMa / earthAge * 100).toFixed(2) + '%' },
          ]}
          extra={<EarthTimeScale active={activeEra} select={selectEra} />}
        />
      ),
    },

    /* ------------------------------ 06 章节自测 ------------------------------ */
    {
      id: 'quiz',
      code: '06',
      title: pickText(locale, '章节自测', 'Self-Check'),
      render: () => (
        <ExercismQuiz
          items={quizItems}
          answers={answers}
          onAnswer={(qId, choiceId) => setAnswers((prev) => ({ ...prev, [qId]: choiceId }))}
          onReset={() => setAnswers({})}
          practiceHref="#/"
          practiceLabel={pickText(locale, '返回课程路线 →', 'Back to Roadmap →')}
        />
      ),
    },
  ];

  return (
    <CourseChapterDeck
      courseId="earth"
      chapters={chapters}
      activeIndex={chapterIdx}
      onChapterChange={setChapterIdx}
      practiceHref="#/"
      practiceLabel={pickText(locale, '返回课程路线 →', 'Back to Roadmap →')}
    />
  );
}
