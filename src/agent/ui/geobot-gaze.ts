export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface GazeTarget {
  x: number;
  y: number;
}

const CHAR_WIDTH_PX = 8;
const LINE_HEIGHT_PX = 22;
const INPUT_PAD_X = 14;
const INPUT_PAD_Y = 12;
const GAZE_RANGE_PX = 260;

function clampUnit(value: number): number {
  return Math.max(-1, Math.min(1, value));
}

function visualCharWidth(ch: string): number {
  return /[^\x00-\x7f]/.test(ch) ? 1.85 : 1;
}

/**
 * Estimate where the user's typing caret sits inside a text input/textarea and map it
 * to a normalized [-1, 1] gaze vector relative to the AgisGeoBot host box.
 */
export function computeInputGazeTarget(
  hostRect: RectLike,
  inputRect: RectLike,
  text: string,
  selectionStart?: number | null,
): GazeTarget {
  if (!hostRect.width || !hostRect.height || !inputRect.width || !inputRect.height) {
    return { x: 0, y: 0 };
  }

  const usableW = Math.max(24, inputRect.width - INPUT_PAD_X * 2);
  const usableH = Math.max(LINE_HEIGHT_PX, inputRect.height - INPUT_PAD_Y * 2);
  const maxCols = Math.max(8, usableW / CHAR_WIDTH_PX);
  const maxVisibleLines = Math.max(1, Math.floor(usableH / LINE_HEIGHT_PX));

  const caretIdx =
    typeof selectionStart === 'number' && Number.isFinite(selectionStart)
      ? Math.max(0, Math.min(text.length, selectionStart))
      : text.length;
  const beforeCaret = text.slice(0, caretIdx);

  let visualLine = 0;
  let col = 0;
  for (const ch of beforeCaret) {
    if (ch === '\n') {
      visualLine += 1;
      col = 0;
      continue;
    }
    const w = visualCharWidth(ch);
    if (col + w > maxCols) {
      visualLine += 1;
      col = w;
    } else {
      col += w;
    }
  }

  const colRatio = Math.min(1, col / maxCols);
  const lineRatio = Math.min(1, visualLine / Math.max(1, maxVisibleLines));

  const targetX = inputRect.left + INPUT_PAD_X + colRatio * usableW;
  const targetY = inputRect.top + INPUT_PAD_Y + lineRatio * (usableH - LINE_HEIGHT_PX * 0.4);

  const hostCenterX = hostRect.left + hostRect.width / 2;
  const hostCenterY = hostRect.top + hostRect.height / 2;

  return {
    x: clampUnit((targetX - hostCenterX) / GAZE_RANGE_PX),
    y: clampUnit((targetY - hostCenterY) / GAZE_RANGE_PX),
  };
}
