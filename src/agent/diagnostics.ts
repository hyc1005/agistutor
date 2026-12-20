import type { SharedChatItem } from './session-store';

export function failureKind(text='') {
  if (/unknown projection/i.test(text)) return 'projection';
  if (/unknown.command|unknown tool/i.test(text)) return 'unsupported';
  if (/超时|timeout|timed out/i.test(text)) return 'timeout';
  if (/network|failed to fetch|连接失败/i.test(text)) return 'network';
  if (/缺少|必填|参数|invalid param/i.test(text)) return 'arguments';
  if (/预算|上限/.test(text)) return 'budget';
  return 'unknown';
}

export function describeFailure(text:string,english:boolean) {
  const messages={
    projection:['引擎不识别投影名称，请核对当前版本的投影列表。','Unknown projection. Check the available presets.'],
    unsupported:['当前引擎未识别该命令，请核对命令名称。','Command not recognized. Check the command list.'],
    timeout:['未及时收到确认，请先核对画布再重试。','Confirmation timed out. Check the canvas before retrying.'],
    network:['连接未成功，请检查网络和服务地址。','Connection failed. Check the network and endpoint.'],
    arguments:['参数可能缺失或格式不符，请展开查看。','Missing or invalid arguments. Expand for details.'],
    budget:['本轮达到执行限制，已有修改保留。','Execution limit reached. Existing edits were kept.'],
    unknown:['操作未完成，展开查看错误详情。','Operation failed. Expand for details.']
  };
  return messages[failureKind(text)][english?1:0];
}

// No raw messages, arguments, results, filenames, headers or reasoning in shared reports.
export function diagnosticReport(items:SharedChatItem[],scope:'turn'|'session',sessionId:string) {
  const start=scope==='turn'?Math.max(0,items.findLastIndex(item=>item.kind==='user')):0;
  let turn=0;
  return {version:1,sessionId,scope,exportedAt:new Date().toISOString(),
    events:items.slice(start).map(item=>{
      if(item.kind==='user') turn++;
      const trace=item.toolTrace;
      const usage=item.usage;
      const commands=trace?.commands?.map(c=>/^[a-z]+(?:\.[A-Za-z0-9]+)+$/.test(c)?c:'unknown');
      return {
        turn,kind:item.kind,
        timing:item.timing && {
          model:/^(?!oc_sk_|sk-)[a-zA-Z0-9._:/-]{1,96}$/.test(item.timing.model)?item.timing.model:'custom',
          ...(item.timing.mode&&['quick','standard','refine'].includes(item.timing.mode)?{mode:item.timing.mode}:{}),
          ...(Number.isFinite(item.timing.reviewMs)?{reviewMs:item.timing.reviewMs}:{}),
          elapsedMs:item.timing.elapsedMs,status:item.timing.status
        },
        tool:trace && /^[a-z_]{1,64}$/.test(trace.name)?trace.name:undefined,
        commands,status:trace?.waiting?'waiting':trace?.status,
        failure:trace?.status==='error'||item.isError?failureKind(trace?.resultText??item.text):undefined,
        startedAt:trace?.startedAt,finishedAt:trace?.finishedAt,recovered:trace?.recovered,
        silentUsage:item.silentUsage?.map(u=>({input:u.promptTokens,output:u.completionTokens,cached:u.cachedTokens,ms:u.latencyMs})),
        usage:usage && {input:usage.promptTokens,output:usage.completionTokens,cached:usage.cachedTokens,ms:usage.latencyMs}
      };
    })
  };
}
