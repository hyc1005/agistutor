import {snapshot} from './catalog-snapshot.ts';
export type ProviderProtocol = 'openai-compatible' | 'anthropic';

export type ProviderPresetGroup = 'vendor' | 'relay' | 'local';

export type ProviderPresetId =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'deepseek'
  | 'zhipu'
  | 'dashscope'
  | 'stepfun'
  | 'opencode-go'
  | 'openrouter'
  | 'local-ollama'
  | 'local-custom'
  | 'opencode-models'
  | 'local-decision';

export interface ModelEntry {
  id: string;
  label?: string;
  ownedBy?: string;
  manual?: boolean;
  context?: number;
  tools?: boolean;
  input?: number;
  output?: number;
  contextOverride?: number;
}

export type ProviderHealthStatus = 'unknown' | 'ok' | 'error';

export interface ProviderProfile {
  id: string;
  name: string;
  preset: ProviderPresetId;
  protocol: ProviderProtocol;
  baseUrl: string;
  /** Optional separate catalog endpoint (e.g. OpenCode Go `/inference/go/v1/models`). */
  modelsUrl?: string;
  /** Optional external CORS proxy URL (e.g. Cloudflare Worker) for static deployments like GitHub Pages. */
  corsProxyUrl?: string;
  apiKey: string;
  requiresApiKey: boolean;
  /** When true, persists API key in localStorage on this browser; otherwise sessionStorage only. */
  rememberApiKey?: boolean;
  enabled: boolean;
  models: ModelEntry[];
  /** Picker preferences survive catalog refreshes, including temporarily missing models. */
  hiddenModelIds?: string[];
  refreshMinutes?: number;
  include?: string;
  lastFetchedAt?: number;
  healthStatus?: ProviderHealthStatus;
  lastLatencyMs?: number;
}

export interface ProviderState {
  providers: ProviderProfile[];
  activeProviderId: string;
  activeModelId: string;
}

export interface ProviderPresetTemplate {
  preset: ProviderPresetId;
  group: ProviderPresetGroup;
  name: string;
  shortName: string;
  protocol: ProviderProtocol;
  baseUrl: string;
  modelsUrl?: string;
  requiresApiKey: boolean;
  defaultModels: ModelEntry[];
  description: string;
  keyHint?: string;
}

export const PRESET_GROUP_LABELS: Record<ProviderPresetGroup, string> = {
  vendor: '官方服务',
  relay: '中转服务',
  local: '本地与自定义',
};

