import { useState } from 'react';
import { TactileTabs } from './ui/TactileTabs';

type QuizItem = {
  id: string;
  prompt: string;
  choices: { id: string; label: string }[];
  answer: string;
  explain: string;
};

const GNSS_ERROR_QUIZ: readonly QuizItem[] = [
  {
    id: 'multipath',
    prompt: '1. 站在玻璃幕墙写字楼之间，手机定位突然漂到马路对面 40 米外，最可能的原因是？',
    choices: [
      { id: 'multipath', label: '信号被玻璃幕墙反射绕了远路（多路径效应）' },
      { id: 'clock', label: '卫星上的原子钟突然走慢了' },
      { id: 'earth', label: '地图投影把马路拉宽了' },
    ],
    answer: 'multipath',
    explain: '卫星信号打在玻璃墙或地面上反弹再进手机，走的路比直线长，算出来的距离偏大，定位就被拉偏了。',
  },
  {
    id: 'dop',
    prompt: '2. 走在窄巷里，头顶只能看到挤在同一片天空里的 4 颗卫星，定位点总在忽左忽右晃动，原因是？',
    choices: [
      { id: 'count', label: '4 颗星数量不够解三维坐标' },
      { id: 'geometry', label: '卫星挤在同一侧，交会角度太尖（DOP 大），误差被放大' },
      { id: 'battery', label: '手机电量低导致测距变慢' },
    ],
    answer: 'geometry',
    explain: '4 颗星数量够了，但分布太挤时测距圆几乎平行，很小的测距抖动都会让交点大幅滑移。',
  },
  {
    id: 'blockage',
    prompt: '3. 开车进地下车库或长隧道后，导航小箭头直接停在入口不动，原因是？',
    choices: [
      { id: 'blocked', label: '混凝土和岩层挡住了卫星无线电信号，收不到星' },
      { id: 'dop', label: '车库里卫星分布太散' },
      { id: 'clock', label: '手机进入车库后时钟停止计时' },
    ],
    answer: 'blocked',
    explain: 'GNSS 卫星信号非常微弱，穿不透厚混凝土或山体，收不到足够卫星时定位就会中断。',
  },
];

// True receiver position at (230, 118) in 460x220 SVG space; 3 satellites around it.
const TRUE_PT = { x: 230, y: 118 };
const CLOCK_SATS = [
  { id: 'A', x: 118, y: 164, color: '#1f5c45' },
  { id: 'B', x: 342, y: 164, color: '#236b8e' },
  { id: 'C', x: 230, y: 26, color: '#c46624' },
] as const;

