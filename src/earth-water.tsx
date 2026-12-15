import { useState } from 'react';
import { useLocale, pickText } from './i18n';
import { TactileSlider } from './ui/TactileSlider';
import { Mountains, Strata } from './earth-landscape';
import { Scrubber } from './earth-field';
import { budget } from './earth-processes.ts';

function Flow({d,phase,width=5,color='#a6f4ff'}:{d:string;phase:number;width?:number;color?:string}) {
  return <>
    <path d={d} fill="none" stroke="#123b50" strokeWidth={width+3} opacity=".38"/>
    <path d={d} fill="none" stroke={color} strokeWidth={width} strokeDasharray="15 12" strokeDashoffset={-phase} strokeLinecap="round"/>
  </>;
}

function WaterSection({well,rate,percent}:{well:boolean;rate:number;percent:number}) {
  const [locale]=useLocale();
  const t=(zh:string,en:string)=>pickText(locale,zh,en);
  const {delta,years}=budget(well,rate,percent);
  const phase=years*540;
  const land=well?'M0 134 Q240 109 420 138 T800 151':'M0 98 Q250 104 392 170 Q535 214 800 228';
  const mean=226-delta*.53;
  const draw=rate*.37*Math.sqrt(years);
  // A local cone of depression superposed on the regional trend. Vertical scale is illustrative.
  const waterline=Array.from({length:161},(_,i)=>{
    const x=i*5;
    const y=mean+draw*Math.exp(-Math.abs(x-532)/91);
    return (i?'L':'M')+x+' '+y;
  }).join('');
  return <svg data-process="water" viewBox="0 0 800 430" role="img" aria-label={well?t('抽水井与地下水位','Well and water table'):t('流域水循环与储量变化','Catchment water cycle')}>
    <Mountains/>
    <defs>
      <clipPath id="soil"><path d={land+'V350H0Z'}/></clipPath>
      <linearGradient id="saturated" x2="0" y2="1"><stop stopColor="#259ab0"/><stop offset="1" stopColor="#135373"/></linearGradient>
    </defs>
    <g clipPath="url(#soil)">
      <Strata/>
      <path d={(well?waterline:'M0 209Q223 229 434 221T800 226')+'V350H0Z'} fill="url(#saturated)" opacity=".86"/>
      {well && <>
        <path d="M0 226H800" stroke="#fff0bd" strokeDasharray="11 8" strokeWidth="3"/>
        <path d={waterline} fill="none" stroke="#91fcfc" strokeWidth="5"/>
      </>}
    </g>
    <path d={land} fill="none" stroke="#557035" strokeWidth="9"/>
    <g fill="#f7fcf8">
      <rect x="42" y="42" rx="16" width="210" height="32"/>
      <circle cx="98" cy="44" r="30"/><circle cx="150" cy="41" r="39"/><circle cx="201" cy="42" r="28"/>
    </g>
    {Array.from({length:well?24:Math.round(rate/23)},(_,i)=>{
      const x=60+i*97%188;
      const y=76+(i*17+phase)% (well?44:20+(x/50)**2);
      return <path key={i} d={`M${x} ${y}l-5 9`} stroke="#c8f7ff" strokeWidth="3"/>;
    })}
    {[70,125,180].map(x=><Flow key={x} d={`M${x} 137v77`} phase={phase*.55}/>)}
    {well ? <>
      <path d="M532 338V86H700V116" stroke="#263948" strokeWidth="24" fill="none"/>
      <path d="M532 338V86H700V116" stroke="#7d9695" strokeWidth="13" fill="none"/>
      <rect x="499" y="114" width="66" height="29" rx="5" fill="#e9a344" stroke="#59382b" strokeWidth="3"/>
      {rate>0 && <>
        <Flow d="M532 338V86H700V116Q700 143 740 145" width={3+rate/16} phase={phase*rate/80}/>
        <Flow d="M345 307Q427 307 520 332" phase={phase*rate/160}/>
        <Flow d="M693 315Q621 311 545 332" phase={phase*rate/160}/>
      </>}
      <Flow d="M698 273h102" phase={phase*.36}/>
    </> : <>
      <path d="M270 133Q456 203 800 219V237Q475 223 270 133Z" fill="#59cbd2"/>
      <Flow d="M286 141Q456 212 800 226" phase={phase} width={5}/>
      <Flow d="M94 266Q372 298 585 212" phase={phase*.45}/>
      {[380,433,486].map(x=><Flow key={x} d={`M${x} 157q-19 -29 0 -52t0 -39`} phase={phase*.68} color="#fff3c6"/>)}
      <Flow d="M412 50Q357 22 248 43" phase={phase*.9} color="#fff3c6"/>
    </>}
    <g fontSize="30" fontWeight="600" textAnchor="middle" stroke="#183946" strokeWidth="6" fill="white" paintOrder="stroke">
      <text x="148" y="57">{well?t('补给','Recharge'):t('降水','Rain')}</text>
      <text x="124" y="174">{t('入渗','Infiltration')}</text>
      <text x={well?581:439} y="51">{well?t('抽水','Pumping'):t('蒸散','ET')}</text>
      <text x="697" y={well?304:195}>{well?t('自然排泄','Discharge'):t('出流','Outflow')}</text>
      <text x="253" y="318">{well?t('含水层','Aquifer'):t('地下径流','Groundwater flow')}</text>
      {well && <text x="698" y="211">{t('初始水位','Initial level')}</text>}
    </g>
    <rect y="350" width="800" height="80" fill="#102f38"/>
    <text x="21" y="398" fontSize="28" fill="white">{t('储量变化','Change')}</text>
    <path d="M155 389H522" stroke="#45616b" strokeWidth="15" strokeLinecap="round"/>
    <path d={`M338 389h${delta/(well?80:350)*183}`} stroke={delta<0?'#ffb875':'#7be0c4'} strokeWidth="15"/>
    <path d="M338 370V408" stroke="white" strokeWidth="3"/>
    <text x="778" y="399" fontSize="30" textAnchor="end" fill={delta<0?'#ffcb91':'#90f3dd'}>
      {delta>0?'+':''}{Number(delta.toFixed(1))} {well?t('万 m³','×10⁴ m³'):'mm'}
    </text>
  </svg>;
}

