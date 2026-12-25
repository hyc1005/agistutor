import type { ModelEntry, ProviderProfile } from './registry.ts';

export type ConnectionErrorKind = 'auth' | 'cors' | 'network' | 'http';

export interface ConnectionTestResult {
  ok: boolean;
  latencyMs: number;
  modelCount?: number;
  models?: ModelEntry[];
  errorKind?: ConnectionErrorKind;
  viaProxy?: boolean;
  message: string;
}

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function resolveModelsEndpoint(profile: ProviderProfile): string {
  if (profile.modelsUrl && profile.modelsUrl.trim()) {
    return profile.modelsUrl.trim();
  }
  const base = normalizeBaseUrl(profile.baseUrl);
  if (profile.protocol === 'anthropic') {
    return base.endsWith('/v1') ? `${base}/models` : `${base}/v1/models`;
  }
  return base.endsWith('/models') ? base : `${base}/models`;
}

export function buildProviderHeaders(profile: ProviderProfile): Record<string, string> {
  const headers: Record<string, string> = {};
  const key = profile.apiKey.trim();
  if (profile.protocol === 'anthropic') {
    headers['anthropic-version'] = '2023-06-01';
    headers['anthropic-dangerous-direct-browser-access'] = 'true';
    if (key) headers['x-api-key'] = key;
  } else if (key) {
    headers.authorization = `Bearer ${key}`;
  }
  return headers;
}

export function parseModelsPayload(payload: unknown): ModelEntry[] {
  const rawList: unknown[] = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as { data?: unknown })?.data)
      ? ((payload as { data: unknown[] }).data)
      : Array.isArray((payload as { models?: unknown })?.models)
        ? ((payload as { models: unknown[] }).models)
        : [];

  const seen = new Set<string>();
  const out: ModelEntry[] = [];
  for (const item of rawList) {
    if (typeof item === 'string' && item.trim()) {
      const id = item.trim();
      if (!seen.has(id)) {
        seen.add(id);
        out.push({ id, label: id });
      }
      continue;
    }
    if (typeof item === 'object' && item !== null) {
      const rec = item as Record<string, unknown>;
      const rawId = typeof rec.id === 'string' ? rec.id : typeof rec.name === 'string' ? rec.name : '';
      const id = rawId.trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const label =
        typeof rec.display_name === 'string' && rec.display_name.trim()
          ? rec.display_name.trim()
          : typeof rec.label === 'string' && rec.label.trim()
            ? rec.label.trim()
            : id;
      const ownedBy =
        typeof rec.owned_by === 'string'
          ? rec.owned_by
          : typeof rec.provider === 'string'
            ? rec.provider
            : undefined;
      out.push({ id, label, ownedBy });
    }
  }
  return out;
}

export function isBrowserFetchNetworkError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return err instanceof TypeError || /failed to fetch|networkerror|load failed/i.test(msg);
}

const GLOBAL_PROXY_STORAGE_KEY = 'agistutor:llm-proxy-url';
const PROXY_FIRST_HOSTS = /(?:^|\.)opencode\.ai$/i;

export function getDefaultCorsProxyUrl(): string {
  const envUrl =
    typeof import.meta !== 'undefined' &&
    typeof (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_LLM_PROXY_URL === 'string'
      ? (import.meta as { env?: Record<string, string | undefined> }).env!.VITE_LLM_PROXY_URL!.trim()
      : '';
  if (envUrl) return envUrl;
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(GLOBAL_PROXY_STORAGE_KEY)?.trim();
      if (saved) return saved;
    }
  } catch { /* ignore */ }
  return '';
}

export function resolveCorsProxyUrl(profile?: Pick<ProviderProfile, 'corsProxyUrl'>): string | undefined {
  const raw = profile?.corsProxyUrl?.trim() || getDefaultCorsProxyUrl();
  if (!raw) return undefined;
  try {
    const u = new URL(raw);
    if (u.protocol === 'https:' || (u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost'))) {
      return raw.replace(/\/+$/, '');
    }
  } catch { /* ignore invalid URL */ }
  return undefined;
}

function shouldPreferExternalProxy(endpoint: string, proxyUrl?: string): boolean {
  if (!proxyUrl) return false;
  try {
    const target = new URL(endpoint);
    return PROXY_FIRST_HOSTS.test(target.hostname);
  } catch {
    return false;
  }
}

/**
 * Fetch an upstream LLM endpoint with automatic fallback to an external CORS proxy
 * (e.g. Cloudflare Worker on GitHub Pages) or same-origin `/api/llm-proxy` (Vite dev).
 */
export async function fetchWithCorsFallback(
  endpoint: string,
  options: {
    method: 'GET' | 'POST';
    headers: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
    corsProxyUrl?: string;
  },
  fetchImpl: typeof fetch = (...args) => fetch(...args),
): Promise<{ response: Response; viaProxy: boolean }> {
  const externalProxy = options.corsProxyUrl?.trim() || getDefaultCorsProxyUrl() || undefined;

  const tryProxy = async (proxyEndpoint: string): Promise<{ response: Response; viaProxy: boolean } | null> => {
    try {
      const proxyRes = await fetchImpl(proxyEndpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          method: options.method,
          endpoint,
          headers: options.headers,
          body: options.body,
        }),
        signal: options.signal,
      });
      if (proxyRes.headers.get('x-agis-proxy')) {
        return { response: proxyRes, viaProxy: true };
      }
    } catch {
      // Proxy unavailable; fall through
    }
    return null;
  };

  // For known non-CORS hosts (e.g. opencode.ai), go straight through the configured
  // external CORS proxy to avoid a guaranteed preflight failure and console error.
  if (externalProxy && shouldPreferExternalProxy(endpoint, externalProxy)) {
    const proxied = await tryProxy(externalProxy);
    if (proxied) return proxied;
  }

  try {
    const response = await fetchImpl(endpoint, {
      method: options.method,
      headers: options.headers,
      body: options.body,
      signal: options.signal,
    });
    return { response, viaProxy: false };
  } catch (directErr) {
    if (options.signal?.aborted || !isBrowserFetchNetworkError(directErr)) {
      throw directErr;
    }

    if (externalProxy) {
      const proxied = await tryProxy(externalProxy);
      if (proxied) return proxied;
    }

    // Attempt transparent fallback via same-origin `/api/llm-proxy` (Vite dev / deployed gateway)
    if (typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol)) {
      const localProxied = await tryProxy('/api/llm-proxy');
      if (localProxied) return localProxied;
    }

    throw directErr;
  }
}

