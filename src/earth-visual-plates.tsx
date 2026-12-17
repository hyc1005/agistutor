import { useState } from 'react';
import { pickText, useLocale } from './i18n';
import { EditorialPlate } from './ui/EditorialPlate';
import { TactileSlider } from './ui/TactileSlider';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (t: number) => t * t * (3 - 2 * t);

/* -------------------------------------------------------------------------- */
/* Plate 1: High-Clarity Self-Explanatory Seismic CT Diagram (P vs S Shadow)  */
/* -------------------------------------------------------------------------- */
export function SeismicCtPlate() {
  const [locale] = useLocale();
  const [focus, setFocus] = useState<'all' | 'p' | 's'>('all');

  const showP = focus !== 's';
  const showS = focus !== 'p';
  const pOpacity = showP ? 1 : 0.14;
  const sOpacity = showS ? 1 : 0.14;

  // Rays in Earth-centered coordinates (R = 104, liquid outer core R = 56, solid inner core R = 20)
  const pRays = [
    'M 0,-104 Q -56,-62 -101,23',
    'M 0,-104 Q 56,-62 101,23',
    'M 0,-104 Q -20,-74 -28,-49 Q -21,0 -38,41 Q -49,68 -64,82',
    'M 0,-104 Q 20,-74 28,-49 Q 21,0 38,41 Q 49,68 64,82',
    'M 0,-104 Q -9,-70 -10,-55 Q -6,0 -12,55 Q -15,79 -21,102',
    'M 0,-104 Q 9,-70 10,-55 Q 6,0 12,55 Q 15,79 21,102',
  ];

  const sRays = [
    'M 0,-104 Q -64,-45 -94,-45',
    'M 0,-104 Q 64,-45 94,-45',
    'M 0,-104 Q -36,-68 -47,-30',
    'M 0,-104 Q 36,-68 47,-30',
  ];

  return (
    <EditorialPlate
      title={pickText(locale, '地震波如何给地球做“CT”？', 'How Seismic Waves CT-Scan Earth’s Interior')}
      summary={pickText(
        locale,
        '液态外核直接挡住横波（S 波）形成大盲区，同时弯折纵波（P 波）留出两侧 103°–142° 影区。',
        'The liquid outer core blocks shear S-waves across 103°–180° and refracts P-waves into twin 103°–142° shadow zones.',
      )}
      media={
        <svg
          className="earth-ext-svg"
          viewBox="0 0 480 270"
          role="img"
          aria-label={pickText(
            locale,
            '地震波给地球做 CT 直观图：顶部震源发射 P 波与 S 波，S 波在液态外核边界被彻底阻断形成 103 到 180 度大盲区，P 波折射穿过外核并在两侧形成 103 到 142 度影区',
            'Self-explanatory seismic CT diagram: P-waves refract through the liquid outer core leaving 103–142° shadow zones; S-waves stop abruptly at the liquid outer core creating a 103–180° shadow zone',
          )}
        >
          <defs>
            <radialGradient id="extMantleGrad" cx="46%" cy="42%" r="60%">
              <stop offset="0%" stopColor="#d97742" stopOpacity="0.80" />
              <stop offset="100%" stopColor="#8c351c" stopOpacity="0.90" />
            </radialGradient>
            <radialGradient id="extOuterGrad" cx="46%" cy="42%" r="58%">
              <stop offset="0%" stopColor="#f6cc6d" />
              <stop offset="100%" stopColor="#c97422" />
            </radialGradient>
            <radialGradient id="extInnerGrad" cx="44%" cy="40%" r="60%">
              <stop offset="0%" stopColor="#fef6d8" />
              <stop offset="100%" stopColor="#e3be68" />
            </radialGradient>
            <pattern id="extShadowHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="8" stroke="#dc2626" strokeWidth="1.6" strokeOpacity="0.28" />
            </pattern>
          </defs>

          {/* Centered Large Earth Cross-Section (R = 104) */}
          <g transform="translate(240 138)">
            {/* S-wave 103°–180° shadow sector fan outside Earth */}
            <path
              d="M -101,23 L -122,28 A 125,125 0 0,0 122,28 L 101,23 A 104,104 0 0,1 -101,23 Z"
              fill="url(#extShadowHatch)"
              stroke="#dc2626"
              strokeWidth="1.6"
              strokeDasharray="5 4"
              opacity={sOpacity * 0.92}
            />

            {/* P-wave 103°–142° twin shadow arcs */}
            <path d="M -101,23 A 104,104 0 0,0 -64,82" fill="none" stroke="#0284c7" strokeWidth="7" strokeLinecap="round" opacity={pOpacity * 0.85} />
            <path d="M 101,23 A 104,104 0 0,1 64,82" fill="none" stroke="#0284c7" strokeWidth="7" strokeLinecap="round" opacity={pOpacity * 0.85} />

            {/* Concentric layers */}
            <circle r="104" fill="url(#extMantleGrad)" stroke="var(--ink)" strokeOpacity="0.45" strokeWidth="2.8" />
            <circle r="56" fill="url(#extOuterGrad)" stroke="var(--panel)" strokeOpacity="0.7" strokeWidth="1.6" />
            <circle r="20" fill="url(#extInnerGrad)" stroke="var(--panel)" strokeOpacity="0.7" strokeWidth="1.2" />

            {/* Liquid outer core callout right on the core */}
            <text x="0" y="-31" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#451a03">
              {pickText(locale, '液态外核', 'Liquid Core')}
            </text>

            {/* P-wave rays + smooth travelling pulse */}
            <g fill="none" stroke="#0ea5e9" strokeWidth="2" opacity={pOpacity * 0.9}>
              {pRays.map((d, i) => <path key={i} d={d} />)}
            </g>
            <g fill="none" stroke="#e0f2fe" strokeWidth="2.8" strokeLinecap="round" opacity={pOpacity}>
              {pRays.map((d, i) => <path key={i} d={d} className="earth-wave-pulse is-p" />)}
            </g>

            {/* S-wave rays + travelling pulse + bold red stop X markers at liquid outer core */}
            <g fill="none" stroke="#f97316" strokeWidth="2.2" strokeDasharray="6 4" opacity={sOpacity * 0.92}>
              {sRays.map((d, i) => <path key={i} d={d} />)}
            </g>
            <g fill="none" stroke="#ffedd5" strokeWidth="2.8" strokeLinecap="round" opacity={sOpacity}>
              {sRays.map((d, i) => <path key={i} d={d} className="earth-wave-pulse is-s" />)}
            </g>
            <g stroke="#b91c1c" strokeWidth="2.6" strokeLinecap="round" opacity={sOpacity}>
              <circle cx="-47" cy="-30" r="8" fill="#fef2f2" strokeWidth="1.6" />
              <line x1="-50.5" y1="-33.5" x2="-43.5" y2="-26.5" />
              <line x1="-43.5" y1="-33.5" x2="-50.5" y2="-26.5" />
              <circle cx="47" cy="-30" r="8" fill="#fef2f2" strokeWidth="1.6" />
              <line x1="43.5" y1="-33.5" x2="50.5" y2="-26.5" />
              <line x1="50.5" y1="-33.5" x2="43.5" y2="-26.5" />
            </g>

            {/* Focus star/dot at 0° */}
            <circle cx="0" cy="-104" r="6.5" fill="#fef08a" stroke="#b91c1c" strokeWidth="2.2" />
            <text x="0" y="-116" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--ink)">
              {pickText(locale, '震源 0°', 'Focus 0°')}
            </text>

            {/* Clean, minimal visual side callouts (left: P-wave, right: S-wave) */}
            <g opacity={pOpacity}>
              <line x1="-88" y1="54" x2="-126" y2="66" stroke="#0284c7" strokeWidth="1.6" />
              <text x="-132" y="64" textAnchor="end" fontSize="13.5" fontWeight="700" fill="#0284c7">
                {pickText(locale, 'P 波影区', 'P Shadow')}
              </text>
              <text x="-132" y="81" textAnchor="end" fontSize="13.5" fontFamily="var(--mono)" fill="var(--muted)">
                103°–142°
              </text>
            </g>

            <g opacity={sOpacity}>
              <line x1="55" y1="-32" x2="128" y2="-56" stroke="#ea580c" strokeWidth="1.6" />
              <text x="134" y="-58" textAnchor="start" fontSize="13.5" fontWeight="700" fill="#ea580c">
                {pickText(locale, 'S 波撞停', 'S Blocked')}
              </text>
              <text x="134" y="-41" textAnchor="start" fontSize="13.5" fill="var(--muted)">
                {pickText(locale, '无法穿液核', 'No shear')}
              </text>
            </g>

            {/* Left-top receiver check badge */}
            <g>
              <text x="-132" y="-58" textAnchor="end" fontSize="13.5" fontWeight="700" fill="var(--accent)">
                {pickText(locale, '✓ 收到 P+S', '✓ P & S')}
              </text>
              <text x="-132" y="-41" textAnchor="end" fontSize="13.5" fontFamily="var(--mono)" fill="var(--muted)">
                0°–103°
              </text>
            </g>

            {/* Right-bottom S-wave blind zone callout */}
            <g opacity={sOpacity}>
              <line x1="94" y1="68" x2="128" y2="74" stroke="#dc2626" strokeWidth="1.6" />
              <text x="134" y="72" textAnchor="start" fontSize="13.5" fontWeight="700" fill="#dc2626">
                {pickText(locale, 'S 波盲区', 'S Shadow')}
              </text>
              <text x="134" y="89" textAnchor="start" fontSize="13.5" fontFamily="var(--mono)" fill="var(--muted)">
                103°–180°
              </text>
            </g>

            {/* Bottom antipode P-wave emergence */}
            <text x="0" y="122" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#0284c7" opacity={pOpacity}>
              {pickText(locale, '仅 P 波折射穿出（142°–180°）', 'P-Waves Only (142°–180°)')}
            </text>
          </g>
        </svg>
      }
      bar={
        <div className="earth-ext-controls" role="group" aria-label={pickText(locale, '切换高亮地震波影区', 'Highlight seismic wave shadow zone')}>
          {(
            [
              ['all', pickText(locale, 'P+S 对照', 'P & S')],
              ['p', pickText(locale, '只看 P 波（穿液核）', 'P-Wave Only')],
              ['s', pickText(locale, '只看 S 波（遇液核停）', 'S-Wave Only')],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className="button compact"
              aria-pressed={focus === id}
              onClick={() => setFocus(id)}
            >
              {label}
            </button>
          ))}
        </div>
      }
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Plate 2: Continuous TactileSlider Stratigraphic Evolution (0 -> 100%)      */
/* -------------------------------------------------------------------------- */
export function StrataLawsPlate() {
  const [locale] = useLocale();
  const [progress, setProgress] = useState(100);

  // Continuous phase progress curves (each 25% of slider range)
  const tiltP = smooth(clamp01(progress / 25));
  const dikeP = smooth(clamp01((progress - 25) / 25));
  const erosionP = smooth(clamp01((progress - 50) / 25));
  const coverP = smooth(clamp01((progress - 75) / 25));

  const tiltDeg = tiltP * 21;
  // Erosion cut level descends smoothly from y=34 down to wavy unconformity (y≈122)
  const erosionShiftY = (1 - erosionP) * -88;
  const unconformityPath = 'M 20,124 Q 76,112 132,126 T 244,120 T 356,128 T 460,118';
  const erodedClipPath = `${unconformityPath} L 460,256 L 20,256 Z`;

  // Dike intrusion grows smoothly upward from bottom (y=256) to top (y=34)
  const dikeClipH = dikeP * 226;
  const dikeClipY = 256 - dikeClipH;

  // Horizontal cover beds deposit smoothly upward from unconformity (y=128) to y=44
  const coverClipH = coverP * 86;
  const coverClipY = 128 - coverClipH;

  const stageLabel =
    progress <= 25
      ? pickText(locale, '① 沉积并倾斜', '① Tilting')
      : progress <= 50
        ? pickText(locale, '② 岩脉切穿', '② Dike Cut')
        : progress <= 75
          ? pickText(locale, '③ 侵蚀不整合', '③ Erosion')
          : pickText(locale, '④ 水平覆层', '④ Cover Beds');

  const stageHeading =
    progress <= 25
      ? pickText(locale, '① 底部三层水平沉积并发生构造倾斜（A 最老 → C 较新）', '① Lower Strata Deposit & Tilt (A Oldest → C Younger)')
      : progress <= 50
        ? pickText(locale, '② 深部玄武岩浆沿裂隙自下而上切穿三层老岩层', '② Basalt Dike Intrudes Upward Across A–C')
        : progress <= 75
          ? pickText(locale, '③ 抬升侵蚀削平顶部，截断岩脉形成波状不整合面', '③ Uplift & Erosion Truncates Beds and Dike')
          : pickText(locale, '④ 沉降接受新沉积，逐层覆盖水平砂岩（最年轻）', '④ Younger Horizontal Cover Beds Deposited');

  return (
    <EditorialPlate
      title={pickText(locale, '像侦探一样读地层：层序律与切割律', 'Reading Strata: Superposition & Cross-Cutting')}
      summary={pickText(
        locale,
        '未倒转岩层下老上新；后侵入岩脉切穿老层，波状不整合面截断岩脉并记录侵蚀缺失。',
        'Undisturbed beds are oldest below; a younger dike cuts tilted strata and is truncated by the wavy unconformity.',
      )}
      media={
        <svg
          className="earth-ext-svg"
          viewBox="0 0 480 270"
          role="img"
          aria-label={pickText(
            locale,
            '可拖动演进的地层层序律与切割律剖面图：连续观察倾斜沉积、玄武岩脉自下而上侵入、抬升侵蚀截断与水平新覆层沉积',
            'Interactive geological cross-section scrubbed continuously across tilting, basalt dike intrusion, erosional unconformity, and horizontal cover deposition',
          )}
        >
          <defs>
            <clipPath id="strataBoxClip">
              <rect x="20" y="34" width="440" height="220" rx="8" />
            </clipPath>
            <clipPath id="strataErodedClip">
              <path d={erodedClipPath} transform={`translate(0 ${erosionShiftY})`} />
            </clipPath>
            <clipPath id="strataDikeClip">
              <rect x="20" y={dikeClipY} width="440" height={dikeClipH} />
            </clipPath>
            <clipPath id="strataCoverClip">
              <rect x="20" y={coverClipY} width="440" height={coverClipH} />
            </clipPath>
          </defs>

          {/* Header stage indicator */}
          <text x="22" y="23" fontSize="14" fontWeight="700" fill="var(--ink)">
            {stageHeading}
          </text>

          {/* Main cross-section sky/panel backdrop */}
          <rect x="20" y="34" width="440" height="220" rx="8" fill="var(--panel)" stroke="var(--line)" />

          <g clipPath="url(#strataBoxClip)">
            {/* Tilted lower strata + dike, shaved off by descending erosion mask */}
            <g clipPath={erosionP > 0.01 ? 'url(#strataErodedClip)' : undefined}>
              {/* 3 sedimentary beds rotating smoothly from 0° to 21° around center (240, 178) */}
              <g transform={`rotate(${tiltDeg} 240 178)`}>
                {/* Layer A (oldest bottom bed) */}
                <rect x="-120" y="206" width="720" height="140" fill="#b88456" stroke="var(--panel)" strokeOpacity="0.4" strokeWidth="1.2" />
                {/* Layer B (middle shale) */}
                <rect x="-120" y="144" width="720" height="62" fill="#6e8d78" stroke="var(--panel)" strokeOpacity="0.4" strokeWidth="1.2" />
                {/* Layer C (upper siltstone) */}
                <rect x="-120" y="80" width="720" height="64" fill="#c9a26b" stroke="var(--panel)" strokeOpacity="0.4" strokeWidth="1.2" />
                {/* Layer C+ cap before erosion */}
                <rect x="-120" y="-40" width="720" height="120" fill="#9ea894" fillOpacity="0.72" />
                {/* Bedding texture lines */}
                <g stroke="var(--ink)" strokeOpacity="0.14" strokeWidth="1" strokeDasharray="7 6">
                  <line x1="-100" y1="175" x2="580" y2="175" />
                  <line x1="-100" y1="112" x2="580" y2="112" />
                </g>
              </g>

              {/* Phase 2: Basalt dike growing continuously upward from bottom */}
              {dikeP > 0.01 && (
                <g clipPath="url(#strataDikeClip)">
                  <polygon
                    points="178,256 212,256 292,34 260,34"
                    fill="#334155"
                    stroke={dikeP > 0 && dikeP < 1 ? '#f97316' : '#0f172a'}
                    strokeWidth={dikeP > 0 && dikeP < 1 ? 2.6 : 1.4}
                  />
                  <line x1="195" y1="254" x2="276" y2="36" stroke="#94a3b8" strokeOpacity="0.35" strokeWidth="1.2" strokeDasharray="5 5" />
                </g>
              )}
            </g>

            {/* Phase 4: Horizontal younger cover beds depositing smoothly upward */}
            {coverP > 0.01 && (
              <g clipPath="url(#strataCoverClip)">
                <path
                  d="M 20,76 L 460,76 L 460,118 Q 408,128 356,128 T 244,120 T 132,126 Q 76,112 20,124 Z"
                  fill="#d8c39e"
                  fillOpacity="0.94"
                  stroke="var(--panel)"
                  strokeOpacity="0.5"
                  strokeWidth="1"
                />
                <rect
                  x="20"
                  y="44"
                  width="440"
                  height="32"
                  fill="#b7c9b0"
                  fillOpacity="0.9"
                  stroke="var(--panel)"
                  strokeOpacity="0.5"
                  strokeWidth="1"
                />
                <line x1="20" y1="60" x2="460" y2="60" stroke="var(--ink)" strokeOpacity="0.16" strokeWidth="1" strokeDasharray="8 6" />
              </g>
            )}

            {/* Phase 3: Wavy erosional unconformity descending into place */}
            {erosionP > 0.05 && (
              <path
                d={unconformityPath}
                transform={`translate(0 ${erosionShiftY})`}
                fill="none"
                stroke="#dc2626"
                strokeWidth={erosionP > 0 && erosionP < 1 ? 3.4 : 2.6}
                strokeLinecap="round"
                opacity={erosionP}
              />
            )}

            {/* Readable >=13.5 SVG labels */}
            <text x="58" y="236" textAnchor="middle" fontSize="14" fontWeight="700" fill="#ffffff">
              {pickText(locale, '老 A', 'A')}
            </text>
            <text x="128" y="204" textAnchor="middle" fontSize="14" fontWeight="700" fill="#ffffff">
              {pickText(locale, '中 B', 'B')}
            </text>
            <text x="372" y="216" textAnchor="middle" fontSize="14" fontWeight="700" fill="#1e293b">
              {pickText(locale, '新 C', 'C')}
            </text>

            {dikeP > 0.45 && (
              <g opacity={clamp01((dikeP - 0.45) / 0.35)}>
                <rect x="192" y="166" width="58" height="22" rx="6" fill="#0f172a" fillOpacity="0.88" />
                <text x="221" y="182" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#f8fafc">
                  {pickText(locale, '岩脉 D', 'Dike D')}
                </text>
              </g>
            )}

            {erosionP > 0.6 && (
              <g opacity={clamp01((erosionP - 0.6) / 0.35)}>
                <rect x="336" y="128" width="110" height="22" rx="6" fill="var(--panel)" fillOpacity="0.92" stroke="#dc2626" strokeWidth="1" />
                <text x="391" y="144" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#dc2626">
                  {pickText(locale, '波状不整合面', 'Unconformity')}
                </text>
              </g>
            )}

            {coverP > 0.65 && (
              <text
                x="240"
                y="65"
                textAnchor="middle"
                fontSize="14"
                fontWeight="700"
                fill="#1e293b"
                opacity={clamp01((coverP - 0.65) / 0.35)}
              >
                {pickText(locale, '水平新覆层（最年轻）', 'Horizontal Cover (Youngest)')}
              </text>
            )}
          </g>
        </svg>
      }
      bar={
        <div className="earth-ext-slider">
          <TactileSlider
            label={pickText(locale, '地层演化进度', 'Stratigraphic Timeline')}
            min={0}
            max={100}
            step={1}
            value={progress}
            valueText={stageLabel}
            onChange={setProgress}
          />
        </div>
      }
    />
  );
}
