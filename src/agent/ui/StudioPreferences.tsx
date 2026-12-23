import { useLocale } from '../../i18n';
import { TactileSlider } from '../../ui/TactileSlider';
import { useState } from 'react';
import { configure, defaults, usePreferences, type Preference } from '../../studio/preferences';
import {
  REPLY_PREF_BOUNDS,
  REPLY_PREF_DEFAULTS,
  resetReplyPreferences,
  systemPrefersReducedMotion,
  updateReplyPreferences,
  useFormalReplyPreferences,
  type NumericReplyPrefKey,
} from './reply-prefs';
import { Keyline } from './Keyline';

const rows = (en: boolean) => [
  ['enter', (en ? 'General' : '通用'), (en ? 'Send with Enter' : 'Enter 发送'), (en ? 'When off, Ctrl / ⌘ + Enter sends and Enter starts a new line.' : '关闭后用 Ctrl / ⌘ + Enter 发送，Enter 换行。'), 'send'],
  ['dark', (en ? 'Appearance' : '外观'), (en ? 'Dark theme' : '深色主题'), (en ? 'Applies to the home page, workspace and RustGIS. Map colors stay the same.' : '同步首页、工作台和 RustGIS 界面，保留地图配色。'), 'moon'],
  ['detail', (en ? 'Agent' : 'Agent 行为'), (en ? 'Explain map design' : '说明制图依据'), (en ? 'Ask the model to explain colors, extent and key decisions.' : '请模型简述配色、范围和关键取舍。'), 'cpu'],
  ['preserve', (en ? 'Cartography' : '制图偏好'), (en ? 'Keep the current view' : '保留当前视野'), (en ? 'Ask the model to keep the center and zoom during style edits unless instructed otherwise.' : '请模型在局部样式调整时保留中心和缩放，明确指令优先。'), 'map'],
  ['history', (en ? 'Data and privacy' : '数据与隐私'), (en ? 'Save chat history' : '保存会话历史'), (en ? 'Turning this off keeps earlier chats. Turning it back on saves the current chat.' : '关闭后停止写入浏览器历史，已有记录保留。重新开启会保存当前对话。'), 'history'],
] as const;

const readingSearchEntries = (en: boolean) => [
  ['reading-motion', en ? 'Reading & Motion' : '阅读与动效', en ? 'Reply motion & streaming animations' : '回复动效与流式淡入', en ? 'Toggle animations, speed, font size, line height and density' : '动效开关、显示速度、正文字号、阅读密度与行高', 'sliders-horizontal'],
  ['reading-advanced', en ? 'Reading & Motion' : '阅读与动效', en ? 'Advanced motion timing' : '高级动效参数（淡入、模糊、标题上移与入场）', en ? 'Fade duration, initial blur, heading rise and entrance timing' : '正文淡入、初始模糊、标题上移与标题入场时长', 'sliders-horizontal'],
  ['reading-gis-blocks', en ? 'Reading & Motion' : '阅读与动效', en ? 'GIS reply components (EPSG, formulas, coordinates, tables, terms, citations)' : 'GIS 专业回复组件（EPSG / 公式 / 经纬度 / 表格 / 术语 / 引用）', en ? 'Turn off to always display plain Markdown text' : '关闭后回复全部退回普通 Markdown 原文', 'sliders-horizontal'],
] as const;

export function matchingRows(query: string, en: boolean) {
  const q = query.trim().toLowerCase();
  const base = rows(en).filter(row => row.join(' ').toLowerCase().includes(q));
  if (!q) return base;
  const reading = readingSearchEntries(en).filter(row => row.join(' ').toLowerCase().includes(q));
  return [...base, ...reading];
}

const DENSITY_PRESETS = [
  { labelZh: '紧凑', labelEn: 'Compact', leading: 1.45 },
  { labelZh: '标准', labelEn: 'Standard', leading: 1.6 },
  { labelZh: '宽松', labelEn: 'Relaxed', leading: 1.8 },
] as const;

