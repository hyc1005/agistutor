import {planTurn,actionLabel,type PauseReport} from './studio-policy.ts';
import type {
  AgentAttachment,
  AgentCoreOptions,
  AgentEvent,
  AgentMessage,
  ConfirmToolHandler,
  DecisionTransport,
  HostAdapter,
  ToolCall,
  ToolDefinition,
  ToolResult,
} from './types';

const DEFAULT_MAX_STEPS = 12;
const DEFAULT_SAME_FAILURE_LIMIT = 3;

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Host-agnostic Agent tool loop inspired by `opengeos/RustGIS` `crates/assistant/src/agent.rs`.
 *
 * Features:
 * - Incremental `<host_context>` injection (deduplicated by `HostContext.fingerprint`)
 * - Multi-step `tool_calls` execution loop with `maxSteps` budget
 * - Repeated identical-call failure circuit breaker (`SAME_FAILURES = 3`)
 * - Risk-based confirmation hook (`confirmTool`)
 */
export class AgentCore {
  private readonly adapter: HostAdapter;
  private transport: DecisionTransport;
  private readonly maxSteps: number;
  private readonly sameFailureLimit: number;
  private readonly confirmTool?: ConfirmToolHandler;
  private sessionId: string;
  private readonly onEvent?: (event: AgentEvent) => void;

  private messages: AgentMessage[] = [];
  private lastFingerprint = '';
  private paused?:PauseReport;
  endTask(){
    if(this.paused) this.messages.push({role:'user',id:uid('usr'),content:'结束原任务，保留已有成果，不继续之前的操作。',timestamp:Date.now()});
    this.paused=undefined;
  }
  private failureCounts = new Map<string, number>();

  constructor(options: AgentCoreOptions) {
    this.adapter = options.adapter;
    this.transport = options.transport;
    this.maxSteps = options.maxSteps ?? DEFAULT_MAX_STEPS;
    this.sameFailureLimit = options.sameFailureLimit ?? DEFAULT_SAME_FAILURE_LIMIT;
    this.confirmTool = options.confirmTool;
    this.sessionId = options.sessionId || uid('ses');
    this.onEvent = options.onEvent;
  }

  setTransport(transport: DecisionTransport): void {
    this.transport = transport;
  }

  getMessages(): readonly AgentMessage[] {
    return this.messages;
  }

  reset(nextSessionId?: string): void {
    this.paused=undefined;
    this.messages = [];
    this.lastFingerprint = '';
    this.failureCounts.clear();
    this.sessionId = nextSessionId || uid('ses');
  }

  getSessionId(): string {
    return this.sessionId;
  }

  /** Restore a prior conversation transcript (e.g. from local history store). */
  restoreHistory(
    turns: Array<{ role: 'user' | 'assistant'; content: string }>,
    sessionId?: string,
  ): void {
    this.reset(sessionId);
    this.ensureSystemMessage();
    const now = Date.now();
    for (const t of turns) {
      if (!t.content.trim()) continue;
      this.messages.push({
        id: uid(t.role === 'user' ? 'usr' : 'ast'),
        role: t.role,
        content: t.content,
        timestamp: now,
      });
    }
  }

  private ensureSystemMessage(): void {
    if (this.messages.length === 0 || this.messages[0].role !== 'system') {
      this.messages.unshift({
        id: uid('sys'),
        role: 'system',
        content: this.adapter.systemPrompt,
        timestamp: Date.now(),
      });
    }
  }

