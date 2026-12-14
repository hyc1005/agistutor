import { useState } from 'react';
import { pickText, useLocale } from './i18n';
import { Mountains, Strata, Water } from './earth-landscape';
import { Scrubber } from './earth-field';

const range=(n:number)=>Array.from({length:n},(_,i)=>i);
const noise=(i:number)=>Math.abs(Math.sin(73.87*i+1.3));
const stars=range(190).map(i=><circle key={i} cx={83*i%800} cy={i*i*13%347} r={.5+noise(i)} opacity={noise(i+2)} fill="white"/>);
const space=<>
  <defs>
    <radialGradient id="night"><stop stopColor="#204665"/><stop offset="1" stopColor="#09172b"/></radialGradient>
    <radialGradient id="orb" cx=".64" cy=".38" r=".67"><stop stopColor="#70dded"/><stop offset=".69" stopColor="#266cad"/><stop offset="1" stopColor="#0b2547"/></radialGradient>
    <radialGradient id="moon-rock" cx=".7" cy=".35" r=".8"><stop stopColor="#fffae6"/><stop offset="1" stopColor="#b2ada1"/></radialGradient>
  </defs>
  <rect width="800" height="350" fill="url(#night)"/>{stars}
</>;

function Moon({p}:{p:number}) {
  const [locale]=useLocale();
  const angle=p*Math.PI/50, radius=Math.abs(102*Math.cos(angle));
  const mask=`M0 -102 A102 102 0 0 1 0 102 A${radius} 102 0 0 ${Math.cos(angle)<0?1:0} 0 -102`;
  return <svg viewBox="0 0 800 350" role="img" aria-label={pickText(locale,'地月位置与月相','Lunar orbit and phase')}>
    {space}
    <g transform="translate(179 167)">
      <circle r="125" stroke="#9cc8ce" strokeDasharray="5 6" fill="none"/>
      <circle r="46" fill="url(#orb)" stroke="#73cce3" strokeWidth="2"/>
      <path d="M-35 -22L-10 -38 23 -30 38 -13 24 -5 9 -8 20 12 3 31 -10 21 -8 9 -26 2Z" fill="#8eaf7a"/>
      <path d="M0 -46A46 46 0 0 0 0 46Z" fill="#031631" opacity=".66"/>
      <g transform={`translate(${125*Math.cos(angle)} ${-125*Math.sin(angle)})`}>
        <circle r="17" fill="#38445a" stroke="#c7ced5"/>
        <path d="M0 -17A17 17 0 0 1 0 17Z" fill="#f9efce"/>
      </g>
    </g>
    {[83,123,163,203,243].map(y=><path key={y} d={`M437 ${y}h-90l10 -5m-10 5 10 5`} stroke="#ffdf95" strokeWidth="2" fill="none"/>)}
    <text x="393" y="60" textAnchor="middle" fontSize="19" fill="#ffdf95">{pickText(locale,'太阳光','Sunlight')}</text>
    <g transform={`translate(621 166) scale(${p>50?-1:1} 1)`}>
      <clipPath id="bright"><path d={mask}/></clipPath>
      <circle r="102" fill="#1e2c40" stroke="#638198"/>
      <g clipPath="url(#bright)">
        <circle r="102" fill="url(#moon-rock)"/>
        {range(64).map(i=><circle key={i} cx={i*47%204-102} cy={i*i*11%193-93} r={i%6===0?20:3+noise(i)*6} fill="#514b49" opacity={.06+noise(i)*.13}/>)}
      </g>
    </g>
    <g fontSize="19" textAnchor="middle" fill="#e2f1f6"><text x="179" y="331">{pickText(locale,'轨道俯视','Orbit from above')}</text><text x="621" y="331">{pickText(locale,'地球上看到的月相','View from Earth')}</text></g>
  </svg>;
}