export function WaterLab({well}:{well:boolean}) {
  const [locale]=useLocale();
  const t=(zh:string,en:string)=>pickText(locale,zh,en);
  const [rate,setRate]=useState(well?100:800);
  const [percent,setPercent]=useState(0);
  const {input,losses,delta,years}=budget(well,rate,percent);
  const unit=well?t(' 万 m³',' ×10⁴ m³'):' mm';
  const name=well?t('年抽水量','Annual pumping'):t('年降水量','Annual rainfall');
  return <>
    <TactileSlider label={name} valueText={rate+unit} value={rate} min={well?0:400}
      max={well?160:1100} step={well?5:10} onChange={setRate}/>
    <Scrubber value={percent} onChange={setPercent} label={(years*12).toFixed(1)+t(' 个月',' mo')}
      stops={[[0,t('年初','Start')],[25,t('3 个月','3 mo')],[50,t('半年','6 mo')],[100,t('年末','End')]]}>
      <WaterSection well={well} rate={rate} percent={percent}/>
    </Scrubber>
    <output className="field-note">
      <strong>{t('累计储量变化','Change to date')} {Number(delta.toFixed(1))}{unit}</strong>
      <br/>{t('全年收支','Year total')}　{well?'120 − 40 − '+rate:rate+' − 500 − 250'} = {input-losses}{unit}
    </output>
    <p>{well?t('虚线为初始水位，井旁降深为示意。','Dashed line: initial head. Local drawdown is schematic. Net flux determines storage.')
      :t('按月均匀分配，入渗属于流域内部转移。','Rates are uniform. Infiltration redistributes water within the catchment.')}</p>
  </>;
}
