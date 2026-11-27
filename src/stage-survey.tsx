import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from './motion';

type SurveyPhase =
  | 's1-place-a'
  | 's1-scope-a'
  | 's1-place-tp'
  | 's1-scope-tp'
  | 'moving'
  | 's2-scope-tp'
  | 's2-place-b'
  | 's2-scope-b'
  | 'done';

type FieldReadings = {
  bs1: number | null; // 1.500
  fs1: number | null; // 1.000
  bs2: number | null; // 1.200
  fs2: number | null; // 1.700
};

// Exact ground coordinates aligned to public/data/survey-backdrop.jpg in 640x360 space
// 1.000 m elevation = 92 px vertically (A=100.0m -> y=264, TP=100.5m -> y=218, B=100.0m -> y=264)
const PT = {
  A: { x: 92, y: 264 },
  S1: { x: 224, y: 256 },
  TP: { x: 348, y: 218 },
  S2: { x: 468, y: 256 },
  B: { x: 562, y: 264 },
} as const;

const PX_PER_M = 92;
const SIGHT1_Y = PT.A.y - 1.5 * PX_PER_M; // 126.0 (101.500 m)
const SIGHT2_Y = PT.TP.y - 1.2 * PX_PER_M; // 107.6 (101.700 m)

function drawERod(
  ctx: CanvasRenderingContext2D,
  x: number,
  yBottom: number,
  pxPerM: number,
  tiltDeg: number,
  showLabels: boolean,
  flipScaleX = 1,
) {
  const h = 2.1 * pxPerM;
  const w = Math.max(10, pxPerM * 0.13);
  ctx.save();
  ctx.translate(x, yBottom);
  ctx.rotate((tiltDeg * Math.PI) / 180);
  ctx.scale(flipScaleX, 1);

  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#334239';
  ctx.lineWidth = 1.2;
  ctx.fillRect(-w / 2, -h, w, h);
  ctx.strokeRect(-w / 2, -h, w, h);

  for (let dm = 0; dm < 21; dm++) {
    const y0 = -dm * (pxPerM * 0.1);
    const bh = pxPerM * 0.1;
    const isRed = dm >= 10;
    const col = isRed ? '#b33827' : '#202b25';
    ctx.fillStyle = col;
    if (dm % 2 === 0) {
      const tooth = bh / 5;
      ctx.fillRect(-w / 2 + 1, y0 - bh, w * 0.54, tooth);
      ctx.fillRect(-w / 2 + 1, y0 - bh + 2 * tooth, w * 0.54, tooth);
      ctx.fillRect(-w / 2 + 1, y0 - bh + 4 * tooth, w * 0.54, tooth);
      ctx.fillRect(-w / 2 + 1, y0 - bh, w * 0.2, bh);
    } else {
      ctx.fillRect(w * 0.1, y0 - bh, w * 0.36, bh);
    }
    if (showLabels && dm % 5 === 0) {
      ctx.font = `700 ${Math.max(11, Math.round(pxPerM * 0.092))}px ui-monospace, Consolas, monospace`;
      ctx.textAlign = 'left';
      ctx.fillText(`${(dm / 10).toFixed(1)} m`, w / 2 + 6, y0 + 4);
    }
  }
  ctx.restore();
}

function drawSurveyor(ctx: CanvasRenderingContext2D, x: number, y: number, label: string, vestColor: string, carrying = false) {
  ctx.save();
  // Soft ground shadow
  ctx.fillStyle = 'rgba(24, 44, 32, 0.16)';
  ctx.beginPath();
  ctx.ellipse(x, y + 1, 11, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs
  ctx.strokeStyle = '#2d3f35';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 4, y - 14); ctx.lineTo(x - 6, y);
  ctx.moveTo(x + 4, y - 14); ctx.lineTo(x + 6, y);
  ctx.stroke();
  // High-vis vest
  ctx.fillStyle = vestColor;
  ctx.beginPath();
  ctx.roundRect(x - 7, y - 32, 14, 19, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x - 6, y - 22); ctx.lineTo(x + 6, y - 22);
  ctx.stroke();
  // Head & helmet
  ctx.fillStyle = '#f2d3b5';
  ctx.beginPath();
  ctx.arc(x, y - 38, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = vestColor === '#d97724' ? '#f4b932' : '#2a7752';
  ctx.beginPath();
  ctx.arc(x, y - 40, 6.2, Math.PI, 0);
  ctx.fill();
  // Carried folded tripod over shoulder during station move
  if (carrying) {
    ctx.strokeStyle = '#8b6a46';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 16, y - 36);
    ctx.lineTo(x + 20, y - 44);
    ctx.stroke();
    ctx.fillStyle = '#3d6b47';
    ctx.fillRect(x + 14, y - 49, 10, 8);
  }
  // Crisp label pill
  ctx.font = '700 11px -apple-system, BlinkMacSystemFont, sans-serif';
  const tw = ctx.measureText(label).width;
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.strokeStyle = '#cddcd0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x - tw / 2 - 6, y - 62, tw + 12, 16, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1b3428';
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y - 50.5);
  ctx.restore();
}

