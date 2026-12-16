import { useState } from 'react';
import { assetUrl } from './base-url';
import { pickText, useLocale } from './i18n';

/* -------------------------------------------------------------------------- */
/* Plate 1: Publication-Grade Dual-Theme Seismic Tomography & PREM Velocity   */
/* -------------------------------------------------------------------------- */
export function SeismicCtPlate() {
  const [locale] = useLocale();
  const [focus, setFocus] = useState<'all' | 'p' | 's'>('all');

  const pOpacity = focus === 's' ? 0.24 : 1;
  const sOpacity = focus === 'p' ? 0.2 : 1;

  return (
    <div className="earth-ext-plate">
      <svg
        className="earth-ext-svg"
        viewBox="0 0 640 310"
        role="img"
        aria-label={pickText(
          locale,
          '地震波给地球做 CT：左图为 P 波 103 到 142 度影区与 S 波 103 到 180 度盲区，右图为 PREM 纵横波速随深度变化曲线',
          'Seismic tomography of Earth: left shows P-wave 103–142° shadow zone and S-wave 103–180° shadow zone; right shows PREM Vp and Vs velocity profiles vs. depth',
        )}
      >
        <defs>
          <radialGradient id="extMantleGrad" cx="46%" cy="42%" r="60%">
            <stop offset="0%" stopColor="#d97742" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#8c351c" stopOpacity="0.92" />
          </radialGradient>
          <radialGradient id="extOuterGrad" cx="46%" cy="42%" r="58%">
            <stop offset="0%" stopColor="#f5c96b" />
            <stop offset="100%" stopColor="#c97422" />
          </radialGradient>
          <radialGradient id="extInnerGrad" cx="44%" cy="40%" r="60%">
            <stop offset="0%" stopColor="#fef6d8" />
            <stop offset="100%" stopColor="#e3be68" />
          </radialGradient>
        </defs>

        {/* Left Half: Earth Concentric Cross-Section */}
        <g transform="translate(175 158)">
          <circle r="118" fill="url(#extMantleGrad)" stroke="var(--ink)" strokeOpacity="0.45" strokeWidth="3.2" />
          <circle r="64" fill="url(#extOuterGrad)" stroke="var(--panel)" strokeOpacity="0.55" strokeWidth="1.2" />
          <circle r="23" fill="url(#extInnerGrad)" stroke="var(--panel)" strokeOpacity="0.6" strokeWidth="1" />

          {/* P-wave shadow zone arcs (103°–142° on both flanks) */}
          <path d="M -115,27 A 118,118 0 0,0 -73,93" fill="none" stroke="#0284c7" strokeWidth="6" strokeLinecap="round" opacity={pOpacity * 0.78} />
          <path d="M 115,27 A 118,118 0 0,1 73,93" fill="none" stroke="#0284c7" strokeWidth="6" strokeLinecap="round" opacity={pOpacity * 0.78} />

          {/* S-wave shadow hemisphere arc (103°–180° bottom) */}
          <path d="M -126,29 A 129,129 0 0,0 126,29" fill="none" stroke="#dc2626" strokeWidth="3.5" strokeDasharray="6 5" opacity={sOpacity * 0.85} />

          {/* P-wave rays */}
          <g fill="none" stroke="#0ea5e9" strokeWidth="1.8" opacity={pOpacity}>
            <path d="M 0,-118 Q -64,-72 -114,26" />
            <path d="M 0,-118 Q 64,-72 114,26" />
            <path d="M 0,-118 Q -22,-84 -32,-56 Q -24,0 -44,47 Q -56,78 -72,94" />
            <path d="M 0,-118 Q 22,-84 32,-56 Q 24,0 44,47 Q 56,78 72,94" />
            <path d="M 0,-118 Q -10,-80 -12,-63 Q -8,0 -14,63 Q -18,90 -24,115" />
            <path d="M 0,-118 Q 10,-80 12,-63 Q 8,0 14,63 Q 18,90 24,115" />
          </g>

          {/* S-wave rays */}
          <g fill="none" stroke="#f97316" strokeWidth="1.9" strokeDasharray="5 4" opacity={sOpacity}>
            <path d="M 0,-118 Q -74,-52 -106,-52" />
            <path d="M 0,-118 Q 74,-52 106,-52" />
            <path d="M 0,-118 Q -42,-78 -54,-34" />
            <path d="M 0,-118 Q 42,-78 54,-34" />
          </g>
          <g fill="none" stroke="#f97316" strokeWidth="1.8" opacity={sOpacity}>
            <circle cx="-54" cy="-34" r="4" />
            <circle cx="54" cy="-34" r="4" />
          </g>

          <circle cx="0" cy="-118" r="6" fill="#fef08a" stroke="#b91c1c" strokeWidth="2" />
          <text x="0" y="-131" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--ink)">
            {pickText(locale, '震源 0°', 'Focus 0°')}
          </text>
          <text x="-134" y="34" textAnchor="end" fontSize="12" fontFamily="var(--mono)" fill="var(--muted)">103°</text>
          <text x="134" y="34" textAnchor="start" fontSize="12" fontFamily="var(--mono)" fill="var(--muted)">103°</text>
          <text x="0" y="144" textAnchor="middle" fontSize="12" fontWeight="700" fill="#dc2626" opacity={sOpacity}>
            {pickText(locale, 'S 波盲区（103°–180°）', 'S-Wave Shadow (103°–180°)')}
          </text>
        </g>

        {/* Right Half: PREM Wave Velocity vs Depth Chart */}
        <g transform="translate(362 34)">
          <text x="0" y="10" fontSize="13" fontWeight="700" fill="var(--ink)">
            {pickText(locale, 'PREM 地震波速随深度剖面', 'PREM Velocity vs. Depth')}
          </text>

          <rect x="0" y="26" width="248" height="192" rx="8" fill="var(--surface)" stroke="var(--line)" />

          <line x1="0" y1="114" x2="248" y2="114" stroke="var(--earth-gutenberg)" strokeDasharray="4 4" strokeOpacity="0.7" />
          <text x="242" y="109" textAnchor="end" fontSize="11.5" fontFamily="var(--mono)" fill="var(--earth-gutenberg)">
            {pickText(locale, '古登堡面 2,891 km', 'Gutenberg 2,891 km')}
          </text>

          <line x1="0" y1="182" x2="248" y2="182" stroke="var(--muted)" strokeDasharray="3 4" strokeOpacity="0.55" />
          <text x="242" y="177" textAnchor="end" fontSize="11.5" fontFamily="var(--mono)" fill="var(--muted)">
            {pickText(locale, '莱曼面 5,150 km', 'Lehmann 5,150 km')}
          </text>

          <polyline
            fill="none"
            stroke="#0ea5e9"
            strokeWidth="2.6"
            opacity={pOpacity}
            points="92,28 118,36 168,72 216,112 128,116 158,180 176,184 182,216"
          />
          <text x="218" y="96" fontSize="12" fontWeight="700" fontFamily="var(--mono)" fill="#0ea5e9" opacity={pOpacity}>
            Vp
          </text>

          <polyline
            fill="none"
            stroke="#f97316"
            strokeWidth="2.4"
            strokeDasharray="6 4"
            opacity={sOpacity}
            points="54,28 72,36 96,72 114,112"
          />
          <circle cx="114" cy="112" r="4" fill="#f97316" opacity={sOpacity} />
          <text x="58" y="146" fontSize="12" fontWeight="700" fill="#f97316" opacity={sOpacity}>
            {pickText(locale, 'Vs 在液态外核消失', 'Vs stops in liquid core')}
          </text>

          <text x="4" y="234" fontSize="11.5" fontFamily="var(--mono)" fill="var(--muted)">0 km/s</text>
          <text x="124" y="234" textAnchor="middle" fontSize="11.5" fontFamily="var(--mono)" fill="var(--muted)">
            {pickText(locale, '波速 (km/s)', 'Velocity (km/s)')}
          </text>
          <text x="246" y="234" textAnchor="end" fontSize="11.5" fontFamily="var(--mono)" fill="var(--muted)">14 km/s</text>
        </g>
      </svg>

      <div className="earth-ext-controls" role="group" aria-label={pickText(locale, '切换高亮地震波影区', 'Highlight seismic wave shadow zone')}>
        {(
          [
            ['all', pickText(locale, '全部波型', 'All Waves')],
            ['p', pickText(locale, '仅看 P 波（103°–142° 影区）', 'P-Wave Only (103°–142°)')],
            ['s', pickText(locale, '仅看 S 波（103°–180° 盲区）', 'S-Wave Only (103°–180°)')],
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
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Plate 2: Archival Lithograph Geological Block Diagram (Strata & Dike)      */
/* -------------------------------------------------------------------------- */
export function StrataLawsPlate() {
  const [locale] = useLocale();
  return (
    <div className="earth-ext-plate">
      <figure className="earth-ext-figure">
        <img
          src={assetUrl('/data/illus-earth-strata-laws-plate.jpg')}
          alt={pickText(
            locale,
            '博物志岩层立体切块图：底部三层倾斜沉积岩被暗色玄武岩岩脉斜向切穿，岩脉在波状侵蚀不整合面处中止，上方覆盖两层水平新沉积岩与丘陵河谷',
            'Archival geological block diagram showing three tilted lower strata cut by a dark basalt dike terminating at a wavy erosional unconformity beneath horizontal younger beds',
          )}
          loading="lazy"
        />
      </figure>
      <ol className="earth-ext-order" aria-label={pickText(locale, '地质事件先后顺序', 'Chronological order of geological events')}>
        <li><em>①</em> {pickText(locale, '底部沉积（下老上新）', 'Lower deposition (oldest below)')}</li>
        <li><em>②</em> {pickText(locale, '构造倾斜与岩脉切穿', 'Tilting & igneous dike intrusion')}</li>
        <li><em>③</em> {pickText(locale, '抬升侵蚀成波状不整合面', 'Uplift & wavy erosional unconformity')}</li>
        <li><em>④</em> {pickText(locale, '沉积水平新覆盖层', 'Younger horizontal cover beds')}</li>
      </ol>
    </div>
  );
}
