import { useMemo, useState } from 'react';
import { useLocale } from '../../i18n';
import {
  formatRelativeTime,
  loadStudioHistory,
  saveStudioHistory,
  type SavedStudioSession,
} from '../history-store';
import type { ProviderState } from '../providers/registry';
import { Keyline } from './Keyline';

type TimeRange = '1d' | '7d' | '30d' | 'all';

const RANGE_MS: Record<Exclude<TimeRange, 'all'>, number> = {
  '1d': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
};

function formatTokens(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(2).replace(/\.?0+$/, '') + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(n >= 100_000 ? 0 : 1).replace(/\.?0+$/, '') + 'K';
  return String(Math.round(n));
}

function sessionTurns(session: SavedStudioSession) {
  const turns: Array<{
    index: number;
    label: string;
    prompt: number;
    cached: number;
    completion: number;
    requests: number;
  }> = [];
  let currentLabel = '';
  let idx = 0;
  for (const item of session.items) {
    if (item.kind === 'user') {
      currentLabel = item.text.replace(/\s+/g, ' ').trim().slice(0, 44) || `Turn ${idx + 1}`;
      if (item.silentUsage?.length) {
        let p = 0, c = 0, out = 0;
        for (const u of item.silentUsage) {
          p += u.promptTokens ?? 0;
          c += u.cachedTokens ?? 0;
          out += u.completionTokens ?? 0;
        }
        turns.push({ index: ++idx, label: currentLabel, prompt: p, cached: c, completion: out, requests: item.silentUsage.length });
      }
    } else if (item.kind === 'assistant' && item.usage) {
      const u = item.usage;
      turns.push({
        index: ++idx,
        label: currentLabel || `Turn ${idx}`,
        prompt: u.promptTokens ?? 0,
        cached: u.cachedTokens ?? 0,
        completion: u.completionTokens ?? 0,
        requests: 1,
      });
    }
  }
  return turns;
}

