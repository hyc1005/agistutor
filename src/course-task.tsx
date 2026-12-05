import { ConceptGuide, useObservationChoice } from './concept-guide';
import { getConceptLesson, getNetworkSteps, getWebgisLayerSteps } from './concept-lessons-en';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { LAYERS, lessonEvidence, parseProject } from './campus';
import { pickText, useLocale } from './i18n';
import { ease, prefersReducedMotion, useMotionScript } from './motion';
import { assetUrl } from './base-url';
import { recordCourseInteraction } from './progress-store';

const D8Stage = lazy(() => import('./stage-d8'));
const NetworkStage = lazy(() => import('./stage-network').then(m => ({ default: m.NetworkStage })));
const ClipStage = lazy(() => import('./stage-clip').then(m => ({ default: m.ClipStage })));
const SurveyStage = lazy(() => import('./stage-survey').then(m => ({ default: m.SurveyStage })));
const WebgisLayersStage = lazy(() => import('./stage-webgis-layers'));
const WebgisRequestsStage = lazy(() => import('./stage-webgis-requests'));

export function ClipReview({ step }: { step: number }) {
  return <Suspense fallback={<div className="stage-loading">正在准备交互舞台…</div>}><ClipStage step={step} /></Suspense>;
}

function BandSwitch({ mode, change }: { mode: ColourMode; change: (value: ColourMode) => void }) {
  const [locale] = useLocale();
  const labels = {
    true: pickText(locale, '真彩色 3/2/1', 'True Color 3/2/1'),
    false: pickText(locale, '假彩色 4/3/2', 'False Color 4/3/2'),
  };
  return <div className="band-switch" role="group" aria-label={pickText(locale, '影像波段组合', 'Band combination')}>{(['true', 'false'] as const).map(value =>
    <button className="button compact" key={value} aria-pressed={mode === value} onClick={() => change(value)}>{labels[value]}</button>)}</div>;
}

type ColourMode = 'true' | 'false';

