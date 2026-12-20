import { getLocale, useLocale } from '../../i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  updateProviderState,
  type ProviderProfile,
  type ProviderState,
} from '../providers/registry';
import { discover,modelCaption } from '../providers/discovery';
import {Keyline} from './Keyline';

const englishLabels = new Map([
  ['本地 Ollama', 'Local Ollama'], ['自定义中转 / 本地网关', 'Custom gateway'],
  ['智谱 GLM', 'Zhipu GLM'], ['通义千问 (Qwen)', 'Qwen'], ['通义 Qwen', 'Qwen'],
  ['阶跃星辰 (Step)', 'StepFun'], ['阶跃 Step', 'StepFun'], ['自定义', 'Custom'],
  ['未命名 Provider', 'Unnamed provider'],
]);

// Translate built-in display labels only. Keep stored names and editable values intact.
export function providerLabel(name: string, en: boolean) {
  return en ? englishLabels.get(name) ?? name : name;
}

export function getProviderDotClass(provider: ProviderProfile | undefined): string {
  if (!provider) return 'is-muted';
  if (provider.healthStatus === 'ok') return 'is-ok';
  if (provider.healthStatus === 'error') return 'is-error';
  if (provider.requiresApiKey && !provider.apiKey.trim()) return 'is-warn';
  if (provider.models.length > 0) return 'is-ready-soft';
  return 'is-muted';
}

export function getProviderStatusTitle(provider: ProviderProfile | undefined): string {
  const en = getLocale() === 'en';
  if (!provider) return (en ? 'No provider' : '未配置 Provider');
  if (provider.healthStatus === 'ok') {
    return provider.lastLatencyMs
      ? en ? `Connected (${provider.lastLatencyMs} ms)` : `已连通（${provider.lastLatencyMs} ms）`
      : (en ? 'Connected' : '已连通');
  }
  if (provider.healthStatus === 'error') return (en ? 'Connection failed. Check the model settings.' : '上次连接失败，请在模型管理中检查');
  if (provider.requiresApiKey && !provider.apiKey.trim()) return (en ? 'API key required' : '待填写 API Key');
  return (en ? 'Not tested' : '尚未测试连接');
}