function drawTripodLevel(ctx: CanvasRenderingContext2D, x: number, yGround: number, ySight: number) {
  ctx.save();
  // Tripod legs
  ctx.strokeStyle = '#8a6944';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, ySight + 10); ctx.lineTo(x - 20, yGround);
  ctx.moveTo(x, ySight + 10); ctx.lineTo(x + 20, yGround);
  ctx.moveTo(x, ySight + 10); ctx.lineTo(x, yGround + 2);
  ctx.stroke();
  // Tripod head plate
  ctx.fillStyle = '#534538';
  ctx.fillRect(x - 9, ySight + 6, 18, 5);
  // Classic olive-green optical level body
  ctx.fillStyle = '#3d6b47';
  ctx.strokeStyle = '#24422b';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(x - 15, ySight - 6, 30, 12, 3);
  ctx.fill();
  ctx.stroke();
  // Objective lens ring
  ctx.fillStyle = '#d3dfd6';
  ctx.fillRect(x + 14, ySight - 4, 5, 8);
  ctx.fillStyle = '#24422b';
  ctx.fillRect(x - 18, ySight - 3, 4, 6);
  ctx.restore();
}

function HandwrittenCell({
  value,
  formula,
  delayed = false,
  isKnown = false,
}: {
  value: string | null;
  formula?: string;
  delayed?: boolean;
  isKnown?: boolean;
}) {
  if (value === null) return <span className="survey-blank" aria-label="待观测">—</span>;
  if (isKnown) return <strong className="survey-printed">{value}</strong>;
  return (
    <span className={`survey-handwrite${delayed ? ' is-delayed' : ''}`} title={formula}>
      <span className="survey-ink-text">{value}</span>
      <svg className="survey-pen-nib" viewBox="0 0 20 20" aria-hidden="true">
        <path d="M15.5 2.5L17.5 4.5L7.5 14.5L3 16L4.5 11.5L15.5 2.5Z" fill="#1a3d5c" stroke="#fff" strokeWidth="1" />
      </svg>
      {formula && <em className="survey-formula">{formula}</em>}
    </span>
  );
}

