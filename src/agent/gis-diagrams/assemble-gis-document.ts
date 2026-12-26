export const AGIS_DIAGRAM_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src 'none'; connect-src 'none'; frame-src 'none'; object-src 'none';";

export const AGIS_THEME_VARS = [
  '--bg',
  '--panel',
  '--surface',
  '--surface-hover',
  '--ink',
  '--muted',
  '--subtle',
  '--accent',
  '--accent-hover',
  '--on-accent',
  '--mint',
  '--line',
  '--line-strong',
  '--font-sans',
  '--mono',
] as const;

export interface AgisDiagramThemeSnapshot {
  isDark: boolean;
  vars?: Record<string, string>;
}

const DEFAULT_LIGHT_VARS: Record<(typeof AGIS_THEME_VARS)[number], string> = {
  '--bg': '#f4f6f8',
  '--panel': '#ffffff',
  '--surface': '#f8fafc',
  '--surface-hover': '#f1f5f9',
  '--ink': '#111827',
  '--muted': '#525d6e',
  '--subtle': '#8892a2',
  '--accent': '#0f766e',
  '--accent-hover': '#0d5e58',
  '--on-accent': '#ffffff',
  '--mint': '#e6f4f1',
  '--line': '#e2e8f0',
  '--line-strong': '#cbd5e1',
  '--font-sans':
    '"IBM Plex Sans", "Noto Sans SC", "PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei", system-ui, sans-serif',
  '--mono': '"IBM Plex Mono", ui-monospace, "Cascadia Mono", Consolas, monospace',
};

const DEFAULT_DARK_VARS: Record<(typeof AGIS_THEME_VARS)[number], string> = {
  '--bg': '#0c1116',
  '--panel': '#131a22',
  '--surface': '#0f151c',
  '--surface-hover': '#1a2430',
  '--ink': '#edf2f7',
  '--muted': '#94a3b8',
  '--subtle': '#64748b',
  '--accent': '#14b8a6',
  '--accent-hover': '#0d9488',
  '--on-accent': '#072926',
  '--mint': '#122d2c',
  '--line': '#212c38',
  '--line-strong': '#324152',
  '--font-sans': DEFAULT_LIGHT_VARS['--font-sans'],
  '--mono': DEFAULT_LIGHT_VARS['--mono'],
};

/** 6 Editorial Diorama mineral SVG color ramps (light: soft fill + deep ink; dark: deep fill + light ink). */
export const MINERAL_SVG_RAMPS: Record<
  string,
  {
    lightFill: string;
    lightStroke: string;
    lightTitle: string;
    lightSub: string;
    darkFill: string;
    darkStroke: string;
    darkTitle: string;
    darkSub: string;
  }
> = {
  teal: {
    lightFill: '#e6f4f1',
    lightStroke: '#0f766e',
    lightTitle: '#084c47',
    lightSub: '#0f766e',
    darkFill: '#102e2c',
    darkStroke: '#2dd4bf',
    darkTitle: '#ccfbf1',
    darkSub: '#5eead4',
  },
  slate: {
    lightFill: '#f1f5f9',
    lightStroke: '#64748b',
    lightTitle: '#1e293b',
    lightSub: '#475569',
    darkFill: '#1e293b',
    darkStroke: '#94a3b8',
    darkTitle: '#e2e8f0',
    darkSub: '#cbd5e1',
  },
  ochre: {
    lightFill: '#fef3c7',
    lightStroke: '#b45309',
    lightTitle: '#78350f',
    lightSub: '#92400e',
    darkFill: '#33230f',
    darkStroke: '#f59e0b',
    darkTitle: '#fef3c7',
    darkSub: '#fcd34d',
  },
  cobalt: {
    lightFill: '#e0f2fe',
    lightStroke: '#0369a1',
    lightTitle: '#0c4a6e',
    lightSub: '#0369a1',
    darkFill: '#0e293d',
    darkStroke: '#38bdf8',
    darkTitle: '#e0f2fe',
    darkSub: '#7dd3fc',
  },
  moss: {
    lightFill: '#ecfccb',
    lightStroke: '#4d7c0f',
    lightTitle: '#365314',
    lightSub: '#4d7c0f',
    darkFill: '#1e2d13',
    darkStroke: '#a3e635',
    darkTitle: '#ecfccb',
    darkSub: '#bef264',
  },
  terracotta: {
    lightFill: '#fee2e2',
    lightStroke: '#b91c1c',
    lightTitle: '#7f1d1d',
    lightSub: '#991b1b',
    darkFill: '#351717',
    darkStroke: '#f87171',
    darkTitle: '#fee2e2',
    darkSub: '#fca5a5',
  },
};

