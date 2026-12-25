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
import { ReplyLabButton } from './ReplyLabButton';
import { Keyline } from './Keyline';

type KeylineName = Parameters<typeof Keyline>[0]['name'];

type PrefRow = readonly [
  key: Preference,
  group: string,
  title: string,
  hint: string,
  icon: KeylineName,
];

const rows = (en: boolean): readonly PrefRow[] => [
  ['dark', (en ? 'Appearance & Reading' : '外观与阅读'), (en ? 'Dark theme' : '深色主题'), (en ? 'Applies to the home page, workspace and RustGIS. Map colors stay the same.' : '同步首页、工作台和 RustGIS 界面，保留地图配色。'), 'moon'],
  ['enter', (en ? 'Input & Shortcuts' : '输入与快捷操作'), (en ? 'Send with Enter' : 'Enter 发送'), (en ? 'When off, Ctrl / ⌘ + Enter sends and Enter starts a new line.' : '关闭后用 Ctrl / ⌘ + Enter 发送，Enter 换行。'), 'send'],
  ['detail', (en ? 'AI Cartography' : 'AI 制图行为'), (en ? 'Explain map design' : '说明制图依据'), (en ? 'Ask the model to explain colors, extent and key decisions.' : '请模型简述配色、范围和关键取舍。'), 'cpu'],
  ['preserve', (en ? 'AI Cartography' : 'AI 制图行为'), (en ? 'Keep the current view' : '保留当前视野'), (en ? 'Ask the model to keep the center and zoom during style edits unless instructed otherwise.' : '请模型在局部样式调整时保留中心和缩放，明确指令优先。'), 'map'],
  ['history', (en ? 'Data & Privacy' : '数据与隐私'), (en ? 'Save chat history' : '保存会话历史'), (en ? 'Turning this off keeps earlier chats. Turning it back on saves the current chat.' : '关闭后停止写入浏览器历史，已有记录保留。重新开启会保存当前对话。'), 'history'],
];

const readingSearchEntries = (en: boolean) => [
  ['reading-motion', en ? 'Appearance & Reading' : '外观与阅读', en ? 'Reply motion & streaming animations' : '回复动效与流式淡入', en ? 'Toggle animations, speed, font size, line height and density' : '动效开关、显示速度、正文字号、阅读密度与行高', 'sliders-horizontal'],
  ['reading-advanced', en ? 'Appearance & Reading' : '外观与阅读', en ? 'Advanced motion timing' : '高级动效参数（淡入、模糊、标题上移与入场）', en ? 'Fade duration, initial blur, heading rise and entrance timing' : '正文淡入、初始模糊、标题上移与标题入场时长', 'sliders-horizontal'],
  ['reading-gis-blocks', en ? 'Appearance & Reading' : '外观与阅读', en ? 'GIS reply components (EPSG, formulas, coordinates, tables, terms, citations)' : 'GIS 专业回复组件（EPSG / 公式 / 经纬度 / 表格 / 术语 / 引用）', en ? 'Turn off to always display plain Markdown text' : '关闭后回复全部退回普通 Markdown 原文', 'sliders-horizontal'],
] as const;

const devSearchEntries = (en: boolean) =>
  import.meta.env.DEV
    ? ([
        ['dev-reply-lab', en ? 'Developer Debug' : '开发者调试', en ? 'Reply motion lab (Reply Lab)' : '回复动效调试（Reply Lab）', en ? 'Preview streaming speed, Markdown rendering and waiting curves locally' : '本地模拟流式排版、自定义 Markdown 与等待曲线调试', 'sliders-horizontal'],
      ] as const)
    : ([] as const);