function RemoteTask({ step }: { step: number }) {
  const [locale] = useLocale();
  const [mode, setMode] = useObservationChoice<ColourMode>(step, step === 0 ? 'true' : 'false');
  const [zoom, setZoom] = useObservationChoice(step, Math.max(0, step - 1));
  const defaultSplit = step === 0 ? 100 : step === 2 ? 49 : 0;
  const [split, setSplit] = useObservationChoice(step, defaultSplit);
  const frameRef = useRef<HTMLElement>(null);
  const dragging = useRef(false);

  const trueImg = assetUrl('/data/landsat/landsat7-davis-true-colour-2004.png');
  const falseImg = assetUrl('/data/landsat/landsat7-davis-false-colour-2004.png');
  const primaryImage = mode === 'true' ? trueImg : falseImg;
  const secondaryImage = mode === 'true' ? falseImg : trueImg;

  // Step 1: automatically wipe the false-colour curtain from right to left across the field.
  useMotionScript(async ({ tween }) => {
    if (step !== 1 || mode !== 'false') return;
    setSplit(100);
    await tween(680, t => setSplit(Math.round(100 * (1 - ease.inOut(t)))));
    setSplit(0);
  }, [step]);

  const selectMode = (next: ColourMode) => {
    setMode(next);
    setSplit(next === 'true' ? 100 : 0);
  };

  const updateFromPointer = (clientX: number) => {
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = Math.max(0, Math.min(100, Math.round(((clientX - rect.left) / rect.width) * 100)));
    setSplit(pct);
    setMode(pct > 50 ? 'true' : 'false');
    recordCourseInteraction('remote', 'remote:nir-curtain');
  };

  // Left side is always 3/2/1 True Colour; right side is always 4/3/2 False Colour.
  const overlayClip = mode === 'true'
    ? `inset(0 0 0 ${split}%)`
    : `inset(0 ${100 - split}% 0 0)`;

  return <div className="visual-stage remote-stage">
    <div className="stage-header">
      <BandSwitch mode={mode} change={selectMode} />
      <Choices
        labels={locale === 'en' ? ['Full Scene', 'Zoom Field Edge', 'Zoom Scan Gaps'] : ['全景', '放大田界', '放大缺失条带']}
        value={zoom}
        onChange={setZoom}
      />
    </div>
    <div className="remote-stage-body">
      <figure
        ref={frameRef}
        className={`crop-frame remote-image remote-zoom-${zoom} remote-curtain`}
        onPointerDown={event => {
          dragging.current = true;
          event.currentTarget.setPointerCapture?.(event.pointerId);
          updateFromPointer(event.clientX);
        }}
        onPointerMove={event => { if (dragging.current) updateFromPointer(event.clientX); }}
        onPointerUp={() => { dragging.current = false; }}
        onPointerCancel={() => { dragging.current = false; }}
      >
        <img src={primaryImage} width="400" height="400" draggable={false}
          alt={['Davis 同景影像，白框标出一块田', '白框田块及周围田界', '右侧多块农田上连续的扫描缺失条带'][zoom]} />
        <div className="remote-curtain-clip" aria-hidden="true" style={{ clipPath: overlayClip }}>
          <i className="remote-curtain-layer" style={{ backgroundImage: `url(${secondaryImage})` }} />
        </div>
        <span aria-hidden="true" />
        <div className="remote-divider" aria-hidden="true" style={{ left: `${split}%` }}>
          <b className="remote-handle">↔</b>
        </div>
        <div className="remote-curtain-tags" aria-hidden="true">
          <em style={{ opacity: split > 14 ? 1 : 0 }}>{pickText(locale, '← 3/2/1 真彩', '← 3/2/1 True')}</em>
          <em style={{ opacity: split < 86 ? 1 : 0 }}>{pickText(locale, '4/3/2 假彩 →', '4/3/2 False →')}</em>
        </div>
      </figure>
      <div className="visual-note" aria-live="polite">
        <p className="band-key"><strong>
          {mode === 'true'
            ? pickText(locale, '红光（波段 3） → 红通道', 'Red (Band 3) → Red channel')
            : pickText(locale, '近红外（波段 4） → 红通道', 'Near-Infrared (Band 4) → Red channel')}
        </strong></p>
        <p>
          {mode === 'true'
            ? pickText(locale, '真彩色把红、绿、蓝光放入对应通道，白框田块呈绿色。', 'True color assigns red, green, and blue bands naturally, so the framed field appears green.')
            : pickText(locale, '植被对近红外反射较强。假彩色把近红外送入红通道，同一块田因此呈红色。', 'Healthy vegetation reflects near-infrared strongly. Routing NIR into the red channel makes the exact same field glow red.')}
        </p>
        <p>{pickText(locale, '右侧细暗纹穿过多个地块，是扫描缺失。判读时将这些像元标记为缺失。', 'The diagonal dark stripes crossing multiple parcels are SLC-off scan gaps—mask them as NoData when interpreting.')}</p>
      </div>
    </div>
    <div className="stage-dock">
      <label className="stage-slider">
        <span>{pickText(locale, '拖动分割帘对比', 'Drag comparison curtain')}</span>
        <input type="range" min="0" max="100" step="1" value={split}
          aria-label={pickText(locale, '拖动分割帘对比真彩色与假彩色', 'Drag curtain to compare true and false color')}
          onChange={event => {
            const pct = Number(event.target.value);
            setSplit(pct);
            setMode(pct > 50 ? 'true' : 'false');
            recordCourseInteraction('remote', 'remote:nir-curtain');
          }} />
        <strong>{split === 100 ? pickText(locale, '全真彩', 'True') : split === 0 ? pickText(locale, '全假彩', 'False') : `${split}%`}</strong>
      </label>
      <span className="stage-hint">USGS Landsat 7 · 30 m · <a href={assetUrl('/data/landsat/source.json')}>{pickText(locale, '数据说明', 'Data notes')}</a></span>
    </div>
  </div>;
}

function Choices({ labels, value, onChange }: { labels: string[]; value: number; onChange: (value: number) => void }) {
  return <div className="study-controls" role="group" aria-label="切换观察条件">{labels.map((label, i) =>
    <button key={label} type="button" className="button compact" aria-pressed={value === i} onClick={() => onChange(i)}>{label}</button>
  )}</div>;
}

function Sketch({ title, children }: { title: string; children: ReactNode }) {
  return <svg className="study-sketch" viewBox="0 0 360 245" role="img" aria-label={title}>{children}</svg>;
}