function buildMineralSvgCss(): string {
  const rampClasses = Object.keys(MINERAL_SVG_RAMPS)
    .map((n) => `.c-${n}`)
    .join(', ');
  const rampDefs = Object.entries(MINERAL_SVG_RAMPS)
    .map(
      ([name, r]) =>
        `svg .c-${name} { --rf: ${r.lightFill}; --rs: ${r.lightStroke}; --rt: ${r.lightTitle}; --rb: ${r.lightSub}; }\n` +
        `html[data-theme="dark"] svg .c-${name} { --rf: ${r.darkFill}; --rs: ${r.darkStroke}; --rt: ${r.darkTitle}; --rb: ${r.darkSub}; }`,
    )
    .join('\n');

  return `
:root {
  --agis-hatch-ink: rgba(23, 53, 62, 0.22);
  --agis-teal-1: #dff0ec; --agis-teal-2: #c5e2db;
  --agis-slate-1: #e9eef3; --agis-slate-2: #d4dde6;
  --agis-ochre-1: #f5ebd4; --agis-ochre-2: #e6d1a4;
  --agis-cobalt-1: #dfeef8; --agis-cobalt-2: #bfdcf0;
  --agis-moss-1: #e4f0dc; --agis-moss-2: #c9dfb9;
  --agis-terracotta-1: #f4e2dd; --agis-terracotta-2: #e3c2b8;
  --agis-gas-1: #f0d58c; --agis-gas-2: #d6a947;
  --agis-oil-1: #7a412c; --agis-oil-2: #4c2518;
  --agis-water-1: #5a9bc8; --agis-water-2: #2f6c9a;
  --agis-coal-1: #454d58; --agis-coal-2: #242a32;
}
html[data-theme="dark"] {
  --agis-hatch-ink: rgba(226, 232, 240, 0.22);
  --agis-teal-1: #163a37; --agis-teal-2: #0f2927;
  --agis-slate-1: #232d3b; --agis-slate-2: #17202b;
  --agis-ochre-1: #3e2e17; --agis-ochre-2: #2b1f0f;
  --agis-cobalt-1: #14324a; --agis-cobalt-2: #0d2233;
  --agis-moss-1: #1f331c; --agis-moss-2: #142212;
  --agis-terracotta-1: #3d211d; --agis-terracotta-2: #291512;
  --agis-gas-1: #d4a445; --agis-gas-2: #8c651c;
  --agis-oil-1: #8f4a32; --agis-oil-2: #542819;
  --agis-water-1: #3c82b5; --agis-water-2: #1d4c70;
  --agis-coal-1: #374151; --agis-coal-2: #181e27;
}
svg text { font-family: var(--font-sans); fill: var(--ink); }
svg .t, svg .th, svg .ts { font-size: var(--agis-label, 13px); }
svg .th { font-weight: 580; }
svg .ts { fill: var(--muted); }
svg .arr, svg .edge { stroke: var(--muted); stroke-width: 1.4; fill: none; }
svg .leader { stroke: var(--muted); stroke-width: 1; stroke-dasharray: 2.5 3; fill: none; opacity: 0.78; }
${rampDefs}
svg :is(${rampClasses}):is(rect, circle, ellipse, polygon, path):not([fill]),
svg :is(${rampClasses}) :is(rect, circle, ellipse, polygon, path):not([fill]) { fill: var(--rf); }
svg :is(${rampClasses}):is(rect, circle, ellipse, polygon, path):not([stroke]),
svg :is(${rampClasses}) :is(rect, circle, ellipse, polygon, path):not([stroke]) { stroke: var(--rs); }
svg :is(${rampClasses}) text:not(.ts) { fill: var(--rt); }
svg :is(${rampClasses}) text.ts { fill: var(--rb); }
`;
}

function sanitizeCssVarValue(raw: string): string {
  return raw.replace(/[;<>{}\r\n]/g, '').trim();
}

function buildRootVarsCss(theme: AgisDiagramThemeSnapshot): string {
  const base = theme.isDark ? DEFAULT_DARK_VARS : DEFAULT_LIGHT_VARS;
  const merged: Record<string, string> = { ...base };
  if (theme.vars) {
    for (const key of AGIS_THEME_VARS) {
      const candidate = theme.vars[key];
      if (typeof candidate === 'string' && candidate.trim()) {
        merged[key] = sanitizeCssVarValue(candidate);
      }
    }
  }
  const lines = Object.entries(merged)
    .map(([k, v]) => `  ${k}: ${v};`)
    .join('\n');
  return `:root {\n${lines}\n}`;
}

