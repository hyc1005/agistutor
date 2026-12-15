import { EarthCanvas } from './earth-canvas';
import { TactileSlider } from './ui/TactileSlider';
import { tween, useMotionClock } from './motion';
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { useLocale, pickText } from './i18n';
import { assetUrl } from './base-url';
import { ValleyScene, LakeScene, timeAt, transport } from './earth-landscape';
import './styles/earth-field.css';

function useText() {
  const [locale] = useLocale();
  return (zh:string,en:string) => pickText(locale,zh,en);
}

export function Scrubber({ value, onChange, label, children, stops }: {
  value: number;
  onChange: (n:number)=>void;
  label:string;
  children: ReactNode;
  stops: [number,string][];
}) {
  const t = useText();
  const [playing, setPlaying] = useState(false);
  const frame = useRef(value);
  const clock = useMotionClock();
  useEffect(() => {
    if (!playing) return;
    const token = {cancelled:false};
    const from = frame.current;
    void tween((100-from)*135, token, ratio => {
      frame.current = from + (100-from)*ratio;
      onChange(frame.current);
      if (ratio===1) setPlaying(false);
    },clock);
    return () => { token.cancelled=true; };
  }, [playing,onChange,clock]);
  function seek(n:number) {
    setPlaying(false);
    frame.current = Math.max(0,Math.min(100,n));
    onChange(frame.current);
  }
  function drag(e: PointerEvent<HTMLDivElement>) {
    const bounds = e.currentTarget.getBoundingClientRect();
    seek((e.clientX-bounds.left)/bounds.width*100);
  }
  return <div className="field-player">
    <EarthCanvas><div className="field-view"
      onPointerDown={e=>{ if(e.button===0){ e.currentTarget.setPointerCapture(e.pointerId); drag(e); } }}
      onPointerMove={e=>{ if(e.currentTarget.hasPointerCapture(e.pointerId)) drag(e); }}>
      {children}
    </div></EarthCanvas>
    <div className="field-transport">
      <button type="button" className="field-play" aria-label={playing?t('暂停','Pause'):t('播放','Play')}
        onClick={()=>{ if(value===100) seek(0); setPlaying(!playing); }}>
        <svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path d={playing?'M4 3h4v14H4zM12 3h4v14h-4z':'M5 2L18 10 5 18Z'}/>
        </svg>
      </button>
      <TactileSlider min={0} max={100} step={.01} value={value} label={t('进度','Time')}
        ariaLabel={t('演示进度','Timeline')} valueText={label} onChange={seek} />
      <button className="field-reset" aria-label={t('回到起点','Rewind')} onClick={()=>seek(0)}>↺</button>
    </div>
    <div className="field-stops">
      {stops.map(([at,name],i)=><button key={at} aria-current={value>=at && (i===stops.length-1 || value<stops[i+1][0])?'step':undefined}
        onClick={()=>seek(at)}>{name}</button>)}
    </div>
  </div>;
}

