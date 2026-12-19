import {useLocale} from '../../i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { SharedChatItem } from '../session-store';

/** Heuristic context window size (tokens) by model ID prefix. */
export function inferContextWindow(modelId: string): number {
  const id = modelId.toLowerCase();
  if (/gemini-2\.5|gemini-2\.0|gemini-1\.5|deepseek-v4/.test(id)) return 1_000_000;
  if (/claude/.test(id)) return 200_000;
  if (/qwen|deepseek|gpt-4o|gpt-4\.1|o1|o3|glm-4|step-2|kimi|moonshot/.test(id)) return 128_000;
  if (/llama|mistral|gemma/.test(id)) return 64_000;
  return 128_000;
}

/** Fallback token estimate (~1.6 chars/token for mixed Chinese+English/JSON) when API omits usage. */
function estimateTextTokens(items: SharedChatItem[]): number {
  let chars = 0;
  for (const item of items) {
    chars += item.text.length + (item.reasoning?.length ?? 0);
    if (item.toolTrace) {
      chars += JSON.stringify(item.toolTrace.args).length + (item.toolTrace.resultText?.length ?? 0);
    }
  }
  return Math.max(0, Math.round(chars / 1.8));
}

function formatCompactNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export function SessionTelemetryPill({
  items,
  modelId,
  contextLimit,
  providerName,
  sessionId,
}: {
  items: SharedChatItem[];
  modelId: string;
  contextLimit?: number;
  providerName: string;
  sessionId: string;
}) {
  const en=useLocale()[0]==='en';
  const [open, setOpen] = useState(false);
  const [exported, setExported] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const metrics = useMemo(() => {
    let totalPrompt = 0;
    let totalCompletion = 0;
    let totalCached = 0;
    let lastPrompt = 0;
    let totalLatency = 0;
    let latencySamples = 0;
    let userTurns = 0;
    let toolOk = 0;
    let toolErr = 0;
    let hasReportedUsage = false;

    for (const item of items) {
      if (item.kind === 'user') userTurns += 1;
      if (item.kind === 'tool' && item.toolTrace) {
        if (item.toolTrace.status === 'ok') toolOk += 1;
        else if (item.toolTrace.status === 'error') toolErr += 1;
      }
      if (item.kind === 'assistant' && item.usage) {
        if (typeof item.usage.promptTokens === 'number') {
          hasReportedUsage = true;
          totalPrompt += item.usage.promptTokens;
          lastPrompt = item.usage.promptTokens;
        }
        if (typeof item.usage.completionTokens === 'number') {
          hasReportedUsage = true;
          totalCompletion += item.usage.completionTokens;
        }
        if (typeof item.usage.cachedTokens === 'number') {
          totalCached += item.usage.cachedTokens;
        }
        if (typeof item.usage.latencyMs === 'number') {
          totalLatency += item.usage.latencyMs;
          latencySamples += 1;
        }
      }
    }

    const contextWindow = contextLimit || inferContextWindow(modelId);
    const activeContext = hasReportedUsage && lastPrompt > 0 ? lastPrompt : estimateTextTokens(items);
    const contextPct = Math.min(100, Math.round((activeContext / contextWindow) * 100));
    const cacheMiss = Math.max(0, totalPrompt - totalCached);
    const cacheHitRate = totalPrompt > 0 ? Math.round((totalCached / totalPrompt) * 100) : 0;
    const avgLatencyMs = latencySamples > 0 ? Math.round(totalLatency / latencySamples) : 0;

    return {
      contextWindow,
      activeContext,
      contextPct,
      hasReportedUsage,
      totalPrompt,
      totalCompletion,
      totalTokens: totalPrompt + totalCompletion,
      totalCached,
      cacheMiss,
      cacheHitRate,
      userTurns,
      toolOk,
      toolErr,
      avgLatencyMs,
    };
  }, [items, modelId, contextLimit]);

  const warnLevel = metrics.contextPct >= 80 ? 'is-danger' : metrics.contextPct >= 55 ? 'is-warn' : '';

  async function handleExportTrajectory() {
    const payload = {
      sessionId,
      provider: providerName,
      modelId,
      exportedAt: new Date().toISOString(),
      telemetry: metrics,
      trajectory: items,
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setExported(true);
      window.setTimeout(() => setExported(false), 1600);
    } catch {
      // Ignore clipboard failure.
    }
  }

  return (
    <div ref={rootRef} className="dsh-telemetry">
      <button
        type="button"
        className={`dsh-pill${warnLevel ? ` ${warnLevel}` : ''}`}
        aria-expanded={open}
        aria-label="查看会话上下文与缓存统计"
        onClick={() => setOpen((prev) => !prev)}
        title="查看上下文占用、Token 消耗与前缀缓存命中（DeepSeek Harness 风格）"
      >
        <span className="dsh-pill-bar" aria-hidden="true">
          <span className="dsh-pill-bar-fill" style={{ width: `${Math.max(4, metrics.contextPct)}%` }} />
        </span>
        <span className="dsh-pill-text">
          {formatCompactNum(metrics.activeContext)}/{formatCompactNum(metrics.contextWindow)}
        </span>
        {metrics.totalCached > 0 && (
          <span className="dsh-pill-cache">{en?'Cached ':'缓存 '}{metrics.cacheHitRate}%</span>
        )}
      </button>

      {open && (
        <div className="dsh-popover" role="dialog" aria-label="会话评估与上下文监控">
          <div className="dsh-popover-head">
            <span className="dsh-popover-title">{en?'Context and cache':'会话上下文与缓存观测'}</span>
            <button
              type="button"
              className="agent-picker-inline-btn"
              onClick={() => void handleExportTrajectory()}
            >
              {en?(exported?'Copied':'Copy trace JSON'):exported ? '已复制轨迹' : '复制轨迹 JSON'}
            </button>
          </div>

          <div className="dsh-section">
            <div className="dsh-row">
              <span>{en?'Context used':'上下文窗口占用'}{metrics.hasReportedUsage ? '' : en?' (estimate)':'（估算）'}</span>
              <strong>
                {metrics.activeContext.toLocaleString()} / {formatCompactNum(metrics.contextWindow)} ({metrics.contextPct}%)
              </strong>
            </div>
            <div className="dsh-meter">
              <div
                className={`dsh-meter-fill${warnLevel ? ` ${warnLevel}` : ''}`}
                style={{ width: `${Math.min(100, metrics.contextPct)}%` }}
              />
            </div>
          </div>

          <div className="dsh-grid">
            <div className="dsh-stat">
              <span>{en?'Input tokens':'累计输入'}</span>
              <strong>{metrics.totalPrompt.toLocaleString()}</strong>
            </div>
            <div className="dsh-stat">
              <span>{en?'Output tokens':'累计输出'}</span>
              <strong>{metrics.totalCompletion.toLocaleString()}</strong>
            </div>
            <div className="dsh-stat">
              <span>{en?'Cache hits':'缓存命中 (Hit)'}</span>
              <strong className="is-accent">{metrics.totalCached.toLocaleString()}</strong>
            </div>
            <div className="dsh-stat">
              <span>{en?'Cache misses':'未命中 (Miss)'}</span>
              <strong>{metrics.cacheMiss.toLocaleString()}</strong>
            </div>
          </div>

          <div className="dsh-section">
            <div className="dsh-row">
              <span>{en?'Prefix cache hit rate':'前缀缓存命中率'}</span>
              <strong>{metrics.cacheHitRate}%</strong>
            </div>
            <div className="dsh-meter">
              <div className="dsh-meter-fill is-cache" style={{ width: `${metrics.cacheHitRate}%` }} />
            </div>
          </div>

          <div className="dsh-foot">
            <span>{metrics.userTurns} {en?'turns':'轮对话'}</span>
            <span>
              {en?'Tools':'工具'} {metrics.toolOk} {en?'passed':'成功'}{metrics.toolErr > 0 ? ` / ${metrics.toolErr} ${en?'failed':'失败'}` : ''}
            </span>
            {metrics.avgLatencyMs > 0 && (
              <span>
                {en?'Average':'均耗时'} {metrics.avgLatencyMs >= 1000 ? `${(metrics.avgLatencyMs / 1000).toFixed(1)}s` : `${metrics.avgLatencyMs}ms`}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