function WaterBudget({p,well}:{p:number;well:boolean}) {
  const [locale]=useLocale();
  const t=(zh:string,en:string)=>pickText(locale,zh,en);
  const change=well ? (p-50)*1.1 : (50-p)*.85;
  const surface=well
    ? `M0 217 Q330 217 435 ${217+change*.56} Q533 ${217+change*1.44} 631 ${217+change*.56} Q717 217 800 217`
    : `M0 ${217+change}H800`;
  return <svg viewBox="0 0 800 350" role="img" aria-label={t('水量收支剖面','Water budget section')}>
    <Mountains/>
    <clipPath id="land-bed"><path d="M0 113Q154 121 226 164T450 151T800 130V350H0Z"/></clipPath>
    <g clipPath="url(#land-bed)">
      <Strata/>
      <path d={surface+' V350H0Z'} fill="#0878a4" opacity=".78"/>
      <path d={surface} stroke="#8ff2eb" strokeWidth="5" fill="none"/>
      <path d="M0 217H800" stroke="#ebdeb5" strokeWidth="2" strokeDasharray="8 7"/>
    </g>
    {!well && <path d="M0 113Q154 121 226 164T450 151T800 130" stroke="#508955" strokeWidth="10" fill="none"/>}
    <g fill="#eff9f5">
      {[120,168,210,258].map((x,i)=><circle key={x} cx={x} cy={65-i%2*12} r={27+noise(i)*18}/>)}
      <rect x="100" y="61" width="177" height="28" rx="12"/>
    </g>
    {range(well?28:10+Math.round(p*.7)).map(i=><path key={i} d={`M${114+i*47%164} ${98+(i*29+p*1.8)%47}l-3 8`} stroke="#abe9ff" strokeWidth="3"/>)}
    {[128,180,232].map(x=><path key={x} d={`M${x} 161v45l-6 -9m6 9 6 -9`} stroke="#aff6ff" strokeWidth="3" fill="none"/>)}
    {well ? <>
      <path d="M533 292V82H669V115" stroke="#273743" strokeWidth="23" fill="none"/>
      <path d="M533 292V82H669V115" stroke="#6ccfda" strokeWidth={p*.135} fill="none" strokeDasharray="16 5" strokeDashoffset={-p*2}/>
      <rect x="504" y="118" width="58" height="22" rx="3" fill="#f4ac46"/>
      <path d={`M669 114q0 15 60 23`} stroke="#76def2" strokeWidth={p*.1} fill="none"/>
    </>:<>
      {[485,527,570].map(x=><path key={x} d={`M${x} 129q-23 -24 0 -40t0 -35l-3 13m3 -13 12 7`} stroke="#fff4df" strokeWidth="3" fill="none"/>)}
      <path d="M606 127Q660 124 709 125L800 130" fill="none" stroke="#8eecf3" strokeWidth="11"/>
    </>}
    <g fill="#fff" fontSize="20" fontWeight="600" textAnchor="middle" stroke="#113449" strokeWidth="5" paintOrder="stroke">
      <text x="181" y="65">{well?t('自然补给','Recharge'):t('降水','Rainfall')}</text>
      <text x="593" y="38">{well?t('开采井','Pumping'):t('蒸散','Evapotranspiration')}</text>
      <text x="167" y="306">{well?t('含水层','Aquifer'):t('地下储水','Water storage')}</text>
      <text x="675" y="245">{t('初始水位','Initial level')}</text>
    </g>
  </svg>;
}

function Decay({p}:{p:number}) {
  const [locale]=useLocale();
  const fraction=2**(-p/25);
  return <svg viewBox="0 0 800 350" role="img" aria-label={pickText(locale,'母体与子体及衰变曲线','Parent and daughter isotopes')}>
    {space}
    {range(256).map(i=><circle key={i} cx={48+i%16*16} cy={42+Math.floor(i/16)*16} r="5.8"
      fill={(i*147)%256<Math.round(fraction*256)?'#ffbc67':'#68cecc'}/>)}
    <g fill="white" fontSize="18" textAnchor="middle">
      <text x="86" y="321" fill="#ffbc67">● {pickText(locale,'母体','Parent')}</text>
      <text x="227" y="321" fill="#68cecc">● {pickText(locale,'子体','Daughter')}</text>
      {range(5).map(i=><g key={i}>
        <path d={`M${367+i*94} 39V281`} stroke="#477287" strokeDasharray="5 5"/>
        <text x={367+i*94} y="319">{i*100}</text>
      </g>)}
      <path d="M367 40V281H748" stroke="#abc1d2" strokeWidth="2" fill="none"/>
      <text x="654" y="85" fontSize="34" fill="#ffcc8d">{Number((fraction*100).toFixed(2))}%</text>
      <text x="654" y="118">{pickText(locale,'母体剩余比例','Parent remaining')}</text>
    </g>
    <polyline points={range(101).map(i=>(367+3.76*i)+','+(281-241*2**(-i/25))).join(' ')} fill="none" stroke="#ffbc67" strokeWidth="4"/>
    <circle cx={367+p*3.76} cy={281-241*fraction} r="9" fill="#ffbc67" stroke="white" strokeWidth="3"/>
  </svg>;
}

