// Read only the teaching surfaces. Never scan the page body, chat or hidden labs.
const bodies = '.practice-notice,.detail-main,.scene-notes,.lesson-heading,.course-detail > header';
const prose = 'h1,h2,h3,h4,p,li,dt,dd,figcaption,.chapter-readout-metrics > div,.chapter-readout-tag,[data-teaching-text]';
const excluded = '[hidden],[aria-hidden="true"],[inert],nav,form,button,[contenteditable],[class*=quiz],[class*=answer],.feedback,.studio-nav-bar,.studio-pager,.chapter-readout-controls,.studio-canvas,.study-table,.chapter-controls,.scene-note,.compact-agent-drawer';
export const quoteLimit = 1000;

function readable(el: HTMLElement) {
  return !el.closest(excluded) && !el.querySelector('button, input, textarea, select, [contenteditable], [hidden], [aria-hidden=true]')
    && el.getClientRects().length
    && (typeof el.checkVisibility !== 'function' || el.checkVisibility({ visibilityProperty:true, opacityProperty:true }));
}

function inView(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  let top = Math.max(0, r.top), bottom = Math.min(innerHeight, r.bottom);
  let left = Math.max(0, r.left), right = Math.min(innerWidth, r.right);
  for (let p = el.parentElement; p && bottom > top && right > left; p = p.parentElement) {
    const style = getComputedStyle(p);
    if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
    const box = p.getBoundingClientRect();
    if (style.overflowY !== 'visible') {
      top = Math.max(top, box.top);
      bottom = Math.min(bottom, box.bottom);
    }
    if (style.overflowX !== 'visible') {
      left = Math.max(left, box.left);
      right = Math.min(right, box.right);
    }
  }
  return bottom > top && right > left;
}

export function selectedProse() {
  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return '';
  const range = selection.getRangeAt(0);
  const start = (range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement)?.closest<HTMLElement>(prose);
  if (!start?.closest(bodies) || !start.contains(range.endContainer) || !readable(start)
    || start.querySelector(excluded)) return '';
  return selection.toString().trim();
}

export function readLesson(question: string, quote?: string) {
  const visible: string[] = [], neighbors: string[] = [];
  const terms = question.match(/[a-zA-Z]{3,}|[\u4e00-\u9fff]{2}/g) ?? [];
  const explain = /为什么|解释|原因|联系|背景|概念|why|explain/i.test(question);
  if (typeof document !== 'undefined') {
    const roots = document.querySelectorAll<HTMLElement>(bodies);
    roots.forEach((root, index) => {
      if (root.closest('[hidden]') || !root.getClientRects().length) return;
      const hasChapter = !!root.querySelector('.chapter-readout');
      const entries = Array.from(root.querySelectorAll<HTMLElement>(prose)).flatMap((el, i) => {
        if (!readable(el) || el.querySelector(prose)) return [];
        const text = el.innerText.trim().replace(/\s+/g,' ');
        return text && text !== quote ? [{ text, id: (index+1) + '.' + (i+1), visible:inView(el) }] : [];
      });
      entries.forEach(({text, id, visible:shown}, i) => {
        const line = id + ' ' + text;
        if (shown) visible.push(line);
        else if (explain && (entries[i-1]?.visible || entries[i+1]?.visible ||
          (hasChapter && terms.some(term => text.includes(term))))) {
          neighbors.push(line);
        }
      });
    });
  }
  return { quote, visible, neighbors:neighbors.slice(0,2) };
}