export function GnssLabPanel() {
  const [tab, setTab] = useState<'clock' | 'dop'>('clock');
  const [clockUs, setClockUs] = useState(0.25);
  const [geom, setGeom] = useState<'good' | 'poor'>('good');

  const biasMetres = Math.round(clockUs * 300);
  // Visual scale: 0.40 μs -> ±22 px radius change
  const deltaPx = clockUs * 55;
  const synced = Math.abs(clockUs) < 0.01;

  return (
    <section className="earth-module-card" aria-labelledby="gnss-lab-heading">
      <div className="earth-module-head">
        <span className="earth-step-badge">02 · 钟差与几何</span>
        <h2 id="gnss-lab-heading">钟差与卫星分布</h2>
      </div>

      <div className="earth-module-toolbar">
        <TactileTabs
          value={tab}
          onValueChange={setTab}
          layoutId="gnss-lab-tabs"
          ariaLabel="切换钟差实验与卫星分布实验"
          items={[
            { value: 'clock', label: '手机钟差试一试' },
            { value: 'dop', label: '卫星分布（DOP）' },
          ]}
        />
        {tab === 'clock' ? (
          <button type="button" className="button compact" onClick={() => setClockUs(0)}>
            一键对表（0 μs）
          </button>
        ) : (
          <div className="study-controls" role="group" aria-label="切换卫星分布几何">
            <button
              type="button"
              className="button compact"
              aria-pressed={geom === 'good'}
              onClick={() => setGeom('good')}
            >
              分散四周（好几何）
            </button>
            <button
              type="button"
              className="button compact"
              aria-pressed={geom === 'poor'}
              onClick={() => setGeom('poor')}
            >
              挤在同一侧（差几何）
            </button>
          </div>
        )}
      </div>

      {tab === 'clock' ? (
        <div className="gnss-lab-panel" aria-live="polite">
          <svg
            className="gnss-lab-svg"
            viewBox="0 0 460 220"
            role="img"
            aria-label={synced ? '钟差归零，三颗卫星测距圆精准交于一点' : `手机表偏差 ${clockUs.toFixed(2)} 微秒，三颗卫星测距圆同步胀缩，交点裂开`}
          >
            <rect width="460" height="220" fill="#f3f7f1" />
            {CLOCK_SATS.map(sat => {
              const trueR = Math.hypot(TRUE_PT.x - sat.x, TRUE_PT.y - sat.y);
              const r = Math.max(16, trueR + deltaPx);
              return (
                <g key={sat.id}>
                  <circle cx={sat.x} cy={sat.y} r={trueR} fill="none" stroke={sat.color} strokeWidth="1" strokeDasharray="4 4" opacity="0.28" />
                  <circle cx={sat.x} cy={sat.y} r={r} fill="none" stroke={sat.color} strokeWidth="2.2" opacity="0.88" />
                  <circle cx={sat.x} cy={sat.y} r="7" fill={sat.color} stroke="#fff" strokeWidth="1.6" />
                  <text x={sat.x} y={sat.y + (sat.y < 60 ? -12 : 20)} textAnchor="middle" fontSize="11" fontWeight="700" fill={sat.color}>
                    卫星 {sat.id}
                  </text>
                </g>
              );
            })}

            {/* Error gap highlight when clock bias != 0 */}
            {!synced && (
              <circle
                cx={TRUE_PT.x}
                cy={TRUE_PT.y}
                r={Math.max(8, Math.abs(deltaPx) * 1.1)}
                fill="rgba(179, 65, 46, 0.16)"
                stroke="#b3412e"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
            )}

            <circle
              cx={TRUE_PT.x}
              cy={TRUE_PT.y}
              r={synced ? 6 : 4}
              fill={synced ? '#1f7a4c' : '#b3412e'}
              stroke="#fff"
              strokeWidth="1.8"
            />
            <g transform={`translate(${TRUE_PT.x + 12} ${TRUE_PT.y - 12})`}>
              <rect x="0" y="-11" width={synced ? 116 : 138} height="22" rx="11" fill="#fff" stroke={synced ? '#1f7a4c' : '#b3412e'} strokeWidth="1.4" />
              <text x={synced ? 58 : 69} y="3.5" textAnchor="middle" fontSize="10.5" fontWeight="700" fill={synced ? '#1f5c45' : '#9e3422'}>
                {synced ? '✓ 三圆交于一点' : `交点裂开（每星 ${biasMetres > 0 ? '+' : ''}${biasMetres} m）`}
              </text>
            </g>
          </svg>

          <div className="stage-dock">
            <label className="stage-slider">
              <span>手机钟差 Δt</span>
              <input
                type="range"
                min="-0.4"
                max="0.4"
                step="0.05"
                value={clockUs}
                aria-label="调节手机钟差"
                onChange={e => setClockUs(Number(e.target.value))}
              />
              <strong>
                {clockUs > 0 ? `+${clockUs.toFixed(2)}` : clockUs.toFixed(2)} μs（{biasMetres > 0 ? `+${biasMetres}` : biasMetres} m）
              </strong>
            </label>
          </div>
          <p className="survey-focus-note">
            {synced
              ? '钟差归零后，三颗星的测距圆严丝合缝交在真位置上。实际三维定位里，第 4 颗星就是用来自动算出这个 Δt 的。'
              : `手机表${clockUs > 0 ? '快' : '慢'}了 ${Math.abs(clockUs).toFixed(2)} μs，每颗星的测距圆同时${clockUs > 0 ? '胀大' : '缩小'} ${Math.abs(biasMetres)} m，三圆交不到一点。`}
          </p>
        </div>
      ) : (
        <div className="gnss-lab-panel" aria-live="polite">
          <svg
            className="gnss-lab-svg"
            viewBox="0 0 460 220"
            role="img"
            aria-label={geom === 'good' ? '卫星分散四周，误差带垂直相交，不确定区小' : '卫星挤在同一侧，误差带斜交拉长，不确定区大'}
          >
            <rect width="460" height="220" fill="#f3f7f1" />
            {geom === 'good' ? (
              <>
                {/* Sat 1 at left, Sat 2 at top -> ~90 deg intersection at (230, 126) */}
                <circle cx="98" cy="126" r="132" fill="none" stroke="rgba(31, 92, 69, 0.22)" strokeWidth="18" />
                <circle cx="98" cy="126" r="132" fill="none" stroke="#1f5c45" strokeWidth="1.6" />
                <circle cx="230" cy="-6" r="132" fill="none" stroke="rgba(35, 107, 142, 0.22)" strokeWidth="18" />
                <circle cx="230" cy="-6" r="132" fill="none" stroke="#236b8e" strokeWidth="1.6" />
                <circle cx="98" cy="126" r="7" fill="#1f5c45" stroke="#fff" strokeWidth="1.6" />
                <text x="98" y="148" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1f5c45">卫星 A（西侧）</text>
                <circle cx="230" cy="20" r="7" fill="#236b8e" stroke="#fff" strokeWidth="1.6" />
                <text x="276" y="24" textAnchor="middle" fontSize="11" fontWeight="700" fill="#236b8e">卫星 B（北侧）</text>
                <rect x="220" y="116" width="20" height="20" rx="5" fill="rgba(31, 122, 76, 0.32)" stroke="#1f5c45" strokeWidth="1.8" />
                <circle cx="230" cy="126" r="4" fill="#1f5c45" />
                <g transform="translate(254 114)">
                  <rect x="0" y="-11" width="136" height="24" rx="12" fill="#fff" stroke="#1f5c45" strokeWidth="1.4" />
                  <text x="68" y="4.5" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1f5c45">GDOP ≈ 1.6 · 误差区小</text>
                </g>
              </>
            ) : (
              <>
                {/* Two satellites clustered close together on top-left -> shallow intersection at (250, 134) */}
                <circle cx="110" cy="70" r="154" fill="none" stroke="rgba(179, 65, 46, 0.18)" strokeWidth="18" />
                <circle cx="110" cy="70" r="154" fill="none" stroke="#b3412e" strokeWidth="1.6" />
                <circle cx="132" cy="44" r="149" fill="none" stroke="rgba(196, 102, 36, 0.18)" strokeWidth="18" />
                <circle cx="132" cy="44" r="149" fill="none" stroke="#c46624" strokeWidth="1.6" />
                <circle cx="110" cy="70" r="7" fill="#b3412e" stroke="#fff" strokeWidth="1.6" />
                <text x="72" y="74" textAnchor="middle" fontSize="11" fontWeight="700" fill="#b3412e">卫星 A</text>
                <circle cx="132" cy="44" r="7" fill="#c46624" stroke="#fff" strokeWidth="1.6" />
                <text x="172" y="42" textAnchor="middle" fontSize="11" fontWeight="700" fill="#c46624">卫星 B（挤在一起）</text>
                <ellipse
                  cx="250"
                  cy="134"
                  rx="46"
                  ry="11"
                  transform="rotate(-54 250 134)"
                  fill="rgba(179, 65, 46, 0.28)"
                  stroke="#b3412e"
                  strokeWidth="1.8"
                />
                <circle cx="250" cy="134" r="4" fill="#b3412e" />
                <g transform="translate(274 134)">
                  <rect x="0" y="-11" width="144" height="24" rx="12" fill="#fff" stroke="#b3412e" strokeWidth="1.4" />
                  <text x="72" y="4.5" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#9e3422">GDOP ≈ 5.8 · 误差区拉长</text>
                </g>
              </>
            )}
          </svg>
          <p className="survey-focus-note">
            {geom === 'good'
              ? '同样的 ±15 m 测距误差带，卫星分散在四周时近似垂直相交，不确定区只剩中间一小块。'
              : '同样的 ±15 m 测距误差带，卫星挤在同一侧时两条带子几乎斜着贴在一起，定位不确定区被拉长好几倍。'}
          </p>
        </div>
      )}
    </section>
  );
}

export function GnssErrorQuiz() {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const answeredCount = Object.keys(answers).length;
  const correctCount = GNSS_ERROR_QUIZ.filter(q => answers[q.id] === q.answer).length;

  return (
    <section className="earth-module-card" aria-labelledby="gnss-quiz-heading">
      <div className="earth-module-head">
        <span className="earth-step-badge">03 · 误差排查</span>
        <h2 id="gnss-quiz-heading">常见定位误差</h2>
      </div>

      <div className="earth-quiz-list">
        {GNSS_ERROR_QUIZ.map(item => {
          const picked = answers[item.id];
          const isCorrect = picked === item.answer;
          return (
            <article key={item.id} className="earth-quiz-item">
              <p className="earth-quiz-prompt">{item.prompt}</p>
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

      {answeredCount === GNSS_ERROR_QUIZ.length && (
        <div className="earth-quiz-summary" aria-live="polite">
          <span>
            {GNSS_ERROR_QUIZ.length} 题都做完了，答对 {correctCount} 题。
          </span>
        </div>
      )}
    </section>
  );
}
