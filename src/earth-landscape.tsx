import { memo } from 'react';
import { useLocale } from './i18n';

import { ramp, transport, valleyFloor, valleyState } from './earth-processes.ts';
const range=(n:number)=>Array.from({length:n},(_,i)=>i);
const noise=(n:number)=>Math.abs(Math.sin(n*431.756+10.2));

export const Mountains = memo(function Mountains() {
  return <>
    <defs>
      <linearGradient id="dawn" x2="0" y2="1">
        <stop stopColor="#66abb6"/><stop offset=".38" stopColor="#ffdfaa"/><stop offset="1" stopColor="#f9f2d7"/>
      </linearGradient>
      <radialGradient id="sunrise"><stop stopColor="#fff6ce"/><stop offset="1" stopColor="#fff5be" stopOpacity="0"/></radialGradient>
      <linearGradient id="mountain" x2="0" y2="1"><stop stopColor="#497986"/><stop offset="1" stopColor="#a6c1b2"/></linearGradient>
      <linearGradient id="earth-shadow" x2="0" y2="1"><stop stopColor="#362337" stopOpacity="0"/><stop offset="1" stopColor="#341d2c" stopOpacity=".65"/></linearGradient>
      <path id="fir" d="M0 0l-10 0 5-8h-4l6-9h-4l6-9h-3l4-13 4 13h-3l6 9h-4l6 9h-4l5 8Z"/>
    </defs>
    <rect width="800" height="350" fill="url(#dawn)"/>
    <circle cx="531" cy="70" r="142" fill="url(#sunrise)"/>
    <circle cx="531" cy="70" r="32" fill="#fff8cd"/>
    <path d="M0 100L83 58 129 91 190 39 298 105 354 82 417 104 489 54 550 112 613 70 706 121 800 41V240H0Z" fill="#a0b4ae"/>
    <path d="M0 95L52 59 116 90 193 61 210 74 282 20 327 65 343 60 411 115 463 96 491 109 596 37 623 58 638 54 746 114 800 89V265H0Z" fill="url(#mountain)"/>
    <path d="M282 20L260 90 235 101 189 129 207 80 210 74ZM596 37L578 114 526 130 491 109Z" fill="#365e73" opacity=".72"/>
    <path d="M227 61L282 20 327 65 298 49 306 67 277 39 264 69 264 48 247 64 255 48ZM548 70L596 37 623 58 613 56 636 81 594 55 585 79 586 55Z" fill="#f6f4de"/>
    <path d="M0 57Q148 77 220 115T433 138Q588 124 800 57V330H0Z" fill="#42716f"/>
    <path d="M0 81Q198 96 340 155T800 76V330H0Z" fill="#255451"/>
    {range(107).map(i=>{
      const x=i*7.6;
      return <use href="#fir" key={i} transform={`translate(${x} ${108+Math.sin(x/800*Math.PI)*60}) scale(${.32+noise(i)*.71})`} fill="#204948"/>;
    })}
    <path d="M426 41q6 -4 11 2q5 -7 12 -5M455 30q4 -2 7 1q4 -5 8 -3" stroke="#315356" fill="none" strokeWidth="2"/>
  </>;
});

export const Strata = memo(function Strata(){
  return <>
    <rect width="800" height="350" fill="#bb7647"/>
    {range(28).map(i=><path key={i} d={`M-10 ${94+i*11} q150 ${-19+i} 319 13 t250 4 t260 -11 v40h-829Z`}
      fill={['#b96e40','#cd8f51','#885442','#aa6244','#d29d63','#dfad74','#b77951'][i%7]} stroke="#4b2e28" strokeOpacity=".25"/>)}
    {range(350).map(i=><ellipse key={i} cx={i*137%800} cy={105+i*61%247} rx={1.3+noise(i)*4} ry={1.25} fill={i%2?'#5f332d':'#fbd897'} opacity=".36"/>)}
    <rect width="800" height="350" fill="url(#earth-shadow)"/>
  </>;
});

