import type { SharedChatItem } from '../session-store';

export function markdownToPlainText(markdown: string): string {
  return markdown
    .replace(/\r\n/g, '\n')
    .replace(/^```[\w.+-]*\n?/gm, '')
    .replace(/^```\s*$/gm, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^\|?(\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?$/gm, '')
    .replace(/^\|\s*(.*?)\s*\|$/gm, (_, inner: string) =>
      inner
        .split('|')
        .map((c) => c.trim())
        .join('\t'),
    )
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*+]\s+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function canSafelyRegenerate(
  items: SharedChatItem[],
  assistantId: string,
  hasImageConsent = false,
): boolean {
  if (hasImageConsent) return false;
  const idx = items.findIndex((i) => i.id === assistantId);
  if (idx <= 0) return false;
  let userIdx = -1;
  for (let i = idx - 1; i >= 0; i--) {
    if (items[i].kind === 'user') {
      userIdx = i;
      break;
    }
  }
  if (userIdx === -1) return false;
  const userItem = items[userIdx];
  if (userItem.attachmentNames && userItem.attachmentNames.length > 0) return false;
  for (let i = userIdx + 1; i <= idx; i++) {
    const it = items[i];
    if (it.kind === 'widget' || it.kind === 'primitive' || it.kind === 'diagram') continue;
    if (it.kind === 'tool' || it.toolTrace) return false;
  }
  return true;
}
