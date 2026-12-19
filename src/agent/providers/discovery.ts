import { snapshot } from './catalog-snapshot.ts';
import { getProviderState, updateProviderState, type ModelEntry, type ProviderProfile } from './registry.ts';
import { testProviderConnection, type ConnectionTestResult } from './client.ts';

type Metadata = Pick<ModelEntry, 'context' | 'tools' | 'input' | 'output'>;
type Catalog = Record<string, Record<string, Metadata>>;
const presetAliases: Record<string,string> = { gemini:'google', dashscope:'alibaba', zhipu:'zhipuai' };
let catalog: Catalog = snapshot;
let freshUntil = 0;
let loading: Promise<void> | undefined;

// Download public metadata separately. No model identifiers or provider keys are sent.
async function loadMetadata() {
  if (Date.now() < freshUntil) return;
  if (!loading) loading = (async () => {
    const response = await fetch('https://models.dev/api.json', {
      credentials:'omit', referrerPolicy:'no-referrer', signal:AbortSignal.timeout(4000)
    });
    if (!response.ok) throw Error('catalog unavailable');
    const data = await response.json();
    const next: Catalog = Object.create(null);
    for (const [vendor, spec] of Object.entries<any>(data)) {
      next[vendor] = Object.create(null);
      for (const [id, m] of Object.entries<any>(spec.models ?? {})) {
        const meta: Metadata = {};
        if (Number.isFinite(m.limit?.context)) meta.context=m.limit.context;
        if (typeof m.tool_call==='boolean') meta.tools=m.tool_call;
        if (Number.isFinite(m.cost?.input)) meta.input=m.cost.input;
        if (Number.isFinite(m.cost?.output)) meta.output=m.cost.output;
        next[vendor][id]=meta;
      }
    }
    catalog = next;
    freshUntil = Date.now() + 86400000;
  })().catch(()=>{freshUntil=Date.now()+300000;}).finally(()=>{loading=undefined;});
  await loading;
}

export function parseModelSpec(value:string):ModelEntry {
  const [id, size, ...extra] = value.trim().split('=');
  if (!id || extra.length || (size!==undefined && !/^[1-9]\d*[km]?$/i.test(size))) {
    throw Error('请输入模型 ID 或 model-id=200k');
  }
  const contextOverride = size ? parseInt(size,10)*(/m$/i.test(size)?1000000:/k$/i.test(size)?1000:1) : undefined;
  if (contextOverride && !Number.isSafeInteger(contextOverride)) throw Error('上下文长度过大');
  return {id, manual:true, contextOverride};
}

