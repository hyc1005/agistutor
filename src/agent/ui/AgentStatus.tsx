import {useLocale} from '../../i18n';
import {useEffect,useRef,useState} from 'react';
import type {PauseReport} from '../studio-policy';
import {paths} from './keyline-paths';

type Phase='thinking'|'working'|'waiting'|'done'|'error';
const N=240;
// Sample by arc length so the moving head keeps a steady speed at petal tips.
function rose(k:number){
  const samples=Array.from({length:1441},(_,i)=>{
    const a=i*Math.PI*(k%2?1:2)/1440;
    const r=12*Math.cos(k*a);
    return {x:16+r*Math.cos(a),y:16+r*Math.sin(a),distance:0};
  });
  for(let i=1;i<samples.length;i++){
    const a=samples[i-1],b=samples[i];
    b.distance=a.distance+Math.hypot(a.x-b.x,a.y-b.y);
  }
  let j=1;
  return Array.from({length:N},(_,i)=>{
    const d=samples[1440].distance*i/N;
    while(samples[j].distance<d)j++;
    const a=samples[j-1],b=samples[j],u=(d-a.distance)/(b.distance-a.distance);
    return [a.x+u*(b.x-a.x),a.y+u*(b.y-a.y)];
  });
}
const shapes={thinking:rose(3),working:rose(5),waiting:rose(2)};
export function AgentStatus({phase,label}:{phase:Phase;label:string}){
  const ref=useRef<HTMLCanvasElement>(null);
  const points=useRef(shapes.thinking);
  const motion=useRef({head:0,rotation:0});
  const [seconds,setSeconds]=useState(0);
  const settled=phase==='done'||phase==='error';
  useEffect(()=>{
    setSeconds(0);
    if(settled||phase==='waiting')return;
    const start=Date.now();
    const id=setInterval(()=>setSeconds(Math.floor((Date.now()-start)/1000)),1000);
    return ()=>clearInterval(id);
  },[label,phase,settled]);
  useEffect(()=>{
    const canvas=ref.current;
    const ctx=canvas?.getContext('2d');
    if(!ctx||!canvas||phase==='done'||phase==='error')return;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const from=points.current,target=shapes[phase];
    const start=performance.now();
    let last=start,id=0;
    const draw=(now:number)=>{
      const dt=Math.min(0.06,(now-last)/1000);
      last=now;
      const t=reduced.matches?1:1-(1-Math.min(1,(now-start)/520))**3;
      const path=points.current=t===1?target:target.map(([x,y],i)=>[from[i][0]*(1-t)+x*t,from[i][1]*(1-t)+y*t]);
      const m=motion.current;
      if(!reduced.matches){
        m.head=(m.head+dt*(phase==='working'?142:phase==='waiting'?34:88))%N;
        if(phase==='working')m.rotation+=dt*0.9;
      }
      ctx.setTransform(3,0,0,3,0,0);
      ctx.clearRect(0,0,32,32);
      ctx.translate(16,16);ctx.rotate(m.rotation);ctx.translate(-16,-16);
      ctx.strokeStyle=getComputedStyle(canvas).color;
      ctx.lineCap='round';
      ctx.beginPath();
      for(const [x,y] of path)ctx.lineTo(x,y);
      ctx.closePath();ctx.globalAlpha=phase==='waiting'?0.19:0.3;ctx.lineWidth=1.65;ctx.stroke();
      for(let i=0;i<60;i++){
        const j=(Math.floor(m.head)+N-60+i)%N;
        ctx.beginPath();ctx.moveTo(path[j][0],path[j][1]);
        ctx.lineTo(path[(j+1)%N][0],path[(j+1)%N][1]);
        ctx.globalAlpha=(i/60)**1.6;ctx.lineWidth=1.6+1.5*i/60;ctx.stroke();
      }
      if(!reduced.matches)id=requestAnimationFrame(draw);
    };
    draw(start);
    const restart=()=>{cancelAnimationFrame(id);draw(performance.now());};
    reduced.addEventListener('change',restart);
    return ()=>{cancelAnimationFrame(id);reduced.removeEventListener('change',restart);};
  },[phase]);
  return <div className="agent-thinking-bar studio-progress" data-phase={phase} role="status" aria-live="polite">
    <span className="studio-rose" aria-hidden="true">
      <canvas ref={ref} width="96" height="96"/>
      {settled&&<svg viewBox="0 0 24 24"><path pathLength="1" d={phase==='done'?paths.check:paths.x}/></svg>}
    </span>
    <span>{label}</span>
    {!settled&&phase!=='waiting'&&<small aria-hidden="true">{seconds}s</small>}
  </div>;
}

export function PauseCard({report,onContinue,onEdit,onEnd}:{report:PauseReport;onContinue:()=>void;onEdit:()=>void;onEnd:()=>void}){
  const en=useLocale()[0]==='en';
  if(en) return <section className="studio-pause" aria-label="Task paused">
    <AgentStatus phase="waiting" label="Paused for your input"/>
    <strong>{report.reason}</strong>
    <p>Completed · {report.completed.join(', ')||'None confirmed'}</p>
    <p>Check · {report.pending.join(', ')||'Current canvas'}</p>
    <p>{(report.elapsed/1000).toFixed(1)} s · {report.commands} commands</p>
    <div><button onClick={onContinue}>Continue</button><button onClick={onEdit}>Adjust</button><button onClick={onEnd}>End task</button></div>
  </section>;
  return <section className="studio-pause" aria-label="任务暂停报告">
    <AgentStatus phase="waiting" label="已暂停，等待你的选择"/>
    <strong>{report.reason}</strong>
    <p>已完成 · {report.completed.join('、')||'暂无已确认的步骤'}</p>
    <p>待核对 · {report.pending.join('、') || '当前画布'}</p>
    <p>本轮已用 {(report.elapsed/1000).toFixed(1)} 秒 · {report.commands} 条命令 · {report.estimate}</p>
    <div><button onClick={onContinue}>继续执行</button><button onClick={onEdit}>调整任务</button><button onClick={onEnd}>结束任务</button></div>
  </section>;
}