export function StudioPreferences({query}: {query: string}) {
  const [locale] = useLocale();
  const en = locale === 'en';
  const prefs = usePreferences();
  const replyPrefs = useFormalReplyPreferences();
  const [note, setNote] = useState('');
  const [replyNote, setReplyNote] = useState('');
  const systemReduced = systemPrefersReducedMotion();

  function save(change: Partial<Record<Preference, boolean>>) {
    setNote(configure(change) ? (en ? 'Saved' : '已保存') : (en ? 'Storage unavailable. Changes apply to this page only.' : '浏览器无法保存，仅在本页生效'));
  }

  function saveReply(patch: Partial<typeof replyPrefs>) {
    setReplyNote(
      updateReplyPreferences(patch)
        ? (en ? 'Saved & synced across views' : '已保存并同步两端')
        : (en ? 'Storage unavailable. Applies to this page only.' : '浏览器无法保存，仅在本页生效'),
    );
  }

  const q = query.trim().toLowerCase();
  const visible = rows(en).filter(row => row.join(' ').toLowerCase().includes(q));
  const showReading = !q || readingSearchEntries(en).some(row => row.join(' ').toLowerCase().includes(q));

  const renderRange = (key: NumericReplyPrefKey, labelZh: string, labelEn: string) => {
    const { min, max, step, unit } = REPLY_PREF_BOUNDS[key];
    const def = REPLY_PREF_DEFAULTS[key];
    const label = en ? labelEn : labelZh;
    return (
      <div key={key} title={en ? `Default ${def}` : `默认 ${def}`}>
        <TactileSlider {...{label,min,max,step}} value={replyPrefs[key]} valueText={replyPrefs[key]+' '+unit}
          onChange={v=>saveReply({[key]:v})}/>
      </div>
    );
  };

  return <section className="agent-provider-editor agent-scroll settings-models">
    <h3>{en ? 'Workspace preferences' : '工作台偏好'}</h3>
    <p>{en ? 'Changes apply immediately. Agent instructions take effect on your next request.' : '更改即时生效。Agent 偏好从下一次请求开始应用。'}</p>
    {visible.length > 0 && <div className="pref-list">
      {visible.map(([key, group, title, hint, icon]) =>
        <label key={key} className="settings-model-row">
          <span><small><Keyline name={icon} size={14}/> {group}</small>{title}<small>{hint}</small></span>
          <button type="button" role="switch" aria-label={title} aria-checked={prefs[key]}
            onClick={() => save({[key]: !prefs[key]})}/>
        </label>)}
    </div>}

    {showReading && (
      <section className="reply-pref-section" aria-label={en ? 'Reading & Motion' : '阅读与动效'}>
        <div className="reply-pref-head">
          <div>
            <h4>{en ? 'Reading & Motion' : '阅读与动效'}</h4>
            <small>
              {en
                ? 'Shared between Studio and Teaching Assistant. Saved locally only when changed.'
                : '工作台与教学助教共享，修改后持久化到本机。'}
            </small>
          </div>
          <button
            type="button"
            className="agent-ghost-btn"
            onClick={() => {
              resetReplyPreferences();
              setReplyNote(en ? 'Restored defaults' : '已恢复默认');
            }}
          >
            {en ? 'Restore defaults' : '恢复默认'}
          </button>
        </div>

        <label className="settings-model-row">
          <span>
            {en ? 'Reply animations' : '回复与等待动效'}
            <small>
              {systemReduced
                ? (en ? 'System reduced-motion is enabled and takes precedence.' : '系统已开启“减少动态效果”，当前优先静态显示。')
                : (en ? 'When off, replies render directly while keeping real execution status.' : '关闭后直接显示正文并停用装饰动画，仍保留真实执行状态。')}
            </small>
          </span>
          <button
            type="button"
            role="switch"
            aria-label={en ? 'Reply animations' : '回复与等待动效'}
            aria-checked={replyPrefs.motion && !systemReduced}
            disabled={systemReduced}
            onClick={() => saveReply({ motion: !replyPrefs.motion })}
          />
        </label>

        <label className="settings-model-row">
          <span>
            {en ? 'GIS reply components' : 'GIS 专业回复组件'}
            <small>
              {en
                ? 'Enhance EPSG codes, math formulas, coordinates, data tables, glossary terms and source citations after streaming. Turn off to keep plain Markdown.'
                : '流式结束后增强 EPSG、数学公式、经纬度、数据表格、术语与引用；关闭后全部保持纯 Markdown 原文。'}
            </small>
          </span>
          <button
            type="button"
            role="switch"
            aria-label={en ? 'GIS reply components' : 'GIS 专业回复组件'}
            aria-checked={replyPrefs.gisBlocks}
            onClick={() => saveReply({ gisBlocks: !replyPrefs.gisBlocks })}
          />
        </label>

        <div className="reply-pref-grid">
          {renderRange('size', '正文字号', 'Font size')}
          {renderRange('speed', '显示速度', 'Display speed')}
          <div className="reply-pref-density">
            {renderRange('leading', '阅读密度（行高）', 'Reading density (line height)')}
            <div className="reply-density-pills" role="group" aria-label={en ? 'Density presets' : '阅读密度预设'}>
              {DENSITY_PRESETS.map((p) => (
                <button
                  key={p.leading}
                  type="button"
                  className={`agent-preset-chip${Math.abs(replyPrefs.leading - p.leading) < 0.01 ? ' is-active' : ''}`}
                  aria-pressed={Math.abs(replyPrefs.leading - p.leading) < 0.01}
                  onClick={() => saveReply({ leading: p.leading })}
                >
                  {en ? p.labelEn : p.labelZh} {p.leading}
                </button>
              ))}
            </div>
          </div>
        </div>

        <details className="reply-pref-advanced">
          <summary>{en ? 'Advanced motion parameters' : '高级动效参数'}</summary>
          <label className="settings-model-row">
          <span>
            {en ? 'GIS reply components' : 'GIS 专业回复组件'}
            <small>
              {en
                ? 'Enhance EPSG codes, math formulas, coordinates, data tables, glossary terms and source citations after streaming. Turn off to keep plain Markdown.'
                : '流式结束后增强 EPSG、数学公式、经纬度、数据表格、术语与引用；关闭后全部保持纯 Markdown 原文。'}
            </small>
          </span>
          <button
            type="button"
            role="switch"
            aria-label={en ? 'GIS reply components' : 'GIS 专业回复组件'}
            aria-checked={replyPrefs.gisBlocks}
            onClick={() => saveReply({ gisBlocks: !replyPrefs.gisBlocks })}
          />
        </label>

        <div className="reply-pref-grid">
            {renderRange('fade', '正文淡入', 'Word fade-in')}
            {renderRange('blur', '初始模糊', 'Initial blur')}
            {renderRange('rise', '标题上移', 'Heading rise')}
            {renderRange('heading', '标题入场', 'Heading entrance')}
          </div>
        </details>

        {replyNote && <small role="status" className="reply-pref-status">{replyNote}</small>}
      </section>
    )}

    {!visible.length && !showReading && <p>{en ? 'No matching preferences.' : '没有匹配的偏好。'}</p>}

    <p>{en ? 'AGISTutor · Shortcuts' : 'AGISTutor · 快捷键'}</p>
    <small>{en ? 'Ctrl / ⌘ + F searches settings. Esc clears the search or closes settings.' : 'Ctrl / ⌘ + F 搜索设置，Esc 清空搜索或关闭窗口。'}</small>
    <div><button type="button" className="agent-ghost-btn" onClick={() => {
      if (window.confirm((en ? 'Reset workspace preferences? Chat history will be enabled. Connections, models and reading settings will stay unchanged.' : '恢复工作台偏好？将启用会话历史，不改变服务连接、模型和阅读与动效设置。'))) save(defaults);
    }}>{en ? 'Reset preferences' : '恢复默认偏好'}</button> <small role="status">{note}</small></div>
  </section>;
}
