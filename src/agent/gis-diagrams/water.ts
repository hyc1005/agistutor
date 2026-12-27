// Only closed vocabularies reach geometry. Each object kind is its unique ID.
export const focuses = ['river','cycle','cloud','cover','urban','paths'] as const;
export type Focus = typeof focuses[number];
export type Head = 'higher'|'equal'|'lower';
export type Scene = {version:1; focus:Focus; objects:string[]; relations:string[]; head?:Head; hard?:number};
const recipes: Record<Focus,string[]> = {
  paths:['cloud-slope','slope-river'],
  river:['aquifer-river'],
  cycle:['sea-cloud','cloud-slope','slope-sea','slope-aquifer','aquifer-sea','tree-cloud'],
  cloud:['air-droplets','droplets-rain'],
  cover:['rain-tree','rain-soil','tree-air'],
  urban:['rain-paving','rain-soil']
};
const extras:Record<Focus,string[]> = {
  paths:[],
  river:['rain-soil','soil-aquifer'],cycle:[],cloud:[],cover:[],urban:[]
};
export function recipe(focus:Focus, relations=recipes[focus]):Scene {
  return {version:1,focus,relations:[...relations],objects:[...new Set(relations.flatMap(e=>e.split('-')))]};
}
function boundedList(x:unknown):x is string[]{
  return Array.isArray(x)&&x.length<=12&&x.every(k=>typeof k==='string'&&k.length<=32)&&new Set(x).size===x.length;
}
export function readScene(input:unknown):Scene|undefined {
  if(!input||typeof input!=='object'||Array.isArray(input)) return;
  const s=input as Scene;
  const {version,focus,objects,relations,head,hard}=s;
  if(version!==1||!focuses.includes(focus)||!boundedList(objects)||!boundedList(relations)) return;
  if(Object.keys(s).some(k=>!['version','focus','objects','relations','head','hard'].includes(k)))return;
  if(head!==undefined&&(focus!=='river'||!['higher','lower','equal'].includes(head))) return;
  if(hard!==undefined&&(focus!=='urban'||!Number.isInteger(hard)||hard<0||hard>100))return;
  const required=recipes[focus];
  if(focus==='paths'){
    if(!relations.length||relations.some(e=>!links.includes(e)))return;
    const connected=new Set([objects[0]]);
    for(let i=0;i<objects.length;i++)for(const edge of relations){
      const [a,b]=edge.split('-');
      if(connected.has(a)||connected.has(b)){connected.add(a);connected.add(b)}
    }
    if(objects.some(k=>!connected.has(k)))return;
  }else if(required.some(e=>!relations.includes(e))||relations.some(e=>!required.includes(e)&&!extras[focus].includes(e)))return;
  const normalized=recipe(focus,relations);
  if(objects.length!==normalized.objects.length||objects.some(o=>!normalized.objects.includes(o)))return;
  return {...normalized,...(focus==='river'?{head:head??'higher'}:{}),...(focus==='urban'?{hard:hard??20}:{})};
}

export function currentHard(diagram?:{water?:Scene;lastHard?:number}){
  const scene=readScene(diagram?.water);
  if(scene?.focus!=='urban')return;
  const last=diagram?.lastHard;
  return last!==undefined&&Number.isInteger(last)&&last>=0&&last<=100?last:scene.hard;
}

// Coordinates refer to the 320 × 236 section, positive y down.
export type Edge = [number,number,number,number];
export function exchanges(head:Head):Edge[]{
  if(head==='equal')return [];
  return [0,1].map(side=>{
    const bank=side?280:40, bed=side?171:149;
    return head==='higher'?[bank,143,bed,119]:[bed,119,bank,164];
  });
}
export function validExchange(head:Head,edges:Edge[]){
  if(head==='equal')return edges.length===0;
  return edges.length===2&&edges.every((edge,i)=>{
    const [x,y,u,v]=head==='higher'?edge:[edge[2],edge[3],edge[0],edge[1]];
    return (i===0?x>10&&x<90&&u>=145&&u<160:x>230&&x<310&&u>160&&u<=175)
      &&y>(head==='higher'?108:150)&&y<188&&v>=110&&v<=126;
  });
}

