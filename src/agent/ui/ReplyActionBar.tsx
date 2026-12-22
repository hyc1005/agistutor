import { useEffect, useRef, useState } from 'react';
import { useLocale } from '../../i18n';
import type { SharedChatItem } from '../session-store';
import { Keyline } from './Keyline';
import { canSafelyRegenerate, markdownToPlainText } from './reply-actions';

export { canSafelyRegenerate, markdownToPlainText };

export function ReplyActionBar({
  item,
  turnUser,
  canRegenerate,
  running,
  onRegenerate,
  onQuote,
}: {
  item: SharedChatItem;
  turnUser?: SharedChatItem;
  canRegenerate: boolean;
  running: boolean;
  onRegenerate?: () => void;
  onQuote?: (excerpt: string) => void;
}) {
  const en = useLocale()[0] === 'en';
  const [copiedMode, setCopiedMode] = useState<'none' | 'md' | 'plain'>('none');
  const [menuOpen, setMenuOpen] = useState(false);
  const [showMeta, setShowMeta] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  async function copy(payload: string, mode: 'md' | 'plain') {
    if (!payload) return;
    try {
      await navigator.clipboard?.writeText(payload);
      setCopiedMode(mode);
      window.setTimeout(() => setCopiedMode('none'), 1600);
    } catch {
      /* Ignore clipboard errors. */
    }
  }

  const usage = item.usage;
  const elapsedMs = turnUser?.timing?.elapsedMs ?? turnUser?.elapsedMs ?? usage?.latencyMs;
  const elapsedText =
    elapsedMs != null && elapsedMs > 0
      ? elapsedMs < 1000
        ? `${elapsedMs} ms`
        : `${(elapsedMs / 1000).toFixed(1)} s`
      : en
        ? 'Unknown'
        : '未知';

  const usageText = usage
    ? en
      ? `In ${usage.promptTokens ?? 'Unknown'} · Out ${usage.completionTokens ?? 'Unknown'}${usage.cachedTokens ? ` · Cached ${usage.cachedTokens}` : ''}`
      : `输入 ${usage.promptTokens ?? '未知'} · 输出 ${usage.completionTokens ?? '未知'}${usage.cachedTokens ? ` · 缓存 ${usage.cachedTokens}` : ''}`
    : en
      ? 'Unknown'
      : '未知';

  return (
    <div className="reply-action-wrap">
      <div className="studio-msg-actions reply-action-bar">
        <button
          type="button"
          className={`studio-copy-btn${copiedMode !== 'none' ? ' is-copied' : ''}`}
          aria-label={en ? 'Copy response' : '复制'}
          title={en ? 'Copy response' : '复制'}
          onClick={() => void copy(item.text, 'md')}
        >
          <Keyline name={copiedMode !== 'none' ? 'check' : 'copy'} size={13} />
          <span>{copiedMode !== 'none' ? (en ? 'Copied' : '已复制') : (en ? 'Copy' : '复制')}</span>
        </button>

        {canRegenerate && onRegenerate && (
          <button
            type="button"
            className="studio-copy-btn"
            disabled={running}
            aria-label={en ? 'Regenerate' : '重新生成'}
            title={en ? 'Regenerate pure Q&A reply' : '重新生成（仅纯问答）'}
            onClick={onRegenerate}
          >
            <Keyline name="redo" size={13} />
            <span>{en ? 'Regenerate' : '重新生成'}</span>
          </button>
        )}

        <div className="reply-more-wrap" ref={menuRef}>
          <button
            type="button"
            className="studio-copy-btn"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={en ? 'More actions' : '更多'}
            title={en ? 'More actions' : '更多'}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <span>{en ? 'More ▾' : '更多 ▾'}</span>
          </button>
          {menuOpen && (
            <div className="reply-more-menu" role="menu">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  void copy(item.text, 'md');
                }}
              >
                {en ? 'Copy Markdown' : '复制 Markdown'}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  void copy(markdownToPlainText(item.text), 'plain');
                }}
              >
                {en ? 'Copy plain text' : '复制纯文本'}
              </button>
              {onQuote && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    const plain = markdownToPlainText(item.text);
                    onQuote(plain.slice(0, 240));
                  }}
                >
                  {en ? 'Quote this reply' : '引用此回答'}
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setShowMeta((prev) => !prev);
                }}
              >
                {en ? 'Usage & duration' : '查看本轮用量与耗时'}
              </button>
            </div>
          )}
        </div>
      </div>

      {showMeta && (
        <div className="reply-meta-card" role="note">
          <span>{en ? 'Usage' : '本轮用量'}：{usageText}</span>
          <span>{en ? 'Duration' : '本轮耗时'}：{elapsedText}</span>
        </div>
      )}
    </div>
  );
}
