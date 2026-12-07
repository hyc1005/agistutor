import type { Locale } from './i18n.ts';
import {
  ARCHIVE_LAYOUTS,
  ARCHIVE_SKIN_TOKENS,
  archivePlateUrl,
  padTwo,
  type ArchiveFormat,
  type ArchiveScene,
  type ArchiveSealItem,
  type ArchiveSkin,
  type ArchiveSkinTokens,
  type SealIconKind,
} from './archive-atlas.ts';

export type ArchiveDimensionItem = {
  id: string;
  label: string;
  done: number;
  total: number;
};

export type ArchivePosterData = {
  name: string;
  title: string;
  completionPct: number;
  coursesDone: number;
  coursesTotal: number;
  stampsDone: number;
  stampsTotal: number;
  dimensions: ArchiveDimensionItem[];
  stamps: ArchiveSealItem[];
};

const FONT_SERIF_CN = "'STSong', 'Songti SC', 'SimSun', Georgia, serif";
const FONT_HERO_SERIF = "'Palatino Linotype', 'Book Antiqua', Georgia, serif";
const FONT_MONO = "'IBM Plex Mono', Consolas, ui-monospace, monospace";
const FONT_SANS = "'IBM Plex Sans', 'PingFang SC', 'Microsoft YaHei', sans-serif";

function drawSpacedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  letterSpacingPx: number,
  align: 'left' | 'right' | 'center' = 'left',
) {
  const chars = Array.from(text);
  if (chars.length === 0) return;
  if (letterSpacingPx === 0) {
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
    return;
  }

  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((sum, w) => sum + w, 0) + letterSpacingPx * Math.max(0, chars.length - 1);

  let cursorX = x;
  if (align === 'right') cursorX = x - totalWidth;
  else if (align === 'center') cursorX = x - totalWidth / 2;

  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursorX, y);
    cursorX += widths[i] + letterSpacingPx;
  }
}

function measureSpacedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  letterSpacingPx: number,
): number {
  const chars = Array.from(text);
  if (chars.length === 0) return 0;
  let total = 0;
  for (let i = 0; i < chars.length; i++) {
    total += ctx.measureText(chars[i]).width;
    if (i < chars.length - 1) total += letterSpacingPx;
  }
  return total;
}

/** Pick a nickname font size that stays generous (58px default) without colliding with the title. */
export function fitNicknameFontSize(name: string, maxWidth: number): number {
  const len = Array.from(name.trim()).length;
  if (len <= 4) return 58;
  if (len <= 6) return maxWidth >= 500 ? 50 : 46;
  if (len <= 9) return maxWidth >= 500 ? 40 : 36;
  return 32;
}

