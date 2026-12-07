import type { SealIconKind } from '../achievements';

const RADIAL_TICKS = Array.from({ length: 12 }, (_, i) => {
  const a = (i * 30 * Math.PI) / 180;
  const major = i % 3 === 0;
  const r1 = major ? 33.8 : 35.5;
  const r2 = 38;
  return {
    key: i,
    x1: Number((42 + Math.cos(a) * r1).toFixed(1)),
    y1: Number((42 + Math.sin(a) * r1).toFixed(1)),
    x2: Number((42 + Math.cos(a) * r2).toFixed(1)),
    y2: Number((42 + Math.sin(a) * r2).toFixed(1)),
    major,
  };
});

export function SealEmblemSvg({ icon, color }: { icon: SealIconKind; color: string }) {
  switch (icon) {
    case 'compass':
      return (
        <>
          <polygon points="42,17 45,30 42,27.5 39,30" fill={color} />
          <polygon points="42,40 45,27 42,29.5 39,27" fill="none" stroke={color} strokeWidth="0.9" />
          <line x1="30" y1="28.5" x2="54" y2="28.5" stroke={color} strokeWidth="0.85" />
          <circle cx="42" cy="28.5" r="2" fill={color} />
        </>
      );
    case 'globe':
      return (
        <>
          <circle cx="42" cy="28.5" r="10" fill="none" stroke={color} strokeWidth="1" />
          <ellipse cx="42" cy="28.5" rx="4.8" ry="10" fill="none" stroke={color} strokeWidth="0.85" />
          <line x1="32" y1="28.5" x2="52" y2="28.5" stroke={color} strokeWidth="0.85" />
        </>
      );
    case 'tin':
      return (
        <>
          <polygon points="42,18 52.5,35.5 31.5,35.5" fill="none" stroke={color} strokeWidth="1" />
          <line x1="42" y1="18" x2="42" y2="29.5" stroke={color} strokeWidth="0.8" />
          <line x1="31.5" y1="35.5" x2="42" y2="29.5" stroke={color} strokeWidth="0.8" />
          <line x1="52.5" y1="35.5" x2="42" y2="29.5" stroke={color} strokeWidth="0.8" />
          <circle cx="42" cy="29.5" r="1.7" fill={color} />
        </>
      );
    case 'conic':
      return (
        <>
          <path d="M30.5,35.5 A17,17 0 0,1 53.5,35.5" fill="none" stroke={color} strokeWidth="1" />
          <path d="M35,28 A10,10 0 0,1 49,28" fill="none" stroke={color} strokeWidth="0.85" />
          <line x1="42" y1="17" x2="30.5" y2="35.5" stroke={color} strokeWidth="0.85" />
          <line x1="42" y1="17" x2="42" y2="37" stroke={color} strokeWidth="0.85" />
          <line x1="42" y1="17" x2="53.5" y2="35.5" stroke={color} strokeWidth="0.85" />
        </>
      );
    case 'prism':
      return (
        <>
          <polygon points="42,18.5 51.5,35.5 32.5,35.5" fill="none" stroke={color} strokeWidth="1" />
          <line x1="27.5" y1="29.5" x2="37" y2="27" stroke={color} strokeWidth="0.9" />
          <line x1="46.5" y1="26" x2="56.5" y2="23" stroke={color} strokeWidth="0.8" />
          <line x1="47.5" y1="28" x2="56.5" y2="28" stroke={color} strokeWidth="0.8" />
          <line x1="48.5" y1="30" x2="56.5" y2="33" stroke={color} strokeWidth="0.8" />
        </>
      );
    case 'hydro':
      return (
        <>
          <path
            d="M42,38.5 L42,19 M42,30.5 L34.5,23.5 M42,26.5 L49.5,20 M42,34.5 L48.5,28.5"
            fill="none"
            stroke={color}
            strokeWidth="1"
            strokeLinecap="round"
          />
          <circle cx="42" cy="19" r="1.4" fill={color} />
          <circle cx="34.5" cy="23.5" r="1.2" fill={color} />
          <circle cx="49.5" cy="20" r="1.2" fill={color} />
        </>
      );
    case 'atlas':
      return (
        <>
          <rect x="31.5" y="21" width="21" height="14.5" fill="none" stroke={color} strokeWidth="0.95" />
          <line x1="38.5" y1="21" x2="38.5" y2="35.5" stroke={color} strokeWidth="0.8" />
          <line x1="45.5" y1="21" x2="45.5" y2="35.5" stroke={color} strokeWidth="0.8" />
        </>
      );
    case 'query':
      return (
        <>
          <circle cx="40" cy="27" r="7.5" fill="none" stroke={color} strokeWidth="0.95" />
          <line x1="45.5" y1="32.5" x2="52" y2="38.5" stroke={color} strokeWidth="0.95" />
          <line x1="35.5" y1="27" x2="44.5" y2="27" stroke={color} strokeWidth="0.75" />
          <line x1="40" y1="22.5" x2="40" y2="31.5" stroke={color} strokeWidth="0.75" />
        </>
      );
    case 'kriging':
      return (
        <>
          <ellipse cx="42" cy="28.5" rx="11.5" ry="6.5" transform="rotate(-18 42 28.5)" fill="none" stroke={color} strokeWidth="0.85" />
          <ellipse cx="42" cy="28.5" rx="6.5" ry="3.6" transform="rotate(-18 42 28.5)" fill="none" stroke={color} strokeWidth="0.85" />
          <circle cx="42" cy="28.5" r="1.7" fill={color} />
        </>
      );
    case 'draft':
      return (
        <>
          <polygon points="32.5,35.5 32.5,19.5 51.5,35.5" fill="none" stroke={color} strokeWidth="0.95" />
          <polygon points="36,32.5 36,26.5 43.5,32.5" fill="none" stroke={color} strokeWidth="0.75" />
        </>
      );
    case 'waypoint':
      return (
        <>
          <path d="M42,37.5 L35.2,27.5 A7.2,7.2 0 1,1 48.8,27.5 Z" fill="none" stroke={color} strokeWidth="0.95" />
          <circle cx="42" cy="25" r="2.2" fill={color} />
        </>
      );
    case 'curator':
      return (
        <>
          <rect x="32" y="21.5" width="20" height="14" fill="none" stroke={color} strokeWidth="0.9" />
          <rect x="35.5" y="24.5" width="13" height="8" fill="none" stroke={color} strokeWidth="0.75" />
          <circle cx="42" cy="28.5" r="1.6" fill={color} />
        </>
      );
    case 'sink':
      return (
        <>
          <circle cx="42" cy="28.5" r="10" fill="none" stroke={color} strokeWidth="0.9" />
          <circle cx="42" cy="28.5" r="5.5" fill="none" stroke={color} strokeWidth="0.85" />
          <line x1="42" y1="18.5" x2="42" y2="24.5" stroke={color} strokeWidth="0.85" />
          <line x1="42" y1="38.5" x2="42" y2="32.5" stroke={color} strokeWidth="0.85" />
          <line x1="32" y1="28.5" x2="38" y2="28.5" stroke={color} strokeWidth="0.85" />
          <line x1="52" y1="28.5" x2="46" y2="28.5" stroke={color} strokeWidth="0.85" />
          <circle cx="42" cy="28.5" r="1.8" fill={color} />
        </>
      );
    case 'polar':
      return (
        <>
          <circle cx="42" cy="28.5" r="10.5" fill="none" stroke={color} strokeWidth="0.9" />
          <circle cx="42" cy="28.5" r="5.5" fill="none" stroke={color} strokeWidth="0.7" />
          <line x1="31.5" y1="28.5" x2="52.5" y2="28.5" stroke={color} strokeWidth="0.7" />
          <line x1="36.75" y1="19.4" x2="47.25" y2="37.6" stroke={color} strokeWidth="0.7" />
          <line x1="47.25" y1="19.4" x2="36.75" y2="37.6" stroke={color} strokeWidth="0.7" />
          <circle cx="42" cy="28.5" r="1.8" fill={color} />
        </>
      );
    case 'bilingual':
      return (
        <>
          <circle cx="38" cy="28.5" r="7" fill="none" stroke={color} strokeWidth="0.9" />
          <circle cx="46" cy="28.5" r="7" fill="none" stroke={color} strokeWidth="0.9" />
          <circle cx="42" cy="28.5" r="1.5" fill={color} />
        </>
      );
    case 'level':
    default:
      return (
        <>
          <line x1="30.5" y1="28.5" x2="53.5" y2="28.5" stroke={color} strokeWidth="0.95" />
          <polygon points="42,20.5 46.5,28.5 37.5,28.5" fill="none" stroke={color} strokeWidth="0.95" />
          <line x1="42" y1="28.5" x2="42" y2="36.5" stroke={color} strokeWidth="0.95" />
          <line x1="37.5" y1="36.5" x2="46.5" y2="36.5" stroke={color} strokeWidth="0.95" />
        </>
      );
  }
}