  async runTurn(
    userInput: string,
    signal?: AbortSignal,
    attachments?: AgentAttachment[],
  ): Promise<string> {
    const trimmed = userInput.trim();
    if (!trimmed && (!attachments || attachments.length === 0)) return '';

    this.ensureSystemMessage();
    this.failureCounts.clear();

    const budget=this.adapter.budget;
    const plan=budget?planTurn(trimmed,this.paused):undefined;
    const maxSteps=Math.min(this.maxSteps,plan?.steps??this.maxSteps);
    const started=Date.now();
    const completed=plan?.resume?[...(this.paused?.completed??[])]:[];

    if(plan?.resume)this.paused=undefined;
    budget?.start(plan?.limit??0,signal);
    const pause=(reason:string,pending:string[],kind:'budget'|'max_steps'|'repeated_failure')=>{
      const elapsed=Date.now()-started;
      const count=budget?.commands.length??0;
      const seconds=budget?.estimateSeconds(pending.length);
      const report:PauseReport={reason,completed,pending,elapsed,commands:count,
        estimate:seconds && kind==='budget' && reason.includes('预算')?
          '按近期命令速度粗估还需 '+Math.max(1,Math.floor(seconds*0.7))+'–'+Math.max(2,Math.ceil(seconds*1.5))+' 秒（不含模型等待）':'暂无可靠耗时估计'};
      if(budget)this.paused=report;
      this.onEvent?.({type:'paused',reason:kind,report:budget?report:undefined});
      return reason;
    };
    const unresolved=new Map<string,string>();
    const initialCtx = await this.adapter.getContext();
    const contextPrefix =
      initialCtx.fingerprint !== this.lastFingerprint
        ? `<host_context host="${initialCtx.hostId}">\n${initialCtx.summary}\n</host_context>\n\n`
        : '';
    this.lastFingerprint = initialCtx.fingerprint;

    const textAttachmentsBlock = (attachments ?? [])
      .filter((a) => a.kind === 'text' && a.textContent)
      .map((a) => {
        const snippet = (a.textContent ?? '').slice(0, 12000);
        const truncated = (a.textContent ?? '').length > 12000 ? '\n...(已截断)' : '';
        return `<attachment name="${a.name}" type="text">\n${snippet}${truncated}\n</attachment>`;
      })
      .join('\n\n');

    const imageAttachments = (attachments ?? []).filter((a) => a.kind === 'image' && a.dataUrl);
    const bodyParts = [plan?.prompt, contextPrefix.trim(), textAttachmentsBlock, trimmed].filter(Boolean);

    this.messages.push({
      id: uid('usr'),
      role: 'user',
      content: bodyParts.join('\n\n'),
      attachments: imageAttachments.length > 0 ? imageAttachments : undefined,
      timestamp: Date.now(),
    });

    for (let step = 0; step < maxSteps; step++) {
      if (signal?.aborted) {
        this.onEvent?.({ type: 'paused', reason: 'aborted' });
        return '';
      }

      // Refresh systemPrompt & tools on every step so dynamically mounted panels (e.g. RustGIS)
      // immediately expose their tools and instructions within the same turn.
      if (this.messages[0]?.role === 'system') {
        this.messages[0] = {
          ...this.messages[0],
          content: this.adapter.systemPrompt,
        };
      }
      const tools = this.adapter.listTools().filter(tool => !plan?.readOnly ||
        (/图层|画布|字段|工程|地图|layer|canvas/i.test(trimmed) && ['inspect_project','list_engine_commands','inspect_layer_data'].includes(tool.name)));
      const toolMap = new Map<string, ToolDefinition>(tools.map((t) => [t.name, t]));

      const hostContext = step === 0 ? initialCtx : await this.adapter.getContext();
      if(budget && this.lastFingerprint!==hostContext.fingerprint){
        const last = this.messages.at(-1);
        if (last?.role==='tool') {
          let result:unknown = last.content;
          try { result=JSON.parse(last.content); } catch { /* text result */ }
          this.messages[this.messages.length-1]={...last,content:JSON.stringify({result,latestCanvas:hostContext.state})};
          this.lastFingerprint=hostContext.fingerprint;
        }
      }
      this.onEvent?.({ type: 'turn_start', step });

      const startedAt = Date.now();
      const reply = await this.transport.completeTurn({
        messages: this.messages.slice(),
        tools,
        hostContext,
        sessionId: this.sessionId,
        signal,
        onDelta: (delta) => {
          this.onEvent?.({
            type: 'assistant_delta',
            step,
            textDelta: delta.textDelta,
            reasoningDelta: delta.reasoningDelta,
          });
        },
      });
      const latencyMs = Math.max(1, Date.now() - startedAt);
      const usage = reply.usage
        ? { ...reply.usage, latencyMs }
        : { latencyMs };

      if(budget && unresolved.size && !reply.toolCalls.length && !/未|无法|失败|异常|不成功|不能|缺少|请确认/.test(reply.content)){
        reply.content='有操作未能完成：'+[...unresolved.values()].join('、')+'。请检查当前画布后再继续。';
      }
      const assistantMsg: AgentMessage = {
        id: uid('ast'),
        role: 'assistant',
        content: reply.content,
        reasoning: reply.reasoning?.trim() ? reply.reasoning : undefined,
        toolCalls: reply.toolCalls.length > 0 ? reply.toolCalls : undefined,
        timestamp: Date.now(),
      };
      this.messages.push(assistantMsg);
      this.onEvent?.({ type: 'assistant_message', message: assistantMsg, usage });

      if (reply.toolCalls.length === 0) {
        this.onEvent?.({ type: 'done', finalText: reply.content });
        return reply.content;
      }

      for (const [index,call] of reply.toolCalls.entries()) {
        const rest=reply.toolCalls.slice(index+1);
        const skipRest=()=>rest.forEach(c=>this.messages.push({id:uid('tool'),role:'tool',content:'暂停，尚未执行',toolCallId:c.id,toolName:c.name,timestamp:Date.now()}));
        if (signal?.aborted) {
          assistantMsg.toolCalls=reply.toolCalls.slice(0,index);
          if(!index)this.messages.pop();
          this.onEvent?.({ type: 'paused', reason: 'aborted' });
          return '';
        }

        const completedOffset=budget?.completed.length??0;
        const result = await this.executeCall(call, toolMap.get(call.name), signal);
        this.messages.push({
          id: uid('tool'),
          role: 'tool',
          content: result.content,
          toolCallId: result.callId,
          toolName: result.name,
          isError: !result.ok,
          timestamp: Date.now(),
        });
        if(budget?.blocked)result.waiting=true;
        const target=(call.args.params as Record<string,unknown>)?.layer ?? call.args.layer;
        const operation=JSON.stringify([call.name,call.args.command,target,call.args.field,call.args.value,
          call.name==='run_rustgis_batch'?call.args.steps:undefined]);
        if(budget&&!result.ok)unresolved.set(operation,actionLabel(call.name,call.args));
        if(result.ok)unresolved.delete(operation);
        this.onEvent?.({ type: 'tool_end', result });

        const label=actionLabel(call.name,call.args);
        if(result.ok)completed.push(label);
        else if(result.commands?.length && budget)completed.push(...budget.completed.slice(completedOffset));
        const pending=[call,...rest].map(c=>c.name==='run_rustgis_batch'&&Array.isArray(c.args.steps)?
          '批量更新地图，计划 '+c.args.steps.length+' 条命令':actionLabel(c.name,c.args));
        if(budget?.blocked){
          skipRest();
          if(budget.blocked.includes('预览'))pending[0]='打开已有版面预览';
          return pause(budget.blocked,pending,'budget');
        }
        if (!result.ok) {
          const errText = `${result.error ?? ''} ${result.content ?? ''}`;
          const isUnknownCmd = /unknown-command|unknown command/i.test(errText);
          const rawCmd = result.failedCommand ?? (typeof call.args.command === 'string' ? call.args.command : '');
          const ns = rawCmd.includes('.') ? rawCmd.split('.')[0].toLowerCase() : '';
          if (isUnknownCmd && ns) {
            const nsKey = `unknown-ns:${ns}`;
            const nsCount = (this.failureCounts.get(nsKey) ?? 0) + 1;
            this.failureCounts.set(nsKey, nsCount);
            if (nsCount >= 2) {
              skipRest();
              return pause(`已暂停：连续 ${nsCount} 次调用不存在的 \`${ns}.*\` 命令，请先确认引擎可用命令后再继续。`, pending, 'repeated_failure');
            }
          }
          const key = budget ? operation : `${call.name}:${JSON.stringify(call.args)}`;
          const count = (this.failureCounts.get(key) ?? 0) + 1;
          this.failureCounts.set(key, count);
          if (count >= this.sameFailureLimit) {
            skipRest();
            return pause(`已暂停：工具 \`${call.name}\` 连续失败 ${count} 次（${result.error ?? result.content}）。`,pending,"repeated_failure");
          }
        } else {
          const commands=result.commands?.length ? result.commands : [String(call.args.command??'')];
          for(const command of commands) {
            if(command.includes('.')) this.failureCounts.delete('unknown-ns:'+command.split('.')[0].toLowerCase());
          }
          const key = budget ? operation : `${call.name}:${JSON.stringify(call.args)}`;
          this.failureCounts.delete(key);
        }
      }
    }

    return pause('已达到本轮 '+maxSteps+' 步上限',['核对当前成果与剩余要求'],'max_steps');
  }

  private async executeCall(
    call: ToolCall,
    def: ToolDefinition | undefined,
    signal?: AbortSignal,
  ): Promise<ToolResult> {
    if (!def) {
      return {
        callId: call.id,
        name: call.name,
        ok: false,
        content: `Unknown tool: ${call.name}`,
        error: `Unknown tool: ${call.name}`,
      };
    }

    const risk = def.risk ?? 'safe';
    this.onEvent?.({ type: 'tool_start', call, risk });

    if (risk === 'confirm' && this.confirmTool) {
      const approved = await this.confirmTool(call, def);
      if (!approved) {
        return {
          callId: call.id,
          name: call.name,
          ok: false,
          content: 'Declined by user.',
          error: 'Declined',
        };
      }
    }

    try {
      const outcome = await this.adapter.callTool(call.name, call.args, signal);
      return {
        callId: call.id,
        name: call.name,
        ...outcome,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        callId: call.id,
        name: call.name,
        ok: false,
        content: msg,
        error: msg,
      };
    }
  }
}