const label=(x:number,y:number,t:string)=>`<text x="${x}" y="${y}" text-anchor="middle" class="t">${t}</text>`;
const arrow=(d:string,vapor=false)=>`<path d="${d}" fill="none" stroke="var(--ink)" stroke-width="1.9" ${vapor?'stroke-dasharray="5 4"':''} marker-end="url(#agis-arrow)"/>`;
const layer=(d:string,fill:string,opacity=1)=>`<path d="${d}" fill="${fill}" opacity="${opacity}"/>`;
const sea='url(#agis-grad-water)', earth='url(#agis-grad-ochre)';
function valley(scene:Scene,head:Head){
  const bank={higher:66,lower:150,equal:104}[head];
  const edges=exchanges(head);
  if(!validExchange(head,edges))throw Error('invalid exchange');
  const bed='M0 42L105 70 130 104L150 130H170L190 104L215 70 320 42';
  const table='M0 '+bank+'L130 104H190L320 '+bank;
  return layer(bed+'V208H0Z',earth,.43)+layer(bed+'V208H0Z','url(#agis-pat-sandstone)',.6)+
    layer(table+'V208H0Z',sea,.53)+
    '<path d="'+table+'" fill="none" stroke="var(--accent)" stroke-width="2"/>'+
    layer('M130 104H190L170 130H150Z',sea)+
    stroke('M0 42L105 70 130 104M190 104L215 70 320 42','#769663',3)+
    tree(72,61,.39)+tree(91,66,.28)+tree(227,67,.34)+tree(305,46,.37)+
    stroke('M139 110h15m6 4h16m-27 5h9','#c3e9f7',1.4)+
    layer('M0 192Q160 204 320 192V211H0Z','url(#agis-pat-shale)')+
    label(160,87,'河流')+label(160,178,'饱和含水层')+
    label(254,25,'潜水面')+'<path d="M253 31L281 '+(bank+(104-bank)*39/130)+'" stroke="var(--ink)" fill="none"/>'+
    edges.map(([x,y,u,v])=>arrow('M'+x+' '+y+'L'+u+' '+v)).join('')+
    (scene.relations.includes('rain-soil')?label(47,20,'降雨')+arrow('M47 26V54'):'')+
    (scene.relations.includes('soil-aquifer')?arrow('M83 66V'+(bank+(104-bank)*83/130+5)):'')+
    label(160,230,head==='higher'?'两岸水头较高，河流得水':head==='lower'?'河水位较高，补给两岸':'水头相等，无净交换');
}
export function waterPlate(s:Scene){
  if(s.focus==='paths')return network(s);
  if(s.focus==='cycle')return panels([overview(false),overview(true)],['沿坡回海','经地下回海']);
  if(s.focus==='cloud')return panels([0,1,2].map(warm),['凝结','碰并','下落']);
  if(s.focus==='cover')return panels([canopy(false),canopy(true)],['降雨时','雨后']);
  if(s.focus==='urban')return '<p>同一场雨，硬化面积占比 '+s.hard+'%。比较地表径流和入渗。</p>';
  const views:Head[]=[s.head??'higher','higher','equal','lower'];
  const order=[...new Set(views)];
  return panels(order.map(head=>valley(s,head)),order.map(head=>({higher:'两岸水头高',equal:'水头相等',lower:'河水位高'})[head]));
}
function panels(frames:string[],names:string[]){
  return '<style>.river-plate{max-width:500px;margin:auto}.steps{display:flex;justify-content:center;gap:6px}.steps button{font-size:14px;color:var(--muted);background:none;border:none;padding:6px 3px;cursor:pointer}.steps [aria-pressed=true]{color:var(--accent);border-bottom:2px solid}</style>'+
    '<div class="river-plate"><svg width="100%" viewBox="0 0 320 236" role="img" aria-label="水流路径">'+
    frames.map((f,i)=>'<g data-frame="'+i+'" style="display:'+(i?'none':'inline')+'">'+f+'</g>').join('')+
    '</svg><div class="steps">'+names.map((n,i)=>'<button type="button" aria-pressed="'+(!i)+'">'+n+'</button>').join('')+
    '</div></div><script>const steps=document.querySelectorAll(".steps button");steps.forEach((b,i)=>b.onclick=()=>{steps.forEach((a,j)=>a.setAttribute("aria-pressed",String(i===j)));document.querySelectorAll("[data-frame]").forEach((g,j)=>g.style.display=i===j?"inline":"none");window.dispatchEvent(new Event("resize"))})</script>';
}
const stroke=(d:string,color:string,width=1,opacity=1)=>
  `<path d="${d}" stroke="${color}" stroke-width="${width}" opacity="${opacity}" fill="none" stroke-linecap="round"/>`;
