import { useState } from 'react';
import { assetUrl } from './base-url';
import { TactileTabs } from './ui/TactileTabs';

type HeightFocus = 'elevation' | 'diff' | 'building';

const HEIGHT_NOTES: Record<HeightFocus, { label: string; tip: string }> = {
  elevation: {
    label: 'A 点高程',
    tip: '从海平面（0 m）往上量到地面的绝对高度。',
  },
  diff: {
    label: '高差 Δh',
    tip: '两点之间谁比谁高（Δh = H_B − H_A），水准仪直接测的就是它。',
  },
  building: {
    label: '建筑楼高',
    tip: '建筑自己从地面到屋顶的高度，和海拔高程不是一回事。',
  },
};

type QuizItem = {
  id: string;
  prompt: string;
  table?: { headers: string[]; rows: string[][] };
  choices: { id: string; label: string }[];
  answer: string;
  explain: string;
};

const CLOSURE_QUIZ: readonly QuizItem[] = [
  {
    id: 'closure-calc',
    prompt: '1. 从已知点 A（100.000 m）出发绕一圈测回 A，算出来是 100.024 m（容差 ±10 mm）。这组数据能用吗？',
    table: {
      headers: ['已知起算 A', '测回推算 A', '闭合差 f_h', '允许容差'],
      rows: [['100.000 m', '100.024 m', '？', '±10 mm']],
    },
    choices: [
      { id: 'pass', label: '闭合差 +24 mm，误差不大，直接用' },
      { id: 'fail', label: '闭合差 +24 mm，超过 ±10 mm 容差，需要查错复测' },
      { id: 'neg', label: '闭合差 −24 mm，手工减掉 24 mm 就行' },
    ],
    answer: 'fail',
    explain: '闭合差 = 100.024 − 100.000 = +24 mm，超出了 ±10 mm 容差，不能直接平差入库，要查记录并复测。',
  },
  {
    id: 'rod-tilt',
    prompt: '2. 某一站望远镜调得很清楚，但读数比真实值偏大 +34 mm，最可能是哪里出了问题？',
    choices: [
      { id: 'tilt', label: '立尺歪了没扶直（读数按 1 / cosθ 变大）' },
      { id: 'datum', label: '海平面基准临时变了' },
      { id: 'unit', label: '水准尺刻度从上往下变小' },
    ],
    answer: 'tilt',
    explain: '尺子斜着立时，视线截到的尺长 s = r₀ / cosθ 一定大于垂直读数 r₀，所以歪尺总会让读数偏大。',
  },
  {
    id: 'tp-move',
    prompt: '3. 第一站读完转点 TP 前视、仪器搬去第二站时，跑尺员顺手把尺子挪到旁边平地上站稳。会怎样？',
    choices: [
      { id: 'fine', label: '站稳了，第二站读数会更准' },
      { id: 'broken', label: '转点位置变了，两站高程接不上，得重测' },
      { id: 'auto', label: '手簿 Σ后视 − Σ前视 会自动把偏差消掉' },
    ],
    answer: 'broken',
    explain: '转点 TP 是两站交接的唯一公共点，搬站时脚底不能动、只转尺面。位置一挪，地面高程就变了，后面全跟着偏。',
  },
];