function Ridge({p}:{p:number}) {
  const [locale]=useLocale();
  const dist=3.45*p;
  const edge=(x:number)=>156-84*Math.exp(-x/81)+Math.sin(x/16)*4;
  return <svg viewBox="0 0 800 350" role="img" aria-label={pickText(locale,'海底扩张剖面','Seafloor spreading')}>
    <Water/>
    <defs><linearGradient id="magma" x2="0" y2="1"><stop stopColor="#782e2b"/><stop offset="1" stopColor="#f27733"/></linearGradient></defs>
    <rect y="168" width="800" height="182" fill="url(#magma)"/>
    {[-1,1].map(side=><g key={side} transform={`translate(400 0) scale(${side} 1)`}>
      <path d="M0 232Q100 180 320 265T400 400" fill="none" stroke="#ffb055" strokeWidth="34" opacity=".26"/>
      <path d="M20 320Q55 205 224 257l-17 -14m17 14 -24 4" stroke="#ffcc74" strokeWidth="4" fill="none" strokeDasharray="10 5" strokeDashoffset={-p*2}/>
      <path d={range(81).map(i=>(i?'L':'M')+i*5+' '+edge(i*5)).join('')+'V259Q101 221 0 140Z'} fill="#403644" stroke="#814634" strokeWidth="4"/>
      {range(10).map(i=>{
        const r=Math.max(0,dist-34.5*i), l=Math.max(0,r-34.5);
        return r===0?null:<path key={i} d={`M${l} ${edge(l)}L${r} ${edge(r)}v39L${l} ${edge(l)+39}Z`} fill={i%2?'#719aa2':'#bfd9cf'} stroke="#20394c"/>;
      })}
      <path d={`M0 37H${dist}l-11 -6m11 6 -11 6M${dist} 37V${edge(dist)}`} stroke="#fff5d2" strokeWidth="2.5" fill="none"/>
      <circle cx={dist} cy={edge(dist)} r="7" fill="#ffd38a" stroke="white" strokeWidth="2"/>
    </g>)}
    <path d="M336 350Q395 236 392 111L400 69 408 111Q405 236 464 350" fill="#fa8d35"/>
    <path d="M380 350L400 75 420 350Z" fill="#ffe190"/>
    {range(13).map(i=><circle key={i} cx={400+noise(i)*26-13} cy={312-(i*37+p*3)%181} r={2+noise(i)*5} fill="#fff4b0"/>)}
    <text x="400" y="324" textAnchor="middle" fontSize="21" fill="white" stroke="#6a392a" strokeWidth="5" paintOrder="stroke">{pickText(locale,'岩浆上涌','Magma rises')}</text>
  </svg>;
}

