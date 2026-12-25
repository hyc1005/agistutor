import {actionLabel} from '../studio-policy';
import {buildSpatialSteps, summarizeSpatialChain, type SpatialStepRecord} from '../studio-progress';
import type {ExecutionChain, TracePhase} from './chat-stream-reducer';
import {describeFailure} from '../diagnostics';
import {useLocale} from '../../i18n';
import { Keyline } from './Keyline';
import { useEffect, useState } from 'react';
import type { SharedChatItem, ToolTraceEntry } from '../session-store';
import { AgentStatus } from './AgentStatus';

function formatArgsCompact(args: Record<string, unknown>): string {
  const keys = Object.keys(args);
  if (keys.length === 0) return '';
  const summary = keys
    .slice(0, 3)
    .map((k) => {
      const val = args[k];
      const str = typeof val === 'string' ? val : JSON.stringify(val) ?? '';
      return `${k}=${str.length > 24 ? `${str.slice(0, 24)}…` : str}`;
    })
    .join(', ');
  return keys.length > 3 ? `${summary}, …` : summary;
}

function duration(ms?: number) {
  if (ms == null || ms <= 0) return '';
  return ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(1) + ' s';
}

function operationTitle(items: SharedChatItem[], en: boolean) {
  const traces = items.flatMap(item => item.toolTrace ?? []);
  const labels = new Set(traces.map(t => en ? String(t.args.command ?? t.name).replaceAll('_',' ') : actionLabel(t.name,t.args)));
  if (labels.size === 1) return [...labels][0];
  if (traces.every(t => /^(inspect|list|load)/.test(t.name))) return en ? 'Explore data and layout' : '核对数据与版面';
  if (traces.some(t => /publish|layout/.test(t.name))) return en ? 'Prepare map layout' : '编排与检查版面';
  return en ? 'Update map and styles' : '调整地图与样式';
}

export function ExecutionTimeline({
  chain,
  onSaveRecipe,
}: {
  chain: ExecutionChain;
  onSaveRecipe?: (steps: SpatialStepRecord[]) => void;
}) {
  // Reset manual disclosure only when the turn settles, never on a token update.
  return <ChainBody key={String(chain.active)} chain={chain} onSaveRecipe={onSaveRecipe}/>;
}

function ChainBody({
  chain,
  onSaveRecipe,
}: {
  chain: ExecutionChain;
  onSaveRecipe?: (steps: SpatialStepRecord[]) => void;
}) {
  const en = useLocale()[0] === 'en';
  const [open,setOpen] = useState(chain.active);
  const [savedRecipe, setSavedRecipe] = useState(false);
  const tools = chain.phases.flatMap(p => p.kind === 'tools' ? p.items : []);
  const spatialSteps = buildSpatialSteps(tools);
  const chainPreview = summarizeSpatialChain(spatialSteps);
  const paused = chain.status === 'paused' || tools.some(i => i.toolTrace?.waiting);
  const failed = chain.status === 'error' || tools.some(i => i.isError && !i.toolTrace?.waiting);
  const runningTools = tools.filter(i => i.toolTrace?.status === 'running');
  const state = chain.active
    ? runningTools.length > 1
      ? (en ? `Running ${runningTools.length} actions` : `并行执行 ${runningTools.length} 项操作`)
      : (en ? 'Working' : '进行中')
    : chain.status === 'stopped' ? (en ? 'Stopped' : '已停止')
    : paused ? (en ? 'Paused' : '已暂停')
    : failed ? (en ? 'With errors' : '含失败项')
    : (en ? 'Complete' : '已完成');
  const count = chain.phases.length;
  // At most one active animation per turn: only pulse the chain header when collapsed.
  const headerPulse = chain.active && !open;
  return <div className="agent-chain spatial-chain">
    <button type="button" className="agent-chain-toggle spatial-chain-toggle" aria-expanded={open} onClick={()=>setOpen(!open)}>
      <span className={'agent-dot '+(headerPulse?'is-pulse':chain.active?'is-ready-soft':paused?'is-warn':failed?'is-error':'is-ok')} aria-hidden="true"/>
      <span className="spatial-chain-title">
        <strong>{state}</strong>
        <span className="spatial-chain-sep" aria-hidden="true">·</span>
        <span>{spatialSteps.length > 0 ? `${spatialSteps.length} 步空间流程` : `${count} 个阶段`}</span>
      </span>
      {!open && chainPreview && (
        <span className="spatial-chain-preview" title={chainPreview}>{chainPreview}</span>
      )}
      <span className="agent-trace-meta">{duration(chain.elapsedMs)}</span>
      <Keyline name={open?'chevron-down':'chevron-right'} size={14}/>
    </button>
    {open && <ol className="agent-rail spatial-step-rail">
      {chain.phases.map((phase,i) => <li key={i}>
        {phase.kind === 'tools'
          ? <ToolTraceBundle key={String(phase.items.some(item=>item.toolTrace?.status==='running'))} items={phase.items} defaultOpen={phase.items.length <= 6}/>
          : <ReasoningDisclosure key={String(phase.active)} phase={phase} title={
            i===0 ? (en?'Plan':'规划思路') : i===count-1 && !phase.active ? (en?'Synthesis':'整理结论') : (en?'Review':'阶段小结')
          }/>}
      </li>)}
    </ol>}
    {open && !chain.active && chain.status !== 'error' && spatialSteps.some((s) => s.status === 'ok') && onSaveRecipe && (
      <div className="spatial-chain-actions">
        <button
          type="button"
          className={`spatial-save-recipe-btn${savedRecipe ? ' is-saved' : ''}`}
          onClick={() => {
            const okSteps = spatialSteps.filter((s) => s.status === 'ok');
            onSaveRecipe(okSteps);
            setSavedRecipe(true);
            window.setTimeout(() => setSavedRecipe(false), 2000);
          }}
        >
          <Keyline name={savedRecipe ? 'check' : 'plus'} size={14} />
          <span>{savedRecipe ? '已存为练习配方' : '存为自定义练习配方'}</span>
        </button>
      </div>
    )}
  </div>;
}