export function CartographicSealSvg({
  icon,
  code,
  unlocked,
  maskedSecret = false,
  size = 56,
  accentColor = 'var(--accent)',
  innerColor = 'color-mix(in srgb, var(--accent) 34%, transparent)',
  fillColor = 'color-mix(in srgb, var(--accent) 7%, transparent)',
  lockedColor = 'var(--line-strong)',
  lockedTextColor = 'var(--muted)',
}: {
  icon: SealIconKind;
  code: string;
  unlocked: boolean;
  maskedSecret?: boolean;
  size?: number;
  accentColor?: string;
  innerColor?: string;
  fillColor?: string;
  lockedColor?: string;
  lockedTextColor?: string;
}) {
  const stroke = unlocked ? accentColor : lockedColor;
  const ringInner = unlocked ? innerColor : lockedColor;

  return (
    <svg width={size} height={size} viewBox="0 0 84 84" aria-hidden="true">
      <circle
        cx="42"
        cy="42"
        r="38"
        fill={unlocked ? fillColor : 'none'}
        stroke={stroke}
        strokeWidth={unlocked ? '1.1' : '0.8'}
        strokeDasharray={unlocked ? undefined : '2.5 3.5'}
      />
      <circle cx="42" cy="42" r="33" fill="none" stroke={ringInner} strokeWidth="0.55" />
      {RADIAL_TICKS.map((t) => (
        <line
          key={t.key}
          x1={t.x1}
          y1={t.y1}
          x2={t.x2}
          y2={t.y2}
          stroke={unlocked ? (t.major ? accentColor : innerColor) : lockedColor}
          strokeWidth={t.major ? '0.9' : '0.55'}
        />
      ))}
      {maskedSecret ? (
        <text
          x="42"
          y="35"
          textAnchor="middle"
          fill={lockedTextColor}
          fontFamily="'IBM Plex Mono', Consolas, monospace"
          fontSize="18"
          fontWeight="600"
        >
          ?
        </text>
      ) : (
        <SealEmblemSvg icon={icon} color={stroke} />
      )}
      <line x1="26" y1="47" x2="58" y2="47" stroke={ringInner} strokeWidth="0.6" />
      <text
        x="42"
        y="58.5"
        textAnchor="middle"
        fill={unlocked ? accentColor : lockedTextColor}
        fontFamily="'IBM Plex Mono', Consolas, monospace"
        fontSize="10"
        fontWeight="600"
        letterSpacing="0.8"
      >
        {maskedSecret ? '???' : code}
      </text>
    </svg>
  );
}