export function SurveyStage({ step }: { step: number }) {
  const [phase, setPhase] = useState<SurveyPhase>('s1-place-a');
  const [rodTilt, setRodTilt] = useState<number>(12);
  const [scopeYaw, setScopeYaw] = useState<number>(-14);
  const [focusBlur, setFocusBlur] = useState<number>(3.0);
  const [readings, setReadings] = useState<FieldReadings>({ bs1: null, fs1: null, bs2: null, fs2: null });
  const [moveProgress, setMoveProgress] = useState<number>(0);
  const [backdropReady, setBackdropReady] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLImageElement | null>(null);
  const dragging = useRef(false);
  const lastX = useRef(0);

  // Preload hand-painted watercolor backdrop
  useEffect(() => {
    const img = new Image();
    img.src = '/data/survey-backdrop.jpg';
    img.onload = () => {
      backdropRef.current = img;
      setBackdropReady(true);
    };
  }, []);

  // Sync smoothly if user jumps steps from the left ConceptGuide
  useEffect(() => {
    if (step === 0) {
      setPhase('s1-place-a');
      setRodTilt(12);
      setReadings({ bs1: null, fs1: null, bs2: null, fs2: null });
      setMoveProgress(0);
    } else if (step === 1) {
      setPhase('s1-scope-a');
      setRodTilt(0);
      setScopeYaw(-14);
      setFocusBlur(3.0);
      setReadings({ bs1: null, fs1: null, bs2: null, fs2: null });
      setMoveProgress(0);
    } else if (step === 2) {
      setPhase('s1-scope-tp');
      setRodTilt(0);
      setScopeYaw(14);
      setFocusBlur(2.8);
      setReadings({ bs1: 1.5, fs1: null, bs2: null, fs2: null });
      setMoveProgress(0);
    } else if (step === 3) {
      setPhase('moving');
      setRodTilt(0);
      setReadings({ bs1: 1.5, fs1: 1.0, bs2: null, fs2: null });
      setMoveProgress(0);
    }
  }, [step]);

  // Animate station relocation ("搬站接力动画": Rodman A stays at TP & flips rod 180°, Observer B trots from S1 to S2)
  useEffect(() => {
    if (phase !== 'moving') return;
    if (prefersReducedMotion()) {
      setMoveProgress(1);
      const t = window.setTimeout(() => {
        setPhase('s2-scope-tp');
        setScopeYaw(-14);
        setFocusBlur(2.8);
      }, 300);
      return () => window.clearTimeout(t);
    }
    let raf = 0;
    const t0 = performance.now();
    const dur = 1550;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / dur);
      setMoveProgress(p);
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setPhase('s2-scope-tp');
        setScopeYaw(-14);
        setFocusBlur(2.8);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  const isScope = phase === 's1-scope-a' || phase === 's1-scope-tp' || phase === 's2-scope-tp' || phase === 's2-scope-b';
  const scopeConfig = {
    's1-scope-a': { targetYaw: -32, reading: 1.5, label: '后视 (A 点)', station: 1 },
    's1-scope-tp': { targetYaw: 32, reading: 1.0, label: '前视 (转点)', station: 1 },
    's2-scope-tp': { targetYaw: -32, reading: 1.2, label: '后视 (转点)', station: 2 },
    's2-scope-b': { targetYaw: 32, reading: 1.7, label: '前视 (B 点)', station: 2 },
  }[phase as 's1-scope-a' | 's1-scope-tp' | 's2-scope-tp' | 's2-scope-b'];

  // Main 2.5D & FPS Scope canvas renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = 640;
      const h = 360;
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      if (isScope && scopeConfig) {
        // First-person FPS circular telescope eyepiece
        ctx.fillStyle = '#111a15';
        ctx.fillRect(0, 0, w, h);
        const cx = w * 0.5;
        const cy = h * 0.5;
        const scopeR = 154;
        const diffYaw = scopeYaw - scopeConfig.targetYaw;
        const pxPerDeg = 13.5;
        const rodX = cx - diffYaw * pxPerDeg;

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, scopeR, 0, Math.PI * 2);
        ctx.clip();

        if (focusBlur > 0.1) ctx.filter = `blur(${focusBlur.toFixed(1)}px)`;
        const sky = ctx.createLinearGradient(0, cy - scopeR, 0, cy + scopeR);
        sky.addColorStop(0, '#dae9e0');
        sky.addColorStop(0.54, '#eff5ee');
        sky.addColorStop(0.55, '#c7dcc4');
        sky.addColorStop(1, '#9fb99b');
        ctx.fillStyle = sky;
        ctx.fillRect(cx - scopeR, cy - scopeR, scopeR * 2, scopeR * 2);

        for (let a = -60; a <= 60; a += 18) {
          const tx = cx - (scopeYaw - a) * pxPerDeg;
          ctx.fillStyle = 'rgba(72, 114, 82, 0.24)';
          ctx.beginPath();
          ctx.arc(tx, cy + 12, 26, 0, Math.PI * 2);
          ctx.fill();
        }

        const zoomedPx = 210;
        const yBottom = cy + scopeConfig.reading * zoomedPx;
        drawERod(ctx, rodX, yBottom, zoomedPx, rodTilt, true);
        ctx.filter = 'none';

        const vig = ctx.createRadialGradient(cx, cy, scopeR * 0.62, cx, cy, scopeR);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(8,18,12,0.48)');
        ctx.fillStyle = vig;
        ctx.fillRect(cx - scopeR, cy - scopeR, scopeR * 2, scopeR * 2);

        // Optical crosshairs (horizontal middle wire + vertical wire + upper/lower stadia hairs)
        ctx.strokeStyle = '#0e1712';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx - scopeR, cy); ctx.lineTo(cx + scopeR, cy);
        ctx.moveTo(cx, cy - scopeR); ctx.lineTo(cx, cy + scopeR);
        ctx.stroke();
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(cx - 18, cy - 30); ctx.lineTo(cx + 18, cy - 30);
        ctx.moveTo(cx - 18, cy + 30); ctx.lineTo(cx + 18, cy + 30);
        ctx.stroke();
        ctx.restore();

        // Eyepiece rim
        ctx.strokeStyle = '#3b4e43';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(cx, cy, scopeR, 0, Math.PI * 2);
        ctx.stroke();

        // Right-side lock-on telemetry box
        const aimed = Math.abs(diffYaw) < 2.2;
        const sharp = focusBlur <= 0.4;
        ctx.save();
        ctx.fillStyle = aimed && sharp ? '#eaf5ee' : 'rgba(255,255,255,0.12)';
        ctx.strokeStyle = aimed && sharp ? '#8fc0a2' : 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.roundRect(w - 172, 16, 156, 66, 11);
        ctx.fill();
        ctx.stroke();
        ctx.font = '700 12px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillStyle = aimed && sharp ? '#1f5c45' : '#d6e3da';
        ctx.textAlign = 'center';
        ctx.fillText(
          aimed ? (sharp ? '✓ 中丝套中标尺' : '已套中 · 请调焦清晰') : (diffYaw > 0 ? '← 向左拖动找尺' : '向右拖动找尺 →'),
          w - 94, 40,
        );
        ctx.font = '800 17px ui-monospace, Consolas, monospace';
        ctx.fillStyle = aimed && sharp ? '#1f5c45' : '#9bb0a3';
        ctx.fillText(aimed && sharp ? `${scopeConfig.reading.toFixed(3)} m` : '--- m', w - 94, 66);
        ctx.restore();
        return;
      }

      // Third-person 2.5D hand-painted watercolor scene
      if (backdropRef.current) {
        ctx.drawImage(backdropRef.current, 0, 0, w, h);
      } else {
        ctx.fillStyle = '#f3f7f1';
        ctx.fillRect(0, 0, w, h);
      }

      // Ground stone markers A, TP, B
      const drawMarker = (x: number, y: number, title: string, sub: string, highlight: boolean) => {
        ctx.save();
        ctx.fillStyle = highlight ? '#1f5c45' : '#7d8e83';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.4;
        ctx.fillRect(x - 11, y - 5, 22, 9);
        ctx.strokeRect(x - 11, y - 5, 22, 9);
        ctx.font = '700 12.5px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillStyle = '#182e23';
        ctx.textAlign = 'center';
        ctx.fillText(title, x, y + 22);
        ctx.font = '700 11px ui-monospace, Consolas, monospace';
        ctx.fillStyle = highlight ? '#1f5c45' : '#4f6156';
        ctx.fillText(sub, x, y + 37);
        ctx.restore();
      };

      const tpElev = readings.bs1 !== null && readings.fs1 !== null ? '100.500 m ✓' : '待测';
      const bElev = readings.bs2 !== null && readings.fs2 !== null ? '100.000 m ✓' : '待测';
      const rodAtA = phase === 's1-place-a';
      const rodAtTP = phase === 's1-place-tp' || phase === 'moving';
      const rodAtB = phase === 's2-place-b' || phase === 'done';

      drawMarker(PT.A.x, PT.A.y, '已知点 A', '100.000 m', rodAtA);
      drawMarker(PT.TP.x, PT.TP.y, '中间转点 TP', tpElev, rodAtTP);
      drawMarker(PT.B.x, PT.B.y, '终点 B', bElev, rodAtB);

      // Horizontal sightline(s)
      const isStation2 = phase === 's2-place-b' || phase === 'done';
      if (phase !== 'moving') {
        const ySight = isStation2 ? SIGHT2_Y : SIGHT1_Y;
        const x1 = isStation2 ? PT.TP.x - 10 : PT.A.x - 10;
        const x2 = isStation2 ? PT.B.x + 10 : PT.TP.x + 10;
        const hiLabel = isStation2
          ? (readings.bs2 !== null ? '第二站水平视线 = 101.700 m' : '第二站水平视线')
          : (readings.bs1 !== null ? '第一站水平视线 = 101.500 m' : '第一站水平视线');
        ctx.save();
        ctx.strokeStyle = '#b3412e';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(x1, ySight);
        ctx.lineTo(x2, ySight);
        ctx.stroke();
        ctx.fillStyle = '#9e3422';
        ctx.font = '700 11.5px ui-monospace, Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(hiLabel, (x1 + x2) / 2, ySight - 9);
        ctx.restore();
      }

      // Station / Observer B position (animated during 'moving')
      if (phase === 'moving') {
        const k = 1 - Math.pow(1 - moveProgress, 3);
        const bx = PT.S1.x + (PT.S2.x - PT.S1.x) * k;
        const hillArc = Math.sin(k * Math.PI) * 38;
        const by = PT.S1.y - hillArc;
        drawSurveyor(ctx, bx, by, '观测员 B（搬站中…）', '#236b8e', true);

        // Rodman A stays planted at TP & flips rod 180° horizontally!
        const flipX = Math.cos(moveProgress * Math.PI);
        drawSurveyor(ctx, PT.TP.x - 24, PT.TP.y, '跑尺员 A', '#d97724');
        drawERod(ctx, PT.TP.x, PT.TP.y - 4, PX_PER_M * 0.62, 0, false, Math.abs(flipX) < 0.08 ? 0.08 : flipX);

        // Speech bubble emphasizing TP stays fixed!
        ctx.save();
        ctx.fillStyle = '#fff5eb';
        ctx.strokeStyle = '#df9d66';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(PT.TP.x - 116, PT.TP.y - 166, 232, 28, 14);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#9a4a12';
        ctx.font = '700 12px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('转点寸步不离！只把尺面转向第二站', PT.TP.x, PT.TP.y - 148);
        ctx.restore();
      } else {
        const inst = isStation2 ? PT.S2 : PT.S1;
        const ySight = isStation2 ? SIGHT2_Y : SIGHT1_Y;
        drawTripodLevel(ctx, inst.x, inst.y, ySight);
        drawSurveyor(ctx, inst.x - 30, inst.y, '观测员 B', '#236b8e');

        const rodPt = rodAtA ? PT.A : rodAtTP ? PT.TP : PT.B;
        drawSurveyor(ctx, rodPt.x + (rodAtA ? -26 : 26), rodPt.y, '跑尺员 A', '#d97724');
        drawERod(ctx, rodPt.x, rodPt.y - 4, PX_PER_M * 0.62, rodTilt, false);

        if (phase !== 'done') {
          const straight = Math.abs(rodTilt) <= 1;
          ctx.save();
          ctx.fillStyle = straight ? '#eaf5ee' : '#fdf2ef';
          ctx.strokeStyle = straight ? '#9ac3aa' : '#dfa296';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.roundRect(rodPt.x - 56, rodPt.y - 156, 112, 24, 12);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = straight ? '#1f5c45' : '#9e3422';
          ctx.font = '700 11.5px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(straight ? '✓ 标尺已垂直' : `尺歪 ${rodTilt > 0 ? '+' : ''}${rodTilt}° 请扶正`, rodPt.x, rodPt.y - 140);
          ctx.restore();
        }
      }
    };

    render();
  }, [phase, rodTilt, scopeYaw, focusBlur, readings, moveProgress, isScope, scopeConfig, backdropReady]);

  const handleRecord = () => {
    if (phase === 's1-scope-a') {
      setReadings(r => ({ ...r, bs1: 1.5 }));
      setPhase('s1-place-tp');
      setRodTilt(-12);
    } else if (phase === 's1-scope-tp') {
      setReadings(r => ({ ...r, fs1: 1.0 }));
      setPhase('moving');
      setMoveProgress(0);
    } else if (phase === 's2-scope-tp') {
      setReadings(r => ({ ...r, bs2: 1.2 }));
      setPhase('s2-place-b');
      setRodTilt(10);
    } else if (phase === 's2-scope-b') {
      setReadings(r => ({ ...r, fs2: 1.7 }));
      setPhase('done');
      setRodTilt(0);
    }
  };

  const resetAll = () => {
    setPhase('s1-place-a');
    setRodTilt(12);
    setScopeYaw(-14);
    setFocusBlur(3.0);
    setReadings({ bs1: null, fs1: null, bs2: null, fs2: null });
    setMoveProgress(0);
  };

  const hi1 = readings.bs1 !== null ? (100 + readings.bs1).toFixed(3) : null;
  const dh1 = readings.bs1 !== null && readings.fs1 !== null ? `+${(readings.bs1 - readings.fs1).toFixed(3)}` : null;
  const elevTP = readings.bs1 !== null && readings.fs1 !== null ? (100 + readings.bs1 - readings.fs1).toFixed(3) : null;
  const hi2 = elevTP !== null && readings.bs2 !== null ? (Number(elevTP) + readings.bs2).toFixed(3) : null;
  const dh2 = readings.bs2 !== null && readings.fs2 !== null ? (readings.bs2 - readings.fs2).toFixed(3) : null;
  const elevB = hi2 !== null && readings.fs2 !== null ? (Number(hi2) - readings.fs2).toFixed(3) : null;
  const allDone = readings.bs1 !== null && readings.fs1 !== null && readings.bs2 !== null && readings.fs2 !== null;
  const sumBS = allDone ? (readings.bs1! + readings.bs2!).toFixed(3) : null;
  const sumFS = allDone ? (readings.fs1! + readings.fs2!).toFixed(3) : null;
  const sumDH = allDone ? ((readings.bs1! + readings.bs2!) - (readings.fs1! + readings.fs2!)).toFixed(3) : null;

  const canRecord = Boolean(isScope && scopeConfig && Math.abs(scopeYaw - scopeConfig.targetYaw) < 2.2 && focusBlur <= 0.4);
  const straight = Math.abs(rodTilt) <= 1;

  return (
    <div className="survey-stage-wrap">
      <div className="visual-stage">
        <div className="stage-header">
          <span className="stage-kicker">
            {phase === 'moving'
              ? '搬站接力 · 小人 A 死守转点转尺，小人 B 扛仪搬至第二站'
              : isScope && scopeConfig
                ? `第一人称开镜 · 第${scopeConfig.station === 1 ? '一' : '二'}站观测${scopeConfig.label}`
                : phase === 'done'
                  ? '两站水准观测完成 · 高程已从 A 经转点接力传至 B'
                  : '外业 2.5D 现场 · 立尺扶正后切到观测员 B 开镜读数'}
          </span>
          <button type="button" className="button compact stage-corner-btn" onClick={resetAll}>↻ 重新实操</button>
        </div>

        <div
          ref={wrapRef}
          className={`survey-canvas-box${isScope ? ' is-scope' : ''}`}
          onPointerDown={e => {
            if (!isScope) return;
            dragging.current = true;
            lastX.current = e.clientX;
            e.currentTarget.setPointerCapture?.(e.pointerId);
          }}
          onPointerMove={e => {
            if (!dragging.current) return;
            const dx = e.clientX - lastX.current;
            lastX.current = e.clientX;
            setScopeYaw(y => Math.max(-50, Math.min(50, y - dx * 0.14)));
          }}
          onPointerUp={() => { dragging.current = false; }}
          onPointerCancel={() => { dragging.current = false; }}
        >
          <canvas
            ref={canvasRef}
            className="survey-canvas"
            role="img"
            aria-label={isScope ? '水准仪第一人称望远镜开镜视角，十字丝瞄准红白 E 字水准尺' : '两站水准测量 2.5D 校园坡地外业示意，跑尺员与观测员接力传递高程'}
          />
        </div>

        <div className="stage-dock">
          {phase === 'moving' ? (
            <span className="stage-hint">正在搬站：注意跑尺员 A 脚底钉在转点寸步不离，仅把尺面转向第二站…</span>
          ) : phase === 'done' ? (
            <>
              <span className="stage-hint">全部 4 次读数已通过开镜手写记入下方观测手簿，B 点高程 = 100.000 m！</span>
              <button type="button" className="button compact" onClick={resetAll}>再测一遍</button>
            </>
          ) : isScope && scopeConfig ? (
            <>
              <label className="stage-slider">
                <span>调焦旋钮</span>
                <input type="range" min="0" max="4" step="0.2" value={focusBlur}
                  aria-label="调节望远镜焦距"
                  onChange={e => setFocusBlur(Number(e.target.value))} />
                <strong>{focusBlur <= 0.4 ? '清晰 ✓' : '模糊'}</strong>
              </label>
              <div className="study-controls">
                <button type="button" className="button compact" onClick={() => { setScopeYaw(scopeConfig.targetYaw); setFocusBlur(0); }}>
                  自动对准标尺
                </button>
                <button type="button" className="button compact primary" disabled={!canRecord} onClick={handleRecord}>
                  记录{scopeConfig.label} ({scopeConfig.reading.toFixed(3)} m)
                </button>
              </div>
            </>
          ) : (
            <>
              <label className="stage-slider">
                <span>扶正标尺（倾角 {rodTilt}°）</span>
                <input type="range" min="-18" max="18" step="1" value={rodTilt}
                  aria-label="扶正水准尺倾角"
                  onChange={e => setRodTilt(Number(e.target.value))} />
                <strong>{straight ? '垂直 ✓' : '偏斜'}</strong>
              </label>
              <div className="study-controls">
                <button type="button" className="button compact" onClick={() => setRodTilt(0)}>一键扶垂直</button>
                <button type="button" className="button compact primary" disabled={!straight} onClick={() => {
                  const next: SurveyPhase = phase === 's1-place-a' ? 's1-scope-a' : phase === 's1-place-tp' ? 's1-scope-tp' : 's2-scope-b';
                  setPhase(next);
                  setScopeYaw(next === 's1-scope-a' ? -14 : 14);
                  setFocusBlur(3.0);
                }}>
                  切到小人 B · 开镜瞄准 →
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Standard Leveling Field Book with Handwritten Fountain-Pen Reveal */}
      <table className="study-table survey-fieldbook">
        <caption>水准测量观测手簿 · 每次开镜读数后自动手写落笔</caption>
        <thead>
          <tr>
            <th scope="col">测站</th>
            <th scope="col">测点</th>
            <th scope="col">后视 (m)</th>
            <th scope="col">前视 (m)</th>
            <th scope="col">视线高 (m)</th>
            <th scope="col">高差 Δh (m)</th>
            <th scope="col">高程 (m)</th>
          </tr>
        </thead>
        <tbody>
          <tr className={phase.startsWith('s1') ? 'study-active' : ''}>
            <th scope="row" rowSpan={2}>第一站</th>
            <td>已知点 A</td>
            <td><HandwrittenCell value={readings.bs1 !== null ? readings.bs1.toFixed(3) : null} /></td>
            <td>—</td>
            <td><HandwrittenCell value={hi1} formula="100.000 + 1.500" delayed /></td>
            <td>—</td>
            <td><HandwrittenCell value="100.000" isKnown /></td>
          </tr>
          <tr className={phase === 's1-place-tp' || phase === 's1-scope-tp' || phase === 'moving' ? 'study-active' : ''}>
            <td>中间转点 TP</td>
            <td>—</td>
            <td><HandwrittenCell value={readings.fs1 !== null ? readings.fs1.toFixed(3) : null} /></td>
            <td>—</td>
            <td><HandwrittenCell value={dh1} formula="1.500 − 1.000" delayed /></td>
            <td><HandwrittenCell value={elevTP} formula="101.500 − 1.000" delayed /></td>
          </tr>
          <tr className={phase === 's2-scope-tp' ? 'study-active' : ''}>
            <th scope="row" rowSpan={2}>第二站</th>
            <td>中间转点 TP</td>
            <td><HandwrittenCell value={readings.bs2 !== null ? readings.bs2.toFixed(3) : null} /></td>
            <td>—</td>
            <td><HandwrittenCell value={hi2} formula="100.500 + 1.200" delayed /></td>
            <td>—</td>
            <td><HandwrittenCell value={elevTP} isKnown /></td>
          </tr>
          <tr className={phase === 's2-place-b' || phase === 's2-scope-b' || phase === 'done' ? 'study-active' : ''}>
            <td>终点 B</td>
            <td>—</td>
            <td><HandwrittenCell value={readings.fs2 !== null ? readings.fs2.toFixed(3) : null} /></td>
            <td>—</td>
            <td><HandwrittenCell value={dh2} formula="1.200 − 1.700" delayed /></td>
            <td><HandwrittenCell value={elevB} formula="101.700 − 1.700" delayed /></td>
          </tr>
        </tbody>
        <tfoot>
          <tr className={allDone ? 'survey-check-row is-verified' : 'survey-check-row'}>
            <th scope="row">检核</th>
            <td>Σ 校核</td>
            <td><HandwrittenCell value={sumBS} formula="1.500 + 1.200" delayed /></td>
            <td><HandwrittenCell value={sumFS} formula="1.000 + 1.700" delayed /></td>
            <td>—</td>
            <td><HandwrittenCell value={sumDH} formula="Σ后视 − Σ前视" delayed /></td>
            <td>{allDone ? <span className="survey-verified-tag">B − A = 0.000 ✓</span> : <span className="survey-blank">—</span>}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