export function formatHttpFailure(status: number, bodyText: string, endpoint: string): string {
  const snippet = bodyText.trim().slice(0, 220);
  if (status === 401 || status === 403) {
    return `鉴权失败（HTTP ${status}）：请检查 API Key 是否正确或具备该模型权限。${snippet ? `\n${snippet}` : ''}`;
  }
  if (status === 402) {
    return `账户余额不足（HTTP 402）：请检查该服务商额度。${snippet ? `\n${snippet}` : ''}`;
  }
  if (status === 404) {
    return `接口或模型不存在（HTTP 404）：请检查 Base URL（${endpoint}）是否缺少 /v1，或所选模型 ID 是否有效。`;
  }
  if (status === 429) {
    return `请求触发限流（HTTP 429）：请稍后重试或切换其他模型。`;
  }
  if (status === 502 || status === 504) {
    return `本地代理连接上游失败（HTTP ${status}）：${snippet || '上游超时或网络波动，请稍后重试'}`;
  }
  return `模型请求失败（HTTP ${status}）：${snippet || '上游服务返回异常'}`;
}

export function formatCorsFailure(endpoint: string): string {
  return `无法连接 ${endpoint}（浏览器跨域 CORS 拦截或目标服务未启动）。若在 GitHub Pages 上使用 OpenCode Go 等无原生 CORS 接口，请在「高级设置 → CORS 代理地址」填入已部署的 Cloudflare Worker 代理地址（仓库内置 workers/llm-proxy/worker.js），或改用支持浏览器直连的服务商（如 DeepSeek、OpenRouter、本地 Ollama）。`;
}

function classifyFetchError(err: unknown, endpoint: string): { kind: ConnectionErrorKind; message: string } {
  if (isBrowserFetchNetworkError(err)) {
    return {
      kind: 'cors',
      message: formatCorsFailure(endpoint),
    };
  }
  const msg = err instanceof Error ? err.message : String(err);
  return { kind: 'network', message: msg };
}

export async function fetchProviderModels(
  profile: ProviderProfile,
  signal?: AbortSignal,
  fetchImpl: typeof fetch = (...args) => fetch(...args),
): Promise<ModelEntry[]> {
  const endpoint = resolveModelsEndpoint(profile);
  const { response: res } = await fetchWithCorsFallback(
    endpoint,
    {
      method: 'GET',
      headers: buildProviderHeaders(profile),
      signal,
      corsProxyUrl: resolveCorsProxyUrl(profile),
    },
    fetchImpl,
  );
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(formatHttpFailure(res.status, text, endpoint));
  }
  const payload = await res.json();
  return parseModelsPayload(payload);
}

export async function testProviderConnection(
  profile: ProviderProfile,
  signal?: AbortSignal,
  fetchImpl: typeof fetch = (...args) => fetch(...args),
): Promise<ConnectionTestResult> {
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const elapsed = () =>
    Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - started));

  if (!profile.baseUrl.trim()) {
    return { ok: false, latencyMs: 0, errorKind: 'http', message: '请先填写 Base URL。' };
  }
  if (profile.requiresApiKey && !profile.apiKey.trim()) {
    return { ok: false, latencyMs: 0, errorKind: 'auth', message: '该 Provider 需要填写 API Key。' };
  }

  const endpoint = resolveModelsEndpoint(profile);
  try {
    const { response: res, viaProxy } = await fetchWithCorsFallback(
      endpoint,
      {
        method: 'GET',
        headers: buildProviderHeaders(profile),
        signal,
        corsProxyUrl: resolveCorsProxyUrl(profile),
      },
      fetchImpl,
    );
    const latencyMs = elapsed();
    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        latencyMs,
        errorKind: 'auth',
        viaProxy,
        message: `鉴权失败（HTTP ${res.status}），请检查 API Key 权限。`,
      };
    }
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return {
        ok: false,
        latencyMs,
        errorKind: 'http',
        viaProxy,
        message: formatHttpFailure(res.status, text, endpoint),
      };
    }
    const payload = await res.json().catch(() => null);
    if(!Array.isArray(payload)&&!Array.isArray(payload?.data)&&!Array.isArray(payload?.models)){
      return {ok:false,latencyMs,errorKind:'http',message:'服务可达，但未返回有效模型目录。请检查目录地址或手动添加模型。'};
    }
    const models = parseModelsPayload(payload);
    const proxySuffix = viaProxy ? ' · 代理转发' : '';
    return {
      ok: true,
      latencyMs,
      modelCount: models.length,
      models,
      viaProxy,
      message:
        models.length > 0
          ? `连接成功 · 已发现 ${models.length} 个模型（${latencyMs} ms${proxySuffix}）`
          : `连接成功（${latencyMs} ms${proxySuffix}，未返回模型列表，可手动填写模型名）`,
    };
  } catch (err) {
    const classified = classifyFetchError(err, endpoint);
    return {
      ok: false,
      latencyMs: elapsed(),
      errorKind: classified.kind,
      message: classified.message,
    };
  }
}
