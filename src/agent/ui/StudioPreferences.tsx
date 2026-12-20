import { useLocale } from '../../i18n';
import { useState } from 'react';
import { configure, defaults, usePreferences, type Preference } from '../../studio/preferences';
import { Keyline } from './Keyline';

const rows = (en: boolean) => [
  ['enter', (en ? 'General' : '通用'), (en ? 'Send with Enter' : 'Enter 发送'), (en ? 'When off, Ctrl / ⌘ + Enter sends and Enter starts a new line.' : '关闭后用 Ctrl / ⌘ + Enter 发送，Enter 换行。'), 'send'],
  ['dark', (en ? 'Appearance' : '外观'), (en ? 'Dark theme' : '深色主题'), (en ? 'Applies to the home page, workspace and RustGIS. Map colors stay the same.' : '同步首页、工作台和 RustGIS 界面，保留地图配色。'), 'moon'],
  ['detail', (en ? 'Agent' : 'Agent 行为'), (en ? 'Explain map design' : '说明制图依据'), (en ? 'Ask the model to explain colors, extent and key decisions.' : '请模型简述配色、范围和关键取舍。'), 'cpu'],
  ['preserve', (en ? 'Cartography' : '制图偏好'), (en ? 'Keep the current view' : '保留当前视野'), (en ? 'Ask the model to keep the center and zoom during style edits unless instructed otherwise.' : '请模型在局部样式调整时保留中心和缩放，明确指令优先。'), 'map'],
  ['history', (en ? 'Data and privacy' : '数据与隐私'), (en ? 'Save chat history' : '保存会话历史'), (en ? 'Turning this off keeps earlier chats. Turning it back on saves the current chat.' : '关闭后停止写入浏览器历史，已有记录保留。重新开启会保存当前对话。'), 'history'],
] as const;

export function matchingRows(query: string, en: boolean) {
  return rows(en).filter(row => row.join(' ').toLowerCase().includes(query.trim().toLowerCase()));
}

export function StudioPreferences({query}: {query: string}) {
  const [locale] = useLocale();
  const en = locale === 'en';
  const prefs = usePreferences();
  const [note, setNote] = useState('');
  function save(change: Partial<Record<Preference, boolean>>) {
    setNote(configure(change) ? (en ? 'Saved' : '已保存') : (en ? 'Storage unavailable. Changes apply to this page only.' : '浏览器无法保存，仅在本页生效'));
  }
  const visible = matchingRows(query, en);
  return <section className="agent-provider-editor agent-scroll settings-models">
    <h3>{en ? 'Workspace preferences' : '工作台偏好'}</h3>
    <p>{en ? 'Changes apply immediately. Agent instructions take effect on your next request.' : '更改即时生效。Agent 偏好从下一次请求开始应用。'}</p>
    {visible.length ? <div className="pref-list">
      {visible.map(([key, group, title, hint, icon]) =>
        <label key={key} className="settings-model-row">
          <span><small><Keyline name={icon} size={14}/> {group}</small>{title}<small>{hint}</small></span>
          <button type="button" role="switch" aria-label={title} aria-checked={prefs[key]}
            onClick={() => save({[key]: !prefs[key]})}/>
        </label>)}
    </div> : <p>{en ? 'No matching preferences.' : '没有匹配的偏好。'}</p>}
    <p>{en ? 'AGISTutor · Shortcuts' : 'AGISTutor · 快捷键'}</p>
    <small>{en ? 'Ctrl / ⌘ + F searches settings. Esc clears the search or closes settings.' : 'Ctrl / ⌘ + F 搜索设置，Esc 清空搜索或关闭窗口。'}</small>
    <div><button type="button" className="agent-ghost-btn" onClick={() => {
      if (window.confirm((en ? 'Reset preferences? Chat history will be enabled. Connections and models will stay unchanged.' : '恢复全部工作台偏好？将启用会话历史，不改变服务连接和模型。'))) save(defaults);
    }}>{en ? 'Reset preferences' : '恢复默认偏好'}</button> <small role="status">{note}</small></div>
  </section>;
}