function GnssMapStage({ mode }: { mode: number }) {
  const pulseRef = useRef<SVGCircleElement>(null);
  const roamRef = useRef<SVGGElement>(null);

  // Fire expanding radio-wave pulse whenever satellite count changes
  useMotionScript(async ({ tween }) => {
    const wave = pulseRef.current;
    if (!wave) return;
    const cfg = [
      { cx: 174, cy: 134, r: 80, color: '#1f5c45' },
      { cx: 286, cy: 134, r: 80, color: '#236b8e' },
      { cx: 230, cy: 24, r: 52.9, color: '#c46624' },
    ][mode];
    if (!cfg) return;
    wave.setAttribute('cx', String(cfg.cx));
    wave.setAttribute('cy', String(cfg.cy));
    wave.setAttribute('stroke', cfg.color);
    await tween(540, t => {
      wave.setAttribute('r', (cfg.r * ease.out(t)).toFixed(1));
      wave.style.opacity = String(0.75 * (1 - t));
    });
    wave.style.opacity = '0';
  }, [mode]);

  // Smoothly roam the "你在这？" pin around Circle A in 1-satellite mode
  useEffect(() => {
    const pin = roamRef.current;
    if (mode !== 0 || !pin) return;
    if (prefersReducedMotion()) {
      pin.setAttribute('transform', 'translate(230 76.9)');
      return;
    }
    let raf = 0;
    let angle = -0.78;
    const tick = () => {
      angle += 0.016;
      const x = 174 + Math.cos(angle) * 80;
      const y = 134 + Math.sin(angle) * 80;
      pin.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode]);

  return <>
    <svg className="study-sketch gnss-map-svg" viewBox="0 0 460 236" role="img"
      aria-label={[
        '只用卫星 A 测距，小蓝点沿 500 米圆环游走，还无法确定位置',
        '卫星 A 与 B 两个测距圆相交，地图上只剩图书馆与湖心亭两个闪烁候选地标',
        '加入卫星 C 测距圆后，湖心亭被排除，位置唯一锁定在北侧图书馆',
      ][mode]}>
      {/* Warm cartographic campus basemap */}
      <g aria-hidden="true">
        <rect width="460" height="236" fill="#f3f7f1" />
        <path d="M18 18 Q120 12 186 48 Q206 118 148 164 Q66 176 22 124 Z" fill="#e5efe2" />
        <path d="M196 174 Q236 160 278 176 Q296 206 254 220 Q206 222 192 198 Z" fill="#d3e6f0" stroke="#b3d1e2" strokeWidth="1" />
        <path d="M18 134 Q120 116 230 124 T442 108" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
        <path d="M18 134 Q120 116 230 124 T442 108" fill="none" stroke="#d5dfd3" strokeWidth="1.2" />
        <path d="M230 18 Q232 110 230 226" fill="none" stroke="#fff" strokeWidth="5" />
        <path d="M230 18 Q232 110 230 226" fill="none" stroke="#d5dfd3" strokeWidth="1" />
        <rect x="212" y="64" width="36" height="22" rx="4" fill="#dce5d9" stroke="#b8c7b6" strokeWidth="1" />
        <rect x="86" y="72" width="30" height="20" rx="4" fill="#e4ebe1" stroke="#c7d4c5" strokeWidth="1" />
        <rect x="334" y="138" width="38" height="22" rx="4" fill="#e4ebe1" stroke="#c7d4c5" strokeWidth="1" />
        <text x="101" y="104" textAnchor="middle" fontSize="9.5" fill="#778a7f">西侧操场</text>
        <text x="353" y="172" textAnchor="middle" fontSize="9.5" fill="#778a7f">教学楼</text>
      </g>

      {/* Expanding radio signal wave */}
      <circle ref={pulseRef} cx="174" cy="134" r="0" fill="none" stroke="#1f5c45" strokeWidth="2.2" style={{ opacity: 0 }} />

      {/* Distance rings */}
      <circle cx="174" cy="134" r="80" fill="none" stroke="#1f5c45" strokeWidth="2.2" opacity={mode === 0 ? 0.95 : 0.45} />
      {mode >= 1 && <circle cx="286" cy="134" r="80" fill="none" stroke="#236b8e" strokeWidth="2.2" opacity={mode === 1 ? 0.95 : 0.45} />}
      {mode === 2 && <circle cx="230" cy="24" r="52.9" fill="none" stroke="#c46624" strokeWidth="2.2" opacity="0.95" />}

      {/* Roaming pin in 1-sat mode */}
      {mode === 0 && (
        <g ref={roamRef} transform="translate(230 76.9)">
          <circle r="11" fill="#1f7a4c" fillOpacity="0.18" />
          <circle r="4.5" fill="#1f7a4c" stroke="#fff" strokeWidth="1.6" />
          <g transform="translate(12 -14)">
            <rect x="0" y="-10" width="52" height="19" rx="9.5" fill="#1f5c45" />
            <text x="26" y="3" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff">你在这？</text>
          </g>
        </g>
      )}

      {/* Candidate 1: North Library (230, 76.9) — blinks in mode 1 & pulses locked in mode 2 */}
      {mode >= 1 && (
        <g transform="translate(230 76.9)">
          <circle className={mode === 2 ? 'gnss-beacon is-locked' : 'gnss-beacon'} r="14"
            fill="#1f7a4c" fillOpacity="0.22" stroke="#1f7a4c" strokeWidth="2" />
          <circle className={mode === 1 ? 'gnss-dot-blink' : undefined} r="5.5" fill="#1f7a4c" stroke="#fff" strokeWidth="1.8" />
          <rect x="12" y="-11" width="98" height="22" rx="11" fill="#fff" stroke="#1f7a4c" strokeWidth="1.4" />
          <text x="61" y="3.5" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1f5c45">
            {mode === 2 ? '✓ 锁定：图书馆' : '候选 ① 图书馆'}
          </text>
        </g>
      )}

      {/* Candidate 2: South Pavilion (230, 191.1) — blinks in mode 1, dimmed & excluded in mode 2 */}
      {mode >= 1 && (
        <g transform="translate(230 191.1)">
          {mode === 1 && (
            <circle className="gnss-beacon is-alt" r="14" fill="#236b8e" fillOpacity="0.22" stroke="#236b8e" strokeWidth="2" />
          )}
          <circle className={mode === 1 ? 'gnss-dot-blink is-alt' : undefined} r="5.5"
            fill={mode === 2 ? '#aab7ae' : '#236b8e'} stroke="#fff" strokeWidth="1.8" />
          <rect x="12" y="-11" width="98" height="22" rx="11"
            fill={mode === 2 ? '#f4f6f4' : '#fff'} stroke={mode === 2 ? '#cbd5ce' : '#236b8e'} strokeWidth="1.4" />
          <text x="61" y="3.5" textAnchor="middle" fontSize="10.5" fontWeight="700"
            fill={mode === 2 ? '#85948a' : '#1d5673'}>
            {mode === 2 ? '✕ 湖心亭（排除）' : '候选 ② 湖心亭'}
          </text>
        </g>
      )}

      {/* Satellites */}
      <g fontSize="10.5" fontWeight="700">
        <circle cx="174" cy="134" r="5" fill="#1f5c45" stroke="#fff" strokeWidth="1.5" />
        <text x="164" y="138" textAnchor="end" fill="#1f5c45">卫星 A (500 m)</text>
        <g opacity={mode >= 1 ? 1 : 0.3}>
          <circle cx="286" cy="134" r="5" fill="#236b8e" stroke="#fff" strokeWidth="1.5" />
          <text x="296" y="138" fill="#236b8e">卫星 B (500 m)</text>
        </g>
        <g opacity={mode === 2 ? 1 : 0.3}>
          <circle cx="230" cy="24" r="5" fill="#c46624" stroke="#fff" strokeWidth="1.5" />
          <text x="240" y="28" fill="#9e4d12">卫星 C (330 m)</text>
        </g>
      </g>
    </svg>
    <p className="visual-note" aria-live="polite" style={{ margin: '0', borderRadius: 0 }}>{[
      '卫星 A 发来信号算出离你 500 米：整条圆环上的操场、图书馆、湖边都满足条件，小蓝点沿圆环巡游，还定不了位置。',
      '加上卫星 B（500 米），两圆相交——整张地图上瞬间只剩「北侧图书馆」和「南侧湖心亭」两个闪烁候选地标！',
      '卫星 C 的 330 米测距圈正好扫过图书馆，南侧湖心亭不在圈上被排除。真实三维定位还需第 4 颗星校准手机钟差（见下方延伸图解）。',
    ][mode]}</p>
  </>;
}

function TaskVisual({ id, step, onStepChange }: { id: string; step: number; onStepChange?: (next: number) => void }) {
  const [locale] = useLocale();
  const [mode, setMode] = useObservationChoice(step, id === 'gnss' ? step : Number(step === 3));
  const [lighting, setLighting] = useObservationChoice(step, step >= 1);
  const [priority, setPriority] = useObservationChoice(step, step >= 2);

  // Database (AND/OR): scan A → B → C sequentially so students see each record tested.
  const dbScanRing = useRef<SVGCircleElement>(null);
  const dbNodes = useRef<(SVGCircleElement | null)[]>([]);
  const dbRows = useRef<(HTMLTableRowElement | null)[]>([]);
  useMotionScript(async ({ tween }) => {
    if (id !== 'database') return;
    const ring = dbScanRing.current;
    const filtering = lighting || priority;
    const data = [['A', '照明', 3], ['B', '照明', 1], ['C', '座椅', 3]] as const;
    const hits = data.map(([, kind, level]) => {
      const conds = [...(lighting ? [kind === '照明'] : []), ...(priority ? [level === 3] : [])];
      return conds.length > 0 && (mode ? conds.some(Boolean) : conds.every(Boolean));
    });
    if (!filtering || !ring) {
      if (ring) ring.style.opacity = '0';
      return;
    }
    const coords = [[70, 121], [170, 120], [270, 130]];
    data.forEach((_, i) => {
      const node = dbNodes.current[i];
      if (node) { node.setAttribute('r', '8'); node.setAttribute('fill', '#fff'); }
      dbRows.current[i]?.classList.remove('study-active');
    });
    for (let i = 0; i < coords.length; i++) {
      const [cx, cy] = coords[i];
      ring.setAttribute('cx', String(cx));
      ring.setAttribute('cy', String(cy));
      await tween(200, t => {
        ring.setAttribute('r', (8 + t * 14).toFixed(1));
        ring.style.opacity = String(0.8 * (1 - t));
      });
      const hit = hits[i];
      const node = dbNodes.current[i];
      if (node) {
        node.setAttribute('r', hit ? '13' : '8');
        node.setAttribute('fill', hit ? '#245a46' : '#fff');
      }
      if (hit) dbRows.current[i]?.classList.add('study-active');
    }
    ring.style.opacity = '0';
  }, [id, lighting, priority, mode]);
  if (id === 'remote') return <RemoteTask step={step} />;
  if (id === 'survey') return <SurveyStage step={step} onStepChange={onStepChange} />;
  if (id === 'gnss') return <div className="visual-stage">
    <div className="stage-header">
      <span className="stage-kicker">{pickText(locale, '卫星测距交会', 'Satellite Range Trilateration')}</span>
      <div className="study-controls stage-pills" role="group" aria-label={pickText(locale, '切换观察条件', 'Switch satellite count')}>
        {(locale === 'en' ? ['1 Sat · A', '2 Sats · A + B', '3 Sats · Add C'] : ['1 颗星 · 卫星 A', '2 颗星 · A + B', '3 颗星 · 加入 C']).map((label, i) =>
          <button key={label} type="button" className="button compact" aria-pressed={mode === i} onClick={() => { setMode(i); onStepChange?.(i); }}>{label}</button>)}
      </div>
    </div>
    <GnssMapStage mode={mode} />
  </div>;
  if (id === 'database') {
    const rows = [['A', '照明', 3], ['B', '照明', 1], ['C', '座椅', 3]] as const;
    const kindEn: Record<string, string> = { 照明: 'Lighting', 座椅: 'Bench' };
    const filtering = lighting || priority;
    const matches = rows.map(([, kind, level]) => {
      const conditions = [...(lighting ? [kind === '照明'] : []), ...(priority ? [level === 3] : [])];
      return conditions.length > 0 && (mode ? conditions.some(Boolean) : conditions.every(Boolean));
    });
    return <>
      {step === 1 && <Choices labels={locale === 'en' ? ['Category only', 'Priority only'] : ['只看类别', '只看优先级']} value={Number(!lighting && priority)}
        onChange={value => { setLighting(value === 0); setPriority(value === 1); }} />}
      <fieldset className="study-controls"><legend>{pickText(locale, '启用筛选条件', 'Active Filter Conditions')}</legend>
        <label><input type="checkbox" checked={lighting} onChange={event => setLighting(event.target.checked)} /> {pickText(locale, '类别为照明', 'Category = Lighting')}</label>
        <label><input type="checkbox" checked={priority} onChange={event => setPriority(event.target.checked)} /> {pickText(locale, '优先级为 3', 'Priority = 3')}</label>
      </fieldset>
      <Choices labels={locale === 'en' ? ['AND (Match all)', 'OR (Match any)'] : ['AND 同时满足', 'OR 满足其一']} value={mode} onChange={setMode} />
      <div className="visual-explainer">
      <Sketch title={filtering ? `${pickText(locale, '设施位置示意，已选 ', 'Facility map, selected: ')}${rows.filter((_, i) => matches[i]).map(([id]) => id).join(locale === 'en' ? ', ' : '、') || pickText(locale, '无', 'None')}` : pickText(locale, '设施位置示意，尚未筛选', 'Facility map (no filter)')}>
        <path d="M26 167 Q96 65 181 124 T340 84" fill="none" stroke="#b6c5b5" strokeWidth="10" />
        <circle ref={dbScanRing} className="motion-ring" cx="70" cy="121" r="0" style={{ opacity: 0 }} />
        {rows.map(([id], index) => <g key={id}>
          <circle ref={el => { dbNodes.current[index] = el; }} cx={70 + index * 100} cy={[121, 120, 130][index]} r={matches[index] ? 13 : 8}
            fill={matches[index] ? '#245a46' : '#fff'} stroke="#245a46" strokeWidth="2" />
          <text x={64 + index * 100} y="167">{id}</text>
        </g>)}
      </Sketch>
      <table className="study-table"><thead><tr><th>ID</th><th>{pickText(locale, '类别', 'Category')}</th><th>{pickText(locale, '优先级', 'Priority')}</th><th>{pickText(locale, '筛选结果', 'Result')}</th></tr></thead><tbody>{rows.map(([key, kind, level], i) =>
        <tr key={key} ref={el => { dbRows.current[i] = el; }} className={matches[i] ? 'study-active' : ''}><th>{key}</th><td>{pickText(locale, kind, kindEn[kind] ?? kind)}</td><td>{level}</td><td>{!filtering ? pickText(locale, '待筛选', 'Unfiltered') : matches[i] ? pickText(locale, '命中', 'Matched') : pickText(locale, '排除', 'Excluded')}{lighting && priority
          ? ` · ${kind === '照明' && level === 3 ? pickText(locale, '两项满足', 'Both met') : kind === '照明' ? pickText(locale, '仅类别满足', 'Category only') : pickText(locale, '仅优先级满足', 'Priority only')}` : ''}</td></tr>
      )}</tbody></table>
      </div>
      <p role="status">{filtering ? pickText(locale, '结果 ID：', 'Matched IDs: ') + (rows.filter((_, i) => matches[i]).map(([key]) => key).join(locale === 'en' ? ', ' : '、') || pickText(locale, '无', 'None')) : pickText(locale, '尚未启用筛选条件', 'No filter enabled')}</p>
    </>;
  }
  if (id === 'development') return <QueryDesign step={step} />;
  if (id === 'web3d') return <D8Stage step={step} />;
  if (id === 'software') return <ProjectReview step={step} />;
  return null;
}

function QueryDesign({ step }: { step: number }) {
  const [locale] = useLocale();
  const initialFilter = step === 1 ? '饮水点' : '照明';
  const [filter, setFilter] = useObservationChoice(step, initialFilter);
  const [result, setResult] = useObservationChoice<string | null>(step, initialFilter);
  const [failed, setFailed] = useObservationChoice(step, step === 2);
  const [focused, setFocused] = useObservationChoice(step, '');

  const kindEn: Record<string, string> = { 照明: 'Lighting', 座椅: 'Bench', 饮水点: 'Fountain' };
  const rows = [{ id: 'A', name: '照明', x: 95, y: 105 }, { id: 'B', name: '照明', x: 170, y: 146 }, { id: 'C', name: '座椅', x: 265, y: 90 }];
  const matches = rows.filter(row => row.name === result);
  function run() { setFailed(false); setFocused(''); setResult(filter); }
  return <section className="study-state">
    <div className="study-controls">
      <label>{pickText(locale, '设施类别', 'Category')} <select value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="照明">{pickText(locale, '照明', 'Lighting')}</option>
        <option value="座椅">{pickText(locale, '座椅', 'Bench')}</option>
        <option value="饮水点">{pickText(locale, '饮水点', 'Fountain')}</option>
      </select></label>
      <button className="button compact" disabled={failed} onClick={run}>{pickText(locale, '查询设施', 'Query')}</button>
      <button className="button compact" onClick={() => { setFailed(true); setFocused(''); setResult(null); }}>{pickText(locale, '模拟加载失败', 'Simulate Error')}</button>
    </div>
    {failed ? <p role="alert">{pickText(locale, '设施数据暂时无法载入。', 'Facility data could not be loaded.')} <button className="button compact" onClick={run}>{pickText(locale, '重试', 'Retry')}</button></p>
      : result === null ? <p>{pickText(locale, '选择类别并运行查询。', 'Choose a category and run a query.')}</p>
      : matches.length === 0 ? <p role="status">{pickText(locale, '没有匹配记录，请修改类别后再查询。', 'No matching features. Try another category.')}</p> : <>
        <p role="status">{locale === 'en' ? `Matched ${matches.length} feature(s). Select a record to locate it on the map.` : `匹配 ${matches.length} 个设施。选择一条记录，在示意图上定位。`}</p>
        <div className="study-controls">{matches.map(row => <button key={row.id} className="button compact" aria-pressed={focused === row.id} onClick={() => setFocused(row.id)}>{row.id} · {pickText(locale, row.name, kindEn[row.name] ?? row.name)}</button>)}</div>
      </>}
    <Sketch title={focused ? '设施位置示意，已突出 ' + focused : '教学设施位置示意'}>
      <path d="M35 183L95 105L170 146L265 90L328 123" fill="none" stroke="#a2ada0" strokeWidth="3" />
      {!failed && matches.map(row => <g key={row.id} data-facility-id={row.id} data-focused={focused === row.id}><circle cx={row.x} cy={row.y} r={focused === row.id ? 10 : 6} fill={focused === row.id ? '#ba682e' : '#245a46'} /><text x={row.x + 13} y={row.y}>{row.id}</text></g>)}
    </Sketch>
    <p className="visual-note">{pickText(locale, '命中时，地图和列表对应同一设施 ID。零结果时可以换条件，加载失败后可以重试。', 'On matches, map and list stay bound by feature ID; empty results invite a new filter, and failures offer retry.')}</p>
  </section>;
}

function ProjectReview({ step }: { step: number }) {
  const [locale] = useLocale();
  const [review, setReview] = useState(() => lessonEvidence(null));
  const [source, setSource] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const request = useRef(0);
  const inspect = useCallback(async (file: string, label: string) => {
    const token = ++request.current;
    setLoading(true);
    setError('');
    try {
      const response = await fetch(assetUrl('/data/' + file));
      if (!response.ok) throw new Error();
      const project = parseProject(await response.text());
      if (token !== request.current) return;
      if (!project) throw new Error();
      setReview(lessonEvidence(project));
      setSource(label);
      setError('');
    } catch {
      if (token === request.current) setError('无法读取这个工程。请使用 RustGIS 导出的有效工程文件。');
    } finally {
      if (token === request.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void inspect(step === 2 ? 'aed-review-exercise.rgis' : 'aed-review-complete.rgis',
      step === 2 ? '待复核工程' : '完整对照工程');
    return () => { request.current++; };
  }, [inspect, step]);
  const flowDot = useRef<SVGGElement>(null);
  const flowRing = useRef<SVGCircleElement>(null);
  const clipTrail = useRef<SVGPathElement>(null);
  const missingCross = useRef<SVGGElement>(null);
  useMotionScript(async ({ tween, wait }) => {
    if (loading || error) return;
    const dot = flowDot.current, ring = flowRing.current, trail = clipTrail.current, cross = missingCross.current;
    if (!dot || !ring) return;
    const move = async (x0: number, y0: number, x1: number, y1: number, ms: number) => {
      dot.style.opacity = '1';
      await tween(ms, t => {
        const k = ease.inOut(t);
        dot.setAttribute('transform', `translate(${(x0 + (x1 - x0) * k).toFixed(1)} ${(y0 + (y1 - y0) * k).toFixed(1)})`);
      });
    };
    const pulseAt = async (cx: number, cy: number, color: string) => {
      ring.setAttribute('cx', String(cx)); ring.setAttribute('cy', String(cy));
      ring.style.stroke = color;
      await tween(420, t => {
        ring.setAttribute('r', (12 + t * 22).toFixed(1));
        ring.style.opacity = String(0.75 * (1 - t));
      });
      ring.style.opacity = '0';
    };
    if (cross) { cross.style.opacity = '0'; cross.setAttribute('transform', 'translate(238 115) scale(0)'); }
    if (trail && review.clip) {
      const len = trail.getTotalLength?.() || 1;
      trail.style.strokeDasharray = String(len);
      trail.style.strokeDashoffset = String(len);
    }
    // Stage 1: AED point -> 300 m Buffer
    await move(65, 115, 153, 115, 520);
    await pulseAt(175, 115, '#457359');
    // Stage 2: Campus trails enter buffer
    await move(175, 75, 175, 93, 280);
    await wait(80);
    // Stage 3: Buffer -> Clipped trail (or stall with missing-output marker)
    if (review.clip) {
      await move(197, 115, 278, 115, 520);
      dot.style.opacity = '0';
      if (trail) {
        const len = trail.getTotalLength?.() || 1;
        await tween(480, t => { trail.style.strokeDashoffset = String(len * (1 - ease.out(t))); });
      }
      await pulseAt(302, 115, '#245a46');
    } else {
      await move(197, 115, 238, 115, 420);
      dot.style.opacity = '0';
      if (cross) {
        cross.style.opacity = '1';
        await tween(360, t => {
          cross.setAttribute('transform', `translate(238 115) scale(${Math.max(0, ease.back(t)).toFixed(2)})`);
        });
      }
      await pulseAt(238, 115, '#a34930');
    }
  }, [loading, error, review.clip, source]);
  return <>
    <div className="study-controls">
      {[
        { file: 'aed-review-exercise.rgis', label: '待复核工程', enLabel: 'Project to Audit' },
        { file: 'aed-review-complete.rgis', label: '完整对照工程', enLabel: 'Complete Reference' },
      ].map(({ file, label, enLabel }) =>
        <button key={file} className="button compact" aria-pressed={source === label} onClick={() => void inspect(file, label)}>
          {pickText(locale, label, enLabel)}
        </button>)}
    </div>
    <p role="status">
      {loading
        ? pickText(locale, '正在读取工程…', 'Loading project…')
        : error
          ? pickText(locale, '请选择另一份工程', 'Please choose another project')
          : `${pickText(locale, '复核来源 · ', 'Source · ')}${source === '完整对照工程' ? pickText(locale, '完整对照工程', 'Complete Reference') : pickText(locale, '待复核工程', 'Project to Audit')}`}
    </p>
    {!loading && !error && <Sketch title={review.clip
      ? pickText(locale, '教学 AED 生成缓冲区，缓冲区与步道生成裁剪步道', 'Training AED creates buffer; buffer and paths produce clipped paths')
      : pickText(locale, '教学 AED 生成缓冲区，裁剪步道待生成', 'Training AED creates buffer; clipped paths missing')}>
      <path d="M65 115H162M189 115H286M175 75V93" stroke="#7b9781" strokeWidth="3" />
      <text x="133" y="67">{pickText(locale, '校园步道', 'Campus Paths')}</text>
      <circle cx="55" cy="115" r="10" fill="#a34930" /><circle cx="175" cy="115" r="22" fill="#d1e5d3" stroke="#457359" />
      <path ref={clipTrail} d="M278 128L302 102L325 120" fill="none" stroke={review.clip ? '#245a46' : '#aeb9b0'} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle ref={flowRing} className="motion-ring" cx="175" cy="115" r="0" style={{ opacity: 0 }} />
      <g ref={flowDot} className="motion-walker" transform="translate(65 115)" style={{ opacity: 0 }}><circle r="9" /><circle r="4.5" /></g>
      {!review.clip && <g ref={missingCross} className="motion-missing" transform="translate(238 115)">
        <circle r="9" fill="#fdf2ef" stroke="#a34930" strokeWidth="1.8" />
        <path d="M-4 -4L4 4M4 -4L-4 4" stroke="#a34930" strokeWidth="2.2" strokeLinecap="round" />
      </g>}
      <text x="28" y="158">{pickText(locale, '教学 AED', 'Training AED')}</text><text x="127" y="158">{pickText(locale, '300 米缓冲区', '300 m Buffer')}</text>
      <text x="267" y="158">{review.clip ? pickText(locale, '裁剪步道', 'Clipped Paths') : pickText(locale, '待生成步道', 'Missing Output')}</text>
    </Sketch>}
    {error && <p role="alert">{error}</p>}
    {!loading && !error && <table className="study-table">
      <caption>{pickText(locale, '操作记录与输出图层', 'Processing History & Output Layers')}</caption>
      <thead><tr><th scope="col">{pickText(locale, '核查项', 'Check')}</th><th scope="col">{pickText(locale, '工程证据', 'Project Evidence')}</th></tr></thead>
      <tbody>
        <tr><th scope="row">Buffer · {LAYERS.aed}</th><td>{review.buffer ? `300 m → ${review.buffer}` : pickText(locale, '缺少符合要求的 300 米缓冲输出', 'Missing required 300 m buffer output')}</td></tr>
        <tr><th scope="row">Clip · {LAYERS.paths}</th><td>{review.clipOutput ? `${pickText(locale, '边界 ', 'Boundary ')}${review.buffer} → ${review.clipOutput}` : pickText(locale, '缺少使用该缓冲边界生成的裁剪步道', 'Missing clipped paths output using this buffer')}</td></tr>
      </tbody>
    </table>}
    <p className="visual-note">{pickText(locale, '复核交付时，查看数据来源、300 米缓冲参数和裁剪输出。沿步道的可达范围还要结合路网连接与通行条件。', 'When auditing a deliverable, verify input sources, the 300 m buffer parameter, and the clipped output layer.')}</p>
  </>;
}

export function CourseTask({ id, practice, goals }: { id: string; practice?: string; goals?: string[] }) {
  const [locale] = useLocale();
  const lesson = getConceptLesson(id, locale);
  if (!lesson) return null;
  if (id === 'development') {
    return <article>
      <div className="webgis-prereq-bridge">
        <p className="webgis-prereq-title">前置认知：从桌面 GIS 到网页地图（WebGIS）</p>
        <p className="webgis-prereq-body">
          在桌面软件（如 RustGIS、QGIS）里，地图数据就在你电脑硬盘上，打开就能一口气全画出来；但网页地图的数据存在远程服务器里，浏览器必须一边滑一边通过网络拉取。下面两个互动分别回答网页地图最核心的两个问题：<strong>地图怎么分层组装</strong>，以及<strong>怎么切块加载才不卡</strong>（均使用真实 OpenStreetMap 校园数据，可直接下载）。
        </p>
      </div>
      <ConceptGuide courseId={id} question="一张网页地图，背后叠了多少层数据？" steps={getWebgisLayerSteps(locale)} practice={practice} goals={goals}>{(step, setStep) => (
        <Suspense fallback={<div className="stage-loading">正在准备交互舞台…</div>}>
          <WebgisLayersStage step={step} onStepChange={setStep} />
        </Suspense>
      )}</ConceptGuide>
      <section className="network-lesson">
        <ConceptGuide question={lesson.question} steps={lesson.steps}>{(step, setStep) => (
          <Suspense fallback={<div className="stage-loading">正在准备交互舞台…</div>}>
            <WebgisRequestsStage step={step} onStepChange={setStep} />
          </Suspense>
        )}</ConceptGuide>
      </section>
    </article>;
  }
  return <article>
    <ConceptGuide courseId={id} question={lesson.question} steps={lesson.steps} practice={practice} goals={goals}>{(step, setStep) => (
      <Suspense fallback={<div className="stage-loading">{pickText(locale, '正在准备交互舞台…', 'Preparing interactive stage…')}</div>}>
        <TaskVisual id={id} step={step} onStepChange={setStep} />
      </Suspense>
    )}</ConceptGuide>
    {id === 'web3d' && <section className="network-lesson">
      <ConceptGuide question={pickText(locale, '从 Walker Hall 急跑到 AED，走哪条校园路最快？', 'Running from Walker Hall to the AED, which campus walkway is fastest?')} steps={getNetworkSteps(locale)}>{step => (
        <Suspense fallback={<div className="stage-loading">{pickText(locale, '正在准备交互舞台…', 'Preparing interactive stage…')}</div>}>
          <NetworkStage step={step} />
        </Suspense>
      )}</ConceptGuide>
    </section>}
  </article>;
}
