import test from 'node:test';
import assert from 'node:assert/strict';
import {StudioReview,patchBox} from '../src/agent/studio-review.ts';
import {textHeight} from '../src/agent/adapters/sheet-grid.ts';
const report={name:'sheet',width:210,height:297,review:[],outside:[],boxes:[
  {id:1,kind:'MapFrame',x:0,y:0,w:150,h:200},
  {id:2,kind:'Legend',x:160,y:30,w:40,h:30},
  {id:3,kind:'Text',x:160,y:10,w:40,h:10}
]};
const snap=()=>({raw:'first',confirmed:true,epoch:1});
const patch={element:2,y:31};
test('quick never renders, standard deduplicates, only bounded patches preserve draft',async()=>{
  const review=new StudioReview();
  let calls=0;
  const render=async()=>{calls++;return 'image'};
  const signal=new AbortController().signal;
  review.begin('quick',signal,async()=>assert.fail());
  await review.inspect(report,snap,render);
  assert.equal(calls,0);
  review.begin('standard',signal,async()=> '可能遮挡');
  for(let i=0;i<2;i++)assert.match(await review.inspect(report,snap,render),/可能遮挡/);
  assert.equal(calls,1);
  assert.throws(()=>review.checkPatch({...snap(),raw:'new'},report,patch));
  review.checkPatch(snap(),report,patch);
  assert.equal(review.draft,'first');
  assert.throws(()=>review.checkPatch(snap(),report,patch));
});
test('stale, revoked, failed or interrupted review never returns model guidance',async()=>{
  for(const kind of ['edit','revoke','fail','stop']){
    const review=new StudioReview(),controller=new AbortController();
    const state=snap();
    review.begin('standard',controller.signal,async()=>{
      if(kind==='edit')state.raw='edit';
      if(kind==='revoke')review.cancel();
      if(kind==='fail')throw Error('timeout');
      if(kind==='stop')controller.abort();
      return 'move';
    });
    assert.match(await review.inspect(report,()=>state,async()=>'image'),/视觉未评/);
  }
});
test('refine allows two adjustments, rejects regression, arbitrary style and frame changes',async()=>{
  const review=new StudioReview();
  review.begin('refine',new AbortController().signal);
  for(const change of [{y:15},{x:202},{element:1},{color:'blue'},{h:-1}])
    assert.throws(()=>patchBox(report,{...patch,...change}));
  for(const raw of ['a','b']){
    const read=()=>({...snap(),raw});
    await review.inspect(report,read,async()=>'image');
    review.checkPatch(read(),report,patch);
  }
  assert.equal(review.draft,'a');
  assert.throws(()=>review.checkPatch({...snap(),raw:'b'},report,patch));
  assert.ok(textHeight('很长的图例正文'.repeat(6),40,11)>textHeight('图例',40,11));
});

test('image encoding for both protocols uses only the explicit review message',async()=>{
  const {DirectLlmTransport}=await import('../src/agent/transports/direct-llm.ts');
  for(const protocol of ['openai-compatible','anthropic']){
    const provider={protocol,baseUrl:'https://review.invalid/v1',requiresApiKey:false,apiKey:'',preset:'local-custom'};
    let recorded;
    const transport=new DirectLlmTransport(()=>({provider,modelId:'test-review'}),async(url,init)=>{
      recorded=JSON.parse(init.body);
      return Response.json(protocol==='anthropic'?{content:[{type:'text',text:'ok'}]}:{choices:[{message:{content:'ok'}}]});
    });
    const image='data:image/png;base64,AA==';
    const result=await transport.completeTurn({messages:[{role:'user',content:'check',
      attachments:[{kind:'image',dataUrl:image}]}],tools:[],hostContext:{summary:'private',state:{coordinates:[1,2]}}});
    assert.equal(result.content,'ok');
    assert.equal(recorded.messages.length,1);
    assert.doesNotMatch(JSON.stringify(recorded),/private|coordinates/);
    const parts=recorded.messages[0].content;
    if(protocol==='anthropic')assert.equal(parts.find(p=>p.type==='image').source.data,'AA==');
    else assert.equal(parts.find(p=>p.type==='image_url').image_url.url,image);
  }
});

test('P0-1: local-only preview does not block normal layout.update, patchBox blocks MapFrame overlap, failed patch does not consume quota',async()=>{
  const {RustGisStudioAdapter}=await import('../src/agent/adapters/rustgis-studio-adapter.ts');
  const wideReport={name:'L',width:297,height:210,outside:[],review:[],boxes:[
    {id:1,kind:'MapFrame',x:12,y:24,w:204,h:174},
    {id:2,kind:'Legend',x:222,y:24,w:63,h:60},
  ]};
  assert.throws(()=>patchBox(wideReport,{layout:'L',element:2,x:50,y:50}),/遮挡/);

  const proj={active_map:0,maps:[{layers:[]}],layouts:[{id:1,name:'L',width:297,height:210,elements:[
    {id:1,name:'Map Frame',x:12,y:24,w:204,h:174,kind:{MapFrame:{scale:5000000}}},
    {id:2,name:'Legend',x:222,y:24,w:63,h:60,kind:{Legend:{title:'图例'}}},
  ]}]};
  let failOnce=false;
  const bridge={
    status:'ready',capability:'route-b-full',
    getProjectSnapshot:()=>({project:proj,raw:JSON.stringify(proj),revision:1,epoch:1,confirmed:true}),
    runCommand:async(cmd,params)=>{
      if(failOnce){failOnce=false;throw Error('engine rejected');}
      if(cmd==='layout.update'&&params.y!==undefined)proj.layouts[0].elements[1].y=params.y;
      return {};
    },
    waitForProject:async()=>{},
    preview:async()=>'data:image/png;base64,AA==',
  };
  const adapter=new RustGisStudioAdapter(bridge);
  adapter.review.begin('standard',new AbortController().signal);
  assert.equal((await adapter.callTool('inspect_layout',{layout:'L'})).ok,true);
  assert.equal((await adapter.callTool('run_rustgis_command',{command:'layout.update',params:{layout:'L',element:2,title:'新图例'}})).ok,true);
  assert.equal((await adapter.callTool('run_rustgis_command',{command:'layout.update',params:{layout:'L',element:1,scale:3000000}})).ok,true);

  adapter.review.begin('standard',new AbortController().signal,async()=>'指北针略高，下移 1mm');
  assert.equal((await adapter.callTool('inspect_layout',{layout:'L'})).ok,true);
  failOnce=true;
  assert.equal((await adapter.callTool('run_rustgis_command',{command:'layout.update',params:{layout:'L',element:2,y:30}})).ok,false);
  assert.equal((await adapter.callTool('run_rustgis_command',{command:'layout.update',params:{layout:'L',element:2,y:31}})).ok,true);

  // Stage C: visual review allows MapFrame center/scale view adjustment while still blocking MapFrame x/y/w/h resize/move.
  const viewPatched=patchBox(wideReport,{layout:'L',element:1,center:[95,32],scale:75000000});
  assert.deepEqual(viewPatched.center,[95,32]);
  assert.equal(viewPatched.scale,75000000);
  assert.throws(()=>patchBox(wideReport,{layout:'L',element:1,x:20}),/视野微调/);
  assert.throws(()=>patchBox(wideReport,{layout:'L',element:1,center:[200,10]}),/center/);
  assert.throws(()=>patchBox(wideReport,{layout:'L',element:1,scale:-10}),/scale/);
});