export function ValleyScene({ice,progress:p}:{ice:boolean;progress:number}) {
  const [locale]=useLocale();
  const {floor,front,top}=valleyState(p,ice);
  const bed=(x:number)=>valleyFloor(x,p,ice);
  const profile=(n:number)=>range(201).map(i=>(i?'L':'M')+i*4+' '+valleyFloor(i*4,n,ice)).join('');
  const line=profile(p);
  const frost=ramp(p,8,30);
  const opening=2+frost*10;
  const waterTop=ice ? Math.min(top,floor-6) : top;
  const zh=locale==='zh';
  return <svg data-process="valley" viewBox="0 0 800 410" role="img" aria-label={zh?'谷地横剖面':'Cross-valley section'}>
    <Mountains/>
    <defs>
      <clipPath id="ground"><path d={line+'V350H0Z'}/></clipPath>
      <clipPath id="trough"><path d={line+'V0H0Z'}/></clipPath>
      <linearGradient id="glacier" x2="0" y2="1">
        <stop stopColor="#efffff"/><stop offset="1" stopColor="#5ba5bc"/>
      </linearGradient>
    </defs>
    <g clipPath="url(#ground)">
      <Strata/>
      <path d={line} stroke="#714837" strokeWidth="12" fill="none"/>
      <path d={line} stroke="#e8b679" strokeWidth="7" fill="none"/>
      {range(32).map(i=>{
        const x=16+i*25;
        return <path key={i} d={`M${x} ${valleyFloor(x,0,ice)-2}l${i%2?7:-8} 15 -6 9 7 13 -5 12`}
          fill="none" stroke="#472d32" strokeWidth={1+3*frost} pathLength="1" strokeDasharray={.13+.87*frost+' 1'}/>;
      })}
    </g>
    <g clipPath="url(#trough)">
      <rect x="0" y={floor-6} width="800" height="15" fill="#3ebcca"/>
      {!ice && <rect y={waterTop} width="800" height="18" fill="#40c4d8" stroke="#bff8ff" strokeWidth="3"/>}
      {ice && front>0 && <g>
        <rect x="0" y={top} width="800" height="220" fill="url(#glacier)"/>
        {range(9).map(i=><path key={i} d={`M100 ${top+4+i*17}q300 29 600 0`} fill="none" stroke="white" strokeWidth="2" opacity=".74"/>)}
        {range(18).map(i=><path key={i} d={`M${153+i*29} ${top}l-6 ${8+noise(i)*14} 5 -3 -3 12`} fill="none" stroke="#77aebe" strokeWidth="2"/> )}
      </g>}
      {range(22).map(i=>{
        const start=211-12*(i%10);
        const travel=ramp(p,30+(i*7)%26,ice?77+i%7:87+i%10);
        const x=400+(i%2?1:-1)*start*(ice?1:1-travel);
        const opacity=frost*(1-ramp(travel,.75,1));
        return <path key={i} d="M-7 2L-5 -5 3 -7 8 1 3 5Z" opacity={opacity}
          transform={`translate(${x} ${bed(x)-5}) rotate(${ice?i:travel*430+i}) scale(${.55+noise(i)*.55})`}
          fill="#dfb376" stroke="#754735"/>;
      })}
    </g>
    <path d={profile(0)} stroke="#fff8da" strokeWidth="2.6" strokeDasharray="10 7" fill="none"/>
    {p<31 && <g transform="translate(20 189)" opacity={1-ramp(p,26,31)}>
      <path d="M157 0L208 -50" stroke="white" strokeWidth="2" strokeDasharray="5 4"/>
      <rect width="254" height="134" rx="8" fill="#33241d"/>
      <path d={`M9 10H${132-opening}l-12 32 10 18 -8 24H9Z`} fill="#c48a57"/>
      <path d={`M245 10H${132+opening}l-12 32 10 18 -8 24H245Z`} fill="#dba46c"/>
      <path d="M132 10l-12 32 10 18 -8 24" fill="none" stroke={p>16?'#c3f0ff':'#419ed3'} strokeWidth={opening*1.5} strokeDasharray={ramp(p,1,10)+' 1'} pathLength="1"/>
      <text x="127" y="118" fontSize="24" textAnchor="middle" fill="white">{p<16?(zh?'水进入裂隙':'Water enters'):(zh?'冻融扩隙':'Frost wedging')}</text>
    </g>}
    {p>36 && <g stroke={ice&&p<91?'#285976':'#ffedc1'} strokeWidth="3" fill="none">
      <path d={`M400 167V${floor-17}l-7 -9m7 9 7 -9`}/>
      {ice&&p<84&&[-1,1].map(side=><path key={side} transform={`translate(400 ${floor-27}) scale(${side} 1)`} d={`M12 0H${(floor-150)*.89}l-10 -7m10 7 -10 7`}/>)}
    </g>}
    <rect y="350" width="800" height="60" fill="#143540"/>
    <g fill="white" fontSize="24">
      <text x="23" y="388">{zh?'横剖面':'Cross section'}</text>
      <text x="775" y="388" textAnchor="end">{ice?(zh?'冰川沿谷向前流动':'Ice flows along the valley'):(zh?'河水沿谷向前流动':'River flows along the valley')}</text>
    </g>
  </svg>;
}

