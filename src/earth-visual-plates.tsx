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
/* Plate 2: Geological Outcrop — Superposition, Cross-Cutting & Unconformity  */
/* -------------------------------------------------------------------------- */
export function StrataLawsPlate() {
  const [locale] = useLocale();
  const [progress, setProgress] = useState(100);

  // Continuous phase progress curves (each 25% of slider range)
  const tiltP = smooth(clamp01(progress / 25));
  const dikeP = smooth(clamp01((progress - 25) / 25));
  const erosionP = smooth(clamp01((progress - 50) / 25));
  const coverP = smooth(clamp01((progress - 75) / 25));

  const activePhase = progress <= 25 ? 1 : progress <= 50 ? 2 : progress <= 75 ? 3 : 4;
  const tiltDeg = tiltP * 20;

  // Outcrop box: x=16..344 (w=328), y=34..254 (h=220), center=(180, 174)
  // Ancient ground surface sits around y=56 before erosion, leaving open sky above it
  const ancientSurfaceClipPath = 'M 16,58 Q 100,53 180,57 T 344,55 L 344,256 L 16,256 Z';
  const erosionShiftY = (1 - erosionP) * -86;
  const unconformityPath = 'M 16,126 Q 57,116 98,127 T 180,121 T 262,128 T 344,120';
  const erodedClipPath = `${unconformityPath} L 344,256 L 16,256 Z`;
  const aboveUnconformityPath = `${unconformityPath} L 344,34 L 16,34 Z`;

  // Organic undulating basalt dike rising continuously from a visible deep magma chamber up to ancient surface (y=55)
  const dikePath =
    'M 94,256 C 102,226 118,216 138,214 C 145,196 151,180 159,162 C 169,140 178,120 190,94 C 197,78 203,66 208,54 L 228,54 C 222,68 217,80 211,96 C 200,122 191,142 182,164 C 175,182 170,198 166,214 C 186,216 200,226 208,256 Z';
  const dikeCenterLine =
    'M 150,240 C 153,218 159,198 168,176 C 177,154 186,134 197,108 C 205,88 212,70 218,54';

  // Extrusive basalt lava flow spreading sideways across the ancient surface once magma breaks out
  const lavaCapPath =
    'M 118,57 Q 158,47 196,44 Q 218,36 240,44 Q 284,47 332,55 L 332,58 Q 250,59 180,58 Q 145,58 118,57 Z';

  // Dike reaches the ancient surface at dikeP=0.72, then lava spreads outward across [0.72..1.0]
  const dikeRiseP = clamp01(dikeP / 0.76);
  const lavaP = smooth(clamp01((dikeP - 0.68) / 0.32));
  const dikeClipH = dikeRiseP * 204;
  const dikeClipY = 256 - dikeClipH;
  const lavaClipHalfW = lavaP * 118;

  const coverClipH = coverP * 88;
  const coverClipY = 128 - coverClipH;

  // Faint ghost of eroded upper dike + surface lava cap during erosion, fading gently once cover settles
  const ghostOpacity = erosionP * (1 - coverP * 0.72) * 0.44;
  const heatGlow = dikeP > 0.02 ? clamp01(1 - Math.max(0, erosionP * 0.85)) : 0;

  const phases = [
    { id: 1, target: 25, short: pickText(locale, '① 沉积并倾斜', '① Tilt') },
    { id: 2, target: 50, short: pickText(locale, '② 岩脉切穿', '② Dike') },
    { id: 3, target: 75, short: pickText(locale, '③ 抬升侵蚀', '③ Erode') },
    { id: 4, target: 100, short: pickText(locale, '④ 水平覆层', '④ Cover') },
  ] as const;

  const stageLabel = phases[activePhase - 1].short;

  const stageHeading =
    activePhase === 1
      ? pickText(locale, '① 沉积 A→B→C 后受挤压倾斜（下老上新）', '① Strata A→B→C Deposit & Tilt (Oldest Below)')
      : activePhase === 2
        ? pickText(locale, '② 深部岩浆沿裂隙上涌切穿 A–C，并在古地表铺出熔岩层', '② Magma Cuts A–C as a Dike & Erupts a Surface Lava Flow')
        : activePhase === 3
          ? pickText(locale, '③ 抬升风化削平顶部熔岩层与老岩层，截断岩脉', '③ Erosion Shaves Off the Lava Cap & Upper Dike')
          : pickText(locale, '④ 重新沉降沉积水平新覆层，形成角度不整合', '④ Horizontal Cover Beds Seal the Unconformity');

  // Chronological stack on right panel (top = youngest, bottom = oldest)
  const orderItems = [
    { id: 'cover', label: pickText(locale, '⑤ 水平覆层', '5. Cover'), color: '#d8c39e', active: coverP > 0.25, current: activePhase === 4 },
    { id: 'erode', label: pickText(locale, '④ 侵蚀截断', '4. Erosion'), color: '#dc2626', active: erosionP > 0.25, current: activePhase === 3 },
    { id: 'dike', label: pickText(locale, '③ 岩脉 D', '3. Dike D'), color: '#334155', active: dikeP > 0.25, current: activePhase === 2 },
    { id: 'bc', label: pickText(locale, '② 中B·新C', '2. B → C'), color: '#6e8d78', active: true, current: activePhase === 1 },
    { id: 'a', label: pickText(locale, '① 最老 A', '1. Oldest A'), color: '#b88456', active: true, current: activePhase === 1 },
  ];

  return (
    <EditorialPlate
      title={pickText(locale, '像侦探一样读地层：层序律与切割律', 'Reading Strata: Superposition & Cross-Cutting')}
      summary={pickText(
        locale,
        '未倒转岩层下老上新；后侵入岩脉切穿老层并留下烘烤边，波状侵蚀面截断岩脉，最后覆盖最年轻的水平岩层。',
        'Undisturbed beds are oldest below; a younger basalt dike cuts and bakes older beds before erosion truncates it beneath horizontal cover.',
      )}
      media={
        <svg
          className="earth-ext-svg"
          viewBox="0 0 480 270"
          role="img"
          aria-label={pickText(
            locale,
            '可分幕与拖动演进的地层层序律与切割律剖面图：展示倾斜岩层 A B C、深部玄武岩脉上涌切穿、抬升侵蚀截断残影、水平新覆层与右侧由老到新推理链',
            'Interactive geological outcrop illustrating superposition, basalt dike intrusion with baked margins, erosional truncation, horizontal cover beds, and chronological ordering',
          )}
        >
          <defs>
            <clipPath id="strataBoxClip">
              <rect x="16" y="34" width="328" height="220" rx="8" />
            </clipPath>
            <clipPath id="strataAncientSurfaceClip">
              <path d={ancientSurfaceClipPath} />
            </clipPath>
            <clipPath id="strataErodedClip">
              <path d={erodedClipPath} transform={`translate(0 ${erosionShiftY})`} />
            </clipPath>
            <clipPath id="strataGhostClip">
              <path d={aboveUnconformityPath} transform={`translate(0 ${erosionShiftY})`} />
            </clipPath>
            <clipPath id="strataAboveUnconformityClip">
              <path d={aboveUnconformityPath} />
            </clipPath>
            <clipPath id="strataDikeClip">
              <rect x="16" y={dikeClipY} width="328" height={dikeClipH} />
            </clipPath>
            <clipPath id="strataLavaClip">
              <rect x={218 - lavaClipHalfW} y="34" width={lavaClipHalfW * 2} height="30" />
            </clipPath>
            <clipPath id="strataCoverClip">
              <rect x="16" y={coverClipY} width="328" height={coverClipH} />
            </clipPath>

            {/* Lithology patterns: limestone brick, shale dashes, sandstone stipple, basalt joints */}
            <pattern id="patLimestone" width="22" height="14" patternUnits="userSpaceOnUse">
              <path d="M 0,7 H 22 M 11,0 V 7 M 0,7 V 14 M 22,7 V 14" stroke="#5c381c" strokeOpacity="0.22" strokeWidth="1" fill="none" />
            </pattern>
            <pattern id="patShale" width="18" height="10" patternUnits="userSpaceOnUse">
              <path d="M 2,3 H 9 M 11,8 H 17" stroke="#243a2e" strokeOpacity="0.26" strokeWidth="1.1" strokeLinecap="round" />
            </pattern>
            <pattern id="patSandstone" width="14" height="14" patternUnits="userSpaceOnUse">
              <circle cx="3" cy="4" r="1" fill="#6b4a20" fillOpacity="0.28" />
              <circle cx="10" cy="3" r="0.9" fill="#6b4a20" fillOpacity="0.24" />
              <circle cx="7" cy="10" r="1.1" fill="#6b4a20" fillOpacity="0.26" />
              <circle cx="13" cy="11" r="0.8" fill="#6b4a20" fillOpacity="0.22" />
            </pattern>
            <pattern id="patBasalt" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-22)">
              <path d="M 0,6 H 12 M 6,0 V 6" stroke="#94a3b8" strokeOpacity="0.24" strokeWidth="0.9" fill="none" />
            </pattern>

            <linearGradient id="dikeBodyGrad" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor={heatGlow > 0.25 ? '#9a3412' : '#1e293b'} />
              <stop offset="28%" stopColor={heatGlow > 0.25 ? '#7c2d12' : '#263449'} />
              <stop offset="72%" stopColor="#334155" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
            <radialGradient id="magmaFeederGrad" cx="50%" cy="100%" r="72%">
              <stop offset="0%" stopColor="#fb923c" stopOpacity="0.95" />
              <stop offset="52%" stopColor="#ea580c" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#7c2d12" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Header stage indicator */}
          <text x="16" y="23" fontSize="14" fontWeight="700" fill="var(--ink)">
            {stageHeading}
          </text>

          {/* Left Outcrop Panel Backdrop */}
          <rect x="16" y="34" width="328" height="220" rx="8" fill="var(--panel)" stroke="var(--line)" />

          <g clipPath="url(#strataBoxClip)">
            {/* Subtle ghost of eroded upper dike + surface lava cap so learners see WHY both vanished */}
            {ghostOpacity > 0.03 && dikeP > 0.4 && (
              <g clipPath="url(#strataGhostClip)" opacity={ghostOpacity}>
                <path
                  d={dikePath}
                  fill="#64748b"
                  fillOpacity="0.24"
                  stroke="#64748b"
                  strokeWidth="1.4"
                  strokeDasharray="4 4"
                />
                {lavaP > 0.05 && (
                  <path
                    d={lavaCapPath}
                    fill="#64748b"
                    fillOpacity="0.24"
                    stroke="#64748b"
                    strokeWidth="1.4"
                    strokeDasharray="4 4"
                  />
                )}
              </g>
            )}

            {/* Tilted lower strata + organic basalt dike + extrusive lava cap, shaved by descending erosion mask */}
            <g clipPath={erosionP > 0.01 ? 'url(#strataErodedClip)' : undefined}>
              {/* 3 sedimentary beds clipped cleanly at the ancient ground surface */}
              <g clipPath="url(#strataAncientSurfaceClip)">
                <g transform={`rotate(${tiltDeg} 180 174)`}>
                  {/* Layer A (oldest limestone) */}
                  <rect x="-120" y="204" width="600" height="140" fill="#b88456" />
                  <rect x="-120" y="204" width="600" height="140" fill="url(#patLimestone)" stroke="var(--panel)" strokeOpacity="0.45" strokeWidth="1.2" />

                  {/* Layer B (middle shale) */}
                  <rect x="-120" y="144" width="600" height="60" fill="#6e8d78" />
                  <rect x="-120" y="144" width="600" height="60" fill="url(#patShale)" stroke="var(--panel)" strokeOpacity="0.45" strokeWidth="1.2" />

                  {/* Layer C (upper sandstone) */}
                  <rect x="-120" y="84" width="600" height="60" fill="#cfa76e" />
                  <rect x="-120" y="84" width="600" height="60" fill="url(#patSandstone)" stroke="var(--panel)" strokeOpacity="0.45" strokeWidth="1.2" />

                  {/* Layer C+ cap before erosion */}
                  <rect x="-120" y="-36" width="600" height="120" fill="#9ea894" fillOpacity="0.62" />

                  {/* Upright bed badges riding directly on their strata */}
                  <g transform={`rotate(${-tiltDeg} 54 220)`}>
                    <rect x="30" y="208" width="48" height="22" rx="6" fill="#4a2b13" fillOpacity="0.76" />
                    <text x="54" y="224" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#ffffff">
                      {pickText(locale, '老 A', 'A')}
                    </text>
                  </g>
                  <g transform={`rotate(${-tiltDeg} 86 174)`}>
                    <rect x="62" y="162" width="48" height="22" rx="6" fill="#1e3528" fillOpacity="0.72" />
                    <text x="86" y="178" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#ffffff">
                      {pickText(locale, '中 B', 'B')}
                    </text>
                  </g>
                  <g transform={`rotate(${-tiltDeg} 286 124)`}>
                    <rect x="262" y="112" width="48" height="22" rx="6" fill="#5e3f16" fillOpacity="0.8" />
                    <text x="286" y="128" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#ffffff">
                      {pickText(locale, '新 C', 'C')}
                    </text>
                  </g>
                </g>
              </g>

              {/* Phase 2: Organic Basalt Dike growing upward from visible deep magma chamber */}
              {dikeP > 0.01 && (
                <>
                  <g clipPath="url(#strataDikeClip)">
                    {/* Baked contact metamorphic halo along chamber & dike walls */}
                    <path
                      d={dikePath}
                      fill="none"
                      stroke={heatGlow > 0.25 ? '#f97316' : '#7c2d12'}
                      strokeOpacity={0.38 + heatGlow * 0.45}
                      strokeWidth={heatGlow > 0.25 ? 7 : 4.5}
                      strokeLinejoin="round"
                    />
                    {/* Main unified magma chamber + basalt dike body */}
                    <path d={dikePath} fill="url(#dikeBodyGrad)" stroke="#0f172a" strokeWidth="1.4" />
                    <path d={dikePath} fill="url(#patBasalt)" />
                    {/* Glowing magma core inside chamber & dike while intruding */}
                    <ellipse cx="151" cy="254" rx="54" ry="34" fill="url(#magmaFeederGrad)" opacity={0.18 + heatGlow * 0.82} />
                    {heatGlow > 0.08 && (
                      <>
                        <path
                          d={dikeCenterLine}
                          fill="none"
                          stroke="#fdba74"
                          strokeOpacity={heatGlow * 0.7}
                          strokeWidth="2.8"
                          strokeLinecap="round"
                          strokeDasharray="6 6"
                        />
                        {/* Upward magma injection chevrons */}
                        <g stroke="#fef3c7" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={heatGlow * 0.9}>
                          <path d="M 164,190 L 170,180 L 175,191" />
                          <path d="M 183,146 L 189,136 L 194,147" />
                        </g>
                      </>
                    )}
                  </g>

                  {/* Extrusive lava cap spreading across ancient surface once dike breaks through */}
                  {lavaP > 0.02 && (
                    <g clipPath="url(#strataLavaClip)">
                      <path
                        d={lavaCapPath}
                        fill="#334155"
                        stroke={heatGlow > 0.25 ? '#f97316' : '#0f172a'}
                        strokeWidth={heatGlow > 0.25 ? 2 : 1.3}
                        strokeLinejoin="round"
                      />
                      <path d={lavaCapPath} fill="url(#patBasalt)" />
                      {heatGlow > 0.15 && (
                        <ellipse cx="218" cy="52" rx="18" ry="6" fill="#fb923c" fillOpacity={heatGlow * 0.65} />
                      )}
                    </g>
                  )}
                </>
              )}
            </g>

            {/* Phase 4: Horizontal younger cover beds cleanly clipped to exact unconformity curve */}
            {coverP > 0.01 && (
              <g clipPath="url(#strataAboveUnconformityClip)">
                <g clipPath="url(#strataCoverClip)">
                  <rect x="16" y="78" width="328" height="58" fill="#dcc8a2" fillOpacity="0.96" />
                  <rect x="16" y="78" width="328" height="58" fill="url(#patSandstone)" stroke="var(--panel)" strokeOpacity="0.5" strokeWidth="1" />
                  {/* Basal gravel pebbles resting along the unconformity */}
                  <g fill="#7c5a36" fillOpacity="0.58">
                    <ellipse cx="44" cy="117" rx="4.5" ry="2.5" />
                    <ellipse cx="86" cy="120" rx="3.8" ry="2.2" />
                    <ellipse cx="136" cy="119" rx="4.2" ry="2.4" />
                    <ellipse cx="192" cy="116" rx="4.8" ry="2.5" />
                    <ellipse cx="248" cy="121" rx="4.0" ry="2.3" />
                    <ellipse cx="304" cy="119" rx="4.5" ry="2.4" />
                  </g>
                  <rect x="16" y="44" width="328" height="34" fill="#b7c9b0" fillOpacity="0.92" />
                  <rect x="16" y="44" width="328" height="34" fill="url(#patShale)" stroke="var(--panel)" strokeOpacity="0.5" strokeWidth="1" />
                </g>
              </g>
            )}

            {/* Phase 3: Wavy erosional unconformity descending into place */}
            {erosionP > 0.05 && (
              <g transform={`translate(0 ${erosionShiftY})`} opacity={erosionP}>
                <path
                  d={unconformityPath}
                  fill="none"
                  stroke="#dc2626"
                  strokeWidth={activePhase === 3 ? 3.2 : 2.5}
                  strokeLinecap="round"
                />
                {/* Downward erosion indicator ticks during Phase 3 */}
                {activePhase === 3 && (
                  <g stroke="#dc2626" strokeWidth="1.6" strokeLinecap="round" opacity={0.85}>
                    <path d="M 88,96 V 112 M 84,108 L 88,113 L 92,108" fill="none" />
                    <path d="M 205,94 V 110 M 201,106 L 205,111 L 209,106" fill="none" />
                    <path d="M 294,96 V 112 M 290,108 L 294,113 L 298,108" fill="none" />
                  </g>
                )}
              </g>
            )}

            {/* Crisp Foreground Callout Pills (>= 13.5px) */}
            {dikeP > 0.22 && (
              <g opacity={clamp01((dikeP - 0.22) / 0.3)}>
                <rect x="106" y="226" width="90" height="22" rx="6" fill={heatGlow > 0.25 ? '#7c2d12' : '#0f172a'} fillOpacity="0.9" stroke={heatGlow > 0.25 ? '#fdba74' : '#64748b'} strokeWidth="1" />
                <text x="151" y="242" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#fff7ed">
                  {heatGlow > 0.25
                    ? pickText(locale, '深部岩浆房 ↑', 'Magma ↑')
                    : pickText(locale, '深部岩浆源', 'Magma Body')}
                </text>
              </g>
            )}

            {lavaP > 0.45 && erosionP < 0.45 && (
              <g opacity={clamp01((lavaP - 0.45) / 0.35) * (1 - erosionP * 2)}>
                <rect x="24" y="38" width="88" height="22" rx="6" fill="#0f172a" fillOpacity="0.86" stroke="#fb923c" strokeWidth="1" />
                <text x="68" y="54" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#fff7ed">
                  {pickText(locale, '喷出熔岩层', 'Lava Flow')}
                </text>
              </g>
            )}

            {dikeP > 0.45 && (
              <g opacity={clamp01((dikeP - 0.45) / 0.35)}>
                <rect x="148" y="162" width="60" height="22" rx="6" fill="#0f172a" fillOpacity="0.9" stroke="#fb923c" strokeOpacity={0.35 + heatGlow * 0.55} strokeWidth="1" />
                <text x="178" y="178" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#f8fafc">
                  {pickText(locale, '岩脉 D', 'Dike D')}
                </text>
              </g>
            )}

            {erosionP > 0.6 && (
              <g opacity={clamp01((erosionP - 0.6) / 0.35)}>
                <rect x="224" y="96" width="106" height="22" rx="6" fill="var(--panel)" fillOpacity="0.94" stroke="#dc2626" strokeWidth="1.2" />
                <text x="277" y="112" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#dc2626">
                  {pickText(locale, '波状不整合面', 'Unconformity')}
                </text>
              </g>
            )}

            {coverP > 0.65 && (
              <g opacity={clamp01((coverP - 0.65) / 0.35)}>
                <rect x="84" y="50" width="192" height="24" rx="6" fill="var(--panel)" fillOpacity="0.82" />
                <text x="180" y="67" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--ink)">
                  {pickText(locale, '水平新覆层（最年轻）', 'Horizontal Cover (Youngest)')}
                </text>
              </g>
            )}
          </g>

          {/* Right Panel: Stratigraphic Detective Order (Oldest at Bottom -> Youngest at Top) */}
          <g transform="translate(352 34)">
            <rect x="0" y="0" width="114" height="220" rx="8" fill="var(--panel)" stroke="var(--line)" />
            <text x="57" y="21" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="var(--ink)">
              {pickText(locale, '↑新 排序 ↓老', 'Order ↑New')}
            </text>
            <line x1="10" y1="29" x2="104" y2="29" stroke="var(--line)" />
            {orderItems.map((item, idx) => {
              const y = 37 + idx * 35;
              return (
                <g key={item.id} transform={`translate(6 ${y})`} opacity={item.active ? 1 : 0.34}>
                  <rect
                    x="0"
                    y="0"
                    width="102"
                    height="28"
                    rx="6"
                    fill="var(--surface)"
                    stroke={item.current ? 'var(--accent)' : 'var(--line)'}
                    strokeWidth={item.current ? 1.8 : 1}
                  />
                  <rect x="6" y="7" width="6" height="14" rx="3" fill={item.color} />
                  <text x="17" y="19" fontSize="13.5" fontWeight={item.current ? '700' : '600'} fill="var(--ink)">
                    {item.label}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      }
      bar={
        <div className="earth-ext-strata-bar">
          <div className="earth-ext-controls earth-ext-strata-acts" role="group" aria-label={pickText(locale, '选择地层演化阶段', 'Select stratigraphic phase')}>
            {phases.map((p) => (
              <button
                key={p.id}
                type="button"
                className="button compact"
                aria-pressed={activePhase === p.id}
                onClick={() => setProgress(p.target)}
              >
                {p.short}
              </button>
            ))}
          </div>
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
        </div>
      }
    />
  );
}
