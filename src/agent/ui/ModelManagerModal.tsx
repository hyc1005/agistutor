import { useLocale } from '../../i18n';
import { StudioPreferences, matchingRows } from './StudioPreferences';
import {Keyline} from './Keyline';
import { ModelVisibility } from './ModelVisibility';
import {sameConnection, checkDiscovery, discover, modelCaption, parseModelSpec, parseOverrides} from '../providers/discovery';
import './connections.css';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  createProviderFromPreset,
  getProviderState,
  PRESET_GROUP_LABELS,
  PROVIDER_PRESETS,
  subscribeProviderState,
  updateProviderState,
  type ProviderPresetGroup,
  type ProviderPresetId,
  type ProviderProfile,
} from '../providers/registry';
import {
  type ConnectionTestResult,
} from '../providers/client';
import { CustomSelect, type CustomSelectOption } from './CustomSelect';
import {
  providerLabel,
  getProviderDotClass,
  getProviderStatusTitle,
  ModelPickerPopover,
} from './ModelPickerPopover';

export function useProviderState() {
  return useSyncExternalStore(subscribeProviderState, getProviderState, getProviderState);
}

const PRESET_GROUPS: readonly ProviderPresetGroup[] = ['vendor', 'relay', 'local'];

const protocolOptions = (en: boolean): CustomSelectOption<ProviderProfile['protocol']>[] => [
  {
    value: 'openai-compatible',
    label: (en ? 'OpenAI compatible' : 'OpenAI 兼容'),
    meta: (en ? 'GPT / Gemini / DS / GLM / Qwen / Step / Gateways' : 'GPT / Gemini / DS / GLM / Qwen / Step / 中转'),
  },
  {
    value: 'anthropic',
    label: 'Anthropic Messages',
    meta: (en ? 'Claude or compatible endpoint' : 'Claude 官方或兼容端点'),
  },
];

function connectionMessage(result: ConnectionTestResult) {
  if (result.ok) return result.modelCount
    ? `Connected · ${result.modelCount} models (${result.latencyMs} ms)`
    : 'Connected. No models returned. Add a model ID manually.';
  const status = result.message.match(/HTTP \d{3}/)?.[0];
  const reason = {
    auth: 'Check your API key and its permissions.',
    cors: 'This browser cannot reach the service. Check the URL and CORS settings.',
    network: 'Check your network and try again.',
    http: 'Check the service URL and model directory.',
  }[result.errorKind ?? 'http'];
  return status ? status + ' · ' + reason : reason;
}

function isCustomEndpointPreset(preset: ProviderPresetId): boolean {
  return preset === 'local-ollama' || preset === 'local-custom' || preset === 'local-decision';
}

/**
 * Compact grouped model picker placed directly next to the chat composer / header.
 * Uses custom searchable ModelPickerPopover + manager trigger.
 */
export function ModelPickerBar({
  onOpenManager,
  popoverAlign = 'left',
}: {
  onOpenManager: () => void;
  popoverAlign?: 'left' | 'right';
}) {
  const [locale] = useLocale();
  const en = locale === 'en';
  const state = useProviderState();
  useEffect(()=>{
    const tick=()=>{if(!document.hidden)checkDiscovery();};
    tick();
    const timer=setInterval(tick,60000);
    return ()=>clearInterval(timer);
  },[]);

  return (
    <div className="agent-model-bar">
      <ModelPickerPopover
        state={state}
        onOpenManager={onOpenManager}
        align={popoverAlign}
      />
      <button type="button" className="agent-ghost-btn" onClick={onOpenManager}>
        <Keyline name="settings"/> {en ? 'Models' : '模型管理'}
      </button>
    </div>
  );
}