export const Water = memo(function Water(){
  return <>
    <defs>
      <linearGradient id="lagoon" x2=".2" y2="1">
        <stop stopColor="#44bab6"/><stop offset=".43" stopColor="#146279"/><stop offset="1" stopColor="#06283d"/>
      </linearGradient>
      <linearGradient id="lightshaft" x2="0" y2="1"><stop stopColor="#f1ffe8" stopOpacity=".37"/><stop offset="1" stopColor="#87efe9" stopOpacity="0"/></linearGradient>
    </defs>
    <rect width="800" height="350" fill="url(#lagoon)"/>
    {[24,70,105,125,216,240,408,470,586,638,784].map((x,i)=><path key={x} d={`M${x} 0h${i%2?24:7}l-60 272h-75Z`} fill="url(#lightshaft)"/>)}
    {range(68).map(i=><path key={i} d={`M${i*83%800} ${i*13%24}q16 -5 44 0`} fill="none" stroke="#dcfaff" opacity=".35" strokeWidth="2"/>)}
    {range(95).map(i=><circle key={i} cx={i*91%800} cy={i*83%260} r={noise(i)*1.6} fill="#d9fff6" opacity=".4"/>)}
  </>;
});

export function LakeScene({seconds,flow}:{seconds:number;flow:number}) {
  const [locale]=useLocale();
  const zh=locale==='zh';
  return <svg data-process="grains" viewBox="0 0 800 504" role="img" aria-label={zh?'近岸与全程同步剖面':'Nearshore and full sections at the same time'}>
    <rect width="800" height="504" fill="#103746"/>
    {[12,1200].map((span,index)=>{
      const axis=(x:number)=>78+660*x/span;
      const y=(depth:number)=>69+depth*58;
      return <g key={span} transform={`translate(0 ${index*252})`}>
        <svg y="48" width="800" height="140" viewBox="0 0 800 350" preserveAspectRatio="none">
          <use href="#water-texture"/>
        </svg>
        <g fill="white" fontSize="24">
          <text x="20" y="32" fontWeight="600">{index?(zh?'全程':'Full section'):(zh?'近岸放大':'Nearshore')}</text>
          <text x="780" y="32" textAnchor="end">{index?'0 – 1,200 m':'0 – 12 m'}</text>
          <text x="9" y="79">0 m</text><text x="9" y="182">2 m</text>
          <path d="M274 25H526l-12 -6m12 6 -12 6" stroke="#b6e9e4" fill="none" strokeWidth="3"/>
        </g>
        <path d="M0 185H800V198H0Z" fill="#c48c56"/>
        <path d="M0 185H800" stroke="#f4c882" strokeWidth="4"/>
        {range(5).map(i=><g key={i} transform={`translate(${axis(i*span/4)} 0)`}>
          <path d="M0 61V202" stroke="white" strokeDasharray="4 8" opacity=".6"/>
          <text y="230" fontSize="24" fill="#dcf5ff" textAnchor="middle">{i*span/4} m</text>
        </g>)}
        {[true,false].map(sand=>{
          const color=sand?'#ffb74e':'#8ffff0';
          const radius=sand?10:6;
          const point=transport(seconds,flow,sand);
          const edge=transport(Math.min(seconds,span/flow),flow,sand);
          const py=y(edge.depth)-radius*edge.depth/2;
          return <g key={String(sand)}>
            <line x1="78" y1={y(0)} x2={axis(edge.distance)} y2={py} stroke={color} strokeWidth="3" strokeDasharray={sand?'':'7 5'}/>
            {point.distance<=span ?
              <circle data-grain={sand?'sand':'silt'} cx={axis(point.distance)} cy={py} r={radius} stroke="#173744" strokeWidth="2" fill={color}/> :
              <path d={`M738 ${py}h30l-9 -7m9 7 -9 7`} stroke={color} fill="none" strokeWidth="4"/>}
          </g>;
        })}
      </g>;
    })}
    <defs><g id="water-texture"><Water/></g></defs>
  </svg>;
}
