import { useState } from 'react';
import { assetUrl } from './base-url';
import { SurveyStage } from './stage-survey';
import { CourseChapterDeck, type CourseChapter } from './ui/CourseChapterDeck';
import { ExercismQuiz } from './ui/ExercismQuiz';
import { TactileSlider } from './ui/TactileSlider';
import './styles/stage-survey.css';

type HeightFocus = 'elevation' | 'diff' | 'building';

const HEIGHT_INFO: Record<
  HeightFocus,
  {
    name: string;
    formula: string;
    datum: string;
    summary: string;
  }
> = {
  elevation: {
    name: 'A 点高程',
    formula: 'H_A = 100.000 m',
    datum: '大地水准面（0 m）',
    summary: '从海平面基准垂直向上量到地面的高度。报数须带基准名（如 1985 国家高程基准）。',
  },
  diff: {
    name: '高差 Δh',
    formula: 'Δh_AB = H_B − H_A',
    datum: '正上坡 · 负下坡',
    summary: '两点间的相对高度差。水准仪读不出海拔，外业实际测的就是 Δh。',
  },
  building: {
    name: '建筑楼高',
    formula: 'h_楼 = H_屋顶 − H_地坪',
    datum: '建筑室外地坪',
    summary: '从建筑自身地面到屋顶的净高，与海拔无关；建模时别和地面高程混填。',
  },
};

const CLOSURE_TOLERANCE_MM = 10;
const BASE_LEGS_M = [1.420, -0.680, 0.910, -1.650] as const; // True closed loop sums to 0.000 m

const SURVEY_QUIZ = [
  {
    id: 'closure-calc',
    prompt: '1. 从已知点 A（100.000 m）出发绕一圈测回 A，算出来是 100.024 m（容差 ±10 mm）。这组数据能用吗？',
    choices: [
      { id: 'pass', label: '闭合差 +24 mm，误差不大，直接入库' },
      { id: 'fail', label: '闭合差 +24 mm，超出 ±10 mm 容差，须查错复测' },
      { id: 'neg', label: '闭合差 −24 mm，手工减掉 24 mm 即可平差' },
    ],
    answer: 'fail',
    explain: 'f_h = 100.024 − 100.000 = +24 mm，超过 ±10 mm 限差，不能直接平差，须查错重测。',
  },
  {
    id: 'rod-tilt',
    prompt: '2. 某一站望远镜调得很清楚，但读数比真实值偏大 +34 mm，最可能是什么原因？',
    choices: [
      { id: 'tilt', label: '水准尺歪了没扶直（读数按 1 / cosθ 变大）' },
      { id: 'datum', label: '海平面高程基准临时变了' },
      { id: 'unit', label: '水准尺刻度从上往下递增' },
    ],
    answer: 'tilt',
    explain: '尺歪时视线截到的斜长 s = r₀ / cosθ 恒大于垂直读数 r₀，读数必然偏大。',
  },
  {
    id: 'tp-move',
    prompt: '3. 第一站读完转点 TP 前视、搬仪器去第二站时，跑尺员把尺子挪到旁边更平的地上。会怎样？',
    choices: [
      { id: 'fine', label: '站稳了，第二站读数会更准' },
      { id: 'broken', label: '转点地面高程变了，两站高程接不上，必须重测' },
      { id: 'auto', label: '手簿 Σ后视 − Σ前视 会自动把偏差抵消' },
    ],
    answer: 'broken',
    explain: '转点 TP 是前后两站唯一的公共点，搬站时脚底不能动；一挪位，高程基准就断了。',
  },
  {
    id: 'slope-dist',
    prompt: '4. 在 20° 斜坡上拉皮尺量得斜距 100.0 m，画到地形图上的水平距离是多少？',
    choices: [
      { id: 'same', label: '仍是 100.0 m，图上按实量坡长画' },
      { id: 'cos', label: '约 94.0 m（100 × cos 20°），地图统一画水平投影距离' },
      { id: 'sin', label: '约 34.2 m（100 × sin 20°）' },
    ],
    answer: 'cos',
    explain: '图上画水平投影距 D = S · cos 20° ≈ 94.0 m；100 × sin 20° ≈ 34.2 m 是高差 Δh。',
  },
] as const;

