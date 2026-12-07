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
    tag: string;
    formula: string;
    datum: string;
    fact: string;
    note: string;
  }
> = {
  elevation: {
    name: 'A 点高程',
    tag: 'Elevation · H',
    formula: 'H_A = 100.000 m',
    datum: '起算面：大地水准面（0 m）',
    fact: '从海平面基准垂直向上量到地面的绝对高度。工程里常先立一个已知高程的水准点（BM）作为起算基准。',
    note: '报高程时必须带基准面名称（如 1985 国家高程基准），不能只给一个裸数字。',
  },
  diff: {
    name: '高差 Δh',
    tag: 'Height Difference',
    formula: 'Δh_AB = H_B − H_A',
    datum: '正值上坡 · 负值下坡',
    fact: '两点之间的相对高度差。水准仪无法直接读出海拔，外业真正测出来的就是相邻两点的 Δh。',
    note: '用已知点高程加上实测高差，就能把高程一站一站传递下去：H_B = H_A + Δh_AB。',
  },
  building: {
    name: '建筑楼高',
    tag: 'Building Height',
    formula: 'h_楼 = H_屋顶 − H_室外地坪',
    datum: '起算面：建筑自身室外地面',
    fact: '建筑从自身室外地坪到屋顶的净高度，与所在海拔无关。同一栋 18 m 高的楼建在海边或高原，楼高都是 18 m。',
    note: '三维建模或淹没分析时，不要把楼高和地面高程混填进同一个字段。',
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
    explain: '闭合差 f_h = 100.024 − 100.000 = +24 mm，超出 ±10 mm 限差。超限数据禁止直接平差，必须核查记录并复测。',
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
    explain: '尺子倾斜时，水平视线截到的斜尺长 s = r₀ / cosθ 恒大于垂直读数 r₀，所以歪尺一定让读数偏大。',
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
    explain: '转点 TP 是前后两站唯一的公共高程点，搬站时脚底不能动、只转尺面。一挪位，整条路线的高程基准就断了。',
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
    explain: '地形图表达的是水平投影距离 D = S · cos α ≈ 94.0 m；100 × sin 20° ≈ 34.2 m 是两点间的高差 Δh。',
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
  const endX = 56 + horizDist * 2.4;
  const endY = 148 - deltaH * 2.4;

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
  const answeredCount = Object.keys(answers).length;
  const correctCount = SURVEY_QUIZ.filter((q) => answers[q.id] === q.answer).length;

  const chapters: CourseChapter[] = [
    {
      id: 'heights',
      code: '01',
      title: '三个高度',
      render: () => (
        <div className="survey-split">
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
                  <line x1="24" y1="272" x2="614" y2="272" stroke="#0f766e" strokeWidth="2.2" strokeDasharray="8 5" />
                  <rect x="34" y="232" width="142" height="28" rx="14" fill="rgba(255,255,255,0.94)" stroke="#99d5c9" strokeWidth="1.4" />
                  <text x="105" y="250.5" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#0f5c56">海平面基准 (0 m)</text>
                  <line x1="336" y1="196" x2="336" y2="270" stroke="#0f766e" strokeWidth="2.8" />
                  <polygon points="336,193 331,203 341,203" fill="#0f766e" />
                  <polygon points="336,272 331,262 341,262" fill="#0f766e" />
                  <rect x="218" y="216" width="108" height="28" rx="14" fill="rgba(255,255,255,0.95)" stroke="#99d5c9" strokeWidth="1.4" />
                  <text x="272" y="234.5" textAnchor="middle" fontSize="14" fontWeight="700" fill="#0f5c56">A 点高程</text>
                </g>

                <g opacity={heightOp('diff')}>
                  <line x1="336" y1="194" x2="482" y2="194" stroke="#d97706" strokeWidth="2" strokeDasharray="5 4" />
                  <line x1="468" y1="162" x2="468" y2="192" stroke="#d97706" strokeWidth="2.8" />
                  <polygon points="468,159 463,168 473,168" fill="#d97706" />
                  <polygon points="468,194 463,185 473,185" fill="#d97706" />
                  <rect x="364" y="138" width="96" height="28" rx="14" fill="rgba(255,255,255,0.95)" stroke="#f59e0b" strokeWidth="1.4" />
                  <text x="412" y="156.5" textAnchor="middle" fontSize="14" fontWeight="700" fill="#9a4a12">高差 Δh</text>
                </g>

                <g opacity={heightOp('building')}>
                  <line x1="600" y1="102" x2="600" y2="158" stroke="#dc2626" strokeWidth="2.8" />
                  <polygon points="600,99 595,109 605,109" fill="#dc2626" />
                  <polygon points="600,160 595,150 605,150" fill="#dc2626" />
                  <rect x="492" y="56" width="124" height="28" rx="14" fill="rgba(255,255,255,0.95)" stroke="#fca5a5" strokeWidth="1.4" />
                  <text x="554" y="74.5" textAnchor="middle" fontSize="14" fontWeight="700" fill="#991b1b">楼高（自身高）</text>
                </g>
              </svg>
            </div>
          </div>
          <div className="survey-prose" aria-live="polite">
            <div className="survey-prose-head">
              <h3>{activeHeight.name}</h3>
              <span className="survey-prose-tag">{activeHeight.tag}</span>
            </div>
            <div className="survey-facts-inline">
              <div><span>表达方式</span><strong>{activeHeight.formula}</strong></div>
              <div><span>参考口径</span><strong>{activeHeight.datum}</strong></div>
            </div>
            <p>{activeHeight.fact}</p>
            <p className="survey-callout-line">{activeHeight.note}</p>
          </div>
        </div>
      ),
      controls: () => (
        <div className="study-controls" role="group" aria-label="切换高亮三种高度概念">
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
      ),
    },
    {
      id: 'slope-coords',
      code: '02',
      title: '斜距与坐标',
      render: () => (
        <div className="survey-split">
          <div className="survey-canvas-pane">
            {slopeTab === 'slope' ? (
              <svg
                className="survey-diagram-svg"
                viewBox="0 0 360 185"
                role="img"
                aria-label={`坡度 ${slopeDeg} 度时，100 米斜距对应水平距离 ${horizDist.toFixed(1)} 米`}
              >
                <line x1="36" y1="148" x2="332" y2="148" className="survey-diag-base" />
                <polygon
                  points={`56,148 ${endX.toFixed(1)},148 ${endX.toFixed(1)},${endY.toFixed(1)}`}
                  className="survey-diag-fill"
                />
                <line x1="56" y1="148" x2={endX} y2={endY} className="survey-diag-slope" />
                <line x1="56" y1="148" x2={endX} y2="148" className="survey-diag-horiz" />
                {slopeDeg > 0 && (
                  <line x1={endX} y1="148" x2={endX} y2={endY} className="survey-diag-dh" />
                )}
                <circle cx="56" cy="148" r="4" fill="var(--accent)" />
                <circle cx={endX} cy={endY} r="4" fill="#d97706" />
                <text x={(56 + endX) / 2 - 12} y={(148 + endY) / 2 - 12} fontSize="12.5" fontWeight="700" fill="#d97706">
                  斜距 100.0 m
                </text>
                <text x={(56 + endX) / 2} y="170" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="var(--accent)">
                  水平距 D = {horizDist.toFixed(1)} m
                </text>
                {slopeDeg > 2 && (
                  <text x={Math.min(312, endX + 8)} y={(148 + endY) / 2 + 4} fontSize="12" fontWeight="600" fill="var(--muted)">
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
          <div className="survey-prose" aria-live="polite">
            {slopeTab === 'slope' ? (
              <>
                <div className="survey-prose-head">
                  <h3>地图画的是水平投影距离</h3>
                  <span className="survey-prose-tag">D = S · cos α</span>
                </div>
                <div className="survey-facts-inline">
                  <div><span>实量斜距 S</span><strong>100.0 m</strong></div>
                  <div><span>水平距离 D（{slopeDeg}°）</span><strong>{horizDist.toFixed(1)} m</strong></div>
                  <div><span>缩短量</span><strong>−{(100 - horizDist).toFixed(1)} m</strong></div>
                </div>
                <p>
                  坡地拉尺测出来的是斜距 S，成图和 GIS 入库统一要归算到水平面。坡度越大，斜距和图上水平距差得越多。
                </p>
                <p className="survey-callout-line">
                  全站仪测距时会自动读竖直角 α，同步算出水平距 D 和高差 Δh。
                </p>
              </>
            ) : (
              <>
                <div className="survey-prose-head">
                  <h3>拿到坐标，先看坐标系与单位</h3>
                  <span className="survey-prose-tag">CRS · Units</span>
                </div>
                <div className="survey-facts-inline">
                  <div><span>地理坐标</span><strong>经纬度（°）</strong></div>
                  <div><span>投影坐标</span><strong>平面东/北向（m）</strong></div>
                </div>
                <p>
                  同一栋建筑换一套坐标系，数值和单位完全不同。外业 RTK 或全站仪导出成果时，必须连同 EPSG 编号一起交付。
                </p>
                <p className="survey-callout-line">
                  把无坐标系标注的坐标表直接叠进地图，点位往往会整片漂移几百米甚至落进海里。
                </p>
              </>
            )}
          </div>
        </div>
      ),
      controls: () => (
        <>
          <div className="study-controls" role="group" aria-label="切换斜距与坐标口径">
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
          {slopeTab === 'slope' && (
            <TactileSlider
              label="地面坡度 α"
              min={0}
              max={30}
              step={1}
              value={slopeDeg}
              valueText={`${slopeDeg}°`}
              onChange={setSlopeDeg}
            />
          )}
        </>
      ),
    },
    {
      id: 'leveling',
      code: '03',
      title: '两站水准实操',
      render: () => <SurveyStage step={0} compact />,
      controls: () => (
        <span className="stage-hint">
          操作顺序：扶正标尺 → 开镜调焦 → 记录后视/前视 → 搬站不挪转点 → 检核闭合差
        </span>
      ),
    },
    {
      id: 'closure',
      code: '04',
      title: '闭合差平差',
      render: () => (
        <div className="survey-split">
          <div className="survey-canvas-pane">
            <svg
              className="survey-diagram-svg"
              viewBox="0 0 380 230"
              role="img"
              aria-label={`四站闭合水准路线，当前闭合差 ${errMm >= 0 ? '+' : ''}${errMm} 毫米`}
            >
              {/* 4-station closed loop */}
              <path d="M 80 175 L 80 58" className="survey-loop-edge" />
              <path d="M 80 58 L 300 58" className="survey-loop-edge" />
              <path d="M 300 58 L 300 175" className={`survey-loop-edge${errMm !== 0 && !adjusted ? ' is-err' : ''}`} />
              <path d="M 300 175 L 80 175" className="survey-loop-edge" />

              {/* Station labels */}
              <text x="66" y="120" textAnchor="end" fontSize="11.5" fill="var(--muted)">
                h₁ {finalLegsM[0] >= 0 ? '+' : ''}{finalLegsM[0].toFixed(3)}
              </text>
              <text x="190" y="46" textAnchor="middle" fontSize="11.5" fill="var(--muted)">
                h₂ {finalLegsM[1] >= 0 ? '+' : ''}{finalLegsM[1].toFixed(3)}
              </text>
              <text x="312" y="120" textAnchor="start" fontSize="11.5" fill={errMm !== 0 && !adjusted ? '#d97706' : 'var(--muted)'}>
                h₃ {finalLegsM[2] >= 0 ? '+' : ''}{finalLegsM[2].toFixed(3)}
              </text>
              <text x="190" y="196" textAnchor="middle" fontSize="11.5" fill="var(--muted)">
                h₄ {finalLegsM[3] >= 0 ? '+' : ''}{finalLegsM[3].toFixed(3)}
              </text>

              {/* Center readout */}
              <text x="190" y="108" textAnchor="middle" fontSize="12" fill="var(--muted)">
                闭合差 f_h = Σh_测
              </text>
              <text
                x="190"
                y="132"
                textAnchor="middle"
                fontSize="18"
                fontWeight="700"
                fill={adjusted && withinTol ? 'var(--accent)' : withinTol ? 'var(--ink)' : 'var(--danger-ink)'}
              >
                {adjusted && withinTol ? '0.0 mm（已平差）' : `${errMm >= 0 ? '+' : ''}${errMm} mm`}
              </text>
              <text x="190" y="152" textAnchor="middle" fontSize="11.5" fill="var(--muted)">
                {adjusted && withinTol
                  ? `每站改正 v = ${corrPerLegMm >= 0 ? '+' : ''}${corrPerLegMm.toFixed(1)} mm`
                  : withinTol
                    ? '未超 ±10 mm 容差，可按站均分'
                    : '超出 ±10 mm 容差，禁止平差，须复测'}
              </text>

              {/* Nodes */}
              <circle cx="80" cy="175" r="8" className="survey-loop-node is-bm" />
              <text x="80" y="206" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--ink)">BM.A (100.000)</text>

              <circle cx="80" cy="58" r="6" className="survey-loop-node" />
              <text x="80" y="38" textAnchor="middle" fontSize="11.5" fontWeight="600" fill="var(--ink)">TP1 ({tp1H.toFixed(3)})</text>

              <circle cx="300" cy="58" r="6" className="survey-loop-node" />
              <text x="300" y="38" textAnchor="middle" fontSize="11.5" fontWeight="600" fill="var(--ink)">TP2 ({tp2H.toFixed(3)})</text>

              <circle cx="300" cy="175" r="6" className="survey-loop-node" />
              <text x="300" y="206" textAnchor="middle" fontSize="11.5" fontWeight="600" fill="var(--ink)">TP3 ({tp3H.toFixed(3)})</text>
            </svg>
          </div>

          <div className="survey-prose" aria-live="polite">
            <div className="survey-prose-head">
              <h3>绕一圈测回起点，用闭合差验真</h3>
              <span className="survey-prose-tag">v_i = −f_h / n</span>
            </div>
            <div className="survey-facts-inline">
              <div>
                <span>测回 A 点推算</span>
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
            <p>
              理论上绕一圈回到已知点 BM.A，各站高差之和应为 0。实测总会有微小随机误差，只要闭合差不超过规范容差，就反号按测站数平均分配改正。
            </p>
            <p className="survey-callout-line">
              {withinTol
                ? '当前误差在容差内：可点击下方“按测站均分平差”，观察 4 站高差与各转点高程同步修正。'
                : '闭合差已超限（存在粗差，如读错尺或转点移位）：平差按钮已锁定，外业必须查错重测。'}
            </p>
          </div>
        </div>
      ),
      controls: () => (
        <>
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
          <button
            type="button"
            className="button compact primary"
            disabled={!withinTol || errMm === 0}
            aria-pressed={adjusted && withinTol}
            onClick={() => setAdjusted((v) => !v)}
          >
            {adjusted && withinTol ? '✓ 已均分平差（点击还原）' : '按测站均分平差'}
          </button>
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
      controls: () => (
        <span className="stage-hint" aria-live="polite">
          {answeredCount === SURVEY_QUIZ.length
            ? `已完成全部 ${SURVEY_QUIZ.length} 题，答对 ${correctCount} 题`
            : `已作答 ${answeredCount} / ${SURVEY_QUIZ.length} 题`}
        </span>
      ),
    },
  ];

  return <CourseChapterDeck courseId="survey" chapters={chapters} />;
}