export function SurveyWarmupPanel() {
  const [focus, setFocus] = useState<HeightFocus>('elevation');
  const [conceptTab, setConceptTab] = useState<'slope' | 'coords'>('slope');
  const [slopeDeg, setSlopeDeg] = useState(18);

  const rad = (slopeDeg * Math.PI) / 180;
  const slopeDist = 100;
  const horizDist = slopeDist * Math.cos(rad);
  const deltaH = slopeDist * Math.sin(rad);
  const endX = 56 + horizDist * 2.1;
  const endY = 128 - deltaH * 2.1;

  const op = (key: HeightFocus) => (focus === key ? 1 : 0.28);

  return (
    <section className="earth-module-card survey-warmup-card" aria-labelledby="survey-warmup-heading">
      <div className="earth-module-head">
        <span className="earth-step-badge">01 · 基础概念</span>
        <h2 id="survey-warmup-heading">高度、距离与坐标</h2>
      </div>

      <div className="survey-warmup-grid">
        {/* 左侧：高程 / 高差 / 楼高交互图解 */}
        <div className="survey-warmup-pane">
          <h3>先分清三个高度</h3>
          <div className="study-controls survey-focus-pills" role="group" aria-label="高亮对比三种高度概念">
            {(['elevation', 'diff', 'building'] as const).map(key => (
              <button
                key={key}
                type="button"
                className="button compact"
                aria-pressed={focus === key}
                onClick={() => setFocus(key)}
              >
                {key === 'elevation' ? 'A 点高程' : key === 'diff' ? '高差 Δh' : '建筑楼高'}
              </button>
            ))}
          </div>
          <div className="visual-card-media survey-compare-media">
            <img
              className="visual-card-img"
              src={assetUrl('/data/illus-elevation-compare.jpg')}
              width="640"
              height="360"
              loading="lazy"
              alt="淡彩手绘剖面示意：左侧海平面为高程基准，中部山坡石桩标示 A 点高程，右侧教学楼标示高差 Δh 与建筑自身楼高"
            />
            <svg className="visual-card-overlay" viewBox="0 0 640 360" aria-hidden="true">
              <g opacity={op('elevation')}>
                <line x1="24" y1="272" x2="614" y2="272" stroke="#236b8e" strokeWidth="2" strokeDasharray="8 5" />
                <rect x="34" y="232" width="136" height="28" rx="14" fill="rgba(255,255,255,0.92)" stroke="#a7cadb" strokeWidth="1.4" />
                <text x="102" y="250.5" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#185275">海平面基准 (0 m)</text>
                <line x1="336" y1="196" x2="336" y2="270" stroke="#1f5c45" strokeWidth="2.8" />
                <polygon points="336,193 331,203 341,203" fill="#1f5c45" />
                <polygon points="336,272 331,262 341,262" fill="#1f5c45" />
                <rect x="218" y="216" width="108" height="28" rx="14" fill="rgba(255,255,255,0.94)" stroke="#9ac3aa" strokeWidth="1.4" />
                <text x="272" y="234.5" textAnchor="middle" fontSize="14" fontWeight="700" fill="#1f5c45">A 点高程</text>
              </g>

              <g opacity={op('diff')}>
                <line x1="336" y1="194" x2="482" y2="194" stroke="#c46624" strokeWidth="1.8" strokeDasharray="5 4" />
                <line x1="468" y1="162" x2="468" y2="192" stroke="#c46624" strokeWidth="2.8" />
                <polygon points="468,159 463,168 473,168" fill="#c46624" />
                <polygon points="468,194 463,185 473,185" fill="#c46624" />
                <rect x="364" y="138" width="96" height="28" rx="14" fill="rgba(255,255,255,0.94)" stroke="#df9d66" strokeWidth="1.4" />
                <text x="412" y="156.5" textAnchor="middle" fontSize="14" fontWeight="700" fill="#9a4a12">高差 Δh</text>
              </g>

              <g opacity={op('building')}>
                <line x1="600" y1="102" x2="600" y2="158" stroke="#b3412e" strokeWidth="2.8" />
                <polygon points="600,99 595,109 605,109" fill="#b3412e" />
                <polygon points="600,160 595,150 605,150" fill="#b3412e" />
                <rect x="492" y="56" width="124" height="28" rx="14" fill="rgba(255,255,255,0.94)" stroke="#dca396" strokeWidth="1.4" />
                <text x="554" y="74.5" textAnchor="middle" fontSize="14" fontWeight="700" fill="#9e3422">楼高（自身高）</text>
              </g>
            </svg>
          </div>
          <p className="survey-focus-note" aria-live="polite">
            <strong>{HEIGHT_NOTES[focus].label}：</strong>
            {HEIGHT_NOTES[focus].tip}
          </p>
        </div>

        {/* 右侧：斜距 vs 水平距 / 坐标参考系 */}
        <div className="survey-warmup-pane">
          <div className="survey-pane-head">
            <h3>距离与坐标口径</h3>
            <TactileTabs
              value={conceptTab}
              onValueChange={setConceptTab}
              layoutId="survey-warmup-tab"
              ariaLabel="切换斜距对比与坐标参考系"
              items={[
                { value: 'slope', label: '斜距 vs 水平距' },
                { value: 'coords', label: '坐标与参考系' },
              ]}
            />
          </div>

          {conceptTab === 'slope' ? (
            <div className="survey-slope-box">
              <svg className="survey-slope-svg" viewBox="0 0 320 156" role="img" aria-label={`坡度 ${slopeDeg} 度时，100 米斜距对应水平距 ${horizDist.toFixed(1)} 米`}>
                <line x1="36" y1="128" x2="294" y2="128" stroke="#cbd6ce" strokeWidth="1.2" />
                <polygon
                  points={`56,128 ${endX.toFixed(1)},128 ${endX.toFixed(1)},${endY.toFixed(1)}`}
                  fill="rgba(31, 92, 69, 0.10)"
                />
                <line x1="56" y1="128" x2={endX} y2={endY} stroke="#b3412e" strokeWidth="2.8" />
                <line x1="56" y1="128" x2={endX} y2="128" stroke="#1f5c45" strokeWidth="3" />
                {slopeDeg > 0 && (
                  <line x1={endX} y1="128" x2={endX} y2={endY} stroke="#c46624" strokeWidth="2" strokeDasharray="4 3" />
                )}
                <circle cx="56" cy="128" r="3.5" fill="#1f5c45" />
                <circle cx={endX} cy={endY} r="3.5" fill="#b3412e" />
                <text x={(56 + endX) / 2 - 10} y={(128 + endY) / 2 - 10} fontSize="11.5" fontWeight="700" fill="#9e3422">
                  斜距 100.0 m
                </text>
                <text x={(56 + endX) / 2} y="146" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#1f5c45">
                  水平距 {horizDist.toFixed(1)} m
                </text>
                {slopeDeg > 2 && (
                  <text x={endX + 8} y={(128 + endY) / 2 + 4} fontSize="11" fontWeight="700" fill="#9a4a12">
                    Δh {deltaH.toFixed(1)} m
                  </text>
                )}
              </svg>
              <label className="stage-slider">
                <span>调节地面坡度 α</span>
                <input
                  type="range"
                  min="0"
                  max="30"
                  step="1"
                  value={slopeDeg}
                  onChange={e => setSlopeDeg(Number(e.target.value))}
                />
                <strong>{slopeDeg}°</strong>
              </label>
              <p className="survey-focus-note">
                斜着拉尺量出 <strong>100.0 m</strong>，画到地图上的<strong>水平距离只有 {horizDist.toFixed(1)} m</strong>（短了 {(100 - horizDist).toFixed(1)} m）。
              </p>
            </div>
          ) : (
            <div className="survey-coord-box">
              <table className="study-table survey-coord-table">
                <thead>
                  <tr>
                    <th scope="col">坐标系</th>
                    <th scope="col">Walker Hall 坐标</th>
                    <th scope="col">单位</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">WGS84 地理坐标</th>
                    <td><code>38.5391°N, 121.7495°W</code></td>
                    <td>度 (°)</td>
                  </tr>
                  <tr>
                    <th scope="row">UTM 10N 平面投影</th>
                    <td><code>608,912.4, 4,266,438.2</code></td>
                    <td>米 (m)</td>
                  </tr>
                </tbody>
              </table>
              <p className="survey-focus-note">
                同一栋楼换套坐标系，数字和单位就会完全不同。拿到坐标先看清坐标系和单位。
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function SurveyClosureQuiz() {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const answeredCount = Object.keys(answers).length;
  const correctCount = CLOSURE_QUIZ.filter(q => answers[q.id] === q.answer).length;

  return (
    <section className="earth-module-card" aria-labelledby="survey-closure-heading">
      <div className="earth-module-head">
        <span className="earth-step-badge">03 · 闭合差排查</span>
        <h2 id="survey-closure-heading">闭合差与误差排查</h2>
      </div>

      <div className="earth-quiz-list">
        {CLOSURE_QUIZ.map(item => {
          const picked = answers[item.id];
          const isCorrect = picked === item.answer;
          return (
            <article key={item.id} className="earth-quiz-item">
              <p className="earth-quiz-prompt">{item.prompt}</p>
              {item.table && (
                <table className="study-table survey-mini-table">
                  <thead>
                    <tr>
                      {item.table.headers.map(h => <th key={h} scope="col">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {item.table.rows.map((row, idx) => (
                      <tr key={idx}>
                        {row.map((cell, cIdx) => <td key={cIdx}>{cell}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <div className="earth-quiz-options" role="group" aria-label={item.prompt}>
                {item.choices.map(choice => {
                  const isPicked = picked === choice.id;
                  const stateClass =
                    picked === undefined
                      ? ''
                      : choice.id === item.answer
                        ? 'is-correct'
                        : isPicked
                          ? 'is-wrong'
                          : '';
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      className={`button compact earth-quiz-btn ${stateClass}`}
                      aria-pressed={isPicked}
                      onClick={() => setAnswers(prev => ({ ...prev, [item.id]: choice.id }))}
                    >
                      {choice.label}
                    </button>
                  );
                })}
              </div>
              {picked && (
                <p className={`earth-quiz-feedback ${isCorrect ? 'is-correct' : 'is-wrong'}`} aria-live="polite">
                  <strong>{isCorrect ? '对。' : '不太对。'}</strong>
                  {item.explain}
                </p>
              )}
            </article>
          );
        })}
      </div>

      {answeredCount === CLOSURE_QUIZ.length && (
        <div className="earth-quiz-summary" aria-live="polite">
          <span>
            {CLOSURE_QUIZ.length} 题都做完了，答对 {correctCount} 题。
          </span>
        </div>
      )}
    </section>
  );
}