export function ValleyLab() {
  const t=useText();
  const [ice,setIce]=useState(false);
  const [p,setP]=useState(58);
  const stage = p<8 ? 0 : p<30 ? 1 : p<72 ? 2 : 3;
  const steps = [
    [t('初始地表','Starting surface'),t('观察浅谷两侧的岩层。虚线记录原始地表，方便比较侵蚀前后的高度。','The dashed line marks the original ground surface. Watch how far the valley floor drops.')],
    [t('原地风化','Weathering in place'),t('水进入节理，反复冻融使裂缝延伸。地表岩石逐渐破碎，碎块暂时留在原地。','Repeated freezing and thawing widens joints. The fractured blocks are still in place.')],
    ice ? [t('冰川拔蚀、磨蚀','Plucking and abrasion'),t('冰体带走松动的岩块，冰底碎屑刮磨谷壁与谷底。留意谷底两侧同时拓宽。','Ice removes loose blocks. Debris at its base scours both the floor and the walls.')]
      : [t('河流下切','River incision'),t('流水带走松散碎屑，挟带的砂砾磨蚀河床。下切集中在谷底，坡面碎块沿坡滑落。','Flow removes debris. Sand and gravel abrade the bed, while loose blocks descend the slopes.')],
    ice ? [t('U 形谷','U-shaped valley'),t('谷底宽而平，谷壁较陡。拖到终点看冰川退去，再切换到河流比较同一阶段的谷形。','A broad floor and steep sides emerge as the glacier retreats. Compare the river profile at the same stage.')]
      : [t('V 形谷','V-shaped valley'),t('河床持续下切，谷坡向两侧后退，留下窄深的谷底。切换冰川，观察侵蚀范围怎样变化。','Bed incision and slope retreat leave a narrow floor. Switch to ice to compare the width of erosion.')],
  ];
  return <>
    <div className="field-settings">
      <div className="geo-options">
        <button aria-pressed={!ice} onClick={()=>setIce(false)}>{t('河流侵蚀','River')}</button>
        <button aria-pressed={ice} onClick={()=>setIce(true)}>{t('冰川侵蚀','Glacier')}</button>
      </div>
      <small>┄┄　{t('原始地表','Original surface')}</small>
    </div>
    <Scrubber value={p} onChange={setP} label={Math.round(p)+'%'}
      stops={[[0,t('初始','Start')],[8,t('冻融破碎','Frost')],[30,t('剥蚀','Erosion')],[72,t('成谷','Valley')]]}>
      <ValleyScene ice={ice} progress={p}/>
    </Scrubber>
    <output className="field-note"><strong>{steps[stage][0]}</strong>{steps[stage][1]}</output>
  </>;
}

export function SedimentLab() {
  const t=useText();
  const [p,setP]=useState(60);
  const [flow,setFlow]=useState(.1);
  const seconds=timeAt(p);
  return <>
    <div className="field-settings">
      <TactileSlider label={t('水平流速','Flow speed')} min={.05} max={.3} step={.01}
        value={flow} valueText={flow.toFixed(2)+' m/s'} onChange={setFlow} />
      <small>{t('水深 2 m · 横轴按 log(1 + 距离) 缩放','2 m depth · log distance (1 + m)')}</small>
    </div>
    <Scrubber value={p} onChange={setP} label={Math.round(seconds).toLocaleString('en-US')+' s'}
      stops={[[0,t('同时入水','Release')],[35,t('粗砂落底','Sand settles')],[67.5,t('细粒搬运','Silt in transit')],[100,t('沉积分选','Settled')]]}>
      <LakeScene seconds={seconds} flow={flow}/>
    </Scrubber>
    <div className="grain-readings">
      {[true,false].map(sand=>{
        const {distance,depth,settled}=transport(seconds,flow,sand);
        return <div key={String(sand)}>
          <strong>{sand?t('粗砂','Sand'):t('细粉砂','Fine silt')}</strong>
          <span>{settled?t('已沉积','Settled'):t('下沉中','Sinking')}</span>
          <b>{Number(distance.toFixed(2))} m</b>
          <small>{t('水平距离','Travel')} · {t('深度','Depth')} {depth.toFixed(2)} m</small>
        </div>;
      })}
    </div>
    <output className="field-note">
      {seconds<40 ? t('两粒同时随水向右移动。粗砂的沉速是细粉砂的 100 倍，先接近湖底。','Both drift right. Sand falls 100 times faster than silt.')
        :seconds<4000 ? t('粗砂在第 40 秒落底，细粉砂还在随水移动。调节流速，比较同一时刻的水平距离。','Sand settled at 40 s. Vary the current and compare travel at this instant.')
        :t('细粉砂在第 4,000 秒落底，水平距离是粗砂的 100 倍。','At 4,000 s the silt settles 100 times farther than sand.')}
      {' '}{t('最终落点','Final positions')}　{Number((40*flow).toFixed(1))} m / {Math.round(4000*flow)} m
    </output>
  </>;
}