export function SurveyWorkbench() {
  // 01 Heights state
  const [heightFocus, setHeightFocus] = useState<HeightFocus>('elevation');
  const activeHeight = HEIGHT_INFO[heightFocus];
  const heightOp = (key: HeightFocus) => (heightFocus === key ? 1 : 0.25);

  // 02 Slope & Coords state
  const [slopeTab, setSlopeTab] = useState<'slope' | 'coords'>('slope');
  const [slopeDeg, setSlopeDeg] = useState(18);
  const rad = (slopeDeg * Math.PI) / 180;
  const slopeDist = 100;
  const horizDist = slopeDist * Math.cos(rad);
  const deltaH = slopeDist * Math.sin(rad);
  const endX = 48 + horizDist * 2.4;
  const endY = 152 - deltaH * 2.4;

  // 04 Closure adjustment state
  const [errMm, setErrMm] = useState(8);
  const [adjusted, setAdjusted] = useState(false);
  const withinTol = Math.abs(errMm) <= CLOSURE_TOLERANCE_MM;
  const obsLegsM = [
    BASE_LEGS_M[0],
    BASE_LEGS_M[1],
    BASE_LEGS_M[2] + errMm / 1000,
    BASE_LEGS_M[3],
  ];
  const corrPerLegMm = -errMm / 4;
  const finalLegsM = adjusted && withinTol
    ? obsLegsM.map((v) => v + corrPerLegMm / 1000)
    : obsLegsM;
  const tp1H = 100 + finalLegsM[0];
  const tp2H = tp1H + finalLegsM[1];
  const tp3H = tp2H + finalLegsM[2];
  const backAH = tp3H + finalLegsM[3];

  // 05 Quiz state
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const chapters: CourseChapter[] = [
    {
      id: 'heights',
      code: '01',
      title: '三个高度',
      canvas: () => (
        <div className="survey-canvas-pane">
          <div className="survey-compare-frame">
            <img
              src={assetUrl('/data/illus-elevation-compare.jpg')}
              width="640"
              height="360"
              alt="海平面高程基准、山坡 A 点高程、高差与教学楼楼高剖面对比"
            />
            <svg viewBox="0 0 640 360" aria-hidden="true">
              <g opacity={heightOp('elevation')}>
                <line x1="24" y1="272" x2="614" y2="272" stroke="var(--survey-teal)" strokeWidth="2.4" strokeDasharray="8 5" />
                <rect x="34" y="232" width="146" height="28" rx="14" fill="var(--survey-pill-bg)" stroke="var(--survey-pill-teal-stroke)" strokeWidth="1.4" />
                <text x="107" y="250.5" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--survey-pill-teal-ink)">海平面基准 (0 m)</text>
                <line x1="336" y1="196" x2="336" y2="270" stroke="var(--survey-teal)" strokeWidth="2.8" />
                <polygon points="336,193 331,203 341,203" fill="var(--survey-teal)" />
                <polygon points="336,272 331,262 341,262" fill="var(--survey-teal)" />
                <rect x="216" y="216" width="110" height="28" rx="14" fill="var(--survey-pill-bg)" stroke="var(--survey-pill-teal-stroke)" strokeWidth="1.4" />
                <text x="271" y="234.5" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--survey-pill-teal-ink)">A 点高程</text>
              </g>

              <g opacity={heightOp('diff')}>
                <line x1="336" y1="194" x2="482" y2="194" stroke="var(--survey-amber)" strokeWidth="2.2" strokeDasharray="5 4" />
                <line x1="468" y1="162" x2="468" y2="192" stroke="var(--survey-amber)" strokeWidth="2.8" />
                <polygon points="468,159 463,168 473,168" fill="var(--survey-amber)" />
                <polygon points="468,194 463,185 473,185" fill="var(--survey-amber)" />
                <rect x="362" y="138" width="98" height="28" rx="14" fill="var(--survey-pill-bg)" stroke="var(--survey-pill-amber-stroke)" strokeWidth="1.4" />
                <text x="411" y="156.5" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--survey-pill-amber-ink)">高差 Δh</text>
              </g>

              <g opacity={heightOp('building')}>
                <line x1="600" y1="102" x2="600" y2="158" stroke="var(--survey-red)" strokeWidth="2.8" />
                <polygon points="600,99 595,109 605,109" fill="var(--survey-red)" />
                <polygon points="600,160 595,150 605,150" fill="var(--survey-red)" />
                <rect x="490" y="56" width="126" height="28" rx="14" fill="var(--survey-pill-bg)" stroke="var(--survey-pill-red-stroke)" strokeWidth="1.4" />
                <text x="553" y="74.5" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--survey-pill-red-ink)">楼高（自身高）</text>
              </g>
            </svg>
          </div>
        </div>
      ),
      readout: () => (
        <>
          <p className="survey-question">高程、高差、楼高有什么区别？各自从哪起算？</p>
          <div className="survey-prose-head">
            <h3>{activeHeight.name}</h3>
          </div>
          <p className="survey-conclusion survey-conclusion--fixed">{activeHeight.summary}</p>
          <div className="survey-facts-inline survey-facts-inline--fixed">
            <div><span>表达方式</span><strong>{activeHeight.formula}</strong></div>
            <div><span>起算口径</span><strong>{activeHeight.datum}</strong></div>
          </div>
          <div className="survey-side-controls">
            <div className="survey-side-buttons" role="group" aria-label="切换高亮三种高度概念">
              {(['elevation', 'diff', 'building'] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  className="button compact"
                  aria-pressed={heightFocus === key}
                  onClick={() => setHeightFocus(key)}
                >
                  {HEIGHT_INFO[key].name}
                </button>
              ))}
            </div>
          </div>
        </>
      ),
    },
    {
      id: 'slope-coords',
      code: '02',
      title: '斜距与坐标',
      canvas: () => (
        <div className="survey-canvas-pane">
          {slopeTab === 'slope' ? (
            <svg
              className="survey-diagram-svg"
              viewBox="0 0 390 195"
              role="img"
              aria-label={`坡度 ${slopeDeg} 度时，100 米斜距对应水平距离 ${horizDist.toFixed(1)} 米`}
            >
              <line x1="28" y1="152" x2="364" y2="152" className="survey-diag-base" />
              <polygon
                points={`48,152 ${endX.toFixed(1)},152 ${endX.toFixed(1)},${endY.toFixed(1)}`}
                className="survey-diag-fill"
              />
              <line x1="48" y1="152" x2={endX} y2={endY} className="survey-diag-slope" />
              <line x1="48" y1="152" x2={endX} y2={152} className="survey-diag-horiz" />
              {slopeDeg > 0 && (
                <line x1={endX} y1="152" x2={endX} y2={endY} className="survey-diag-dh" />
              )}
              <circle cx="48" cy="152" r="4.5" fill="var(--accent)" />
              <circle cx={endX} cy={endY} r="4.5" fill="var(--survey-amber)" />
              <text
                x={(48 + endX) / 2 - 22}
                y={Math.max(20, (152 + endY) / 2 - 20)}
                fontSize="13.5"
                fontWeight="700"
                fill="var(--survey-amber)"
              >
                斜距 100.0 m
              </text>
              <text x={(48 + endX) / 2} y="178" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="var(--accent)">
                水平距 D = {horizDist.toFixed(1)} m
              </text>
              {slopeDeg > 2 && (
                <text x={Math.min(312, endX + 8)} y={(152 + endY) / 2 + 5} fontSize="13" fontWeight="600" fill="var(--muted)">
                  Δh {deltaH.toFixed(1)} m
                </text>
              )}
            </svg>
          ) : (
            <table className="study-table survey-compact-table">
              <thead>
                <tr>
                  <th scope="col">坐标系</th>
                  <th scope="col">Walker Hall 坐标</th>
                  <th scope="col">单位</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">WGS84 (EPSG:4326)</th>
                  <td><code>38.5391°N, 121.7495°W</code></td>
                  <td>度 (°)</td>
                </tr>
                <tr>
                  <th scope="row">UTM 10N (EPSG:32610)</th>
                  <td><code>608,912.4, 4,266,438.2</code></td>
                  <td>米 (m)</td>
                </tr>
              </tbody>
            </table>
          )}
        </div>
      ),
      readout: () => (
        <>
          <p className="survey-question">斜坡量出的距离、表里的坐标，为什么不能直接落图？</p>
          <div className="survey-prose-head">
            <h3>{slopeTab === 'slope' ? '地图画水平距离' : '先看坐标系和单位'}</h3>
            {slopeTab === 'slope' && <span className="survey-prose-tag">D = S · cos α</span>}
          </div>
          <p className="survey-conclusion survey-conclusion--fixed">
            {slopeTab === 'slope'
              ? '坡面拉尺得到斜距 S，画图和入库都要按 cos α 折算成水平距 D。'
              : '同一栋楼换套坐标系，数字和单位全变；交付坐标表必须写明 EPSG。'}
          </p>
          <div className="survey-facts-inline survey-facts-inline--fixed">
            {slopeTab === 'slope' ? (
              <>
                <div><span>实量斜距 S</span><strong>100.0 m</strong></div>
                <div><span>水平距 D（{slopeDeg}°）</span><strong>{horizDist.toFixed(1)} m</strong></div>
                <div><span>缩短量</span><strong>−{(100 - horizDist).toFixed(1)} m</strong></div>
              </>
            ) : (
              <>
                <div><span>地理坐标</span><strong>经纬度（°）</strong></div>
                <div><span>投影坐标</span><strong>平面东 / 北向（m）</strong></div>
              </>
            )}
          </div>
          <div className="survey-side-controls">
            <div className="survey-side-buttons" role="group" aria-label="切换斜距与坐标口径">
              <button
                type="button"
                className="button compact"
                aria-pressed={slopeTab === 'slope'}
                onClick={() => setSlopeTab('slope')}
              >
                斜距 vs 水平距
              </button>
              <button
                type="button"
                className="button compact"
                aria-pressed={slopeTab === 'coords'}
                onClick={() => setSlopeTab('coords')}
              >
                坐标口径对照
              </button>
            </div>
            <div className={`survey-slider-slot${slopeTab === 'slope' ? '' : ' is-empty'}`} aria-hidden={slopeTab !== 'slope'}>
              <TactileSlider
                label="地面坡度 α"
                min={0}
                max={30}
                step={1}
                value={slopeDeg}
                valueText={`${slopeDeg}°`}
                onChange={setSlopeDeg}
              />
            </div>
          </div>
        </>
      ),
    },
    {
      id: 'leveling',
      code: '03',
      title: '两站水准实操',
      render: () => <SurveyStage step={0} compact />,
    },
    {
      id: 'closure',
      code: '04',
      title: '闭合差平差',
      canvas: () => (
        <div className="survey-canvas-pane">
          <svg
            className="survey-diagram-svg"
            viewBox="0 0 430 248"
            role="img"
            aria-label={`四站闭合水准路线，当前闭合差 ${errMm >= 0 ? '+' : ''}${errMm} 毫米`}
          >
            {/* 4-station closed loop */}
            <path d="M 98 188 L 98 62" className="survey-loop-edge" />
            <path d="M 98 62 L 332 62" className="survey-loop-edge" />
            <path d="M 332 62 L 332 188" className={`survey-loop-edge${errMm !== 0 && !adjusted ? ' is-err' : ''}`} />
            <path d="M 332 188 L 98 188" className="survey-loop-edge" />

            {/* Station leg labels (>=13px) */}
            <text x="86" y="130" textAnchor="end" fontSize="13" fontFamily="var(--mono)" fill="var(--muted)">
              h₁ {finalLegsM[0] >= 0 ? '+' : ''}{finalLegsM[0].toFixed(3)}
            </text>
            <text x="215" y="48" textAnchor="middle" fontSize="13" fontFamily="var(--mono)" fill="var(--muted)">
              h₂ {finalLegsM[1] >= 0 ? '+' : ''}{finalLegsM[1].toFixed(3)}
            </text>
            <text
              x="344"
              y="130"
              textAnchor="start"
              fontSize="13"
              fontFamily="var(--mono)"
              fill={errMm !== 0 && !adjusted ? 'var(--survey-amber)' : 'var(--muted)'}
            >
              h₃ {finalLegsM[2] >= 0 ? '+' : ''}{finalLegsM[2].toFixed(3)}
            </text>
            <text x="215" y="210" textAnchor="middle" fontSize="13" fontFamily="var(--mono)" fill="var(--muted)">
              h₄ {finalLegsM[3] >= 0 ? '+' : ''}{finalLegsM[3].toFixed(3)}
            </text>

            {/* Center readout */}
            <text x="215" y="106" textAnchor="middle" fontSize="13" fill="var(--muted)">
              闭合差 f_h = Σh_测
            </text>
            <text
              x="215"
              y="134"
              textAnchor="middle"
              fontSize="19"
              fontFamily="var(--mono)"
              fontWeight="700"
              fill={adjusted && withinTol ? 'var(--accent)' : withinTol ? 'var(--ink)' : 'var(--danger-ink)'}
            >
              {adjusted && withinTol ? '0.0 mm（已平差）' : `${errMm >= 0 ? '+' : ''}${errMm} mm`}
            </text>
            <text x="215" y="158" textAnchor="middle" fontSize="13" fill="var(--muted)">
              {adjusted && withinTol
                ? `每站改正 v = ${corrPerLegMm >= 0 ? '+' : ''}${corrPerLegMm.toFixed(1)} mm`
                : withinTol
                  ? '≤ ±10 mm 容差，可按站均分'
                  : '超 ±10 mm 容差，禁止平差'}
            </text>

            {/* Nodes */}
            <circle cx="98" cy="188" r="8" className="survey-loop-node is-bm" />
            <text x="98" y="232" textAnchor="middle" fontSize="13" fontFamily="var(--mono)" fontWeight="700" fill="var(--ink)">
              BM.A (100.000)
            </text>

            <circle cx="98" cy="62" r="6" className="survey-loop-node" />
            <text x="98" y="28" textAnchor="middle" fontSize="13" fontFamily="var(--mono)" fontWeight="600" fill="var(--ink)">
              TP1 ({tp1H.toFixed(3)})
            </text>

            <circle cx="332" cy="62" r="6" className="survey-loop-node" />
            <text x="332" y="28" textAnchor="middle" fontSize="13" fontFamily="var(--mono)" fontWeight="600" fill="var(--ink)">
              TP2 ({tp2H.toFixed(3)})
            </text>

            <circle cx="332" cy="188" r="6" className="survey-loop-node" />
            <text x="332" y="232" textAnchor="middle" fontSize="13" fontFamily="var(--mono)" fontWeight="600" fill="var(--ink)">
              TP3 ({tp3H.toFixed(3)})
            </text>
          </svg>
        </div>
      ),
      readout: () => (
        <>
          <p className="survey-question">绕一圈测回起点差了几毫米，该平差还是重测？</p>
          <div className="survey-prose-head">
            <h3>限差内均分，超限须重测</h3>
            <span className="survey-prose-tag">v_i = −f_h / n</span>
          </div>
          <p className="survey-conclusion survey-conclusion--fixed">
            {withinTol
              ? '闭合差没超 ±10 mm，反号均分到 4 站即可修正。'
              : '闭合差超过 ±10 mm（多半读错尺或挪了转点），平差锁定，须重测。'}
          </p>
          <div className="survey-facts-inline">
            <div>
              <span>测回 A 点</span>
              <strong>{backAH.toFixed(3)} m</strong>
            </div>
            <div>
              <span>闭合差 f_h</span>
              <strong className={withinTol ? 'is-ok' : 'is-bad'}>
                {adjusted && withinTol ? '0 mm' : `${errMm >= 0 ? '+' : ''}${errMm} mm`}
              </strong>
            </div>
            <div>
              <span>检核结论</span>
              <strong className={withinTol ? 'is-ok' : 'is-bad'}>
                {withinTol ? '合格（≤ ±10 mm）' : '超限（须复测）'}
              </strong>
            </div>
          </div>
          <div className="survey-side-controls">
            <TactileSlider
              label="第 3 站观测误差"
              min={-24}
              max={24}
              step={1}
              value={errMm}
              valueText={`${errMm >= 0 ? '+' : ''}${errMm} mm`}
              onChange={(next) => {
                setErrMm(next);
                setAdjusted(false);
              }}
            />
            <div className="survey-side-buttons">
              <button
                type="button"
                className="button compact primary"
                disabled={!withinTol || errMm === 0}
                aria-pressed={adjusted && withinTol}
                onClick={() => setAdjusted((v) => !v)}
              >
                {adjusted && withinTol ? '已平差（点击还原）' : '按站均分平差'}
              </button>
            </div>
          </div>
        </>
      ),
    },
    {
      id: 'quiz',
      code: '05',
      title: '排错自测',
      render: () => (
        <ExercismQuiz
          items={SURVEY_QUIZ}
          answers={answers}
          onAnswer={(qId, choiceId) => setAnswers((prev) => ({ ...prev, [qId]: choiceId }))}
          onReset={() => setAnswers({})}
        />
      ),
    },
  ];

  return <CourseChapterDeck courseId="survey" chapters={chapters} />;
}
