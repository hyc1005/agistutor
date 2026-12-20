import {diagnosticReport} from '../diagnostics';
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
  const turns=items.flatMap(item=>item.timing?[item.timing]:[]).slice(-5);
  const longest=Math.max(1,...turns.map(t=>t.elapsedMs));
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
      for(const usage of item.kind==='assistant'&&item.usage?[item.usage]:item.silentUsage??[]){
        if (typeof usage.promptTokens === 'number') {
          hasReportedUsage = true;
          totalPrompt += usage.promptTokens;
          lastPrompt = usage.promptTokens;
        }
        if (typeof usage.completionTokens === 'number') {
          hasReportedUsage = true;
          totalCompletion += usage.completionTokens;
        }
        if (typeof usage.cachedTokens === 'number') {
          totalCached += usage.cachedTokens;
        }
        if (typeof usage.latencyMs === 'number') {
          totalLatency += usage.latencyMs;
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

  const warnLevel = metrics.contextPct >= 80 ? 'is-danger' : metrics.contextPct >= 55 ? 'is-warn' : 'is-safe';
  const pillSummary = `${formatCompactNum(metrics.activeContext)}/${formatCompactNum(metrics.contextWindow)} (${metrics.contextPct}%)${metrics.totalCached > 0 ? ` · ${en ? 'Cached' : '缓存'} ${metrics.cacheHitRate}%` : ''}`;

  function download(scope:'turn'|'session') {
    const report=diagnosticReport(items,scope,sessionId);
    const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
    const anchor=document.createElement('a');
    anchor.href=url;
    anchor.download='agistutor_'+scope+'_'+report.exportedAt.slice(0,19).replace(/[-:]/g,'').replace('T','_')+'.json';
    anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }

  async function handleExportTrajectory() {
    const payload=diagnosticReport(items,'session',sessionId);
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
        className={`dsh-pill ${warnLevel}`}
        aria-expanded={open}
        aria-label="查看会话上下文与缓存统计"
        onClick={() => setOpen((prev) => !prev)}
        title={en ? `Context & cache: ${pillSummary}` : `上下文与缓存：${pillSummary}`}
      >
        <span className="dsh-pill-dot" aria-hidden="true" />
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

          <div className="dsh-row">
            <button type="button" className="agent-picker-inline-btn" onClick={()=>download('turn')}>{en?'Export turn':'导出本轮诊断'}</button>
            <button type="button" className="agent-picker-inline-btn" onClick={()=>download('session')}>{en?'Export session':'导出会话诊断'}</button>
          </div>
          {turns.length>0 && <div className="dsh-section">
            <strong>{en?'Recent turns · elapsed':'最近各轮 · 总用时'}</strong>
            {turns.map((t,i)=><div key={i} style={{marginBlock:5}}>
              <div className="dsh-row"><span>{t.model} · {en?t.status:({done:'结束',paused:'暂停',error:'失败',stopped:'停止'})[t.status]}</span>
                <strong>{(t.elapsedMs/1000).toFixed(2)} s</strong></div>
              {t.mode&&<small>{en?t.mode:({quick:'快速',standard:'标准',refine:'精修'})[t.mode]} · {en?'Review':'审校'} {((t.reviewMs??0)/1000).toFixed(2)} s</small>}
              <div style={{background:'currentColor',opacity:.45,height:3,width:(100*t.elapsedMs/longest)+'%'}}/>
            </div>)}
          </div>}
          <small>{en?'Local JSON without messages, arguments or files.':'本地 JSON，不含对话正文、参数或文件。'}</small>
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