export function captureHostThemeSnapshot(): AgisDiagramThemeSnapshot {
  if (typeof document === 'undefined' || typeof getComputedStyle === 'undefined') {
    return { isDark: false };
  }
  const root = document.documentElement;
  const isDark = root.getAttribute('data-theme') === 'dark';
  const style = getComputedStyle(root);
  const vars: Record<string, string> = {};
  for (const key of AGIS_THEME_VARS) {
    const val = style.getPropertyValue(key).trim();
    if (val) vars[key] = val;
  }
  return { isDark, vars };
}

const BASE_STYLES_CSS = `
* { box-sizing: border-box; margin: 0; }
html, body {
  background: var(--panel);
  color: var(--ink);
  color-scheme: light;
  font-family: var(--font-sans);
  font-size: 14px;
  line-height: 1.62;
  overflow: hidden;
  -webkit-font-smoothing: antialiased;
}
html[data-theme="dark"], html[data-theme="dark"] body {
  color-scheme: dark;
  background: var(--panel);
}
#agis-root { width: 100%; padding: 4px 0; }
#agis-root svg { max-width: 100%; }
h1, h2, h3, h4 { color: var(--ink); font-weight: 580; line-height: 1.35; letter-spacing: -0.015em; text-wrap: balance; }
h3 { font-size: 15px; margin-bottom: 8px; }
h4 { font-size: 14px; margin-bottom: 6px; }
p { color: var(--ink); margin-bottom: 8px; max-width: 65ch; text-wrap: pretty; }
small, .muted { color: var(--muted); font-size: 13px; line-height: 1.45; }
button {
  font-family: inherit;
  font-size: 13px;
  font-weight: 400;
  line-height: 1.38;
  padding: 5px 11px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: transparent;
  color: var(--ink);
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease;
}
button:hover:not(:disabled) {
  background: var(--surface-hover);
  border-color: var(--accent);
  color: var(--accent);
}
button.primary {
  background: var(--mint);
  border-color: var(--accent);
  color: var(--accent);
  font-weight: 560;
}
button.primary:hover:not(:disabled) {
  background: var(--accent);
  color: var(--on-accent);
}
button:disabled { opacity: 0.45; cursor: not-allowed; }
input[type="range"] {
  accent-color: var(--accent);
  cursor: pointer;
}
code {
  font-family: var(--mono);
  font-size: 13px;
  background: var(--surface);
  color: var(--ink);
  padding: 1px 5px;
  border-radius: 4px;
  border: 1px solid var(--line);
}
.card {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 12px;
}
.badge {
  display: inline-flex;
  align-items: center;
  font-size: 13px;
  font-weight: 400;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--mint);
  color: var(--accent);
  border: 1px solid var(--line);
}
table { width: 100%; border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; }
th, td { padding: 6px 8px; border-bottom: 1px solid var(--line); text-align: left; }
th { font-weight: 600; color: var(--muted); }
[onclick*="askTutor"] { cursor: pointer; }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}
`;