function ReasoningDisclosure({phase,title}: {phase:Extract<TracePhase,{kind:'thought'}>; title:string}) {
  const [open,setOpen] = useState(phase.active);
  const elapsed = phase.finishedAt != null && phase.startedAt != null ? phase.finishedAt-phase.startedAt : undefined;
  return <div className="agent-reasoning">
    <button type="button" className="agent-reasoning-toggle" aria-expanded={open} onClick={()=>setOpen(!open)}>
      <span className={'agent-dot '+(phase.active?'is-pulse':'is-muted')} aria-hidden="true"/>
      {title}
      <span className="agent-trace-meta">{duration(elapsed)}</span>
      <Keyline name={open?'chevron-down':'chevron-right'} size={14}/>
    </button>
    {open && <div className="agent-reasoning-body agent-scroll">{phase.text}</div>}
  </div>;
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
  const [liveSec, setLiveSec] = useState(0);

  useEffect(() => {
    if (!trace || trace.status !== 'running') {
      setLiveSec(0);
      return;
    }
    const sync = () => setLiveSec(Math.max(0, Math.floor((Date.now() - trace.startedAt) / 1000)));
    sync();
    const id = window.setInterval(sync, 1000);
    return () => window.clearInterval(id);
  }, [trace?.status, trace?.startedAt]);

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
  const step: SpatialStepRecord | undefined = buildSpatialSteps([{ id: trace.callId, toolTrace: trace }])[0];

  return (
    <div className={`agent-trace-row spatial-step-row is-${trace.status}${expanded ? ' is-open' : ''}`}>
      <button
        type="button"
        className="agent-trace-head spatial-step-head"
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
        <span className="spatial-step-main">
          <span className="spatial-step-title">{step?.title ?? trace.name}</span>
          {step?.summary ? (
            <span className="spatial-step-summary">{step.summary}</span>
          ) : compactArgs ? (
            <span className="agent-trace-args">{compactArgs}</span>
          ) : null}
        </span>
        {step?.sqlWhere && <span className="spatial-sql-badge">SQL</span>}
        <span className="agent-trace-meta">
          {trace.status === 'running'
            ? liveSec >= 1
              ? (en ? `Running ${liveSec}s` : `执行中 ${liveSec}s`)
              : (en ? 'Running…' : '执行中…')
            : durationMs !== null
              ? `${durationMs} ms`
              : trace.status === 'error'
                ? (en ? 'Failed' : '失败')
                : (en ? 'Done' : '完成')}
        </span>
        <span className="agent-chevron" aria-hidden="true">
          <Keyline name={expanded ? "chevron-down" : "chevron-right"} size={14} />
        </span>
      </button>

      {expanded && (
        <div className="agent-trace-details spatial-step-details">
          {step?.sqlWhere && (
            <div className="agent-trace-section">
              <span className="agent-trace-section-label">SQL 过滤条件</span>
              <pre className="agent-trace-pre spatial-sql-pre agent-scroll">{step.sqlWhere}</pre>
            </div>
          )}
          {step && step.commands.length > 0 && (
            <div className="agent-trace-section">
              <span className="agent-trace-section-label">引擎指令</span>
              <ul className="spatial-cmd-list">
                {step.commands.map((c, idx) => (
                  <li key={`${c.command}_${idx}`}>
                    <code>{c.command}</code>
                    {c.paramsSummary && <span>{c.paramsSummary}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {step?.teachingNote && (
            <div className="spatial-teaching-note" role="note">
              <span className="spatial-teaching-tag">制图原理</span>
              <p>{step.teachingNote}</p>
            </div>
          )}
          <div className="agent-trace-section">
            <span className="agent-trace-section-label">{en?'Arguments':'原始参数'}</span>
            <pre className="agent-trace-pre agent-scroll">{JSON.stringify(trace.args, null, 2)}</pre>
          </div>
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

export function AgentThinkingIndicator({label, startedAt}:{label:string; startedAt?:number}){
  return <AgentStatus phase="thinking" label={label} startedAt={startedAt}/>;
}

export function ToolTraceBundle({ items, defaultOpen = false }: { items: SharedChatItem[]; defaultOpen?: boolean }) {
  const en=useLocale()[0]==='en';
  const waiting=items.some(i=>i.toolTrace?.waiting);
  const unchanged=items.every(i=>i.toolTrace?.commands?.length===0 && /edit_layer_style|run_rustgis_command/.test(i.toolTrace.name));
  const hasError = items.some((i) => !i.toolTrace?.waiting&&(i.isError || i.toolTrace?.status === 'error'));
  const runningItems = items.filter((i) => i.toolTrace?.status === 'running');
  const runningItem = runningItems[0];
  const [open, setOpen] = useState(defaultOpen || Boolean(runningItem));

  const recovered=items.reduce((n,item)=>n+(item.toolTrace?.recovered??0),0);
  if (items.length === 1 && !items[0].toolTrace) {
    const single=items[0];
    if(single.isError) return <ErrorDisclosure item={single} en={en} />;
    return <ToolTraceRow fallbackText={single.text}/>;
  }

  const starts = items.flatMap(i=>i.toolTrace ? [i.toolTrace.startedAt] : []);
  const ends = items.flatMap(i=>i.toolTrace?.finishedAt ?? []);
  const timeLabel = !runningItem && ends.length ? duration(Math.max(...ends)-Math.min(...starts)) : '';
  const summaryLabel = runningItems.length > 1
    ? (en ? `Running ${runningItems.length} actions in parallel` : `并行执行 ${runningItems.length} 项操作`)
    : operationTitle(items,en) + ' · ' + items.length + (en?' actions':' 项操作');
  const note = waiting ? (en?'Paused':'已暂停') : hasError ? (en?'With errors':'含失败项')
    : unchanged ? (en?'Unchanged':'无需修改') : recovered ? (en?'Recovered '+recovered:'自动修复 '+recovered+' 项') : '';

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
            waiting ? ' is-warn' : runningItem ? (open ? ' is-ready-soft' : ' is-pulse') : hasError ? ' is-error' : ' is-ok'
          }`}
          aria-hidden="true"
        />
        <span className="agent-trace-bundle-label">{summaryLabel}{note && ' · '+note}</span>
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

function ErrorDisclosure({ item, en }: { item: SharedChatItem; en: boolean }) {
  const [copied, setCopied] = useState(false);
  const detail = item.errorDetail || item.text;
  const summary = item.errorDetail ? item.text : describeFailure(item.text, en);

  async function copyDetail() {
    try {
      await navigator.clipboard.writeText(detail);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard failures.
    }
  }

  return (
    <details className="agent-trace-bundle is-error agent-error-card">
      <summary className="agent-error-summary">
        <span className="agent-dot is-error" aria-hidden="true" />
        <span className="agent-error-summary-text">{summary}</span>
        <span className="agent-error-expand-hint">{en ? 'Details' : '详情'}</span>
      </summary>
      <div className="agent-error-detail-body">
        <pre className="agent-trace-pre agent-scroll">{detail}</pre>
        <div className="agent-error-detail-actions">
          <button type="button" className="agent-trace-copy-btn" onClick={() => void copyDetail()}>
            <Keyline name={copied ? 'check' : 'copy'} size={13} />{' '}
            {en ? (copied ? 'Copied' : 'Copy error') : copied ? '已复制' : '复制报错'}
          </button>
        </div>
      </div>
    </details>
  );
}
