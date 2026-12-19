import { providerLabel } from './ModelPickerPopover';
import { useLocale } from '../../i18n';
import { updateProviderState, type ProviderState } from '../providers/registry';
import { modelCaption } from '../providers/discovery';
import { Keyline } from './Keyline';

export function ModelVisibility({state, query}: {state: ProviderState; query: string}) {
  const [locale] = useLocale();
  const en = locale === 'en';
  const term = query.trim().toLowerCase();
  const groups = state.providers.map(provider => ({
    provider,
    models: provider.models.filter(m =>
      [providerLabel(provider.name, en), m.id, m.label].some(value => value?.toLowerCase().includes(term))),
  })).filter(group => group.models.length);

  function toggle(providerId: string, modelId: string) {
    updateProviderState(prev => ({
      ...prev,
      providers: prev.providers.map(p => {
        if (p.id !== providerId) return p;
        const hidden = new Set(p.hiddenModelIds);
        if (hidden.has(modelId)) hidden.delete(modelId);
        else hidden.add(modelId);
        return {...p, hiddenModelIds: [...hidden]};
      }),
    }));
  }

  return (
    <section className="agent-provider-editor agent-scroll settings-models">
      <header>
        <h3>{en ? 'Visibility' : '模型显示'}</h3>
        <p>{en ? 'Choose which models appear in the workspace. Hidden models keep their settings.' : '选择在工作台模型列表中显示的模型。隐藏后仍保留连接和模型配置。'}</p>
      </header>
      {!groups.length && <p>{term ? (en ? 'No matches. Try a different search.' : '没有匹配的模型，请尝试其他关键词。') : (en ? 'Add models in Connections first.' : '请先在服务连接中添加模型。')}</p>}
      {groups.map(({provider, models}) => (
        <details key={provider.id + Boolean(term)} open>
          <summary>
            <Keyline name="chevron-right" size={14}/>
            {providerLabel(provider.name, en)}
            <small>{!provider.enabled && (en ? 'Disabled · ' : '服务已停用 · ')}
              {models.filter(m => !provider.hiddenModelIds?.includes(m.id)).length} / {models.length} {en ? 'shown' : (en ? 'Show' : '显示')}
            </small>
          </summary>
          {models.map(m => {
            const active = state.activeProviderId === provider.id && state.activeModelId === m.id;
            return (
              <div className="settings-model-row" key={m.id}>
                <div>
                  {m.label || m.id}
                  {active && <em>{en ? 'Active' : '使用中'}</em>}
                  <small>{[m.label && m.id !== m.label && m.id, modelCaption(m, locale)].filter(Boolean).join(' · ')}</small>
                </div>
                <button type="button" role="switch" aria-label={providerLabel(provider.name, en) + ' ' + m.id}
                  aria-checked={!provider.hiddenModelIds?.includes(m.id)} disabled={active}
                  title={active ? (en ? 'Switch models before hiding the active one' : '切换到其他模型后可以隐藏此项') : (en ? 'Show in the workspace' : '在工作台模型列表中显示')}
                  onClick={() => toggle(provider.id, m.id)}/>
              </div>
            );
          })}
        </details>
      ))}
    </section>
  );
}