function buildBridgeScript(bridgeToken: string): string {
  const safeToken = JSON.stringify(bridgeToken);
  return `(function(){
var TOKEN = ${safeToken};
var lastHeight = 0;
var lastAskAt = 0;
var pwFields = [];
document.addEventListener('input', function(e) {
  var t = e.target;
  if (!t || (t.type !== 'password' && pwFields.indexOf(t) < 0)) return;
  if (pwFields.indexOf(t) < 0) pwFields.push(t);
  t._agisVal = t.value;
}, true);
function stripSecrets(text) {
  if (typeof text !== 'string') return '';
  var out = text;
  var dots = '••••••';
  pwFields.concat([].slice.call(document.querySelectorAll('input[type="password"]'))).forEach(function(f) {
    [f.value, f._agisVal].forEach(function(v) { if (v) out = out.split(v).join(dots); });
  });
  return out.trim().slice(0, 240);
}
function inspectFigure(root,raw) {
  if (!root || !root.clientWidth) return;
  var bounds=root.getBoundingClientRect(), boxes=[], review=false, severe=raw>648;
  function luminance(css) {
    var c=css.match(/[0-9.]+/g);
    if (!c || c.length!==3 || css.indexOf('rgb')!==0) return null;
    return c.reduce(function(sum,v,i){
      var x=Number(v)/255;
      return sum+[.2126,.7152,.0722][i]*(x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4));
    },0);
  }
  var bg=luminance(getComputedStyle(document.body).backgroundColor);
  Array.from(root.querySelectorAll('svg text')).slice(0,160).forEach(function(t) {
    var r=t.getBoundingClientRect(), m=t.getScreenCTM(), css=getComputedStyle(t);
    if (!r.width || !m || css.visibility==='hidden') return;
    var ink=luminance(css.fill);
    if (ink!=null && bg!=null && (Math.max(ink,bg)+.05)/(Math.min(ink,bg)+.05)<3) review=true;
    var size=parseFloat(css.fontSize)*Math.hypot(m.c,m.d);
    if(size<12.98 || r.left<bounds.left-2 || r.right>bounds.right+2 || r.top<bounds.top-2 || r.bottom>bounds.bottom+2) severe=true;
    if(boxes.some(function(b){return Math.min(r.right,b.right)-Math.max(r.left,b.left)>3 &&
      Math.min(r.bottom,b.bottom)-Math.max(r.top,b.top)>3;})) review=true;
    boxes.push(r);
  });
  var status=severe?'fallback':review?'review':'ok';
  if(root.dataset.audit!==status){
    root.dataset.audit=status;
    window.parent.postMessage({type:'agis-audit',token:TOKEN,status:status},'*');
  }
}
function reportSize() {
  var root = document.getElementById('agis-root');
  // The SVG viewBox scales text as well as geometry. Correct the bundled label classes.
  if (root) root.querySelectorAll('svg[viewBox]').forEach(function(svg) {
    var matrix = svg.getScreenCTM();
    if (!matrix) return;
    var scale = Math.hypot(matrix.a, matrix.b);
    if (scale > 0) {
      var size = (13.2 / scale) + 'px';
      if (svg.style.getPropertyValue('--agis-label') !== size) svg.style.setProperty('--agis-label', size);
    }
  });
  var raw = root ? Math.ceil(root.getBoundingClientRect().height + 8) : document.documentElement.scrollHeight;
  inspectFigure(root,raw);
  var clamped = Math.max(120, Math.min(640, raw || 120));
  if (Math.abs(clamped - lastHeight) < 2) return;
  lastHeight = clamped;
  window.parent.postMessage({ type: 'agis-resize', token: TOKEN, height: clamped }, '*');
}
window.askTutor = function(prompt, label) {
  if (typeof prompt !== 'string' || !prompt.trim()) return;
  if (navigator.userActivation && !navigator.userActivation.isActive) return;
  var now = Date.now();
  if (now - lastAskAt < 1500) return;
  lastAskAt = now;
  var clean = stripSecrets(prompt);
  if (!clean) return;
  window.parent.postMessage({
    type: 'agis-ask',
    token: TOKEN,
    prompt: clean,
    label: typeof label === 'string' ? label.trim().slice(0, 40) : undefined
  }, '*');
};
document.addEventListener('click', function(e) {
  var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
  if (a) e.preventDefault();
}, true);
window.addEventListener('message', function(e) {
  var d = e.data;
  if (!d || typeof d !== 'object' || d.token !== TOKEN) return;
  if (d.type === 'agis-theme') {
    requestAnimationFrame(reportSize);
    if (d.isDark) document.documentElement.setAttribute('data-theme', 'dark');
    else document.documentElement.removeAttribute('data-theme');
    if (d.vars && typeof d.vars === 'object') {
      Object.keys(d.vars).forEach(function(k) {
        if (k.indexOf('--') === 0 && typeof d.vars[k] === 'string') {
          document.documentElement.style.setProperty(k, d.vars[k]);
        }
      });
    }
  }
});
if (typeof ResizeObserver !== 'undefined') {
  var ro = new ResizeObserver(reportSize);
  window.addEventListener('DOMContentLoaded', function() {
    var root = document.getElementById('agis-root');
    if (root) ro.observe(root);
    reportSize();
    setTimeout(reportSize, 80);
    setTimeout(reportSize, 320);
  });
} else {
  window.addEventListener('load', reportSize);
}
})();`;
}