const ages=[4540,2400,539,66,.3];
const offsets=ages.map(age=>(1-age/4540)*100);
function History({p}:{p:number}) {
  const [locale]=useLocale();
  const ratio=p/100;
  const angle=2*Math.PI*ratio;
  const year=new Date(Date.UTC(2025,0,1)+Math.min(365*86400000-1,ratio*365*86400000));
  return <svg viewBox="0 0 800 350" role="img" aria-label={pickText(locale,'地球演化年历','Earth calendar')}>
    {space}
    <g transform="translate(210 175)">
      <circle r="141" stroke="#37546a" strokeWidth="17" fill="none"/>
      <circle r="141" stroke="#76dcc7" strokeWidth="17" fill="none" strokeDasharray={ratio*886+' 900'} transform="rotate(-90)"/>
      {range(60).map(i=><path key={i} d={'M0 -130v'+(i%5?5:12)} stroke="#99bebf" transform={`rotate(${i*6})`}/>)}
      <circle r="98" fill={p<15?'#99402d':'url(#orb)'} stroke="#bdf1fc" strokeWidth="2"/>
      <clipPath id="past"><circle r="97"/></clipPath>
      <g clipPath="url(#past)" transform={`rotate(${p*1.45})`}>
        {range(10).map(i=><path key={i} d="M-22 -24L-5 -35 26 -21 39 5 20 9 18 33 6 19 -20 23 -12 7 -27 -4Z"
          transform={`translate(${Math.sin(i*44)*(30+p*.64)} ${Math.cos(i*18)*(32+p*.55)}) rotate(${p+i*26})`} fill={p<15?'#f68949':p<80?'#b7a484':'#8fc493'} opacity=".82"/>)}
      </g>
      <circle r="9" cx={141*Math.sin(angle)} cy={-141*Math.cos(angle)} fill="#fff4b3" stroke="#ffe09c" strokeWidth="3"/>
    </g>
    <g fill="#e7efee">
      <text x="425" y="91" fontSize="20">{pickText(locale,'地球历史年历  /  月 · 日','Earth calendar  /  MM · DD')}</text>
      <text x="420" y="166" fontSize="62" fontFamily="monospace">{year.toISOString().slice(5,10).replace('-','·')}</text>
      <text x="425" y="209" fontSize="26" fill="#9be4d3">{year.toISOString().slice(11,19)}</text>
      <text x="425" y="279" fontSize="21">{pickText(locale,'1 天 ≈ 1,244 万年','1 day ≈ 12.44 million years')}</text>
    </g>
  </svg>;
}

export function Simulation({id}:{id:string}) {
  const [locale]=useLocale();
  const t=(zh:string,en:string)=>pickText(locale,zh,en);
  const initial:Record<string,number>={moon:33,water:400/7,aquifer:62.5,decay:25,plates:62,timeline:offsets[2]};
  const [p,setP]=useState(initial[id]);
  const well=id==='aquifer';
  const rain=Math.round(400+7*p), pump=Math.round(p*1.6);
  const age=Math.round((100-p)*45.4*100)/100;
  const events=[t('地球形成','Formation'),t('大氧化','Oxygenation'),t('显生宙','Phanerozoic'),t('白垩纪末','K–Pg'),t('智人','Homo sapiens')];
  const eventIndex=offsets.findLastIndex(n=>n<=p);
  const currentEvent=offsets[eventIndex]===p?events[eventIndex]:t('距今','Age');
  const lunar=[t('新月','New'),t('上弦月','First quarter'),t('满月','Full'),t('下弦月','Last quarter')];
  function player(label:string, stops:[number,string][], scene:React.ReactNode, note:string) {
    return <>
      <Scrubber value={p} onChange={setP} label={label} stops={stops}>{scene}</Scrubber>
      <output className="field-note">{note}</output>
    </>;
  }
  if(id==='moon')return player((p*.2953).toFixed(2)+t(' 天',' d'),lunar.map((n,i)=>[i*25,n]),<Moon p={p}/>,
    t('可见亮面','Illuminated fraction')+' ≈ '+(50-50*Math.cos(p*Math.PI/50)).toFixed(1)+'%　'+t('太阳光从右侧照来。右图按北半球常用视角示意。','Sunlight comes from the right. The Moon is shown in a conventional northern view.'));
  if(id==='decay') return player(Number((p*4).toFixed(1))+t(' 百万年',' Myr'),range(5).map(i=>[25*i,i===0?t('初始','Start'):i+t(' 个半衰期',' × ½')]),<Decay p={p}/>,
    t('剩余母体','Parent remaining')+'　½ ^ '+(p/25).toFixed(2)+' ≈ '+(100*2**(-p/25)).toFixed(2)+'%　'+t('左图以 256 个点表示理论比例，右图横轴为百万年。','256 dots approximate the expected ratio. Horizontal axis in millions of years.'));
  if(id==='plates') return player(Number((p/20).toFixed(2))+t(' 百万年',' Myr'),[0,20,60,100].map(i=>[i,i/20+t(' 百万年',' Myr')]),<Ridge p={p}/>,
    t('单侧','One side')+' '+Number((p*1.5).toFixed(2))+' km　·　'+t('总间距','Separation')+' '+Number((p*3).toFixed(2))+' km　'+t('跟踪两个黄点，观察新生洋壳从洋脊向两侧推移。','Follow the two yellow points as the seafloor spreads.'));
  if(id==='timeline') return player(age+t(' 百万年',' Ma'),events.map((name,i)=>[offsets[i],name]),<History p={p}/>,
    currentEvent+'　·　'+age+t(' 百万年前。地球图案为示意，刻度按时间等比例换算。',' million years ago. The globe is illustrative and the calendar is linear.'));
  const delta=well?80-pump:rain-750;
  const unit=well?t(' 万 m³',' ×10⁴ m³'):' mm';
  return player((well?pump:rain)+unit,[[0,well?t('停采','No pumping'):t('少雨','Dry')],[50,t('收支平衡','Balance')],[100,well?t('高强度开采','Heavy pumping'):t('多雨','Wet')]],<WaterBudget well={well} p={p}/>,
    (well?t('抽水量','Pumping'):t('降水量','Rainfall'))+' '+(well?pump:rain)+unit+'　·　'+t('储量变化','Storage change')+' '+(well?'120 − 40 − '+pump:rain+' − 500 − 250')+' = '+delta+unit+'。'+t('水位仅示意变化趋势。','Water level illustrates the trend only.'));
}

