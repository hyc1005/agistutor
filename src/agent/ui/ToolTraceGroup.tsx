import {describeFailure} from '../diagnostics';
import {useLocale} from '../../i18n';
import { Keyline } from './Keyline';
import { useState } from 'react';
import type { SharedChatItem, ToolTraceEntry } from '../session-store';

function formatArgsCompact(args: Record<string, unknown>): string {
  const keys = Object.keys(args);
  if (keys.length === 0) return '';
  const summary = keys
    .slice(0, 3)
    .map((k) => {
      const val = args[k];
      const str = typeof val === 'string' ? val : JSON.stringify(val);
      return `${k}=${str.length > 24 ? `${str.slice(0, 24)}…` : str}`;
    })
    .join(', ');
  return keys.length > 3 ? `${summary}, …` : summary;
}

export function ReasoningDisclosure({
  reasoning,
  streaming = false,
}: {
  reasoning: string;
  streaming?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const en=useLocale()[0]==='en';
  if (!reasoning.trim()) return null;

  return (
    <div className={`agent-reasoning${open ? ' is-open' : ''}`}>
      <button
        type="button"
        className="agent-reasoning-toggle"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className={`agent-dot${streaming ? ' is-pulse' : ' is-muted'}`} aria-hidden="true" />
        <span>{en ? (streaming?'Thinking…':'Reasoning') : streaming ? '正在思考…' : '已思考过程'}</span>
        <span className="agent-chevron" aria-hidden="true">
          <Keyline name={open ? "chevron-down" : "chevron-right"} size={14} />
        </span>
      </button>
      {open && <div className="agent-reasoning-body agent-scroll">{reasoning}</div>}
    </div>
  );
}

export function ToolTraceRow({
  trace,
  fallbackText,
  isError,
  errorDetail,
}: {
  trace?: ToolTraceEntry;
  fallbackText?: string;
  isError?: boolean;
  errorDetail?: string;
}) {
  const en=useLocale()[0]==='en';
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  async function copyError(payload: string) {
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard failures.
    }
  }

  if (!trace) {
    return (
      <div className={`agent-trace-row${isError ? ' is-error' : ''}`}>
        <div className="agent-trace-head">
          <span className={`agent-dot${isError ? ' is-error' : ' is-muted'}`} aria-hidden="true" />
          <span className="agent-trace-label">{fallbackText}</span>
          {isError && (
            <button
              type="button"
              className="agent-trace-copy-btn"
              onClick={() => void copyError(errorDetail || fallbackText || '')}
            >
              <Keyline name={copied ? "check" : "copy"} size={14} /> {en?(copied?'Copied':'Copy error'):copied ? '已复制' : '复制报错'}
            </button>
          )}
        </div>
      </div>
    );
  }

  const durationMs =
    trace.finishedAt && trace.startedAt ? Math.max(1, trace.finishedAt - trace.startedAt) : null;
  const compactArgs = formatArgsCompact(trace.args);

  return (
    <div className={`agent-trace-row is-${trace.status}${expanded ? ' is-open' : ''}`}>
      <button
        type="button"
        className="agent-trace-head"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
      >
        <span
          className={`agent-dot${
            trace.status === 'running'
              ? ' is-pulse'
              : trace.status === 'error'
                ? ' is-error'
                : ' is-ok'
          }`}
          aria-hidden="true"
        />
        <span className="agent-trace-name">{trace.name}</span>
        {compactArgs && <span className="agent-trace-args">{compactArgs}</span>}
        <span className="agent-trace-meta">
          {trace.status === 'running'
            ? (en?'Running…':'执行中…')
            : durationMs !== null
              ? `${durationMs} ms`
              : trace.status === 'error'
                ? (en?'Failed':'失败')
                : (en?'Done':'完成')}
        </span>
        <span className="agent-chevron" aria-hidden="true">
          <Keyline name={expanded ? "chevron-down" : "chevron-right"} size={14} />
        </span>
      </button>

      {expanded && (
        <div className="agent-trace-details">
          <div className="agent-trace-section">
            <span className="agent-trace-section-label">{en?'Arguments':'参数'}</span>
            <pre className="agent-trace-pre agent-scroll">{JSON.stringify(trace.args, null, 2)}</pre>
          </div>
          {!!trace.commands?.length && <p>{en?'Commands':'引擎命令'} · {trace.commands.join(' → ')}</p>}
          {trace.resultText && (
            <div className="agent-trace-section">
              <div className="agent-trace-section-head">
                <span className="agent-trace-section-label">
                  {en?(trace.status==='error'?'Error':'Result'):trace.status === 'error' ? '错误' : '返回'}
                </span>
                {trace.status === 'error' && (
                  <button
                    type="button"
                    className="agent-trace-copy-btn"
                    onClick={() =>
                      void copyError(
                        JSON.stringify(
                          {
                            tool: trace.name,
                            args: trace.args,
                            error: trace.resultText,
                            timestamp: new Date(trace.finishedAt ?? Date.now()).toISOString(),
                          },
                          null,
                          2,
                        ),
                      )
                    }
                  >
                    <Keyline name={copied ? "check" : "copy"} size={14} /> {en?(copied?'Copied':'Copy error'):copied ? '已复制' : '复制报错'}
                  </button>
                )}
              </div>
              <pre className="agent-trace-pre agent-scroll">{trace.resultText}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AgentThinkingIndicator({label}:{label:string}){
  return <div className="agent-thinking-bar" role="status" aria-live="polite">
    <span className="agent-dot is-pulse" aria-hidden="true"/><span>{label}</span>
  </div>;
}

export function ToolTraceBundle({ items }: { items: SharedChatItem[] }) {
  const en=useLocale()[0]==='en';
  const waiting=items.some(i=>i.toolTrace?.waiting);
  const unchanged=items.every(i=>i.toolTrace?.commands?.length===0 && /edit_layer_style|run_rustgis_command/.test(i.toolTrace.name));
  const hasError = items.some((i) => !i.toolTrace?.waiting&&(i.isError || i.toolTrace?.status === 'error'));
  const runningItem = items.find((i) => i.toolTrace?.status === 'running');
  const [open, setOpen] = useState(false);

  const recovered=items.reduce((n,item)=>n+(item.toolTrace?.recovered??0),0);
  if (items.length === 1 && !items[0].toolTrace) {
    const single=items[0];
    if(single.isError) return <details className="agent-trace-bundle is-error">
      <summary><span className="agent-dot is-error"/> {describeFailure(single.text,en)}</summary>
      <pre className="agent-trace-pre agent-scroll">{single.errorDetail||single.text}</pre>
    </details>;
    return <ToolTraceRow fallbackText={single.text}/>;
  }

  let totalMs = 0;
  for (const i of items) {
    if (i.toolTrace?.startedAt && i.toolTrace?.finishedAt) {
      totalMs += Math.max(1, i.toolTrace.finishedAt - i.toolTrace.startedAt);
    }
  }
  const timeLabel =
    totalMs >= 1000 ? `${(totalMs / 1000).toFixed(1)} s` : totalMs > 0 ? `${totalMs} ms` : '';

  const failure=items.find(i=>i.toolTrace?.status==='error' && !i.toolTrace.waiting);
  const summaryLabel = failure && !runningItem ? describeFailure(failure.toolTrace?.resultText??failure.text,en) : en ? (runningItem?'Running':waiting?'Paused':hasError?'Errors':'Done')+' · '+items.length+' tool calls' : runningItem ? `正在执行 · 第 ${items.length} 项操作` : waiting?'已暂停 · 查看执行记录':unchanged&&!hasError?'已符合要求，无需修改':hasError
      ? `执行了 ${items.length} 步操作（含失败项）`
      : `已完成 ${items.length} 项操作${recovered?` · 自动修复 ${recovered} 项`:""}`;

  return (
    <div className={`agent-trace-bundle${open ? ' is-open' : ''}${hasError ? ' is-error' : ''}`}>
      <button
        type="button"
        className="agent-trace-bundle-toggle"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span
          className={`agent-dot${
            waiting ? ' is-muted' : runningItem ? ' is-pulse' : hasError ? ' is-error' : ' is-ok'
          }`}
          aria-hidden="true"
        />
        <span className="agent-trace-bundle-label">{summaryLabel}</span>
        {timeLabel && <span className="agent-trace-meta">{timeLabel}</span>}
        <span className="agent-chevron" aria-hidden="true">
          <Keyline name={open ? "chevron-down" : "chevron-right"} size={14} />
        </span>
      </button>

      {open && (
        <div className="agent-trace-bundle-list">
          {items.map((item) => (
            <ToolTraceRow
              key={item.id}
              trace={item.toolTrace}
              fallbackText={item.text}
              isError={item.isError}
              errorDetail={item.errorDetail}
            />
          ))}
        </div>
      )}
    </div>
  );
}