export function ModelManagerModal({
  open,
  onClose,
  reviewSection,
}: {
  open: boolean;
  onClose: () => void;
  reviewSection?: React.ReactNode;
}) {
  const [locale] = useLocale();
  const en = locale === 'en';
  const state = useProviderState();
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const trigger = document.activeElement;
    dialog.current?.querySelector<HTMLButtonElement>('nav button[aria-pressed=true]')?.focus();
    return () => { if (trigger instanceof HTMLElement) trigger.focus(); };
  }, [open]);
  const [selectedId, setSelectedId] = useState<string>(() => state.activeProviderId);
  const [showPresetPicker, setShowPresetPicker] = useState(false);
  const [tab, setTab] = useState<'services' | 'models' | 'prefs'>('services');
  const visibility = tab === 'models';
  const [query, setQuery] = useState('');
  const [declaration,setDeclaration]=useState('');
  const [overrideNote,setOverrideNote]=useState('');
  const [modelError,setModelError]=useState('');
  const [manualModelInput, setManualModelInput] = useState('');
  const [modelFilter, setModelFilter] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [busyAction, setBusyAction] = useState<'fetch' | 'test' | null>(null);
  const [testResults, setTestResults] = useState<Record<string, ConnectionTestResult>>({});

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        dialog.current?.querySelector<HTMLInputElement>('.settings-search input')?.select();
      }
      if (e.key === 'Tab' && dialog.current) {
        const controls = Array.from(dialog.current.querySelectorAll<HTMLElement>(
          'button:enabled,input:enabled,textarea:enabled,a[href],[tabindex="0"]'
        )).filter(el => el.tabIndex >= 0 && el.getClientRects().length);
        const first = controls[0], last = controls.at(-1);
        const boundary = e.shiftKey ? first : last;
        if (document.activeElement === boundary || !dialog.current.contains(document.activeElement)) {
          e.preventDefault();
          (e.shiftKey ? last : first)?.focus();
        }
      }
      if (e.key === 'Escape') {
        if (dialog.current?.querySelector('[role="listbox"]')) return;
        e.preventDefault();
        if (query) setQuery('');
        else onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, query]);

  useEffect(() => {
    if (!open) {
      setShowKey(false);
      setTab('services');
      setQuery('');
      setShowPresetPicker(false);
    }
  }, [open]);

  const selected: ProviderProfile | undefined =
    state.providers.find((p) => p.id === selectedId) ?? state.providers[0];

  const presetMeta = useMemo(
    () => (selected ? PROVIDER_PRESETS.find((p) => p.preset === selected.preset) : undefined),
    [selected],
  );

  const filteredModels = useMemo(() => {
    if (!selected) return [];
    const q = modelFilter.trim().toLowerCase();
    if (!q) return selected.models;
    return selected.models.filter(
      (m) => m.id.toLowerCase().includes(q) || (m.label && m.label.toLowerCase().includes(q)),
    );
  }, [selected, modelFilter]);

  useEffect(()=>{
    setDeclaration('');
    setOverrideNote('');
    setShowKey(false);
    setManualModelInput('');
    setModelError('');
    setModelFilter('');
    setShowAdvanced(selected ? isCustomEndpointPreset(selected.preset) : false);
  },[selected?.id,open]);
  if (!open) return null;

  const advancedVisible = showAdvanced;

  function patchSelected(patch: Partial<ProviderProfile>) {
    if (!selected) return;
    if('requiresApiKey' in patch || 'apiKey' in patch || 'baseUrl' in patch || 'modelsUrl' in patch || 'protocol' in patch){
      patch.healthStatus='unknown';
      patch.lastLatencyMs=undefined;
      if(patch.refreshMinutes===undefined)patch.refreshMinutes=0;
      setTestResults(prev=>{const next={...prev};delete next[selected!.id];return next;});
    }
    if('baseUrl' in patch || 'modelsUrl' in patch || patch.requiresApiKey===false){
      patch.apiKey='';
      patch.rememberApiKey=false;
    }
    updateProviderState((prev) => ({
      ...prev,
      providers: prev.providers.map((p) => (p.id === selected.id ? { ...p, ...patch } : p)),
    }));
  }

  function handleAddProviderPreset(presetId: ProviderPresetId) {
    const created = createProviderFromPreset(presetId);
    updateProviderState((prev) => ({
      ...prev,
      providers: [...prev.providers, created],
    }));
    setSelectedId(created.id);
    setQuery('');
    setModelFilter('');
    setShowKey(false);
    setShowPresetPicker(false);
    setShowAdvanced(isCustomEndpointPreset(created.preset));
  }

  function handleDeleteProvider(id: string) {
    if (state.providers.length <= 1 || !window.confirm((en ? 'Delete this connection and its local settings?' : '删除此连接及其本地配置？'))) return;
    const remaining = state.providers.filter((p) => p.id !== id);
    updateProviderState((prev) => ({
      providers: remaining,
      activeProviderId: prev.activeProviderId === id ? remaining[0].id : prev.activeProviderId,
      activeModelId: prev.activeProviderId === id ? remaining[0].models[0]?.id ?? '' : prev.activeModelId,
    }));
    setSelectedId(remaining[0].id);
  }

  async function connect(kind:'test'|'fetch') {
    if (!selected || busyAction) return;
    setBusyAction(kind);
    try {
      const result=await discover(selected);
      const current=getProviderState().providers.find(p=>p.id===selected!.id);
      if (!current || !sameConnection(current, selected)) return;
      setTestResults(prev=>({...prev,[selected!.id]:result}));
    } finally {
      setBusyAction(null);
    }
  }

  function handleAddManualModel(){
    if (!selected || !manualModelInput.trim())return;
    try{
      const spec=parseModelSpec(manualModelInput);
      const models=selected.models.filter(m=>m.id!==spec.id);
      const old=selected.models.find(m=>m.id===spec.id);
      patchSelected({models:[{...old,...spec},...models]});
      setModelError('');
      setModelFilter('');
      setManualModelInput('');
    }catch(error){setModelError((error as Error).message);}
  }

  const currentResult = selected ? testResults[selected.id] : undefined;

  return (
    <div
      ref={dialog}
      className="agent-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={en ? 'Workspace settings' : '工作台设置'}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="agent-modal studio-settings">
        <header className="agent-modal-head">
          <h2><Keyline name="settings" size={19}/> {en ? 'Settings' : '设置'}</h2>
          <button type="button" className="agent-ghost-btn" onClick={onClose}>
            <Keyline name="x"/> {en ? 'Close' : '关闭'}
          </button>
        </header>

        <div className="agent-modal-body">
          <div className="agent-provider-list agent-scroll">
            <nav aria-label={en ? 'Workspace settings' : '工作台设置'}>
              <button type="button" aria-pressed={tab === 'services'} onClick={() => {setTab('services'); setQuery('')}}>
                <Keyline name="plug"/>{en ? 'Connections' : '服务连接'}
              </button>
              <button type="button" aria-pressed={visibility} onClick={() => {setTab('models'); setQuery(''); setShowKey(false)}}>
                <Keyline name="cpu"/>{en ? 'Visibility' : '模型显示'}
              </button>
              <button type="button" aria-pressed={tab === 'prefs'} onClick={() => {setTab('prefs'); setQuery(''); setShowKey(false)}}>
                <Keyline name="sliders-horizontal"/>{en ? 'Preferences' : '偏好'}
              </button>
            </nav>
            <label className="settings-search">
              <Keyline name="search"/>
              <input type="search" value={query} onChange={e => setQuery(e.target.value)}
                aria-label={en ? 'Search settings' : '搜索设置'} placeholder={en ? 'Find settings, services or models' : '搜索设置、服务或模型'} />
            </label>
            {query.trim() && <div className="pref-matches">
              {tab !== 'prefs' && matchingRows(query, en).map(([id,,title]) =>
                <button type="button" key={id} onClick={() => {setTab('prefs'); setShowKey(false)}}>{title}</button>)}
              {!visibility && state.providers.some(p => p.models.some(m => [m.id, m.label].some(v => v?.toLowerCase().includes(query.trim().toLowerCase())))) &&
                <button type="button" onClick={() => {setTab('models'); setShowKey(false)}}>{en ? 'View matching models' : '查看匹配模型'}</button>}
              {tab !== 'services' && state.providers.filter(p => providerLabel(p.name, en).toLowerCase().includes(query.trim().toLowerCase())).map(p =>
                <button type="button" key={p.id} onClick={() => {setTab('services'); setSelectedId(p.id); setQuery('')}}>{providerLabel(p.name, en)}</button>)}
            </div>}
            {tab === 'services' && <>
            <div className="agent-provider-add">
              <button
                type="button"
                className="agent-primary-btn"
                style={{ width: '100%' }}
                onClick={() => setShowPresetPicker((prev) => !prev)}
              >
                <Keyline name="plus"/>{showPresetPicker ? (en ? 'Hide services' : '收起服务列表') : (en ? 'Add service' : '添加服务')}
              </button>
            </div>

            {showPresetPicker && (
              <div className="agent-preset-picker">
                {PRESET_GROUPS.map((group) => (
                  <div key={group} className="agent-preset-group">
                    <span className="agent-preset-group-label">{en ? {vendor:'Providers',relay:'Gateways',local:'Local services'}[group] : PRESET_GROUP_LABELS[group]}</span>
                    <div className="agent-preset-chips">
                      {PROVIDER_PRESETS.filter((p) => p.group === group).map((tpl) => (
                        <button
                          key={tpl.preset}
                          type="button"
                          className="agent-preset-chip"
                          onClick={() => handleAddProviderPreset(tpl.preset)}
                        >
                          {providerLabel(tpl.shortName, en)}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="agent-provider-items">
              {state.providers.filter(p => providerLabel(p.name, en).toLowerCase().includes(query.trim().toLowerCase())).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`agent-provider-item${selected?.id === p.id ? ' is-selected' : ''}${!p.enabled ? ' is-disabled' : ''}`}
                  onClick={() => {
                    setSelectedId(p.id);
                    setModelFilter('');
                    setShowKey(false);
                  }}
                >
                  <span className="agent-provider-item-top">
                    <span
                      className={`agent-dot ${getProviderDotClass(p)}`}
                      title={getProviderStatusTitle(p)}
                      aria-hidden="true"
                    />
                    <span className="agent-provider-item-name">{providerLabel(p.name, en)}</span>
                  </span>
                  <span className="agent-provider-item-meta">
                    {state.activeProviderId===p.id?(en ? 'Active · ' : '使用中 · '):''}{p.models.length}{en ? (p.models.length === 1 ? ' model' : ' models') : ' 个模型'}
                    {p.requiresApiKey ? '' : (en ? ' · No key' : ' · 免 Key')}
                    {p.lastLatencyMs && p.healthStatus === 'ok' ? ` · ${p.lastLatencyMs}ms` : ''}
                  </span>
                </button>
              ))}
            </div>
            </>}
          </div>

          {tab === 'prefs' ? <StudioPreferences query={query}/> : visibility ? <ModelVisibility state={state} query={query}/> : selected && (
            <div key={selected.id} className="agent-provider-editor agent-scroll">
              <div className="connection-title"><strong>{providerLabel(selected.name, en)}</strong>
                <span className="connection-health"><i className={'agent-dot '+getProviderDotClass(selected)}/>{selected.healthStatus === 'error' ? (en ? 'Connection failed' : '连接失败') : getProviderStatusTitle(selected)}</span>
              </div>
              <div className="connection-url">{selected.protocol==='anthropic'?'Anthropic':(en ? 'OpenAI compatible' : 'OpenAI 兼容')} · {selected.baseUrl}</div>

              {selected.requiresApiKey && (
                <div className="agent-editor-row">
                  <small>{en ? 'Changing an endpoint clears the key. Browser storage is unencrypted and shared within this origin.' : '更改服务或目录地址后需重新输入密钥。浏览器存储未加密，同源页面可读取。'}</small>
                  <label htmlFor="pm-apikey">
                    {en ? (selected.rememberApiKey ? 'API key (this browser)' : 'API key (this session)') :
                      (selected.rememberApiKey ? 'API Key（仅保存在本机浏览器）' : 'API Key（仅保存在当前会话）')}
                  </label>
                  <div className="agent-key-input-wrap">
                    <input
                      id="pm-apikey"
                      type={showKey ? 'text' : 'password'}
                      value={selected.apiKey}
                      onChange={(e) => patchSelected({ apiKey: e.target.value })}
                      placeholder={en ? 'Enter API key' : presetMeta?.keyHint ?? 'sk-...'}
                    />
                    <button
                      type="button"
                      className="agent-ghost-btn"
                      onClick={() => setShowKey((prev) => !prev)}
                    >
                      <Keyline name={showKey?'eye-off':'eye'}/>{showKey ? (en ? 'Hide' : '隐藏') : (en ? 'Show' : '显示')}
                    </button>
                  </div>
                </div>
              )}

              {!selected.requiresApiKey && (
                <div className="agent-editor-row">
                  <label htmlFor="pm-baseurl-quick">{en ? 'Base URL' : '服务地址（Base URL）'}</label>
                  <input
                    id="pm-baseurl-quick"
                    type="url"
                    key={selected.id + ':' + (selected.baseUrl ?? '')}
                    defaultValue={selected.baseUrl ?? ''}
                    onBlur={e => {
                      const next = e.currentTarget.value.trim();
                      if (next !== (selected.baseUrl ?? '')) patchSelected({baseUrl: next});
                    }}
                    placeholder="http://127.0.0.1:11434/v1"
                  />
                </div>
              )}

              <div className="agent-editor-checks">
                {selected.requiresApiKey && (
                  <label>
                    <input
                      type="checkbox"
                      checked={Boolean(selected.rememberApiKey)}
                      onChange={(e) => patchSelected({ rememberApiKey: e.target.checked })}
                    />
                    {en ? 'Remember key in this browser' : '在本机浏览器记住 Key'}
                  </label>
                )}
                <label>
                  <input
                    type="checkbox"
                    checked={selected.enabled}
                    onChange={(e) => patchSelected({ enabled: e.target.checked })}
                  />
                  {en ? 'Enable service' : '启用服务'}
                </label>
                <button
                  type="button"
                  className="agent-inline-toggle"
                  onClick={() => setShowAdvanced((prev) => !prev)}
                >
                  {advancedVisible ? (en ? 'Hide advanced settings' : '收起高级配置') : (en ? 'Advanced settings' : '高级配置')} <Keyline name="chevron-down" size={14}/>
                </button>
              </div>

              {advancedVisible && (
                <div className="agent-advanced-fields">
                  <details className="connection-import">
                    <summary>{en ? 'Import configuration' : '从配置文本填入'}</summary>
                    <p>{en ? 'Set URLs, protocol, refresh interval and context size. Do not paste keys. Changing URLs clears the key.' : '可覆盖地址、协议、目录、刷新间隔和模型窗口。请勿粘贴密钥。修改地址后需重新填入密钥。'}</p>
                    <textarea aria-label={en ? 'Service configuration' : '连接配置文本'} rows={3} value={declaration} onChange={e=>setDeclaration(e.target.value)}
                      placeholder="url=https://example.com/v1 anthropic=false models=https://example.com/models include=chat-* refresh=60 chat-pro=200k"/>
                    <button type="button" className="agent-ghost-btn" disabled={!declaration.trim()} onClick={()=>{
                      try{
                        patchSelected(parseOverrides(declaration,selected));
                        setOverrideNote((en ? 'Applied. Review the service and model URLs.' : '已应用，请核对服务地址和模型目录。'));
                        setDeclaration('');
                      }catch(error){setOverrideNote((error as Error).message);}
                    }}>{en ? 'Apply configuration' : '应用配置'}</button>
                    <span role="status">{overrideNote}</span>
                  </details>
                  <div className="agent-editor-grid">
                    <div className="agent-editor-row">
                      <label htmlFor="pm-refresh">{en ? 'Auto refresh' : '自动刷新'}</label>
                      <CustomSelect id="pm-refresh" ariaLabel={en ? 'Auto refresh' : '自动刷新'} value={String(selected.refreshMinutes??0)}
                        options={[{value:'0',label:(en ? 'Manual' : '仅手动')},{value:'15',label:(en ? 'Every 15 minutes' : '每 15 分钟')},{value:'60',label:(en ? 'Hourly' : '每小时')},{value:'1440',label:(en ? 'Daily' : '每天')}]}
                        onChange={v=>patchSelected({refreshMinutes:Number(v)})}/>
                    </div>
                    <div className="agent-editor-row"><label htmlFor="pm-include">{en ? 'Include models' : '自动纳入规则'}</label>
                      <input id="pm-include" value={selected.include??''} onChange={e=>patchSelected({include:e.target.value})} placeholder={en ? 'gpt-*, o3 (blank for all)' : '如 gpt-*, o3（留空全部）'}/>
                    </div>
                  </div>
                  <small>{en ? 'Filters apply on refresh. Manual and active models are kept. Changing URLs clears the key and pauses refresh.' : '规则在刷新时生效，保留手动模型和当前选择。修改地址会清空密钥并暂停自动刷新。'}</small>
                  <div className="agent-editor-grid">
                    <div className="agent-editor-row">
                      <label htmlFor="pm-name">{en ? 'Display name' : '显示名称'}</label>
                      <input
                        id="pm-name"
                        type="text"
                        value={selected.name}
                        onChange={(e) => patchSelected({ name: e.target.value })}
                      />
                    </div>

                    <div className="agent-editor-row">
                      <label htmlFor="pm-protocol">{en ? 'Protocol' : '协议格式'}</label>
                      <CustomSelect
                        id="pm-protocol"
                        ariaLabel={en ? 'Protocol' : '协议格式'}
                        value={selected.protocol}
                        options={protocolOptions(en)}
                        onChange={(protocol) => patchSelected({ protocol })}
                      />
                    </div>
                  </div>

                  {selected.requiresApiKey && (
                    <div className="agent-editor-row">
                      <label htmlFor="pm-baseurl">{en ? 'Inference base URL' : '推理 Base URL'}</label>
                      <input
                        id="pm-baseurl"
                        type="url"
                        key={selected.id + ':' + (selected.baseUrl ?? '')}
                        defaultValue={selected.baseUrl ?? ''}
                        onBlur={e => {
                          const next = e.currentTarget.value.trim();
                          if (next !== (selected.baseUrl ?? '')) patchSelected({baseUrl: next});
                        }}
                        placeholder="https://api.deepseek.com/v1"
                      />
                    </div>
                  )}

                  <div className="agent-editor-row">
                    <label htmlFor="pm-modelsurl">{en ? 'Model directory URL (defaults to base URL + /models)' : '模型目录 URL（可选，留空默认 Base URL + /models）'}</label>
                    <input
                      id="pm-modelsurl"
                      type="url"
                      key={selected.id + ':' + (selected.modelsUrl ?? '')}
                      defaultValue={selected.modelsUrl ?? ''}
                      onBlur={e => {
                        const next = e.currentTarget.value.trim();
                        if (next !== (selected.modelsUrl ?? '')) patchSelected({modelsUrl: next || undefined});
                      }}
                      placeholder={en ? 'e.g. https://opencode.ai/inference/go/v1/models' : '如 https://opencode.ai/inference/go/v1/models'}
                    />
                  </div>

                  <div className="agent-editor-checks">
                    <label>
                      <input
                        type="checkbox"
                        checked={selected.requiresApiKey}
                        onChange={(e) => patchSelected({ requiresApiKey: e.target.checked })}
                      />
                      {en ? 'Require API key' : '需要 API Key'}
                    </label>
                  </div>
                </div>
              )}

              <div className="agent-editor-actions">
                <button
                  type="button"
                  className="agent-primary-btn"
                  disabled={busyAction !== null}
                  onClick={() => void connect('test')}
                >
                  <Keyline name="plug"/>{busyAction === 'test' ? (en ? 'Testing…' : '测试中…') : (en ? 'Test connection' : '测试连接')}
                </button>
                <button
                  type="button"
                  className="agent-ghost-btn"
                  disabled={busyAction !== null}
                  onClick={() => void connect('fetch')}
                >
                  <Keyline name="refresh-cw"/>{busyAction === 'fetch' ? (en ? 'Refreshing…' : '拉取中…') : (en ? 'Refresh models' : '刷新模型列表')}
                </button>
                {state.providers.length > 1 && (
                  <button
                    type="button"
                    className="agent-ghost-btn is-danger"
                    aria-label={en ? 'Delete connection' : '删除连接'} title={en ? 'Delete connection' : '删除连接'} disabled={busyAction !== null} onClick={() => handleDeleteProvider(selected.id)}
                  >
                    <Keyline name="bin" size={14}/><span>{en ? 'Delete' : '删除'}</span>
                  </button>
                )}
              </div>

              {currentResult && (
                <p role="status" className={`agent-test-result${currentResult.ok ? ' is-ok' : ' is-err'}`}>
                  {en ? connectionMessage(currentResult) : currentResult.message}{!currentResult.ok&&selected.models.length?(en ? ' Local models kept.' : ' 已保留本地列表'):''}
                </p>
              )}

              <div className="agent-models-section">
                <p className="connection-meta">{selected.lastFetchedAt?(en ? 'Last synced ' : '上次同步 ')+new Date(selected.lastFetchedAt).toLocaleString(en ? 'en' : 'zh-CN'):(en ? 'Local models' : '本地模型列表')} {en ? '· Select a model to switch' : '· 点击模型切换'}</p>
                {selected.models.some(m=>m.input!=null)&&<small className="connection-meta">{en ? 'Prices show input / output rates. Check the provider for actual charges.' : '目录参考价按输入 / 输出排列，实际费用以服务商为准。'}</small>}
                <div className="agent-models-head">
                  <strong>{en ? 'Available models' : '可用模型'} ({selected.models.length})</strong>
                  <div className="agent-manual-model">
                    {selected.models.length > 4 && (
                      <input
                        type="text"
                        value={modelFilter}
                        onChange={(e) => setModelFilter(e.target.value)}
                        placeholder={en ? 'Filter models…' : '筛选模型…'}
                        aria-label={en ? 'Filter models' : '筛选模型'}
                      />
                    )}
                    <input
                      type="text"
                      value={manualModelInput}
                      onChange={(e) => setManualModelInput(e.target.value)}
                      placeholder={en ? 'Model ID or id=200k' : '模型 ID 或 id=200k'} aria-label={en ? 'Add a model ID' : '手动添加模型 ID'}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddManualModel();
                        }
                      }}
                    />
                    <button type="button" className="agent-ghost-btn" onClick={handleAddManualModel}>
                      {en ? 'Add' : '添加'}
                    </button>
                  </div>
                </div>

                {modelError&&<p role="alert">{modelError}</p>}
                {selected.models.length === 0 ? (
                  <p className="agent-muted-note">
                    {en ? 'Test the connection, refresh the list or enter a model ID.' : '点击「测试连接」或「刷新模型列表」自动拉取，也可手动输入模型 ID。'}
                  </p>
                ) : filteredModels.length === 0 ? (
                  <p className="agent-muted-note">{en ? 'No models match “'+modelFilter+'”.' : '没有匹配「'+modelFilter+'」的模型。'}</p>
                ) : (
                  <div className="agent-model-chips">
                    {filteredModels.map((m) => {
                      const isActive =
                        state.activeProviderId === selected.id && state.activeModelId === m.id;
                      return (
                        <button
                          key={m.id}
                          disabled={!selected.enabled}
                          aria-pressed={isActive}
                          type="button"
                          className={`agent-model-chip${isActive ? ' is-active' : ''}`}
                          onClick={() =>
                            updateProviderState((prev) => ({
                              ...prev,
                              activeProviderId: selected.id,
                              activeModelId: m.id,
                            }))
                          }
                        >
                          <span>{m.label || m.id}{selected.hiddenModelIds?.includes(m.id) && (en ? ' · Hidden' : ' · 已隐藏')}</span>
                          {modelCaption(m, locale)&&<small>{modelCaption(m, locale)}</small>}
                          {isActive&&<Keyline name="check"/>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              {reviewSection}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
