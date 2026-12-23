const graphemes = new Intl.Segmenter(undefined, {granularity:'grapheme'});
const lagMs = 400;
export const finishMs = 280;

export const defaultStreamSpeed = 80;

// Only advance through received text. Never guess digits or split an emoji.
export function nextOffset(
  text:string,
  start:number,
  dt:number,
  remainingMs?:number,
  speed = defaultStreamSpeed,
) {
  const backlog = text.length - start;
  if (backlog <= 0 || (remainingMs !== undefined && dt >= remainingMs)) return text.length;
  const baseRate = Math.max(0.01, speed / 1000);
  const step = remainingMs === undefined
    ? Math.max(1, Math.round(dt * Math.max(baseRate, backlog / lagMs)))
    : Math.ceil(backlog * dt / remainingMs);
  if (step >= backlog) return text.length;
  const pending = text.slice(start);
  const edge = graphemes.segment(pending).containing(step-1)!;
  let end = edge.index + edge.segment.length;
  // Keep ordinary English words together without holding URLs or long identifiers.
  const word = /^[A-Za-z]+/.exec(pending.slice(end, end+13))?.[0];
  if (word && word.length <= 12 && /[A-Za-z]/.test(pending[end-1])) end += word.length;
  return start + end + (/^[，。！？、；：,.!?;:）”’]+/.exec(pending.slice(end))?.[0].length ?? 0);
}

// Render-only repairs. The final Markdown and copy payload always use the original.
export function previewMarkdown(text:string) {
  const lines = text.split('\n');
  const tail = lines.pop() ?? '';
  let fenced = false;
  for (const line of lines) {
    if (/^\x60{3}[\w.+-]*$/.test(line.trim())) fenced = !fenced;
  }
  if (fenced) return lines.join('\n');
  if (/^\s*(?:\x60{2,}.*|#{1,4}|[-+*>]|\d+\.)\s*$/.test(tail)) return lines.join('\n');
  // A leading pipe alone is not enough to render a table. Wait for the separator.
  const header = lines.at(-1)?.trim();
  if (header?.startsWith('|') && !lines.at(-2)?.trim().startsWith('|') &&
      (!tail.trim().startsWith('|') || !tail.trim().endsWith('|') || !tail.includes('---'))) {
    if (!tail || tail.trimStart().startsWith('|')) return lines.slice(0,-1).join('\n');
  }
  if (tail.trimStart().startsWith('|') &&
      (!header?.startsWith('|') || !tail.trimEnd().endsWith('|'))) return lines.join('\n');
  let line = tail.replace(/\[([^\]]+)\]\([^)]*$/, '$1');
  const inline = line.replace(/\x60[^\x60]+\x60/g, '');
  if (inline.includes('`')) line = line.endsWith('`') ? line.slice(0,-1) : line+'`';
  else {
    const marks = inline.match(/\*\*|\*/g) ?? [];
    const last = marks.at(-1);
    if (last && marks.filter(m=>m===last).length%2) {
      line = line.endsWith(last) ? line.slice(0,-last.length) : line+last;
    }
  }
  return [...lines,line].join('\n');
}