// Explicit updates only. Credentials are never part of a portable declaration.
export function parseOverrides(value:string, p:ProviderProfile):Partial<ProviderProfile> {
  const patch:Partial<ProviderProfile>={};
  const models=new Map(p.models.map(m=>[m.id,m]));
  for(const part of value.trim().split(/\s+/).filter(Boolean)){
    const [key,raw] = part.split('=',2);
    if(!raw || part.split('=').length!==2) throw Error('请按 名称=值 填写，用空格或换行分隔');
    if(['url','models','anthropic'].includes(key)){
      if (key==='anthropic' && ['true','false'].includes(raw)){
        patch.protocol=raw==='true'?'anthropic':'openai-compatible';
        continue;
      }
      let url:URL;
      try { url=new URL(raw); } catch { throw Error('请填写完整的服务地址'); }
      if(!['https:','http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash){
        throw Error('仅支持不含凭证、查询或锚点的 HTTP(S) 地址');
      }
      if(key==='models')patch.modelsUrl=raw;
      else{
        patch.baseUrl=raw;
        if(key==='anthropic')patch.protocol='anthropic';
        if(!patch.modelsUrl)patch.modelsUrl=undefined;
      }
    }else if(key==='include')patch.include=raw;
    else if(key==='refresh'){
      if(!['0','15','60','1440'].includes(raw))throw Error('刷新间隔可选 0、15、60、1440 分钟');
      patch.refreshMinutes=Number(raw);
    }else{
      const entry=parseModelSpec(part);
      models.set(entry.id,{...models.get(entry.id),...entry});
      patch.models=Array.from(models.values());
    }
  }
  return patch;
}

export function included(id:string, include='') {
  const rules=include.toLowerCase().split(/[,，\s]+/).filter(Boolean);
  const name=id.toLowerCase();
  return !rules.length || rules.some(rule=>rule.endsWith('*')?name.startsWith(rule.slice(0,-1)):name===rule);
}

export function mergeCatalog(p:ProviderProfile, remote:ModelEntry[], active='') {
  const cached = new Map(p.models.map(m=>[m.id,m]));
  const next = new Map<string,ModelEntry>();
  for (const m of remote.length ? remote : p.models) {
    if (included(m.id,p.include)) next.set(m.id,m);
  }
  for (const m of p.models) {
    if ((m.manual || m.id===active) && !next.has(m.id)) next.set(m.id,m);
  }
  const vendor = presetAliases[p.preset] ?? p.preset;
  return Array.from(next.values(),m=>{
    const old=cached.get(m.id);
    const meta = catalog[vendor]?.[m.id] ?? (snapshot as Catalog)[vendor]?.[m.id];
    return {...old,...m,...meta,contextOverride:old?.contextOverride ?? m.contextOverride};
  });
}

export function modelCaption(m: ModelEntry, locale: 'zh' | 'en' = 'zh') {
  const tokens=m.contextOverride??m.context;
  const en = locale === 'en';
  return [
    tokens && (tokens>=1000?Math.round(tokens/1000)+'K':tokens)+(en?' context':' 上下文'),
    m.tools===true?(en?'Tools':'工具调用'):m.tools===false?(en?'Chat only':'仅对话'):null,
    m.input!=null && m.output!=null ? '$'+m.input+' / $'+m.output+(en?' per 1M tokens':' 每百万 token') : null,
    m.manual?(en?'Manual':'手动'):null
  ].filter(Boolean).join(' · ');
}

export function sameConnection(a: ProviderProfile, b: ProviderProfile) {
  return a.id === b.id && a.apiKey === b.apiKey && a.baseUrl === b.baseUrl &&
    a.modelsUrl === b.modelsUrl && a.protocol === b.protocol && a.enabled === b.enabled &&
    a.requiresApiKey === b.requiresApiKey;
}

const running = new Map<string, { profile: ProviderProfile; job: Promise<ConnectionTestResult> }>();
const attempted=new Map<string,number>();
export function discover(p:ProviderProfile) {
  const previous=running.get(p.id);
  if (previous && sameConnection(previous.profile, p)) return previous.job;
  attempted.set(p.id,Date.now());
  const job: Promise<ConnectionTestResult>=(async()=>{
    const result=await testProviderConnection(p,AbortSignal.timeout(15000));
    if(result.ok && result.models?.length && Date.now()>=freshUntil) {
      void loadMetadata().then(()=>{
        updateProviderState(prev=>({...prev,providers:prev.providers.map(current=>
          sameConnection(current,p) ? {...current,models:mergeCatalog(current,current.models,prev.activeProviderId===p.id?prev.activeModelId:'')} : current
        )}));
      });
    }
    updateProviderState(prev=>({...prev,providers:prev.providers.map(current=>{
      if (!sameConnection(current, p) || running.get(p.id)?.job !== job) return current;
      if(!result.ok)return {...current,healthStatus:'error' as const};
      return {...current,models:mergeCatalog(current,result.models??[],prev.activeProviderId===p.id?prev.activeModelId:''),
        healthStatus:'ok' as const,lastLatencyMs:result.latencyMs,lastFetchedAt:Date.now()};
    })}));
    return result;
  })().finally(() => {
    if (running.get(p.id)?.job === job) running.delete(p.id);
  });
  running.set(p.id,{profile:p,job});
  return job;
}

export function checkDiscovery(now=Date.now()) {
  for(const p of getProviderState().providers){
    if(!p.enabled || !p.refreshMinutes || p.refreshMinutes<5 || (p.requiresApiKey&&!p.apiKey)) continue;
    const last=Math.max(attempted.get(p.id)??0,p.lastFetchedAt??0);
    if(now-last>=p.refreshMinutes*60000) void discover(p);
  }
}
