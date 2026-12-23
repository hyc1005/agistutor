import {useEffect, useLayoutEffect, useRef, useState, type ReactNode} from 'react';
import {AgentMarkdown} from '../AgentMarkdown';
import {TactileSlider} from '../../../ui/TactileSlider';
import Earth,{AreaExamples} from './Earth';
import Surface from './Surface';
import Curve from './Curve';
import './visual.css';

const scenes = [
  ['地球与投影','格陵兰岛为何在墨卡托地图上看起来和非洲一样大？','墨卡托投影会放大高纬度地区。先切换到墨卡托，再切换到 Equal Earth，比较两块陆地在同一幅图上的大小。','比较同一幅图中两块陆地的相对大小。局部变形不能直接当作整座岛的面积倍率。'],
  ['空间插值','为什么幂次越大，局部高低值越突出？','反距离权重插值（IDW）让近处的样点拥有更高权重。先固定一个位置，再调节幂次，观察高低值区的边缘。','七个点为教学样本，坐标与观测值均为示例。连续色面是估计结果，只有采样点提供了观测值。'],
  ['半变异函数','距离多远之后，半变异函数趋于稳定？','球状模型在变程处达到基台。拖动变程，观察曲线从上升转为水平的位置。','基台等于块金值与偏基台值之和。距离为零时半变异函数取零，右侧趋近的值则为块金值。']
];
const styles = ['A　科学出版','B　现代交互','C　精细制图'];
const actions = [
  [null,null,null],
  ['查看数据','查看权重',null],
  ['对比曲线',null,'查看原点'],
] as const;
type Action = NonNullable<(typeof actions)[number][number]> | '放大原图';
type Detail = {index:number,action:Action};
export type Mode = {
  variants:number[];
  detail:Detail|null;
  available:typeof actions[number];
  open:(target:Detail|null)=>void;
};
export function Plates({variants,detail,available,open,children}:Mode & {children:(i:number)=>ReactNode}) {
  return <div className="vl-plates" data-many={variants.length>1}>{variants.map(i=>{
    const action=available[i];
    return <figure key={i} className={'vl-plate vl-'+i}>
      <figcaption>
        <strong>{styles[i]}</strong>
        {detail ? <button onClick={()=>open(null)}>返回原图</button> :
          <span>
            {action&&<button data-action={action} onClick={()=>open({index:i,action})}>{action}</button>}
            <button data-action="放大原图" onClick={()=>open({index:i,action:'放大原图'})}>放大原图</button>
          </span>}
      </figcaption>
      {children(i)}
    </figure>;
  })}</div>
}

export function Slider({name,value,min,max,step=1,change}:{name:string,value:number,min:number,max:number,step?:number,change:(n:number)=>void}) {
  return <TactileSlider label={name} {...{min,max,step,value}} onChange={change}/>;
}

export default function VisualLab({compact}:{compact:boolean}) {
  const [scene,choose]=useState(0), [style,setStyle]=useState(0);
  const [compare,setCompare]=useState(false), [narrow,setNarrow]=useState(compact);
  const [detail,setDetail]=useState<Detail|null>(null);
  const [study,setStudy]=useState(false);
  const [reset,setReset]=useState(0);
  const root=useRef<HTMLDivElement>(null);
  const back=useRef<{scroll:number,x:number,target:Detail}|null>(null);
  const large=detail!==null;
  const many=compare&&!large&&!study;
  function open(target:Detail|null) {
    const el=root.current!;
    if(target) back.current={scroll:el.scrollTop,x:el.querySelector('.vl-plates')!.scrollLeft,target};
    setDetail(target);
  }
  useLayoutEffect(()=>{
    const el=root.current!,prev=back.current;
    if(!prev)return;
    const row=el.querySelector('.vl-plates');
    el.scrollTop=large?0:prev.scroll;
    if(row)row.scrollLeft=large?0:prev.x;
    const selector=large?'figcaption button':'.vl-'+prev.target.index+' [data-action="'+prev.target.action+'"]';
    el.querySelector<HTMLButtonElement>(selector)?.focus({preventScroll:true});
    if(!large)back.current=null;
  },[large]);
  useEffect(()=>{
    const dialog=root.current!.closest('dialog')!;
    function cancel(e:Event){if(large){e.preventDefault();setDetail(null)}}
    dialog.addEventListener('cancel',cancel);
    return ()=>dialog.removeEventListener('cancel',cancel);
  },[large]);
  const View=[Earth,Surface,Curve][scene];
  const mode:Mode={variants:many?[0,1,2]:[detail?.index??style],detail,available:actions[scene],open};
  const [,question,intro,outro]=scenes[scene];
  return <div className="vl" ref={root} onKeyDown={e=>{
    if(large&&e.key==='Escape'){e.preventDefault();e.stopPropagation();setDetail(null)}
  }}>
    {!large&&<nav>
      <div>{scenes.map(([name],i)=><button key={name} aria-pressed={!study&&scene===i} onClick={()=>{choose(i);setStudy(false)}}>{name}</button>)}<button aria-pressed={study} onClick={()=>{choose(0);setStudy(true)}}>面积对比案例</button></div>
      {!study&&<div>{!many&&<button onClick={()=>setNarrow(!narrow)}>{narrow?'侧栏宽度':'工作台宽度'}</button>}
      <button aria-pressed={compare} onClick={()=>setCompare(!compare)}>{compare?'沉浸预览':'并排比较'}</button></div>}
    </nav>}
    {study?<article style={{maxWidth:880}}><AreaExamples/></article>:
    <article style={{maxWidth:many?'100%':large?960:narrow?366:760}}>
      {!large&&!many&&<div className="vl-tabs">{styles.map((s,i)=><button key={s} aria-pressed={style===i} onClick={()=>setStyle(i)}>{s.slice(2)}</button>)}</div>}
      <h3>{question}</h3>
      {!many&&!large&&<AgentMarkdown enableGisBlocks={false} content={intro}/>}
      <View key={scene+'-'+reset} {...mode}/>
      <footer><span>{scenes[scene][0]}　/　{detail?.action??(many?'并排比较':'内嵌预览')}</span>
        <button onClick={()=>setReset(n=>n+1)}>复位</button></footer>
      {!many&&!large&&<AgentMarkdown enableGisBlocks={false} content={outro}/>}
    </article>}
  </div>
}