export const PROVIDER_PRESETS: readonly ProviderPresetTemplate[] = [
  // 国内官方：DS / GLM / Qwen / Step
  {
    preset: 'deepseek',
    group: 'vendor',
    name: 'DeepSeek (DS)',
    shortName: 'DeepSeek',
    protocol: 'openai-compatible',
    baseUrl: 'https://api.deepseek.com/v1',
    requiresApiKey: true,
    defaultModels: [
      { id: 'deepseek-chat', label: 'deepseek-chat' },
      { id: 'deepseek-reasoner', label: 'deepseek-reasoner' },
    ],
    description: 'DeepSeek 官方 API · 填写密钥后测试连接，再选择模型',
    keyHint: 'sk-...',
  },
  {
    preset: 'zhipu',
    group: 'vendor',
    name: '智谱 GLM',
    shortName: '智谱 GLM',
    protocol: 'openai-compatible',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    requiresApiKey: true,
    defaultModels: [
      { id: 'glm-4-flash', label: 'glm-4-flash（免费）' },
      { id: 'glm-4-plus', label: 'glm-4-plus' },
    ],
    description: '智谱开放平台（含免费 glm-4-flash）',
    keyHint: '输入智谱 API Key',
  },
  {
    preset: 'dashscope',
    group: 'vendor',
    name: '通义千问 (Qwen)',
    shortName: '通义 Qwen',
    protocol: 'openai-compatible',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    requiresApiKey: true,
    defaultModels: [
      { id: 'qwen-plus', label: 'qwen-plus' },
      { id: 'qwen-turbo', label: 'qwen-turbo' },
    ],
    description: '阿里云百炼通义千问 OpenAI 兼容接口',
    keyHint: 'sk-...',
  },
  {
    preset: 'stepfun',
    group: 'vendor',
    name: '阶跃星辰 (Step)',
    shortName: '阶跃 Step',
    protocol: 'openai-compatible',
    baseUrl: 'https://api.stepfun.com/v1',
    requiresApiKey: true,
    defaultModels: [
      { id: 'step-2-mini', label: 'step-2-mini' },
      { id: 'step-1-flash', label: 'step-1-flash' },
    ],
    description: '阶跃星辰官方 OpenAI 兼容接口',
    keyHint: '输入 StepFun API Key',
  },

  // 国际官方：GPT / Claude / Gemini
  {
    preset: 'openai',
    group: 'vendor',
    name: 'OpenAI (GPT)',
    shortName: 'GPT',
    protocol: 'openai-compatible',
    baseUrl: 'https://api.openai.com/v1',
    requiresApiKey: true,
    defaultModels: [
      { id: 'gpt-4o-mini', label: 'gpt-4o-mini' },
      { id: 'gpt-4o', label: 'gpt-4o' },
    ],
    description: 'OpenAI 官方 GPT API',
    keyHint: 'sk-...',
  },
  {
    preset: 'anthropic',
    group: 'vendor',
    name: 'Anthropic (Claude)',
    shortName: 'Claude',
    protocol: 'anthropic',
    baseUrl: 'https://api.anthropic.com',
    requiresApiKey: true,
    defaultModels: [
      { id: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4' },
      { id: 'claude-3-5-haiku-latest', label: 'Claude 3.5 Haiku' },
    ],
    description: 'Anthropic 官方 Messages API',
    keyHint: 'sk-ant-...',
  },
  {
    preset: 'gemini',
    group: 'vendor',
    name: 'Google Gemini',
    shortName: 'Gemini',
    protocol: 'openai-compatible',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    requiresApiKey: true,
    defaultModels: [
      { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash' },
      { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro' },
    ],
    description: 'Google AI Studio Gemini（OpenAI 兼容接口）',
    keyHint: 'AIza...',
  },

  // 3 类主流中转与本地：OpenCode Go / OpenRouter / Ollama + 自定义
  {
    preset: 'opencode-go',
    group: 'relay',
    name: 'OpenCode Go',
    shortName: 'OpenCode Go',
    protocol: 'openai-compatible',
    baseUrl: 'https://opencode.ai/inference/go/v1',
    modelsUrl: 'https://opencode.ai/inference/go/v1/models',
    requiresApiKey: true,
    defaultModels: [],
    description: 'OpenCode Go 订阅网关（自动携带会话头与本地代理防 CORS）',
    keyHint: 'oc_sk_...',
  },
  {
    preset: 'openrouter',
    group: 'relay',
    name: 'OpenRouter',
    shortName: 'OpenRouter',
    protocol: 'openai-compatible',
    baseUrl: 'https://openrouter.ai/api/v1',
    requiresApiKey: true,
    defaultModels: [
      { id: 'openrouter/free', label: 'OpenRouter Free Auto（自动免费路由）' },
      { id: 'google/gemini-2.0-flash-exp:free', label: 'Gemini 2.0 Flash (Free)' },
      { id: 'deepseek/deepseek-chat-v3-0324:free', label: 'DeepSeek V3 (Free)' },
    ],
    description: '国际统一中转聚合（原生支持浏览器 CORS，含免费模型）',
    keyHint: 'sk-or-v1-...',
  },
  {
    preset: 'local-ollama',
    group: 'local',
    name: '本地 Ollama',
    shortName: 'Ollama',
    protocol: 'openai-compatible',
    baseUrl: 'http://127.0.0.1:11434/v1',
    requiresApiKey: false,
    defaultModels: [],
    description: '本机/局域网自部署 Ollama（免 API Key，自动拉取已装模型）',
  },
  {
    preset: 'local-custom',
    group: 'local',
    name: '自定义中转 / 本地网关',
    shortName: '自定义',
    protocol: 'openai-compatible',
    baseUrl: 'http://127.0.0.1:8000/v1',
    requiresApiKey: false,
    defaultModels: [],
    description: '任意 OpenAI 兼容中转站、vLLM 或 LM Studio',
  },
];

const PROVIDERS_STORAGE_KEY = 'agistutor:agent-providers:v2';
const KEYS_SESSION_KEY = 'agistutor:agent-provider-keys:v2';
const KEYS_PERSIST_KEY = 'agistutor:agent-provider-keys-persist:v2';

export function createProviderFromPreset(presetId: ProviderPresetId, customId?: string): ProviderProfile {
  const tpl = PROVIDER_PRESETS.find((p) => p.preset === presetId) ?? PROVIDER_PRESETS[0];
  return {
    id: customId ?? `${tpl.preset}_${Date.now().toString(36)}`,
    name: tpl.name,
    preset: tpl.preset,
    protocol: tpl.protocol,
    baseUrl: tpl.baseUrl,
    modelsUrl: tpl.modelsUrl,
    apiKey: '',
    requiresApiKey: tpl.requiresApiKey,
    rememberApiKey: false,
    enabled: true,
    models: tpl.defaultModels.map((m) => {
      const catalog = snapshot as Record<string,Record<string,Partial<ModelEntry>>>;
      const id = tpl.preset==='gemini'?'google':tpl.preset==='dashscope'?'alibaba':tpl.preset;
      return {...catalog[id]?.[m.id],...m};
    }),
  };
}

export function createDefaultProviderState(): ProviderState {
  const ollama = createProviderFromPreset('local-ollama', 'local-ollama');
  return {
    providers: [ollama],
    activeProviderId: ollama.id,
    activeModelId: ollama.models[0]?.id ?? '',
  };
}

export function loadProviderState(): ProviderState {
  const fallback = createDefaultProviderState();
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(PROVIDERS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ProviderState>;
    if (!Array.isArray(parsed.providers) || parsed.providers.length === 0) return fallback;

    let sessionKeys: Record<string, string> = {};
    try {
      const rawKeys = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(KEYS_SESSION_KEY) : null;
      if (rawKeys) sessionKeys = JSON.parse(rawKeys) as Record<string, string>;
    } catch {
      sessionKeys = {};
    }

    let persistedKeys: Record<string, string> = {};
    try {
      const rawPersist = localStorage.getItem(KEYS_PERSIST_KEY);
      if (rawPersist) persistedKeys = JSON.parse(rawPersist) as Record<string, string>;
    } catch {
      persistedKeys = {};
    }

    const providers: ProviderProfile[] = parsed.providers.map((p) => {
      const id = String(p.id || `p_${Math.random().toString(36).slice(2, 7)}`);
      const rememberApiKey = Boolean(p.rememberApiKey);
      return {
        id,
        name: String(p.name || '未命名 Provider'),
        preset: p.preset ?? 'openai',
        protocol: p.protocol === 'anthropic' ? 'anthropic' : 'openai-compatible',
        baseUrl: String(p.baseUrl || ''),
        modelsUrl: typeof p.modelsUrl === 'string' && p.modelsUrl.trim() ? p.modelsUrl.trim() : undefined,
        corsProxyUrl: typeof p.corsProxyUrl === 'string' && p.corsProxyUrl.trim() ? p.corsProxyUrl.trim() : undefined,
        apiKey: sessionKeys[id] ?? (rememberApiKey ? persistedKeys[id] ?? '' : ''),
        requiresApiKey: Boolean(p.requiresApiKey),
        rememberApiKey,
        enabled: p.enabled !== false,
        hiddenModelIds: Array.isArray(p.hiddenModelIds)
          ? p.hiddenModelIds.filter(id => typeof id === 'string') : [],
        models: Array.isArray(p.models)
          ? p.models
              .filter((m) => m && typeof m.id === 'string' && m.id.trim())
              .map((m) => ({ ...m, id: m.id.trim() }))
          : [],
        include: typeof p.include==='string'?p.include:'',
        refreshMinutes: Number(p.refreshMinutes)>=5?Number(p.refreshMinutes):0,
        lastFetchedAt: typeof p.lastFetchedAt === 'number' ? p.lastFetchedAt : undefined,
      };
    });

    const activeProviderId = providers.some((p) => p.id === parsed.activeProviderId)
      ? (parsed.activeProviderId as string)
      : providers[0].id;
    const activeModelId = typeof parsed.activeModelId === 'string' ? parsed.activeModelId : '';
    return { providers, activeProviderId, activeModelId };
  } catch {
    return fallback;
  }
}

export function saveProviderState(state: ProviderState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const sanitized = {
      activeProviderId: state.activeProviderId,
      activeModelId: state.activeModelId,
      providers: state.providers.map((p) => ({ ...p, apiKey: '' })),
    };
    localStorage.setItem(PROVIDERS_STORAGE_KEY, JSON.stringify(sanitized));

    const persistKeys: Record<string, string> = {};
    for (const p of state.providers) {
      if (p.rememberApiKey && p.apiKey) persistKeys[p.id] = p.apiKey;
    }
    if (Object.keys(persistKeys).length > 0) {
      localStorage.setItem(KEYS_PERSIST_KEY, JSON.stringify(persistKeys));
    } else {
      localStorage.removeItem(KEYS_PERSIST_KEY);
    }
  } catch {
    // Ignore storage errors.
  }
  if (typeof sessionStorage !== 'undefined') {
    try {
      const keys: Record<string, string> = {};
      for (const p of state.providers) {
        if (p.apiKey) keys[p.id] = p.apiKey;
      }
      sessionStorage.setItem(KEYS_SESSION_KEY, JSON.stringify(keys));
    } catch {
      // Ignore sessionStorage errors.
    }
  }
}

// Reactive store so StudioPage and GlobalCompactAgent share the exact same Provider & Model selection.
let currentState: ProviderState = loadProviderState();
const listeners = new Set<() => void>();

export function getProviderState(): ProviderState {
  return currentState;
}

export function subscribeProviderState(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function updateProviderState(updater: (prev: ProviderState) => ProviderState): ProviderState {
  const next = updater(currentState);
  // Manual selection and fallback after removing a connection must both stay visible.
  const active = next.providers.find(p => p.id === next.activeProviderId);
  currentState = active?.hiddenModelIds?.includes(next.activeModelId)
    ? {...next, providers: next.providers.map(p => p === active
        ? {...p, hiddenModelIds: p.hiddenModelIds?.filter(id => id !== next.activeModelId)}
        : p)}
    : next;
  saveProviderState(currentState);
  listeners.forEach((fn) => fn());
  return currentState;
}

export function getActiveSelection(state: ProviderState = currentState): {
  provider: ProviderProfile | null;
  modelId: string;
} {
  const provider = state.providers.find((p) => p.id === state.activeProviderId) ?? state.providers[0] ?? null;
  if (!provider?.enabled) return { provider:null, modelId:"" };
  const modelId = state.activeModelId || provider?.models[0]?.id || '';
  return { provider, modelId };
}
