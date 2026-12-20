const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
const size=v=>Buffer.byteLength(JSON.stringify(v??[]));
function callKey(name,raw){
  try{
    const args=JSON.parse(raw);
    if(!args||typeof args!=='object'||Array.isArray(args))return;
    return JSON.stringify([name,Object.keys(args).sort().map(k=>[k,args[k]])]);
  }catch{return}
}

// Classify native calls in memory. Never persist arguments, names supplied by
// the model outside the schema, or hashes of potentially private field values.
function category(name,raw){
  if(['inspect_project','inspect_layer_data','inspect_layout','list_engine_commands'].includes(name))return 'read';
  if(name==='publish_map'||name==='apply_publication_layout')return 'publication';
  if(['highlight_features','edit_layer_style','apply_thematic_map'].includes(name))return 'style';
  if(!['run_rustgis_batch','run_rustgis_command'].includes(name))return 'other';
  try{
    const args=JSON.parse(raw);
    const commands=name==='run_rustgis_batch'?args.steps.map(s=>s.command):[args.command];
    if(commands.some(c=>['layout.export','share.exportMap'].includes(c)))return 'export';
    if(commands.some(c=>/^layout\./.test(c)))return 'layout';
    if(commands.some(c=>/^labels\./.test(c)))return 'labels';
    if(commands.some(c=>/^layer\.(color|classStyle|symbology)$/.test(c)))return 'style';
  }catch{return 'unknown'}
  return 'native';
}
export function measure(payload,body){
  const bytes={schema:size(payload.tools),system:0,tool:0,user:0,assistant:0};
  for(const m of payload.messages){
    if(['system','tool','user','assistant'].includes(m.role))bytes[m.role]+=size(m);
  }
  const allowed=new Set(payload.tools?.map(t=>t.function?.name));
  const calls=new Map(),prior=new Set();
  for(const m of payload.messages){
    for(const c of m.tool_calls??[]){
      const key=callKey(c.function?.name,c.function?.arguments);
      if(key)prior.add(key);
    }
  }
  let usage=null,reasoning=null;
  for(const line of body.split('\n')){
    if(!/^data:\s*\{/.test(line))continue;
    let packet;
    try{packet=JSON.parse(line.slice(5))}catch{continue}
    const u=packet.usage;
    if(u){
      usage=[u.prompt_tokens,u.completion_tokens,u.prompt_tokens_details?.cached_tokens??u.prompt_cache_hit_tokens].map(count);
      reasoning=count(u.completion_tokens_details?.reasoning_tokens);
    }
    for(const call of packet.choices?.[0]?.delta?.tool_calls??[]){
      const i=call.index??0;
      const c=calls.get(i)??{name:'',raw:''};
      c.name+=call.function?.name??'';
      c.raw+=call.function?.arguments??'';
      calls.set(i,c);
    }
  }
  const tools=[],stages=[];
  let repeatedCalls=0;
  for(const {name,raw} of calls.values()){
    const key=callKey(name,raw);
    if(key&&prior.has(key))repeatedCalls++;
    if(key)prior.add(key);
    tools.push(allowed.has(name)?name:'unknown');
    stages.push(category(name,raw));
  }
  return {bytes,usage,reasoning,tools,stages,repeatedCalls};
}
