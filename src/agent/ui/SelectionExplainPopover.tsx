import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocale } from '../../i18n';
import { readAllowedSelection, type ExplainSelection } from './selection-explain';

export function SelectionExplainPopover({
  allowLesson,
  busy,
  onExplain,
  onBusyNotice,
}: {
  allowLesson: boolean;
  busy: boolean;
  onExplain: (selection: ExplainSelection) => void;
  onBusyNotice?: () => void;
}) {
  const en = useLocale()[0] === 'en';
  const [sel, setSel] = useState<ExplainSelection | null>(null);
  const lockRef = useRef(false);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        setSel(readAllowedSelection(allowLesson));
      });
    };
    const clear = () => setSel(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSel(null);
    };
    document.addEventListener('selectionchange', update);
    document.addEventListener('mouseup', update);
    document.addEventListener('touchend', update);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', clear, true);
    window.addEventListener('resize', clear);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('selectionchange', update);
      document.removeEventListener('mouseup', update);
      document.removeEventListener('touchend', update);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', clear, true);
      window.removeEventListener('resize', clear);
    };
  }, [allowLesson]);

  if (!sel) return null;

  const top = Math.max(10, sel.rect.top - 40);
  const centerX = sel.rect.left + sel.rect.width / 2;
  const left = Math.min(window.innerWidth - 64, Math.max(64, centerX));

  function handleClick() {
    if (!sel || lockRef.current) return;
    if (busy) {
      onBusyNotice?.();
      return;
    }
    lockRef.current = true;
    const captured = sel;
    setSel(null);
    window.getSelection()?.removeAllRanges();
    onExplain(captured);
    window.setTimeout(() => {
      lockRef.current = false;
    }, 350);
  }

  return createPortal(
    <div
      className="selection-explain-bar"
      role="toolbar"
      aria-label={en ? 'Selection action' : '选区操作'}
      style={{ top: `${top}px`, left: `${left}px` }}
    >
      <button
        type="button"
        className="selection-explain-btn"
        onMouseDown={(e) => e.preventDefault()}
        onClick={handleClick}
      >
        {en ? 'Explain' : '解释一下'}
      </button>
    </div>,
    document.body,
  );
}
