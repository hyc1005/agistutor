import type { SharedChatItem } from './session-store';

export function failureKind(text='') {
  if (/unknown projection/i.test(text)) return 'projection';
  if (/unknown.command|unknown tool/i.test(text)) return 'unsupported';
  if (/cors|跨域/i.test(text)) return 'cors';
  if (/鉴权|api key|http 401|http 403|unauthorized/i.test(text)) return 'auth';
  if (/限流|http 429|rate limit|余额不足|http 402/i.test(text)) return 'rate_limit';
  if (/预算|上限|达到.*限制|max\w*\s*(?:requests?|steps?|turns?)|(?:request|step|session|turn)\s+limit|reached.*limit/i.test(text)) return 'budget';
  if (/缺少|必填|参数|invalid param|is required|requires\s+create|only\s+unique\s+values|missing\s+(?:required|parameter|argument)/i.test(text)) return 'arguments';
  if (/超时|timeout|timed out/i.test(text)) return 'timeout';
  if (/network|failed to fetch|连接失败|无法连接/i.test(text)) return 'network';
  return 'unknown';
}

export function describeFailure(text:string,english:boolean) {
  const messages={
    projection:['引擎不识别投影名称，请核对当前版本的投影列表。','Unknown projection. Check the available presets.'],
    unsupported:['当前引擎未识别该命令，请核对命令名称。','Command not recognized. Check the command list.'],
    cors:['目标接口被浏览器跨域（CORS）拦截。GitHub Pages 静态部署需使用支持浏览器直连的服务商（如 DeepSeek、OpenRouter），或在本地开发模式通过代理使用。','Blocked by browser CORS policy. On static hosting, use a browser-accessible provider (DeepSeek, OpenRouter) or run locally with the dev proxy.'],
    auth:['接口鉴权失败，请检查模型设置中的 API Key 或模型权限。','Authentication failed. Check your API key and model permissions in Settings.'],
    rate_limit:['请求触发限流或额度不足，请稍后重试或切换其他模型。','Rate limited or insufficient balance. Retry later or switch models.'],
    timeout:['未及时收到确认，请先核对画布再重试。','Confirmation timed out. Check the canvas before retrying.'],
    network:['连接未成功，请检查网络和服务地址。','Connection failed. Check the network and endpoint.'],
    arguments:['参数可能缺失或格式不符，请展开查看。','Missing or invalid arguments. Expand for details.'],
    budget:['本轮达到单会话执行或请求上限，已有修改保留。','Session execution or request limit reached. Existing edits were kept.'],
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