export function matchingRows(query: string, en: boolean) {
  const q = query.trim().toLowerCase();
  const base = rows(en).filter(row => row.join(' ').toLowerCase().includes(q));
  if (!q) return base;
  const reading = readingSearchEntries(en).filter(row => row.join(' ').toLowerCase().includes(q));
  const dev = devSearchEntries(en).filter(row => row.join(' ').toLowerCase().includes(q));
  return [...base, ...reading, ...dev];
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
  const allRows = rows(en);
  const matchRow = (key: Preference) => {
    const row = allRows.find(r => r[0] === key)!;
    return !q || row.join(' ').toLowerCase().includes(q) ? row : null;
  };

  const darkRow = matchRow('dark');
  const enterRow = matchRow('enter');
  const aiRows = [matchRow('detail'), matchRow('preserve')].filter((r): r is PrefRow => r !== null);
  const historyRow = matchRow('history');
  const showReading = !q || readingSearchEntries(en).some(row => row.join(' ').toLowerCase().includes(q));
  const showShortcuts = !q || (en ? 'shortcuts ctrl f esc search' : '快捷键 搜索 关闭 ctrl f esc').includes(q);
  const showDev = import.meta.env.DEV && (!q || devSearchEntries(en).some(row => row.join(' ').toLowerCase().includes(q)));

  const hasAny = Boolean(darkRow || showReading || enterRow || showShortcuts || aiRows.length || historyRow || showDev);

  const renderSwitchRow = ([key, , title, hint, icon]: PrefRow) => (
    <label key={key} className="settings-model-row">
      <span>
        <span className="pref-row-title"><Keyline name={icon} size={14}/> {title}</span>
        <small>{hint}</small>
      </span>
      <button
        type="button"
        role="switch"
        aria-label={title}
        aria-checked={prefs[key]}
        onClick={() => save({ [key]: !prefs[key] })}
      />
    </label>
  );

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
    <p>{en ? 'Ordered by daily use. Visual changes apply immediately; Agent rules take effect on your next request.' : '按日常使用频率分组。外观与阅读即时生效，Agent 偏好从下一次请求开始应用。'}</p>

    {/* 1. 外观与阅读（最高频 · 两端共享） */}
    {(darkRow || showReading) && (
      <section className="reply-pref-section" aria-label={en ? 'Appearance & Reading' : '外观与阅读'}>
        <div className="reply-pref-head">
          <div>
            <h4>{en ? 'Appearance & Reading' : '外观与阅读'}</h4>
            <small>
              {en
                ? 'Shared between Studio and Teaching Assistant.'
                : '工作台与教学助教共享，修改后自动保存到本机。'}
            </small>
          </div>
          {showReading && (
            <button
              type="button"
              className="agent-ghost-btn"
              onClick={() => {
                resetReplyPreferences();
                setReplyNote(en ? 'Restored reading defaults' : '已恢复阅读默认');
              }}
            >
              {en ? 'Restore reading defaults' : '恢复阅读默认'}
            </button>
          )}
        </div>

        {darkRow && <div className="pref-list">{renderSwitchRow(darkRow)}</div>}

        {showReading && (
          <>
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
              <div className="reply-pref-grid">
                {renderRange('fade', '正文淡入', 'Word fade-in')}
                {renderRange('blur', '初始模糊', 'Initial blur')}
                {renderRange('rise', '标题上移', 'Heading rise')}
                {renderRange('heading', '标题入场', 'Heading entrance')}
              </div>
            </details>

            {replyNote && <small role="status" className="reply-pref-status">{replyNote}</small>}
          </>
        )}
      </section>
    )}

    {/* 2. 输入与快捷操作 */}
    {(enterRow || showShortcuts) && (
      <section className="pref-group" aria-label={en ? 'Input & Shortcuts' : '输入与快捷操作'}>
        <h4 className="pref-group-title">{en ? 'Input & Shortcuts' : '输入与快捷操作'}</h4>
        <div className="pref-list">
          {enterRow && renderSwitchRow(enterRow)}
          {showShortcuts && (
            <div className="settings-model-row pref-shortcut-row">
              <span>
                {en ? 'Keyboard shortcuts' : '设置窗口快捷键'}
                <small>{en ? 'Ctrl / ⌘ + F searches settings. Esc clears the search or closes settings.' : 'Ctrl / ⌘ + F 搜索设置，Esc 清空搜索或关闭窗口。'}</small>
              </span>
            </div>
          )}
        </div>
      </section>
    )}

    {/* 3. AI 制图行为（Studio 专用） */}
    {aiRows.length > 0 && (
      <section className="pref-group" aria-label={en ? 'AI Cartography' : 'AI 制图行为'}>
        <h4 className="pref-group-title">{en ? 'AI Cartography (Studio)' : 'AI 制图行为（工作台）'}</h4>
        <div className="pref-list">{aiRows.map(renderSwitchRow)}</div>
      </section>
    )}

    {/* 4. 数据与隐私 */}
    {historyRow && (
      <section className="pref-group" aria-label={en ? 'Data & Privacy' : '数据与隐私'}>
        <h4 className="pref-group-title">{en ? 'Data & Privacy' : '数据与隐私'}</h4>
        <div className="pref-list">{renderSwitchRow(historyRow)}</div>
      </section>
    )}

    {/* 5. 开发者调试（仅 DEV 显示） */}
    {showDev && (
      <section className="pref-group" aria-label={en ? 'Developer Debug' : '开发者调试'}>
        <h4 className="pref-group-title">{en ? 'Developer Debug (DEV)' : '开发者调试（仅开发环境）'}</h4>
        <div className="pref-list">
          <div className="settings-model-row">
            <span>
              <span className="pref-row-title"><Keyline name="sliders-horizontal" size={14}/> {en ? 'Reply motion lab (Reply Lab)' : '回复动效调试（Reply Lab）'}</span>
              <small>{en ? 'Simulate streaming speed, custom Markdown and waiting curves in this tab only.' : '本地模拟流式排版、自定义 Markdown 与等待曲线，仅在当前开发页生效。'}</small>
            </span>
            <ReplyLabButton />
          </div>
        </div>
      </section>
    )}

    {!hasAny && <p>{en ? 'No matching preferences.' : '没有匹配的偏好。'}</p>}

    {/* 6. 底部重置区 */}
    <div className="pref-reset-footer">
      <button type="button" className="agent-ghost-btn" onClick={() => {
        if (window.confirm((en ? 'Reset workspace preferences? Chat history will be enabled. Connections, models and reading settings will stay unchanged.' : '恢复默认工作台偏好？将启用会话历史，不改变服务连接、模型和阅读与动效设置。'))) save(defaults);
      }}>{en ? 'Reset preferences' : '恢复默认偏好'}</button>
      <small role="status">{note}</small>
    </div>
  </section>;
}