const cc0 = 'https://creativecommons.org/publicdomain/zero/1.0/';
const specimens = [
  { id:'gabbro', name:['辉长岩','Gabbro'], detail:['地下慢冷，深浅相间的粗晶清晰可辨。','Slow cooling underground produces visible interlocking crystals.'],
    source:'Gabbro_(GeoDIL_number_-_94).jpg', author:'Darla Sondrol', license:'CC0', url:cc0 },
  { id:'basalt', name:['玄武岩','Basalt'], detail:['地表附近快冷，深色基质中的晶粒很细。','Rapid cooling near the surface leaves a fine, dark matrix.'],
    source:'Basalt_12_(48674276333).jpg', author:'James St. John', license:'CC BY 2.0', url:'https://creativecommons.org/licenses/by/2.0/' },
  { id:'limestone', name:['鲕粒石灰岩','Oolitic limestone'], detail:['变质前的原岩类型。留意圆粒与左下角的比例尺。','A possible protolith. Look for rounded ooids and the scale at lower left.'],
    source:'Ooids_Carmel_Formation_Jurassic.jpg', author:'Wilson44691', license:'CC0', url:cc0 },
  { id:'marble', name:['大理岩','Marble'], detail:['碳酸盐矿物在固态下重结晶，原有沉积构造可能消失。','Solid-state recrystallization can erase sedimentary textures.'],
    source:'Marmo_z17.JPG', author:'Zyance', license:'CC BY-SA 2.5', url:'https://creativecommons.org/licenses/by-sa/2.5/' },
];

export function RockGallery() {
  const [locale]=useLocale();
  const t=useText();
  const lang=locale==='en'?1:0;
  const dialog=useRef<HTMLDialogElement>(null);
  const [index,setIndex]=useState(0);
  const photo=(i:number,large=false)=>{
    const rock=specimens[i];
    return <img src={assetUrl('/data/rocks/'+rock.id+'.webp')} alt={rock.name[lang]+' · '+rock.detail[lang]} className={large?'rock-large':''}/>;
  };
  return <>
    <EarthCanvas><div className="rock-gallery">
      {specimens.map((rock,i)=><figure key={rock.id}>
        <button aria-label={t('放大','Enlarge ')+rock.name[lang]} onClick={()=>{setIndex(i);dialog.current?.showModal();}}>
          {photo(i)}<span>⤢</span>
        </button>
        <figcaption>
          <strong>{rock.name[lang]}</strong>

          <small><a href={'https://commons.wikimedia.org/wiki/File:'+rock.source} target="_blank" rel="noreferrer">{rock.author}</a> · <a href={rock.url} target="_blank" rel="noreferrer">{rock.license}</a></small>
        </figcaption>
      </figure>)}
    </div></EarthCanvas>
    <output className="field-note">{t('照片来自 Wikimedia Commons，已缩放并转为 WebP。四张照片的比例不同，石灰岩与大理岩为两件独立标本。','Wikimedia Commons photographs resized and converted to WebP. Scales differ. Limestone and marble are separate samples.')}</output>
    {specimens.map(rock=><p key={rock.id}><strong>{rock.name[lang]}　</strong>{rock.detail[lang]}</p>)}
    <dialog className="rock-dialog" ref={dialog} aria-label={specimens[index].name[lang]} onClick={e=>{if(e.target===e.currentTarget) dialog.current?.close();}}>
      {photo(index,true)}
      <div><b>{specimens[index].name[lang]}</b>
        <button onClick={()=>setIndex((index+3)%4)} aria-label={t('上一张','Previous')}>←</button>
        <button onClick={()=>setIndex((index+1)%4)} aria-label={t('下一张','Next')}>→</button>
        <button onClick={()=>dialog.current?.close()}>{t('关闭','Close')}</button>
      </div>
    </dialog>
  </>;
}
