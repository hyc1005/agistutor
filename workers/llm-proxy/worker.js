/**
 * AGISTutor CORS Proxy — Cloudflare Worker
 *
 * Enables static GitHub Pages deployments of AGISTutor to call non-CORS LLM
 * gateways (such as OpenCode Go `https://opencode.ai/inference/go/v1`) with
 * full SSE streaming, strict origin allowlisting, and zero API key persistence.
 *
 * Protocol: matches Vite dev middleware `/api/llm-proxy`
 *   POST /  Content-Type: application/json
 *   Body: { method: 'GET'|'POST', endpoint: 'https://...', headers: {...}, body?: string|object }
 */

const BUILTIN_TARGET_ORIGINS = new Set([
  'https://opencode.ai',
  'https://api.deepseek.com',
  'https://open.bigmodel.cn',
  'https://dashscope.aliyuncs.com',
  'https://api.stepfun.com',
  'https://api.openai.com',
  'https://api.anthropic.com',
  'https://generativelanguage.googleapis.com',
  'https://openrouter.ai',
]);

const ALLOWED_HEADERS = new Set([
  'authorization',
  'content-type',
  'accept',
  'anthropic-version',
  'anthropic-dangerous-direct-browser-access',
  'x-api-key',
  'x-opencode-session',
]);

function isLocalDevOrigin(origin) {
  return /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(origin);
}

export function isOriginAllowed(origin, allowedOriginsEnv = '') {
  if (!origin) return false;
  if (isLocalDevOrigin(origin)) return true;
  const list = allowedOriginsEnv
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (list.includes('*')) return true;
  return list.includes(origin.replace(/\/+$/, ''));
}

export function isTargetAllowed(endpoint, method, extraOriginsEnv = '') {
  if (method !== 'GET' && method !== 'POST') return false;
  try {
    const url = new URL(endpoint);
    if (url.username || url.password || url.hash || url.protocol !== 'https:') return false;
    if (BUILTIN_TARGET_ORIGINS.has(url.origin)) return true;
    return extraOriginsEnv
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean)
      .includes(url.origin);
  } catch {
    return false;
  }
}

function corsHeaders(origin) {
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'access-control-expose-headers': 'x-agis-proxy',
    'access-control-max-age': '86400',
    'vary': 'Origin',
    'x-agis-proxy': 'cf-worker',
  };
}

export default {
  async fetch(request, env = {}) {
    const origin = request.headers.get('origin') || '';
    const allowedOrigins = typeof env.ALLOWED_ORIGINS === 'string' ? env.ALLOWED_ORIGINS : '';
    const extraTargets = typeof env.EXTRA_TARGET_ORIGINS === 'string' ? env.EXTRA_TARGET_ORIGINS : '';

    if (request.method === 'OPTIONS') {
      if (!isOriginAllowed(origin, allowedOrigins)) {
        return new Response('Forbidden origin', { status: 403 });
      }
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (!isOriginAllowed(origin, allowedOrigins)) {
      return new Response(JSON.stringify({ error: 'Origin not allowed' }), {
        status: 403,
        headers: { 'content-type': 'application/json', 'x-agis-proxy': 'cf-worker' },
      });
    }

    const baseCors = corsHeaders(origin);

    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { ...baseCors, 'content-type': 'application/json' },
      });
    }

    const reqContentType = (request.headers.get('content-type') || '').toLowerCase();
    if (!reqContentType.startsWith('application/json')) {
      return new Response(JSON.stringify({ error: 'Expected application/json' }), {
        status: 400,
        headers: { ...baseCors, 'content-type': 'application/json' },
      });
    }

    let payload;
    try {
      payload = await request.json();
    } catch {
      return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
        status: 400,
        headers: { ...baseCors, 'content-type': 'application/json' },
      });
    }

    const endpoint = typeof payload?.endpoint === 'string' ? payload.endpoint.trim() : '';
    const method = typeof payload?.method === 'string' ? payload.method.toUpperCase() : 'POST';
    const rawHeaders =
      payload?.headers && typeof payload.headers === 'object' && !Array.isArray(payload.headers)
        ? payload.headers
        : {};
    const body = payload?.body;

    if (!isTargetAllowed(endpoint, method, extraTargets)) {
      return new Response(JSON.stringify({ error: 'Target endpoint not allowed' }), {
        status: 400,
        headers: { ...baseCors, 'content-type': 'application/json' },
      });
    }

    const forwardHeaders = new Headers();
    for (const [k, v] of Object.entries(rawHeaders)) {
      if (typeof v !== 'string') continue;
      if (ALLOWED_HEADERS.has(k.toLowerCase())) {
        forwardHeaders.set(k, v);
      }
    }

    try {
      const upstream = await fetch(endpoint, {
        method,
        headers: forwardHeaders,
        body:
          method === 'GET' || method === 'HEAD' || body === undefined
            ? undefined
            : typeof body === 'string'
              ? body
              : JSON.stringify(body),
        redirect: 'error',
      });

      const respHeaders = new Headers(baseCors);
      const upstreamType = upstream.headers.get('content-type');
      if (upstreamType) respHeaders.set('content-type', upstreamType);
      respHeaders.set('cache-control', 'no-cache, no-transform');

      return new Response(upstream.body, {
        status: upstream.status,
        headers: respHeaders,
      });
    } catch (err) {
      return new Response(
        JSON.stringify({ error: err instanceof Error ? err.message : String(err) }),
        {
          status: 502,
          headers: { ...baseCors, 'content-type': 'application/json' },
        },
      );
    }
  },
};