function drawSealEmblem(ctx: CanvasRenderingContext2D, icon: SealIconKind, color: string) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';

  switch (icon) {
    case 'compass': {
      ctx.beginPath();
      ctx.moveTo(42, 17);
      ctx.lineTo(45, 30);
      ctx.lineTo(42, 27.5);
      ctx.lineTo(39, 30);
      ctx.closePath();
      ctx.fill();

      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(42, 40);
      ctx.lineTo(45, 27);
      ctx.lineTo(42, 29.5);
      ctx.lineTo(39, 27);
      ctx.closePath();
      ctx.stroke();

      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(30, 28.5);
      ctx.lineTo(54, 28.5);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(42, 28.5, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'globe': {
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(42, 28.5, 10, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.ellipse(42, 28.5, 4.8, 10, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(32, 28.5);
      ctx.lineTo(52, 28.5);
      ctx.stroke();
      break;
    }
    case 'tin': {
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(42, 18);
      ctx.lineTo(52.5, 35.5);
      ctx.lineTo(31.5, 35.5);
      ctx.closePath();
      ctx.stroke();

      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(42, 18);
      ctx.lineTo(42, 29.5);
      ctx.moveTo(31.5, 35.5);
      ctx.lineTo(42, 29.5);
      ctx.moveTo(52.5, 35.5);
      ctx.lineTo(42, 29.5);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(42, 29.5, 1.7, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'conic': {
      // Exact conic projection fan matching generate_v3_london.mjs
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(42, 48.02, 17, Math.atan2(35.5 - 48.02, 30.5 - 42), Math.atan2(35.5 - 48.02, 53.5 - 42), false);
      ctx.stroke();

      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(42, 35.14, 10, Math.atan2(28 - 35.14, 35 - 42), Math.atan2(28 - 35.14, 49 - 42), false);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(42, 17);
      ctx.lineTo(30.5, 35.5);
      ctx.moveTo(42, 17);
      ctx.lineTo(42, 37);
      ctx.moveTo(42, 17);
      ctx.lineTo(53.5, 35.5);
      ctx.stroke();
      break;
    }
    case 'prism': {
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(42, 18.5);
      ctx.lineTo(51.5, 35.5);
      ctx.lineTo(32.5, 35.5);
      ctx.closePath();
      ctx.stroke();

      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(27.5, 29.5);
      ctx.lineTo(37, 27);
      ctx.stroke();

      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(46.5, 26);
      ctx.lineTo(56.5, 23);
      ctx.moveTo(47.5, 28);
      ctx.lineTo(56.5, 28);
      ctx.moveTo(48.5, 30);
      ctx.lineTo(56.5, 33);
      ctx.stroke();
      break;
    }
    case 'hydro': {
      ctx.lineWidth = 1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(42, 38.5);
      ctx.lineTo(42, 19);
      ctx.moveTo(42, 30.5);
      ctx.lineTo(34.5, 23.5);
      ctx.moveTo(42, 26.5);
      ctx.lineTo(49.5, 20);
      ctx.moveTo(42, 34.5);
      ctx.lineTo(48.5, 28.5);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(42, 19, 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(34.5, 23.5, 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(49.5, 20, 1.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'atlas': {
      ctx.lineWidth = 0.95;
      ctx.strokeRect(31.5, 21, 21, 14.5);
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(38.5, 21);
      ctx.lineTo(38.5, 35.5);
      ctx.moveTo(45.5, 21);
      ctx.lineTo(45.5, 35.5);
      ctx.stroke();
      break;
    }
    case 'query': {
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.arc(40, 27, 7.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(45.5, 32.5);
      ctx.lineTo(52, 38.5);
      ctx.stroke();
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(35.5, 27);
      ctx.lineTo(44.5, 27);
      ctx.moveTo(40, 22.5);
      ctx.lineTo(40, 31.5);
      ctx.stroke();
      break;
    }
    case 'kriging': {
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.ellipse(42, 28.5, 11.5, 6.5, -0.32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(42, 28.5, 6.5, 3.6, -0.32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(42, 28.5, 1.7, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'waypoint': {
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(42, 37.5);
      ctx.lineTo(35, 27);
      ctx.arc(42, 25, 7.2, Math.PI * 0.88, Math.PI * 0.12, false);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(42, 25, 2.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'curator': {
      ctx.lineWidth = 0.9;
      ctx.strokeRect(32, 21.5, 20, 14);
      ctx.strokeRect(35.5, 24.5, 13, 8);
      ctx.beginPath();
      ctx.arc(42, 28.5, 1.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'sink': {
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(42, 28.5, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(42, 28.5, 5.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(42, 18.5);
      ctx.lineTo(42, 24.5);
      ctx.moveTo(42, 38.5);
      ctx.lineTo(42, 32.5);
      ctx.moveTo(32, 28.5);
      ctx.lineTo(38, 28.5);
      ctx.moveTo(52, 28.5);
      ctx.lineTo(46, 28.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(42, 28.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'polar': {
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(42, 28.5, 10.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.arc(42, 28.5, 5.5, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i * 60 * Math.PI) / 180;
        ctx.beginPath();
        ctx.moveTo(42, 28.5);
        ctx.lineTo(42 + Math.cos(a) * 10.5, 28.5 + Math.sin(a) * 10.5);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(42, 28.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'bilingual': {
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(38, 28.5, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(46, 28.5, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(42, 28.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'draft': {
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(32.5, 35.5);
      ctx.lineTo(32.5, 19.5);
      ctx.lineTo(51.5, 35.5);
      ctx.closePath();
      ctx.stroke();
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(36, 32.5);
      ctx.lineTo(36, 26.5);
      ctx.lineTo(43.5, 32.5);
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case 'level':
    default: {
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(30.5, 28.5);
      ctx.lineTo(53.5, 28.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(42, 20.5);
      ctx.lineTo(46.5, 28.5);
      ctx.lineTo(37.5, 28.5);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(42, 28.5);
      ctx.lineTo(42, 36.5);
      ctx.moveTo(37.5, 36.5);
      ctx.lineTo(46.5, 36.5);
      ctx.stroke();
      break;
    }
  }
}

function drawSealOnCanvas(
  ctx: CanvasRenderingContext2D,
  seal: ArchiveSealItem,
  T: ArchiveSkinTokens,
  cx: number,
  topY: number,
  size = 78,
) {
  const scale = size / 84;
  const stroke = seal.unlocked ? T.accent : T.ringLocked;
  const innerStroke = seal.unlocked ? T.ringInner : T.ringLocked;

  ctx.save();
  ctx.translate(cx - size / 2, topY);
  ctx.scale(scale, scale);

  // Outer circle
  ctx.beginPath();
  ctx.arc(42, 42, 38, 0, Math.PI * 2);
  if (seal.unlocked) {
    ctx.fillStyle = T.fillUnlocked;
    ctx.fill();
  }
  ctx.strokeStyle = stroke;
  ctx.lineWidth = seal.unlocked ? 1.05 : 0.75;
  ctx.setLineDash(seal.unlocked ? [] : [2.5, 3.5]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Inner circle
  ctx.beginPath();
  ctx.arc(42, 42, 33, 0, Math.PI * 2);
  ctx.strokeStyle = innerStroke;
  ctx.lineWidth = 0.55;
  ctx.stroke();

  // 12 radial azimuth ticks
  for (let i = 0; i < 12; i++) {
    const a = (i * 30 * Math.PI) / 180;
    const major = i % 3 === 0;
    const r1 = major ? 33.8 : 35.5;
    const r2 = 38;
    ctx.beginPath();
    ctx.moveTo(42 + Math.cos(a) * r1, 42 + Math.sin(a) * r1);
    ctx.lineTo(42 + Math.cos(a) * r2, 42 + Math.sin(a) * r2);
    ctx.strokeStyle = seal.unlocked ? (major ? T.accent : T.ringInner) : T.ringLocked;
    ctx.lineWidth = major ? 0.9 : 0.55;
    ctx.stroke();
  }

  // Emblem
  drawSealEmblem(ctx, seal.icon, stroke);

  // Code divider line
  ctx.beginPath();
  ctx.moveTo(26, 47);
  ctx.lineTo(58, 47);
  ctx.strokeStyle = innerStroke;
  ctx.lineWidth = 0.6;
  ctx.stroke();

  // Code text
  ctx.font = `600 10px ${FONT_MONO}`;
  ctx.fillStyle = seal.unlocked ? T.accent : T.textLocked;
  ctx.textBaseline = 'alphabetic';
  drawSpacedText(ctx, seal.code, 42, 58.5, 0.8, 'center');

  ctx.restore();

  // Chinese seal name below
  ctx.save();
  ctx.font = `400 11px ${FONT_SANS}`;
  ctx.fillStyle = seal.unlocked ? T.ink : T.textLocked;
  ctx.textBaseline = 'top';
  drawSpacedText(ctx, seal.name, cx, topY + size + 7, 1.1, 'center');
  ctx.restore();
}

/**
 * Draw the v4 minimalist editorial overlay onto a logical-space CanvasRenderingContext2D.
 * Caller should scale ctx by `layout.exportScale` (1.5) prior to calling.
 */
export function drawArchiveOverlayOnCanvas(
  ctx: CanvasRenderingContext2D,
  data: ArchivePosterData,
  skin: ArchiveSkin,
  format: ArchiveFormat,
  locale: Locale = 'zh',
) {
  const T = ARCHIVE_SKIN_TOKENS[skin];
  const layout = ARCHIVE_LAYOUTS[format];
  const { left, top, width } = layout.safeZone;
  const isMobile = format === 'mobile';
  const isEn = locale === 'en';

  const drawRule = (y: number) => {
    ctx.save();
    ctx.strokeStyle = T.rule;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(left + width, y);
    ctx.stroke();
    ctx.restore();
  };

  let y = top;

  // ── 1. Identity Row ──
  const idPadTop = isMobile ? 20 : 26;
  const idPadBot = isMobile ? 18 : 24;
  const displayName = data.name.trim() || (isEn ? 'Spatial Explorer' : '空间探索者');
  const nameFontSize = fitNicknameFontSize(displayName, width - 220);
  const nameBaselineY = y + idPadTop + nameFontSize * 0.88;
  const isLatinName = /^[\x20-\x7E]+$/.test(displayName);

  ctx.save();
  ctx.font = `700 ${nameFontSize}px ${isLatinName ? FONT_HERO_SERIF : FONT_SERIF_CN}`;
  ctx.fillStyle = T.ink;
  ctx.textBaseline = 'alphabetic';
  drawSpacedText(
    ctx,
    displayName,
    left,
    nameBaselineY,
    isLatinName ? nameFontSize * 0.03 : nameFontSize * 0.14,
    'left',
  );

  // Right-aligned title with 5px rotated 45° diamond (NO pill)
  ctx.font = `500 13.5px ${FONT_SANS}`;
  ctx.fillStyle = T.inkSoft;
  const titleSpacing = isEn ? 13.5 * 0.08 : 13.5 * 0.18;
  const titleWidth = measureSpacedText(ctx, data.title, titleSpacing);
  drawSpacedText(ctx, data.title, left + width, nameBaselineY, titleSpacing, 'right');

  const diamondCx = left + width - titleWidth - 8 - 3.5;
  const diamondCy = nameBaselineY - 4.5;
  ctx.save();
  ctx.translate(diamondCx, diamondCy);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = T.accent;
  ctx.fillRect(-2.5, -2.5, 5, 5);
  ctx.restore();
  ctx.restore();

  y = y + idPadTop + nameFontSize * 1.02 + idPadBot;
  drawRule(y);

  // ── 2. Core Metrics Row ──
  const metPadTop = isMobile ? 22 : 28;
  const metPadBot = isMobile ? 20 : 26;
  const heroBaselineY = y + metPadTop + 76;

  ctx.save();
  // Big completion percentage
  ctx.font = `400 94px ${FONT_HERO_SERIF}`;
  ctx.fillStyle = T.ink;
  ctx.textBaseline = 'alphabetic';
  const pctStr = String(data.completionPct);
  const pctNumW = measureSpacedText(ctx, pctStr, -1.8);
  drawSpacedText(ctx, pctStr, left, heroBaselineY, -1.8, 'left');

  ctx.font = `italic 400 30px ${FONT_HERO_SERIF}`;
  ctx.fillStyle = T.accent;
  ctx.textAlign = 'left';
  ctx.fillText('%', left + pctNumW + 6, heroBaselineY);

  ctx.font = `400 11.5px ${FONT_SANS}`;
  ctx.fillStyle = T.inkSoft;
  ctx.textBaseline = 'top';
  drawSpacedText(
    ctx,
    isEn ? 'ATLAS COMPLETION' : '图鉴完成度',
    left,
    heroBaselineY + 12,
    isEn ? 11.5 * 0.12 : 11.5 * 0.18,
    'left',
  );

  // Right-aligned sub-stats (courses + stamps)
  const subStats = [
    { val: padTwo(data.coursesDone), total: `/${data.coursesTotal}`, label: isEn ? 'Courses' : '课程' },
    { val: padTwo(data.stampsDone), total: `/${data.stampsTotal}`, label: isEn ? 'Seals' : '印章' },
  ];
  const subBlockW = 112;
  const subGap = 32;
  const subStartX = left + width - (subBlockW * 2 + subGap);
  const subTopY = heroBaselineY - 34;

  subStats.forEach((stat, idx) => {
    const sx = subStartX + idx * (subBlockW + subGap);
    ctx.strokeStyle = T.rule;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(sx, subTopY);
    ctx.lineTo(sx, subTopY + 54);
    ctx.stroke();

    const textX = sx + 20;
    ctx.font = `500 30px ${FONT_MONO}`;
    ctx.fillStyle = T.ink;
    ctx.textBaseline = 'alphabetic';
    const valW = ctx.measureText(stat.val).width;
    ctx.textAlign = 'left';
    ctx.fillText(stat.val, textX, subTopY + 28);

    ctx.font = `400 14px ${FONT_MONO}`;
    ctx.fillStyle = T.inkFaint;
    ctx.fillText(stat.total, textX + valW + 2, subTopY + 28);

    ctx.font = `400 11px ${FONT_SANS}`;
    ctx.fillStyle = T.inkSoft;
    ctx.textBaseline = 'top';
    drawSpacedText(ctx, stat.label, textX, subTopY + 37, 11 * 0.14, 'left');
  });
  ctx.restore();

  y = heroBaselineY + 26 + metPadBot;
  drawRule(y);

  // ── 3. Four-Dimension Capability Bars (2×2 Grid) ──
  const barPadY = isMobile ? 20 : 26;
  const colGap = 34;
  const rowGap = isMobile ? 18 : 22;
  const colW = (width - colGap) / 2;
  const itemH = 29;
  const barGridTop = y + barPadY;

  data.dimensions.slice(0, 4).forEach((dim, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const ix = left + col * (colW + colGap);
    const iy = barGridTop + row * (itemH + rowGap);

    ctx.save();
    ctx.font = `500 12.5px ${FONT_SANS}`;
    ctx.fillStyle = T.ink;
    ctx.textBaseline = 'alphabetic';
    drawSpacedText(ctx, dim.label, ix, iy + 13, 12.5 * 0.1, 'left');

    // Ratio right-aligned: bold accent done + faint /total
    ctx.font = `400 10.5px ${FONT_MONO}`;
    const totalStr = `/${dim.total}`;
    const totalW = ctx.measureText(totalStr).width;
    ctx.fillStyle = T.inkFaint;
    ctx.textAlign = 'right';
    ctx.fillText(totalStr, ix + colW, iy + 13);

    ctx.font = `600 12px ${FONT_MONO}`;
    ctx.fillStyle = T.accent;
    ctx.fillText(String(dim.done), ix + colW - totalW, iy + 13);

    // Segmented 5px bar
    const totalCells = Math.max(1, dim.total);
    const cellGap = 3;
    const cellW = (colW - cellGap * (totalCells - 1)) / totalCells;
    const barY = iy + 22;
    for (let c = 0; c < totalCells; c++) {
      const filled = c < dim.done;
      ctx.fillStyle = filled ? (c % 2 === 1 ? T.accentAlt : T.accent) : T.rule;
      ctx.fillRect(ix + c * (cellW + cellGap), barY, cellW, 5);
    }
    ctx.restore();
  });

  y = barGridTop + itemH * 2 + rowGap + barPadY;
  drawRule(y);

  // ── 4. Verification Seals Grid (4×2) ──
  const sealPadTop = isMobile ? 20 : 26;
  const sealSize = 78;
  const sealColW = width / 4;
  const sealRowGap = isMobile ? 16 : 18;
  const sealCellH = sealSize + 22;
  const sealsTop = y + sealPadTop;

  data.stamps.slice(0, 8).forEach((seal, idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const cx = left + col * sealColW + sealColW / 2;
    const sy = sealsTop + row * (sealCellH + sealRowGap);
    drawSealOnCanvas(ctx, seal, T, cx, sy, sealSize);
  });
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`底图加载失败：${url}`));
    img.src = url;
  });
}

export async function exportArchivePosterPng(
  scene: ArchiveScene,
  data: ArchivePosterData,
  skin: ArchiveSkin,
  format: ArchiveFormat,
  locale: Locale = 'zh',
): Promise<Blob> {
  const layout = ARCHIVE_LAYOUTS[format];
  const plateUrl = archivePlateUrl(scene, skin, format);

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const plateImg = await loadImage(plateUrl);
  const canvas = document.createElement('canvas');
  canvas.width = layout.exportWidth;
  canvas.height = layout.exportHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('浏览器不支持 Canvas 2D 导出。');

  // 1. Draw the 1.5x base plate full-bleed
  ctx.drawImage(plateImg, 0, 0, layout.exportWidth, layout.exportHeight);

  // 2. Draw the dynamic user overlay in logical coordinate space scaled by 1.5x
  ctx.save();
  ctx.scale(layout.exportScale, layout.exportScale);
  drawArchiveOverlayOnCanvas(ctx, data, skin, format, locale);
  ctx.restore();

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('PNG 编码失败，请重试。'));
    }, 'image/png');
  });
}
