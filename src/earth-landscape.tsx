import { memo } from 'react';
import { useLocale } from './i18n';

const clamp=(x:number)=>Math.max(0,Math.min(1,x));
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
  const erosion=clamp((p-25)/(ice?60:75));
  const frost=clamp(p/25);
  const original=(x:number)=>102+50*Math.sin(x/800*Math.PI)**2+3*Math.sin(x*.04);
  function surface(x:number) {
    const r=Math.min(1,Math.abs(x-400)/248);
    const u=1-r**4;
    const incision=(ice ? u**1.4 : 1-r)*erosion*138;
    return original(x)+incision+Math.sin(x*.26)*1.4;
  }
  const profile=(y:(x:number)=>number)=>range(201).map(i=>(i?'L':'M')+(i*4)+' '+y(i*4)).join('');
  const line=profile(surface);
  const depth=surface(400);
  const iceLevel=depth-(18+erosion*95)*clamp((100-p)/16);
  const iceLine=`M110 ${iceLevel+11} Q400 ${iceLevel-25} 690 ${iceLevel+11}V350H110Z`;
  return <svg viewBox="0 0 800 350" role="img" aria-label={locale==='zh'?'岩石风化与谷地发育剖面':'Weathering and erosion profile'}>
    <Mountains/>
    <defs>
      <clipPath id="ground"><path d={line+'V350H0Z'}/></clipPath>
      <linearGradient id="icebody" x2=".28" y2="1"><stop stopColor="#e4feff"/><stop offset="1" stopColor="#5faccb"/></linearGradient>
    </defs>
    <g clipPath="url(#ground)">
      <Strata/>
      <path d={line} stroke="#704238" fill="none" strokeWidth={22+frost*22}/>
      <path d={line} stroke="#e6b16a" fill="none" strokeWidth={18+frost*19} strokeDasharray="15 2 6 3 25 2"/>
      {range(37).map(i=>{
        const x=20+i*21;
        return <path key={i} d={`M${x} ${surface(x)} l${i%2?6:-7} 13 -5 5 9 11 -5 12m5 -12 12 3`}
          fill="none" stroke="#492f2c" strokeWidth={1+frost*2.6} pathLength="1" strokeDasharray={frost+' 1'} />;
      })}
      <path d={line} stroke="#60713a" fill="none" strokeWidth="13" strokeDasharray="176 453 200"/>
    </g>
    {ice && p<100 && <g>
      <clipPath id="glacial-tongue"><path d={line+'V0H0Z'}/></clipPath>
      <g clipPath="url(#glacial-tongue)">
        <clipPath id="ice-limit"><path d={iceLine}/></clipPath>
        <path d={iceLine} fill="url(#icebody)" stroke="#e0fffd" strokeWidth="5"/>
        <g clipPath="url(#ice-limit)">
          {range(5).map(i=><path key={i} d={`M140 ${iceLevel+i*16-12}q260 55 520 0`} stroke="white" strokeWidth="2" opacity=".57" fill="none"/>)}
          {range(27).map(i=>{
            const x=140+i*20+Math.sin(i*4)*6;
            return <path key={i} d={`M${x} ${iceLevel-11}l-5 ${15+noise(i)*23} 9 -8 -5 16`} fill="none" stroke="#4998b7" strokeWidth="2.5" opacity=".7"/>;
          })}
        </g>
      </g>
    </g>}
    {(!ice || p>94) && <path d={`M${400-(ice?55:19)} ${depth-11}q20 -5 39 0H${400+(ice?55:19)}Q400 ${depth+25} ${400-(ice?55:19)} ${depth-11}`} fill="#3fb6c0" stroke="#bff6e7" strokeWidth="3"/>}
    {range(28).map(i=>{
      const phase=(p*.023+i*.127)%1;
      const x=400+(i%2?-1:1)*(26+(1-phase)*(ice?153:185));
      return <path key={i} d="M-7 2L-4 -5 3 -7 8 1 3 5Z" opacity={clamp(erosion*8)*Math.sin(phase*Math.PI)*(ice?clamp((100-p)/15):1)}
        transform={`translate(${x} ${surface(x)-6-5*Math.abs(Math.sin(phase*20))}) rotate(${phase*463+i}) scale(${.45+noise(i)*.58})`} fill="#deb379" stroke="#754735"/>;
    })}
    <path d={profile(original)} stroke="#fff7d5" strokeWidth="2" strokeDasharray="8 6" opacity=".95" fill="none"/>
    {erosion>.24 && <path d={`M400 158V${depth-21}m-6 -9 6 9 6 -9`} stroke={ice && p<95 ? '#266187' : '#ffffdb'} fill="none" strokeWidth="2.5" strokeDasharray="6 3"/>}
  </svg>;
}