const cloud=(x:number,y:number,size=1)=>`<g transform="translate(${x} ${y}) scale(${size})">
  ${layer('M-46 -4Q-51 -18 -34 -19Q-28 -33 -16 -28C-7 -48 19 -42 22 -27Q39 -30 38 -15Q51 -14 45 -3Q34 3 5 0Q-28 3 -46 -4Z',sea,.32)}
  ${layer('M-45 -5Q-34 -6 -29 -12Q-19 -9 -12 -18Q-2 -14 8 -19Q15 -8 25 -12Q32 -6 46 -6Q39 2 8 0Q-28 3 -45 -5Z',sea,.4)}
  ${stroke('M-34 -19Q-28 -33 -16 -28C-7 -48 19 -42 22 -27','#7baaca',1.4)}</g>`;
function tree(x:number,y:number,size=1){
  return `<g transform="translate(${x} ${y}) scale(${size})">
    ${layer('M-5 0Q-1 -6 -2 -33L-20 -54L-1 -38L2 -68L3 -43L21 -59L3 -37Q1 -8 6 0Z','#926c4b')}
    ${layer('M-19 -30Q-31 -28 -30 -40Q-42 -49 -29 -57Q-29 -70 -15 -68Q-4 -88 11 -74Q26 -76 25 -62Q42 -53 31 -43Q31 -30 17 -32Q8 -24 -1 -31Q-11 -25 -19 -30Z','#347761')}
    ${layer('M-30 -47Q-39 -56 -27 -60Q-25 -72 -15 -68Q-5 -85 10 -74Q22 -75 22 -65Q10 -66 9 -57Q-5 -60 -11 -48Q-24 -53 -30 -47Z','#77a673')}
    ${stroke('M0 -24L1 -55M0 -37L-18 -50M1 -42L16 -55','#cfdbad',1.3,.64)}
  </g>`;
}
function overview(deep:boolean){
  // Both flow paths start at the rain landing point. All surface segments descend.
  const slope='M92 178L118 168L152 158L174 140L200 130L222 109L234 102L251 115L261 115L285 136L320 145';
  const soil=slope+'V211H92Z';
  const runoff='M222 109L200 130L174 140L152 158L118 168L92 178';
  return layer('M0 155L41 132L69 142L115 108L133 117L154 105L193 139L246 130L295 110L320 121V178H0Z','#739891',.17)+
    layer(soil,earth,.68)+layer(soil,'url(#agis-pat-sandstone)',.58)+
    layer('M92 178L320 160V211H92Z',sea,.36)+
    layer('M0 178H92V211H0Z',sea,.66)+
    stroke('M3 184h18m9 -3h14m19 5h17m-69 9h12m41 5h21','#def4ff',1.3,.86)+
    stroke(slope,'#6d946a',3)+tree(261,115,.24)+tree(282,134,.44)+tree(302,140,.33)+
    cloud(226,55)+stroke('M200 62l-3 8m13 -6l-4 10m27 -14l-4 12m14 3l-4 11m-28 -2l-5 14m25 -16l-4 10','#659fc6',1.7)+
    arrow('M36 176Q8 47 80 43',true)+arrow('M92 43H174',true)+label(123,29,'水汽输送')+
    label(56,106,'蒸发')+label(226,44,'凝结')+arrow('M222 58V109')+label(181,87,'降水')+
    arrow('M285 100Q318 56 273 41',true)+label(269,81,'蒸腾')+label(43,201,'海洋')+
    (deep?arrow('M222 109V182')+arrow('M211 188L85 193')+label(250,154,'入渗')+label(257,198,'地下水'):
    stroke(runoff,'var(--panel)',5)+arrow(runoff)+label(133,137,'径流'))+
    label(160,231,deep?'部分入渗水下渗补给地下水':'地表水沿坡流向低处');
}
function droplet(x:number,y:number,r:number){
  return `<g transform="translate(${x} ${y}) scale(${r})">
    <circle r="1" fill="url(#agis-grad-water)" stroke="#72bbda" stroke-width=".08"/>
    <circle cx="-.32" cy="-.38" r=".22" fill="#ecfbff" opacity=".84"/></g>`;
}
function warm(stage:number){
  const stages=[
    [[143,74,4],[163,53,5],[185,79,7],[229,49,4],[242,89,5],[154,129,6],[205,135,4],[224,112,7],[197,46,3],[253,120,3],[169,98,4]],
    [[151,67,6],[231,57,12],[244,100,4],[154,115,3],[193,128,14]],
    [[152,75,4],[194,58,17],[237,86,5],[159,121,3],[229,131,4]]
  ];
  const action=stage===1?arrow('M158 76L182 112')+arrow('M224 71L202 111'):
    stage===2?arrow('M194 80V161')+arrow('M217 115V96',true):'';
  return layer('M12 171Q29 121 17 91T55 31L78 45Q49 92 73 126L80 171Z',sea,.1)+
    cloud(50,84,.82)+stroke('M84 64L133 40M84 79L128 135','var(--muted)',1,.5)+
    arrow('M43 168Q68 135 44 101T46 40',true)+label(47,26,'冷却')+label(47,193,'湿空气')+
    '<circle cx="194" cy="98" r="74" fill="url(#agis-grad-water)" fill-opacity=".12" stroke="#82a8bc"/>'+
    stages[stage].map(([x,y,r])=>droplet(x,y,r)).join('')+action+
    label(194,16,'暖云放大 · 非等比例')+label(199,193,['凝结核上形成小云滴','大小云滴碰并','下落速度超过上升气流'][stage])+
    label(160,228,['湿空气冷却至饱和，水汽可凝结','碰并后，部分云滴长得更大','雨滴在途中也可能完全蒸发'][stage]);
}
function canopy(after:boolean){
  // Identical rain tracks on both plots. A wider canopy intercepts the outer tracks too.
  return [0,160].map((offset,i)=>{
    const dense=i===0;
    const crown=dense?1.86:.73;
    const tracks=[12,42,80,118,148].map((x,j)=>{
      const hit=j===2||(dense&&(j===1||j===3));
      const y=j===2?69:hit?84:162;
      return arrow('M'+x+' 26V'+y)+(hit?droplet(x,y+3,3.5):stroke('M'+(x-4)+' 161l-3 -4m11 4l4 -4','#6caccb',1.5));
    }).join('');
    return `<g transform="translate(${offset} 0)">`+
      layer('M3 163H157V198H3Z',earth,.56)+layer('M3 163H157V198H3Z','url(#agis-pat-sandstone)',.6)+
      stroke('M4 163H156','#739962',3)+stroke('M80 163l-19 14 -8 1m27 -15l16 10 16 3m-32 -13v16','#966f4a',1.5,.6)+
      `<g transform="translate(80 163) scale(${crown} 1.22)">${tree(0,0)}</g>`+
      label(80,193,dense?'宽树冠':'窄树冠')+
      (after?arrow('M80 67Q95 43 80 20',true)+label(120,46,'蒸腾'):
        tracks+label(80,15,dense?'冠层截留':'更多雨直达地面'))+
      '</g>';
  }).join('')+label(160,227,after?'蒸腾还受土壤水分等条件影响':'同一场雨，比较雨滴先落在哪里');
}