export function ModelPickerPopover({
  state,
  onOpenManager,
  align = 'left',
  placement = 'down',
  className = '',
}: {
  state: ProviderState;
  onOpenManager: () => void;
  align?: 'left' | 'right';
  placement?: 'down' | 'up';
  className?: string;
}) {
  const [locale] = useLocale();
  const en = locale === 'en';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const enabledProviders = useMemo(
    () => state.providers.filter((p) => p.enabled),
    [state.providers],
  );
  const activeProvider =
    state.providers.find((p) => p.id === state.activeProviderId) ?? enabledProviders[0];
  const activeModel = activeProvider?.models.find((m) => m.id === state.activeModelId);
  const triggerLabel =
    activeModel?.label ||
    state.activeModelId ||
    (activeProvider ? `${providerLabel(activeProvider.name, en)} · ${en ? 'Choose model' : '选择模型'}` : (en ? 'Choose model' : '选择模型'));

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    window.setTimeout(() => searchRef.current?.focus(), 0);
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enabledProviders
      .map((provider) => {
        const providerMatch = !q || providerLabel(provider.name, en).toLowerCase().includes(q);
        const visible = provider.models.filter(m => !provider.hiddenModelIds?.includes(m.id));
        const models = providerMatch
          ? visible
          : visible.filter(
              (m) =>
                m.id.toLowerCase().includes(q) ||
                (m.label && m.label.toLowerCase().includes(q)),
            );
        return { provider, models, providerMatch };
      })
      .filter((g) => g.providerMatch || g.models.length > 0);
  }, [enabledProviders, query]);

  async function refreshProvider(provider: ProviderProfile) {
    if (refreshingId) return;
    setRefreshingId(provider.id);
    try {
      const result=await discover(provider);
      if(!result.ok){
        setOpen(false);
        onOpenManager();
      }
    } finally {
      setRefreshingId(null);
    }
  }

  return (
    <div ref={rootRef} className={`agent-picker${open ? ' is-open' : ''}${placement === 'up' ? ' is-up' : ''}${className ? ` ${className}` : ''}`}>
      <button
        type="button"
        className="agent-picker-trigger"
        aria-label={en ? 'Choose active model' : '选择当前模型'}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={`${triggerLabel} · ${getProviderStatusTitle(activeProvider)}`}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span
          className={`agent-dot ${getProviderDotClass(activeProvider)}`}
          aria-hidden="true"
        />
        <span className="agent-picker-label">{triggerLabel}</span>
        <span className="agent-select-caret" aria-hidden="true">
          <Keyline name="chevron-down" size={14}/>
        </span>
      </button>

      {open && (
        <div
          className={`agent-picker-popover${align === 'right' ? ' is-align-right' : ''}${placement === 'up' ? ' is-up' : ''}`}
          role="dialog"
          aria-label={en ? 'Model picker' : '模型选择列表'}
        >
          <div className="agent-picker-search">
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={en ? 'Find a model or provider…' : '搜索模型或 Provider…'}
              aria-label={en ? 'Search models' : '搜索模型'}
            />
          </div>

          <div className="agent-picker-groups agent-scroll">
            {filteredGroups.length === 0 ? (
              <p className="agent-picker-empty">{en ? 'No matching models' : '未找到匹配的模型'}</p>
            ) : (
              filteredGroups.map(({ provider, models }) => (
                <div key={provider.id} className="agent-picker-group">
                  <div className="agent-picker-group-head">
                    <span className="agent-picker-group-title">
                      <span
                        className={`agent-dot ${getProviderDotClass(provider)}`}
                        title={getProviderStatusTitle(provider)}
                        aria-hidden="true"
                      />
                      <span>{providerLabel(provider.name, en)}</span>
                      {!provider.requiresApiKey && (
                        <span className="agent-picker-tag">{en ? 'No key' : '免 Key'}</span>
                      )}
                    </span>
                    <button
                      type="button"
                      className="agent-picker-inline-btn"
                      disabled={refreshingId !== null}
                      onClick={() => void refreshProvider(provider)}
                    >
                      <Keyline name="refresh-cw" size={13}/> {refreshingId === provider.id ? (en ? 'Refreshing…' : '拉取中…') : (en ? 'Refresh' : '刷新')}
                    </button>
                  </div>

                  {models.length === 0 ? (
                    <div className="agent-picker-empty-row">
                      <span>{provider.models.length ? (en ? 'All models hidden' : '模型均已隐藏') : (en ? 'No models yet' : '暂无模型')}</span>
                      <button
                        type="button"
                        className="agent-picker-inline-btn"
                        disabled={refreshingId !== null}
                        onClick={() => {
                          if (!provider.models.length) return void refreshProvider(provider);
                          setOpen(false);
                          onOpenManager();
                        }}
                      >
                        {provider.models.length ? (en ? 'Edit visibility' : '管理显示') : (en ? 'Fetch models' : '拉取列表')}
                      </button>
                    </div>
                  ) : (
                    <div className="agent-picker-items" role="listbox" aria-label={providerLabel(provider.name, en)}>
                      {models.map((m) => {
                        const isSelected =
                          state.activeProviderId === provider.id && state.activeModelId === m.id;
                        return (
                          <button
                            key={`${provider.id}::${m.id}`}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            className={`agent-picker-item${isSelected ? ' is-selected' : ''}`}
                            onClick={() => {
                              updateProviderState((prev) => ({
                                ...prev,
                                activeProviderId: provider.id,
                                activeModelId: m.id,
                              }));
                              setOpen(false);
                            }}
                          >
                            <span title={modelCaption(m, locale)} className="agent-picker-item-label">{m.label || m.id}</span>
                            {isSelected && (
                              <span className="agent-select-check" aria-hidden="true">
                                <Keyline name="check"/>
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="agent-picker-foot">
            <button
              type="button"
              className="agent-picker-foot-btn"
              onClick={() => {
                setOpen(false);
                onOpenManager();
              }}
            >
              {en ? 'Manage models and providers…' : '模型与 Provider 管理…'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
