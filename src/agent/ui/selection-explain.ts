import { quoteLimit, selectedProse } from '../teaching-reading';

export interface ExplainSelection {
  kind: 'lesson' | 'reply';
  text: string;
  context: string;
  rect: { top: number; left: number; width: number; height: number };
}

const REPLY_EXCLUDED =
  'input,textarea,[contenteditable],.agent-md-codeblock,pre,.agent-trace-row,.agent-trace-details,.agent-chain,.agent-reasoning-body,.studio-msg-actions,.reply-action-bar,.gis-block-card,[data-gis-block-ui="true"],button,[data-private],[aria-hidden="true"]';

function nodeToElement(node: Node): Element | null {
  return node instanceof Element ? node : node.parentElement;
}

export function readAllowedSelection(allowLesson: boolean): ExplainSelection | null {
  if (typeof window === 'undefined') return null;
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount || sel.isCollapsed) return null;
  const text = sel.toString().trim();
  if (!text || Array.from(text).length > quoteLimit) return null;

  const range = sel.getRangeAt(0);
  const startEl = nodeToElement(range.startContainer);
  const endEl = nodeToElement(range.endContainer);
  if (!startEl || !endEl) return null;

  // 1. Check completed Agent reply prose
  const startMd = startEl.closest<HTMLElement>('.studio-msg-assistant .agent-md:not(.is-streaming)');
  const endMd = endEl.closest<HTMLElement>('.studio-msg-assistant .agent-md:not(.is-streaming)');
  if (startMd && startMd === endMd) {
    if (startEl.closest(REPLY_EXCLUDED) || endEl.closest(REPLY_EXCLUDED)) return null;
    // Also reject if selection range intersects an excluded block (e.g. codeblock)
    const excludedInMd = startMd.querySelectorAll(REPLY_EXCLUDED);
    for (const ex of excludedInMd) {
      if (range.intersectsNode(ex)) return null;
    }
    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return null;
    const block = startEl.closest<HTMLElement>('p,li,blockquote,td,th,h3,h4,h5');
    const rawContext = (block?.innerText ?? '').trim().replace(/\s+/g, ' ');
    const context = rawContext && rawContext !== text ? rawContext.slice(0, 260) : '';
    return {
      kind: 'reply',
      text,
      context,
      rect: { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
    };
  }

  // 2. Check lesson prose (reusing teaching-reading.ts rules)
  if (allowLesson) {
    const proseText = selectedProse();
    if (proseText && Array.from(proseText).length <= quoteLimit) {
      const rect = range.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return null;
      return {
        kind: 'lesson',
        text: proseText,
        context: '',
        rect: { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
      };
    }
  }

  return null;
}