export const waterText:Record<Focus,[string,string]>={
  paths:['水从哪里来，又流向哪里？','沿箭头追踪水的去向。地下水流向河流的路径仅适用于含水层向河流补给时。'],
  cycle:['一场雨，怎样回到海洋？','切换两条回路。实线表示液态水，虚线表示水汽。'],
  cloud:['云里有水，为什么还没下雨？','暖云中，小云滴要继续长大才容易落下，到达地面才算地面降水。'],
  river:['河流和地下水，谁补给谁？','河床连通时，水从水头高处流向低处。切换两岸水头，观察箭头。'],
  cover:['树冠变窄，雨先落在哪里？','树冠越窄，雨滴越容易直接落地。箭头只示路径，不能用条数推算水量。'],
  urban:['地面硬化后，雨去了哪里？','不透水地面减少入渗机会。径流深不等于街面积水深度。']
};

// Compose a downhill transect from a directed path or branching graph.
// No arbitrary labels, coordinates, script or SVG are accepted.
const positions = {
  cloud:[46,34,'云'],tree:[46,98,'树冠'],soil:[46,163,'土壤'],
  slope:[161,98,'坡面'],aquifer:[161,205,'含水层'],river:[269,151,'河流'],
  air:[269,34,'大气']
} as const;
type NodeId=keyof typeof positions;
const transfers:Record<string,string>={
  'cloud-tree':'降雨','cloud-slope':'降雨','tree-soil':'滴落','soil-aquifer':'下渗',
  'slope-river':'径流','aquifer-river':'补给','river-air':'蒸发'
};
export const links=Object.keys(transfers);
function network(s:Scene){
  const nodes=s.objects as NodeId[];
  const edges=s.relations.map(key=>{
    const [a,b]=key.split('-') as NodeId[];
    const [x,y]=positions[a], [u,v]=positions[b];
    const dx=u-x,dy=v-y;
    const trim=Math.min(27/Math.abs(dx),17/Math.abs(dy));
    const d='M'+(x+dx*trim)+' '+(y+dy*trim)+'L'+(u-dx*trim)+' '+(v-dy*trim);
    const vertical=dx===0;
    if(key==='river-air')return arrow(d,true)+label(296,94,'蒸发');
    if(key==='cloud-slope')return arrow(d)+label(133,51,'降雨');
    return arrow(d,b==='air')+label((x+u)/2+(vertical?(x>220?-31:32):0),(y+v)/2+(vertical?5:dy<0?22:-15),transfers[key]);
  });
  return panels([label(168,18,'路径示意 · 非空间比例')+edges.join('')+nodes.map(n=>{
    const [x,y,name]=positions[n];
    const symbol:Record<NodeId,string>={
      cloud:cloud(0,10,.55),
      air:stroke('M-24 -9h39q12 0 7 -6M-19 10h34m-36 4h15','#79a6bc',1.6),
      tree:tree(0,17,.44),
      slope:layer('M-27 12L-8 -12L3 -7L13 -9L27 12Z',earth,.73),
      soil:layer('M-25 -11Q-10 -15 25 -9V13H-25Z',earth,.63)+stroke('M-25 -11Q-10 -15 25 -9','#769663',2),
      aquifer:layer('M-30 -10Q0 -16 30 -10V12H-30Z',sea,.28)+layer('M-30 -10H30V12H-30Z','url(#agis-pat-sandstone)'),
      river:layer('M-26 -9Q-14 -15 0 -10T26 -9L15 11H-15Z',sea,.56)
    };
    return `<g transform="translate(${x} ${y})">${symbol[n]}</g>`+
      (n==='tree'?label(18,103,'树冠'):label(x,y+5,name));
  }).join('')],[]);
}