export function UsagePanel({
  state,
  query = '',
}: {
  state: ProviderState;
  query?: string;
}) {
  const [locale] = useLocale();
  const en = locale === 'en';
  const [sessions, setSessions] = useState<SavedStudioSession[]>(() => loadStudioHistory());
  const [range, setRange] = useState<TimeRange>('all');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  const activeProvider = state.providers.find((p) => p.id === state.activeProviderId);
  const activeModel = activeProvider?.models.find((m) => m.id === state.activeModelId);
  const contextLimit = activeModel?.contextOverride ?? activeModel?.context ?? 128_000;

  const rangedSessions = useMemo(() => {
    const now = Date.now();
    const cutoff = range === 'all' ? 0 : now - RANGE_MS[range];
    const q = query.trim().toLowerCase();
    return sessions.filter((s) => s.updatedAt >= cutoff && (!q || s.title.toLowerCase().includes(q)));
  }, [sessions, range, query]);

  const selectedSession = useMemo(
    () => (selectedSessionId ? sessions.find((s) => s.id === selectedSessionId) ?? null : null),
    [sessions, selectedSessionId],
  );

  const stats = useMemo(() => {
    const scope = selectedSession ? [selectedSession] : rangedSessions;
    let prompt = 0;
    let cached = 0;
    let completion = 0;
    let peakPrompt = 0;
    let totalTurns = 0;
    for (const s of scope) {
      prompt += s.totals.promptTokens;
      cached += s.totals.cachedTokens;
      completion += s.totals.completionTokens;
      for (const item of s.items) {
        if (item.kind === 'user') totalTurns++;
        const list = item.kind === 'assistant' && item.usage ? [item.usage] : (item.silentUsage ?? []);
        for (const u of list) {
          if ((u.promptTokens ?? 0) > peakPrompt) peakPrompt = u.promptTokens ?? 0;
        }
      }
    }
    const uncached = Math.max(0, prompt - cached);
    const total = prompt + completion;
    const hitRate = prompt > 0 ? Math.round((cached / prompt) * 1000) / 10 : 0;
    const contextPct = Math.min(100, Math.round((peakPrompt / Math.max(1, contextLimit)) * 1000) / 10);
    return { prompt, cached, uncached, completion, total, hitRate, peakPrompt, totalTurns, contextPct };
  }, [rangedSessions, selectedSession, contextLimit]);

  const cachedPct = stats.total > 0 ? (stats.cached / stats.total) * 100 : 0;
  const uncachedPct = stats.total > 0 ? (stats.uncached / stats.total) * 100 : 0;
  const outputPct = stats.total > 0 ? (stats.completion / stats.total) * 100 : 0;

  // Drill-down detail view for a single selected session
  if (selectedSession) {
    const turns = sessionTurns(selectedSession);
    return (
      <div className="agent-provider-editor agent-scroll settings-models usage-panel">
        <div className="usage-head">
          <div>
            <button
              type="button"
              className="agent-ghost-btn usage-back-btn"
              onClick={() => setSelectedSessionId(null)}
            >
              <Keyline name="arrow-left" size={14} /> {en ? 'Back to overview' : '返回用量总览'}
            </button>
            <h3>{selectedSession.title}</h3>
            <p>
              {new Date(selectedSession.updatedAt).toLocaleString(en ? 'en' : 'zh-CN')} ·{' '}
              {turns.length} {en ? 'usage records' : '次计费记录'}
            </p>
          </div>
        </div>

        <div className="usage-kpi-grid">
          <div className="usage-kpi-card">
            <span className="usage-kpi-label">{en ? 'Session Input' : '本会话输入'}</span>
            <strong className="usage-kpi-value">{formatTokens(stats.prompt)}</strong>
            <small>{en ? `Uncached ${formatTokens(stats.uncached)}` : `未命中 ${formatTokens(stats.uncached)}`}</small>
          </div>
          <div className="usage-kpi-card is-accent">
            <span className="usage-kpi-label">{en ? 'Cache Hit Rate' : '缓存命中率'}</span>
            <strong className="usage-kpi-value">{stats.prompt > 0 ? `${stats.hitRate}%` : '—'}</strong>
            <small>{en ? `Saved ${formatTokens(stats.cached)}` : `命中 ${formatTokens(stats.cached)}`}</small>
          </div>
          <div className="usage-kpi-card">
            <span className="usage-kpi-label">{en ? 'Session Output' : '本会话输出'}</span>
            <strong className="usage-kpi-value">{formatTokens(stats.completion)}</strong>
            <small>{en ? `Total ${formatTokens(stats.total)}` : `合计 ${formatTokens(stats.total)}`}</small>
          </div>
          <div className="usage-kpi-card">
            <span className="usage-kpi-label">{en ? 'Peak Context' : '上下文峰值'}</span>
            <strong className="usage-kpi-value">{formatTokens(stats.peakPrompt)}</strong>
            <small>{stats.contextPct}% / {formatTokens(contextLimit)}</small>
          </div>
        </div>

        <section className="usage-card">
          <div className="usage-card-top">
            <strong>{en ? 'Session Context Window Load' : '本会话上下文窗口占用'}</strong>
            <span className="usage-mono">
              {formatTokens(stats.peakPrompt)} / {formatTokens(contextLimit)} ({stats.contextPct}%)
            </span>
          </div>
          <div className="usage-bar-track" role="progressbar" aria-valuenow={stats.contextPct} aria-valuemin={0} aria-valuemax={100}>
            <div className="usage-bar-seg is-cached" style={{ width: `${Math.min(100, stats.contextPct)}%` }} />
          </div>
        </section>

        <section className="usage-card">
          <div className="usage-card-top">
            <strong>{en ? 'Turn-by-Turn Breakdown' : '逐轮请求明细'}</strong>
            <span className="usage-mono">{turns.length}</span>
          </div>
          {turns.length === 0 ? (
            <p className="agent-muted-note">{en ? 'No token telemetry recorded for this session.' : '该会话暂无逐轮 Token 记录。'}</p>
          ) : (
            <div className="usage-session-list">
              {turns.map((t) => {
                const hit = t.prompt > 0 ? Math.round((t.cached / t.prompt) * 100) : 0;
                return (
                  <div key={t.index} className="usage-session-row">
                    <div className="usage-session-main">
                      <span className="usage-session-title">#{t.index} · {t.label}</span>
                      <small>{t.requests > 1 ? (en ? `${t.requests} tool decisions` : `${t.requests} 次工具决策`) : (en ? 'Assistant reply' : '助手回复')}</small>
                    </div>
                    <div className="usage-session-metrics usage-mono">
                      <span>{en ? 'In' : '入'} {formatTokens(t.prompt)}</span>
                      <span>{en ? 'Out' : '出'} {formatTokens(t.completion)}</span>
                      <span className="usage-hit-pill">{t.prompt > 0 ? `${hit}%` : '—'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    );
  }

  // Overview mode: aggregated across selected time range
  const rangeOptions: Array<{ id: TimeRange; zh: string; en: string }> = [
    { id: '1d', zh: '近 1 天', en: '1 Day' },
    { id: '7d', zh: '近 7 天', en: '7 Days' },
    { id: '30d', zh: '近 30 天', en: '30 Days' },
    { id: 'all', zh: '全部', en: 'All' },
  ];

  return (
    <div className="agent-provider-editor agent-scroll settings-models usage-panel">
      <div className="usage-head">
        <div>
          <h3>{en ? 'Usage Overview' : '用量总览'}</h3>
          <p>
            {en
              ? 'Aggregated token usage across saved sessions. Select a time window or click any session for details.'
              : '按时间范围汇总本机工作台总消耗，点击下方任意会话可进入该会话的上下文与逐轮明细。'}
          </p>
        </div>
        <div className="usage-head-actions">
          <button
            type="button"
            className="agent-ghost-btn"
            onClick={() => setSessions(loadStudioHistory())}
          >
            <Keyline name="refresh-cw" size={14} /> {en ? 'Refresh' : '刷新'}
          </button>
          {sessions.length > 0 && (
            <button
              type="button"
              className="agent-ghost-btn is-danger"
              onClick={() => {
                if (!window.confirm(en ? 'Clear all local usage history?' : '清空本机保存的会话与用量记录？')) return;
                saveStudioHistory([]);
                setSessions([]);
              }}
            >
              <Keyline name="bin" size={14} /> {en ? 'Clear' : '清空'}
            </button>
          )}
        </div>
      </div>

      {/* Time-range selector */}
      <div className="usage-range-bar" role="group" aria-label={en ? 'Time range' : '统计时间范围'}>
        {rangeOptions.map((opt) => (
          <button
            key={opt.id}
            type="button"
            className={`usage-range-pill${range === opt.id ? ' is-active' : ''}`}
            aria-pressed={range === opt.id}
            onClick={() => setRange(opt.id)}
          >
            {en ? opt.en : opt.zh}
          </button>
        ))}
      </div>

      {/* KPI cards */}
      <div className="usage-kpi-grid">
        <div className="usage-kpi-card">
          <span className="usage-kpi-label">{en ? 'Total Input' : '累计输入 Token'}</span>
          <strong className="usage-kpi-value">{formatTokens(stats.prompt)}</strong>
          <small>{en ? `Uncached ${formatTokens(stats.uncached)}` : `未命中 ${formatTokens(stats.uncached)}`}</small>
        </div>
        <div className="usage-kpi-card is-accent">
          <span className="usage-kpi-label">{en ? 'Cache Hit Rate' : '前缀缓存命中率'}</span>
          <strong className="usage-kpi-value">{stats.prompt > 0 ? `${stats.hitRate}%` : '—'}</strong>
          <small>{en ? `Saved ${formatTokens(stats.cached)}` : `命中 ${formatTokens(stats.cached)}`}</small>
        </div>
        <div className="usage-kpi-card">
          <span className="usage-kpi-label">{en ? 'Total Output' : '累计输出 Token'}</span>
          <strong className="usage-kpi-value">{formatTokens(stats.completion)}</strong>
          <small>{en ? `Total ${formatTokens(stats.total)}` : `合计 ${formatTokens(stats.total)}`}</small>
        </div>
        <div className="usage-kpi-card">
          <span className="usage-kpi-label">{en ? 'Sessions' : '范围内会话'}</span>
          <strong className="usage-kpi-value">{rangedSessions.length}</strong>
          <small>{en ? `${stats.totalTurns} turns` : `共 ${stats.totalTurns} 轮对话`}</small>
        </div>
      </div>

      {/* Token Composition Stacked Bar */}
      <section className="usage-card">
        <div className="usage-card-top">
          <strong>{en ? 'Token Composition' : 'Token 构成分布'}</strong>
          <span className="usage-mono">{formatTokens(stats.total)}</span>
        </div>
        <div className="usage-bar-track">
          <div className="usage-bar-seg is-cached" style={{ width: `${cachedPct}%` }} title={`Cached: ${formatTokens(stats.cached)}`} />
          <div className="usage-bar-seg is-uncached" style={{ width: `${uncachedPct}%` }} title={`Uncached: ${formatTokens(stats.uncached)}`} />
          <div className="usage-bar-seg is-output" style={{ width: `${outputPct}%` }} title={`Output: ${formatTokens(stats.completion)}`} />
        </div>
        <div className="usage-legend">
          <span><i className="usage-dot is-cached" />{en ? 'Cached Input' : '缓存命中'} {formatTokens(stats.cached)}</span>
          <span><i className="usage-dot is-uncached" />{en ? 'Uncached Input' : '未命中输入'} {formatTokens(stats.uncached)}</span>
          <span><i className="usage-dot is-output" />{en ? 'Output' : '模型输出'} {formatTokens(stats.completion)}</span>
        </div>
      </section>

      {/* Clickable sessions list -> drill-down */}
      <section className="usage-card">
        <div className="usage-card-top">
          <strong>{en ? 'Sessions (click to inspect)' : '各会话明细（点击查看详情）'}</strong>
          <span className="usage-mono">{rangedSessions.length}</span>
        </div>
        {rangedSessions.length === 0 ? (
          <p className="agent-muted-note">
            {en ? 'No sessions in this time window.' : '当前时间范围内暂无会话记录。'}
          </p>
        ) : (
          <div className="usage-session-list">
            {rangedSessions.map((s) => {
              const sHit = s.totals.promptTokens > 0 ? Math.round((s.totals.cachedTokens / s.totals.promptTokens) * 100) : 0;
              return (
                <button
                  key={s.id}
                  type="button"
                  className="usage-session-row usage-session-btn"
                  onClick={() => setSelectedSessionId(s.id)}
                >
                  <div className="usage-session-main">
                    <span className="usage-session-title">{s.title}</span>
                    <small>{formatRelativeTime(s.updatedAt)}</small>
                  </div>
                  <div className="usage-session-metrics usage-mono">
                    <span>{en ? 'In' : '入'} {formatTokens(s.totals.promptTokens)}</span>
                    <span>{en ? 'Out' : '出'} {formatTokens(s.totals.completionTokens)}</span>
                    <span className="usage-hit-pill">{s.totals.promptTokens > 0 ? `${sHit}% 命中` : '—'}</span>
                    <Keyline name="chevron-right" size={14} />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