export function CurrentExperiment() {
  const [locale]=useLocale();
  const t=(zh:string,en:string)=>pickText(locale,zh,en);
  const [reverse,setReverse]=useState(false);
  const [p,setP]=useState(52);
  const progress=p/100;
  const offset=progress*70;
  return <>
    <div className="field-settings">
      <div className="geo-options">
        <button aria-pressed={reverse} onClick={()=>setReverse(true)}>← {t('向左流','Left')}</button>
        <button aria-pressed={!reverse} onClick={()=>setReverse(false)}>{t('向右流','Right')} →</button>
      </div>
      <small>{t('水平拖动，追踪黄色砂粒','Drag to trace sand movement')}</small>
    </div>
    <Scrubber value={p} onChange={setP} label={Math.round(p)+'%'} stops={[[0,t('起沙','Lift')],[30,t('迎流搬运','Transport')],[68,t('背流沉积','Deposit')],[100,t('波痕迁移','Migration')]]}>
      <svg viewBox="0 0 800 350" role="img" aria-label={t('砂粒迁移与波痕','Sand ripple migration')}>
        <Water/>
        <g transform={reverse?'translate(800 0) scale(-1 1)':undefined}>
          {range(5).map(i=><path key={i} d={`M-20 ${72+i*23}q84 12 164 -5t195 -4t211 0t290 -6`} stroke="#a8eade" opacity=".52" strokeWidth="2" strokeDasharray="48 21" strokeDashoffset={-p*3} fill="none"/>)}
          <path d="M280 48H510l-16 -8m16 8 -16 8" stroke="#fff7ce" strokeWidth="3" fill="none"/>
          {range(6).map(i=><g key={i} transform={`translate(${i*220-248+offset} 0)`}>
            <path d="M0 249Q74 241 163 174L220 249V350H0Z" fill="#d59d60"/>
            {range(16).map(j=><path key={j} d={`M0 ${249+8*j}Q74 ${241+8*j} 163 ${174+8*j}L220 ${249+8*j}`} stroke={j%3?'#874d32':'#ffd38f'} strokeWidth={j%3?2:4} opacity=".72" fill="none"/>)}
            <path d="M0 249Q74 241 163 174L220 249" stroke="#ffdb96" strokeWidth="5" fill="none"/>
            {range(21).map(j=>{
              const x=(p*4.4+j*13)%220;
              const y=x<=163?249-16*x/163-59*(x/163)**2:174+75*((x-163)/57)**1.7;
              return <circle key={j} cx={x} cy={y-5-11*Math.abs(Math.sin(x/19))} r={2+noise(j)*2.3} fill="#ffd380"/>;
            })}
          </g>)}
        </g>
        <g fill="white" fontWeight="600" fontSize="20" textAnchor="middle">
          <text x={reverse?520-offset:280+offset} y="155">{t('缓坡 · 迎流','Gentle slope')}</text>
          <text x={reverse?389-offset:411+offset} y="124">{t('陡坡 · 背流','Steep face')}</text>
        </g>
      </svg>
    </Scrubber>
    <output className="field-note">{reverse?t('砂粒沿左侧陡坡滑落，下游在左。','Sand falls left. Downstream is left.'):t('砂粒沿右侧陡坡滑落，下游在右。','Sand falls right. Downstream is right.')}</output>
  </>;
}