const EDITORIAL_SVG_DEFS = `<svg aria-hidden="true" width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden;pointer-events:none">
<defs>
  <linearGradient id="agis-grad-teal" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--agis-teal-1)"/><stop offset="100%" stop-color="var(--agis-teal-2)"/></linearGradient>
  <linearGradient id="agis-grad-slate" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--agis-slate-1)"/><stop offset="100%" stop-color="var(--agis-slate-2)"/></linearGradient>
  <linearGradient id="agis-grad-ochre" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--agis-ochre-1)"/><stop offset="100%" stop-color="var(--agis-ochre-2)"/></linearGradient>
  <linearGradient id="agis-grad-cobalt" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--agis-cobalt-1)"/><stop offset="100%" stop-color="var(--agis-cobalt-2)"/></linearGradient>
  <linearGradient id="agis-grad-moss" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--agis-moss-1)"/><stop offset="100%" stop-color="var(--agis-moss-2)"/></linearGradient>
  <linearGradient id="agis-grad-terracotta" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--agis-terracotta-1)"/><stop offset="100%" stop-color="var(--agis-terracotta-2)"/></linearGradient>
  <linearGradient id="agis-grad-gas" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--agis-gas-1)"/><stop offset="100%" stop-color="var(--agis-gas-2)"/></linearGradient>
  <linearGradient id="agis-grad-oil" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--agis-oil-1)"/><stop offset="100%" stop-color="var(--agis-oil-2)"/></linearGradient>
  <linearGradient id="agis-grad-water" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--agis-water-1)"/><stop offset="100%" stop-color="var(--agis-water-2)"/></linearGradient>
  <linearGradient id="agis-grad-coal" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--agis-coal-1)"/><stop offset="100%" stop-color="var(--agis-coal-2)"/></linearGradient>
  <pattern id="agis-pat-sandstone" width="12" height="12" patternUnits="userSpaceOnUse">
    <circle cx="2.5" cy="3" r="0.85" fill="var(--agis-hatch-ink)"/>
    <circle cx="8.5" cy="2" r="0.65" fill="var(--agis-hatch-ink)"/>
    <circle cx="6" cy="7.5" r="0.8" fill="var(--agis-hatch-ink)"/>
    <circle cx="10.5" cy="10" r="0.7" fill="var(--agis-hatch-ink)"/>
    <circle cx="1.5" cy="10.5" r="0.6" fill="var(--agis-hatch-ink)"/>
  </pattern>
  <pattern id="agis-pat-shale" width="18" height="8" patternUnits="userSpaceOnUse">
    <line x1="1" y1="2.5" x2="8" y2="2.5" stroke="var(--agis-hatch-ink)" stroke-width="0.9" stroke-linecap="round"/>
    <line x1="10" y1="6.5" x2="17" y2="6.5" stroke="var(--agis-hatch-ink)" stroke-width="0.9" stroke-linecap="round"/>
  </pattern>
  <pattern id="agis-pat-limestone" width="20" height="12" patternUnits="userSpaceOnUse">
    <line x1="0" y1="6" x2="20" y2="6" stroke="var(--agis-hatch-ink)" stroke-width="0.75"/>
    <line x1="0" y1="12" x2="20" y2="12" stroke="var(--agis-hatch-ink)" stroke-width="0.75"/>
    <line x1="6" y1="0" x2="6" y2="6" stroke="var(--agis-hatch-ink)" stroke-width="0.75"/>
    <line x1="16" y1="6" x2="16" y2="12" stroke="var(--agis-hatch-ink)" stroke-width="0.75"/>
  </pattern>
  <pattern id="agis-pat-granite" width="16" height="16" patternUnits="userSpaceOnUse">
    <path d="M3 4h3M4.5 2.5v3M11 11h3M12.5 9.5v3M11 3l2 2M3 12l2-2" stroke="var(--agis-hatch-ink)" stroke-width="0.85" stroke-linecap="round" fill="none"/>
  </pattern>
  <pattern id="agis-pat-peat" width="22" height="10" patternUnits="userSpaceOnUse">
    <path d="M1 3.5 Q5.5 2 10 3.5 M11 7.5 Q16 6 21 7.5" stroke="var(--agis-hatch-ink)" stroke-width="0.9" stroke-linecap="round" fill="none"/>
  </pattern>
  <marker id="agis-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
    <path d="M1.5 2 L8.5 5 L1.5 8" fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
  </marker>
  <marker id="agis-arrow-accent" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
    <path d="M1.5 2 L8.5 5 L1.5 8" fill="none" stroke="var(--accent)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
  </marker>
</defs>
</svg>`;

export function assembleGisDocument(
  sanitizedHtml: string,
  theme: AgisDiagramThemeSnapshot,
  bridgeToken: string,
): string {
  const themeAttr = theme.isDark ? ' data-theme="dark"' : '';
  return `<!doctype html>
<html lang="zh-CN"${themeAttr}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${AGIS_DIAGRAM_CSP}">
<style>
${buildRootVarsCss(theme)}
${BASE_STYLES_CSS}
${buildMineralSvgCss()}
</style>
<script>${buildBridgeScript(bridgeToken)}</script>
</head>
<body>
${EDITORIAL_SVG_DEFS}
<div id="agis-root">${sanitizedHtml}</div>
</body>
</html>`;
}
