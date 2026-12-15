import { useState } from 'react';
import { useLocale, pickText } from './i18n';
import { Mountains, Water } from './earth-landscape';
import { currents, flumeDepth, fossilSection, ramp, runSeconds, transport } from './earth-processes.ts';
import { Scrubber } from './earth-field';

const series = (count: number) => Array.from({length:count}, (_,i)=>i);
const label = {fill:'white', stroke:'#143744', strokeWidth:6, paintOrder:'stroke', fontSize:29, fontWeight:600};

function Shore() {
  return <>
    <Mountains/>
    <g transform="translate(0 157)"><Water/></g>
    <path d="M0 157H800" stroke="#e0ffff" strokeWidth="4" />
  </>;
}

function Shell({x,y,scale=1}:{x:number;y:number;scale?:number}) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`} stroke="#763c25" strokeWidth="2.4">
    <path d="M-18 -1L-12 -12Q-58 -30 -43 -43Q-43 -55 -30 -55Q-23 -68 -10 -63Q0 -73 11 -63Q23 -68 31 -55Q44 -55 43 -43Q56 -29 12 -12L18 -1Z" fill="#ffc483"/>
    {series(9).map(i=><path key={i} d={`M${(i-4)*2} -10Q${(i-4)*9} -32 ${(i-4)*10} ${-61+(i-4)**2*1.32}`} stroke="#bb6135" fill="none"/>)}
    <path d="M-30 -36Q0 -57 30 -36M-18 -23Q0 -34 18 -23" stroke="#fff0bb" fill="none" strokeWidth="3"/>
  </g>;
}

export function FossilLab() {
  const [locale]=useLocale();
  const t=(zh:string,en:string)=>pickText(locale,zh,en);
  const [p,setP]=useState(0);
  const {burial,crust,surface}=fossilSection(p);
  const section=(height:(x:number)=>number)=>series(101).map(i=>(i?'L':'M')+8*i+' '+height(8*i)).join('');
  const line=section(surface);
  const rock=crust(495);
  const stage=p<13?0:p<47?1:p<80?2:3;
  const notes=[
    t('今天，海生贝类的壳会落在海床上。记住这枚扇形贝壳的位置。','Marine shells collect on the seabed today. Follow the fan-shaped shell.'),
    t('泥沙一层层盖住贝壳。沉积物逐渐压实、胶结，部分贝壳或印痕得以保存。','Sediment buries the shell. Compaction and cementation can preserve it or its imprint.'),
    t('地壳运动使整层岩石升高。海面高度保持不变，贝壳和周围的岩石一起上升。','The crust rises. The shell moves with its rock layer relative to sea level.'),
    t('上覆岩石被剥蚀，化石露出。结合周围的海相沉积层，可以推断这里曾是海底。','Erosion reveals the fossil. Alongside marine beds, it points to a former seabed.'),
  ];
  return <>
    <Scrubber stage={stage} value={p} onChange={setP} label={Math.round(p)+'%'}
      stops={[[0,t('海底','Sea')],[43,t('埋藏','Burial')],[79,t('抬升','Uplift')],[100,t('出露','Exposure')]]}>
      <svg viewBox="0 0 800 482" data-process="fossil" role="img" aria-label={notes[stage]}>
        <Shore/>
        <clipPath id="fossil-ground"><path d={line+'V482H0Z'}/></clipPath>
        <g clipPath="url(#fossil-ground)">
          <rect width="800" height="482" fill="#c48a58"/>
          {series(18).map(i=><path key={i} d={section(x=>crust(x)-99+i*26+Math.sin(x*.034+i)*3)}
            stroke={['#b07146','#deab70','#d5995c','#ecbd78','#ab623c','#985538'][i%6]} strokeWidth="25" fill="none"/>)}
          {series(300).map(i=><ellipse key={i} cx={i*239%800} cy={crust(i*239%800)+i*67%450-93} rx={i%5+1} ry="1.7" fill="#643723" opacity=".36"/>)}
        </g>
        <path d={line} fill="none" stroke="#f3d196" strokeWidth="4"/>
        <path d="M0 157H800" stroke="#fff5d1" strokeWidth="2" strokeDasharray="10 7"/>
        {series(55).map(i=>{
          const x=i*171%800;
          return <circle key={i} cx={x} cy={160+(surface(x)-160)*((i*.317+burial*1.8)%1)}
            r={2+i%3} opacity={Math.sin(Math.PI*burial)} fill="#f5d59c"/>;
        })}
        <Shell x={495} y={rock+6} scale={.93}/>
        <Shell x={404} y={crust(404)+1} scale={.48}/>
        <Shell x={571} y={crust(571)+3} scale={.36}/>
        <g opacity={1-ramp(p,0,28)} fill="#bfe6d4">
          {[0,1,2].map(i=><path key={i} transform={`translate(${110+80*i+p*3} ${205+Math.sin(i*6+p*.1)*15+i*18})`} d="M-26 0Q-4 -20 24 0Q-4 20 -26 0L-40 11V-11Z"/>)}
        </g>
        {stage===2 && [328,650].map(x=><path key={x} d={`M${x} ${crust(x)+112}v-78l-13 17m13 -17 13 17`} stroke="#ffe09b" strokeWidth="8" fill="none"/>)}
        <g {...label}>
          <text x="24" y="144">{t('海面','Sea level')}</text>
          <path d={`M529 ${rock-27}l43 -26h205`} stroke="#fff4bf" strokeWidth="3" fill="none"/>
          <text x="770" y={Math.max(37,rock-66)} textAnchor="end">{burial<.85?t('海生贝壳','Shell'):t('贝壳化石','Fossil')}</text>
          <text x="25" y="450">{[t('现代浅海','Shallow sea'),t('沉积成岩','Burial'),t('地层抬升','Uplift'),t('剥蚀出露','Exposure')][stage]}</text>
        </g>
      </svg>
    </Scrubber>
    <output className="field-note">{notes[stage]}</output>
  </>;
}

export function SedimentLab() {
  const [locale]=useLocale();
  const t=(zh:string,en:string)=>pickText(locale,zh,en);
  const [p,setP]=useState(0);
  const [setting,setSetting]=useState(1);
  const seconds=runSeconds*p/100;
  const flow=currents[setting];
  const grains=[true,false].map(coarse=>({
    ...transport(seconds,flow,coarse), coarse,
    color:coarse?'#ffad43':'#c7fff3',
    name:coarse?t('粗砂','Coarse'):t('细砂','Fine'),
  }));
  const stage=seconds===0?0:grains[1].settled?3:grains[0].settled?2:1;
  const note=stage===0?t('两种砂从同一处入水。哪种砂会被带得更远？','Both start together. Which will travel farther?'):
    stage===1?t('水把两种砂一起带向右方，这就是搬运。粗砂下沉得更快。','Both travel with the water. This is transport. Coarse grains sink faster.'):
    stage===2?t('粗砂已落在河床上，形成沉积。细砂还在水里，继续被带向下游。','The coarse grains have settled on the bed. Fine grains still travel downstream.'):
    t('粗砂留在近处，细砂落在远处。这种按粒径分开的现象叫分选。','Coarse grains settle nearby and fine grains farther away. This is sorting.');
  return <>
    <div className="geo-options" role="group" aria-label={t('水流速度','Current speed')}>
      {[t('慢流','Slow'),t('中速','Medium'),t('快流','Fast')].map((name,i)=>
        <button key={i} aria-pressed={i===setting} onClick={()=>setSetting(i)}>{name}</button>)}
    </div>
    <Scrubber stage={stage} value={p} onChange={setP} label={Math.floor(seconds)+t(' 秒',' s')}
      stops={[[0,t('入水','Start')],[13,t('搬运','Drift')],[25,t('粗砂落底','Coarse')],[100,t('细砂落底','Fine')]]}>
      <svg viewBox="0 0 800 482" data-process="sand" role="img" aria-label={note}>
        <Shore/>
        <path d="M0 395H800V482H0Z" fill="#b27249"/>
        {series(8).map(i=><path key={i} d={`M0 ${404+i*12}q100 -6 200 0t200 0t200 0t200 0`} stroke={i%2?'#dba264':'#84523a'} strokeWidth="7" fill="none"/>)}
        <path d="M0 395H800" stroke="#edc084" strokeWidth="5"/>
        <path d="M80 162V393" stroke="white" strokeDasharray="5 9" strokeWidth="2" opacity=".7"/>
        <path d="M300 116H514l-18 -10m18 10 -18 10" fill="none" stroke="#fafff2" strokeWidth="5"/>
        <text x="399" y="96" textAnchor="middle" {...label}>{t('水流方向','Flow')}</text>
        {series(4).map(i=><path key={i} d={`M0 ${201+i*49}h800`} stroke="#bce8ec" opacity=".46" strokeWidth="2.5"
          strokeDasharray="27 83" strokeDashoffset={-seconds*flow*26}/>)}
        {grains.map(({distance,depth,coarse,color,name,settled})=>{
          const x=80+26*distance;
          const r=coarse?13:7;
          const y=191+(395-r-191)*depth/flumeDepth;
          const align=coarse?'end':'start';
          const landingLabel=coarse?x-20:Math.min(x+36,708);
          const tx=settled?landingLabel:coarse?Math.max(133,x-14):Math.min(x+49,690);
          const ty=settled?458:coarse?Math.min(449,y+58):Math.max(197,y-18);
          return <g key={name}>
            <path d={`M80 191L${x} ${y}`} stroke={color} strokeWidth="3" strokeDasharray="7 6" fill="none"/>
            {series(10).map(i=>{
              const dx=(i%2?1:-1)*(16+i*2.7);
              const spread=coarse?0:-15*(1-depth/flumeDepth);
              const dy=y+spread+(i%4-1)*5+(r*.56-(i%3)*2-(i%4-1)*5)*depth/flumeDepth;
              return <circle key={i} cx={x+dx} cy={Math.min(395-r*.44,dy)} r={r*.44} fill={color} stroke="#254052"/>;
            })}
            <circle data-grain={coarse?'coarse':'fine'} data-settled={settled} cx={x} cy={y} r={r} fill={color} stroke="#163447" strokeWidth="3"/>
            <text x={tx} y={ty} textAnchor={settled?'middle':align} {...label} fill={color} fontSize={settled?25:29}>{name}{settled && t('已沉积',' settled')}</text>
            {settled && <path d={`M${x} 402L${tx} 425`} stroke={color} strokeWidth="4"/>}
          </g>;
        })}
      </svg>
    </Scrubber>
    <output className="field-note">{note}</output>
    <details><summary>{t('为什么落点不同？','Why different landing points?')}</summary>
      <p>{t('假设水深 1.2 米，水速恒定为','Assume 1.2 m depth and a uniform current of')} {flow} m/s{t('。','. ')}
        {t('粗砂下沉用 20 秒，细砂用 80 秒。水平距离等于水速乘以在水中的时间。忽略再悬浮。','Coarse sand falls for 20 s and fine sand for 80 s. Travel equals speed times time suspended. No resuspension.')}</p>
      {grains.map(g=><p key={g.name}>{g.name} · {g.distance.toFixed(1)} m · {g.settled?t('已沉积','Settled'):t('水中','In water')}</p>)}
    </details>
  </>;
}