// Stretch the first 40 seconds so that both settling events can be inspected.
export const timeAt = (p:number) => p<=35 ? p*40/35 : 40*100**((p-35)/65);
export function transport(seconds:number,flow:number,sand:boolean) {
  const speed=sand ? .05 : .0005;
  const landing=2/speed;
  return {distance:flow*Math.min(seconds,landing),depth:Math.min(seconds*speed,2),settled:seconds>=landing};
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
  const axis=(d:number)=>52+697*Math.log1p(d)/Math.log1p(1200);
  const y=(depth:number)=>53+108*depth;
  return <svg viewBox="0 0 800 350" role="img" aria-label={zh?'沉降路径与沉积位置':'Grain paths and final positions'}>
    <Water/>
    <path d="M0 269H800V350H0Z" fill="#123343"/>
    {range(4).map(i=><path key={i} d={`M0 ${271+i*6}q126 ${i*4} 244 3t301 -1t260 0`} stroke={['#d6ac71','#92684b','#805843','#5a4740'][i]} strokeWidth="7" fill="none"/>)}
    {[0,1,10,100,1000].map(d=><g key={d}>
      <path d={`M${axis(d)} 48V303`} stroke="white" opacity=".26" strokeDasharray="4 6"/>
      <text x={axis(d)} y="329" fill="#d3ebef" fontSize="19" textAnchor="middle">{d} m</text>
    </g>)}
    <path d="M322 42H458l-13 -6m13 6 -13 6" stroke="#eafff1" strokeWidth="3" fill="none"/>
    {[true,false].map(sand=>{
      const color=sand?'#ffbc60':'#91ffe5';
      const pos=transport(seconds,flow,sand);
      const end=transport(4000,flow,sand);
      const path=(n:number)=>range(101).map(i=>{
        const {distance,depth}=transport(n*(i/100)**2,flow,sand);
        return (i?'L':'M')+axis(distance)+' '+y(depth);
      }).join('');
      const x=axis(pos.distance), cy=y(pos.depth);
      return <g key={String(sand)}>
        <path d={path(sand?40:4000)} stroke={color} strokeWidth="2" strokeDasharray="6 7" opacity=".55" fill="none"/>
        <path d={path(Math.min(seconds,sand?40:4000))} stroke={color} strokeWidth="3" fill="none"/>
        {range(28).map(i=>{
          const age=Math.max(0,seconds-i*(sand ? .71 : 63));
          if(!age)return null;
          const a=transport(age,flow,sand);
          const drift=Math.sin(i*82)*noise(i)*20;
          return <circle key={i} cx={axis(a.distance)+drift} cy={y(a.depth)-noise(i)*9} r={sand?4:2.3} fill={color} opacity=".75"/>;
        })}
        <circle cx={x} cy={cy-5} r={sand?10:7} stroke="white" strokeWidth="2.5" fill={color}/>
        <path d={`M${axis(end.distance)-32} 271q32 ${pos.settled?-29:-2} 64 0`} fill={color}/>
        <text x={sand?x+19:Math.min(704,x+19)} y={sand?cy-21:cy+25} fontSize="20" fontWeight="700" fill="white" stroke="#123846" strokeWidth="4" paintOrder="stroke">
          {sand?(zh?'粗砂':'Sand'):(zh?'细粉砂':'Fine silt')}
        </text>
      </g>;
    })}
  </svg>;
}
