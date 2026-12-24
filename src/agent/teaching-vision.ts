import { getActiveSelection } from './providers/registry.ts';
import { DirectLlmTransport } from './transports/direct-llm.ts';
import type { AgentAttachment, DecisionTransport } from './types';

export function recipient(selection = getActiveSelection()) {
  const {provider, modelId} = selection;
  if (!provider || !/^(gpt-4o(-mini)?|gpt-4\.1(-mini|-nano)?|claude-3-5-sonnet|gemini-2\.5-(pro|flash)|deepseek-v4\.1-flash)(-\d{4}-?\d{2}-?\d{2})?$/.test(modelId)) return null;
  try {
    const url = new URL(provider.baseUrl);
    if (url.username || url.password || url.search || url.hash) return null;
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname))) return null;
    return { key:JSON.stringify([provider.id, provider.protocol, url.href, modelId]), label:modelId + ' · ' + url.origin };
  } catch { return null; }
}

// Attach only to a disposable copy of this request, never to AgentCore history.
export function visualTurn(attachment: AgentAttachment, valid: () => boolean,
  send: typeof fetch = fetch, selection = getActiveSelection()): DecisionTransport {
  let used = false;
  let proxyFallbackUsed = false;
  let completed = false;
  const guarded: typeof fetch = (url, init) => {
    const isLocalProxy = typeof url === 'string' && url === '/api/llm-proxy';
    if (completed || !valid() || init?.signal?.aborted) throw new Error('图片授权已失效');
    if (isLocalProxy) {
      if (!used || proxyFallbackUsed) throw new Error('图片授权已失效');
      proxyFallbackUsed = true;
      return send(url, { ...init, redirect: 'error', credentials: 'same-origin', referrerPolicy: 'no-referrer' });
    }
    if (used) throw new Error('图片授权已失效');
    used = true;
    return send(url, {...init, redirect:'error', credentials:'omit', referrerPolicy:'no-referrer'});
  };
  const direct = new DirectLlmTransport(() => selection, guarded);
  return {
    id:'single-teaching-image',
    async completeTurn(request) {
      const last = request.messages.at(-1);
      if (!recipient(selection) || last?.role !== 'user' || !valid() || used || completed) throw new Error('无法确认读图授权');
      const system = request.messages.filter(m => m.role === 'system');
      const content = last.content.includes('<host_context') ? last.content : request.hostContext.summary + '\n' + last.content;
      try {
        const result = await direct.completeTurn({...request, tools:[], messages:[
          ...system, {...last, content, attachments:[attachment]},
        ]});
        if (result.toolCalls.length || !result.content.trim()) throw new Error('未收到图像解释');
        return result;
      } finally {
        completed = true;
      }
    },
  };
}

export async function thumbnail(src: string): Promise<AgentAttachment> {
  const url = new URL(src, document.baseURI);
  if (url.origin !== location.origin || !/^https?:$/.test(url.protocol)) throw new Error('仅支持本站教材图');
  const img = new Image();
  img.src = url.href;
  await img.decode();
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 768 / Math.max(img.naturalWidth, img.naturalHeight));
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('图片不可用');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL('image/jpeg',0.78);
  return { id:'teaching-image', name:'lesson.jpg', kind:'image', mimeType:'image/jpeg',
    size:Math.floor(dataUrl.length * 0.75), fingerprint:'once', dataUrl };
}
