import {computeGnssDop} from './math/survey-gnss.ts';
import type {SurveyGnssGeometryProps as Props} from './types.ts';

export const gnssPlans={
  circles:{title:'测距怎样确定位置？',label:'测距交会',question:'测距有误差时，还能确定一个点吗？'},
  bands:{title:'测距误差怎样变成一片区域？',label:'测距带',question:'为什么卫星集中会放大定位误差？'},
  cluster:{title:'卫星集中时，为什么更难定位？',label:'卫星聚簇',question:'误差椭圆的长轴为什么指向这个方向？'},
  ellipse:{title:'误差椭圆为什么朝这个方向？',label:'椭圆方向',question:'HDOP 和 GDOP 各自包含哪些误差？'},
  dop:{title:'HDOP 和 GDOP 有什么区别？',label:'精度因子',question:'测距精度不变，卫星集中时会怎样？'},
} as const;
export type GnssFocus=keyof typeof gnssPlans;
export const isGnssFocus=(k:unknown):k is GnssFocus=>typeof k==='string' && Object.hasOwn(gnssPlans,k);
export const wrap=(angle:number)=>((angle%360)+360)%360;
export const radians=(angle:number)=>angle*Math.PI/180;
export const fan=(step:number,centre=63)=>[-1.5,-.5,.5,1.5].map(i=>wrap(centre+i*step));
export const stations=[{x:100,y:88,r:75},{x:220,y:88,r:75},{x:160,y:193,r:60}];
export const candidates=[{x:160,y:43},{x:160,y:133}];

export function movement(angles:number[],direction:number) {
  // First-order range changes for a one-metre receiver displacement.
  const changes=angles.map(a=>-Math.cos(radians(a-direction)));
  const common=changes.reduce((a,b)=>a+b,0)/angles.length;
  const contrast=Math.hypot(...changes.map(x=>x-common));
  return {changes,common,contrast};
}

export function gnssReading(p:Props){
  const angles=p.satAngles;
  const d=computeGnssDop(angles,p.rangeSigmaM);
  const circular=Math.abs(d.semiMajorM-d.semiMinorM)<1e-8*d.semiMajorM;
  const major=circular?0:wrap(d.ellipseAngleDeg)%180;
  const along=movement(angles,major),across=movement(angles,major+90);
  const trial=movement(angles,p.direction??63);
  const uniform=2*p.rangeSigmaM/Math.sqrt(angles.length);
  const step=wrap(angles[1]-angles[0]);
  const centre=wrap(angles[0]+1.5*step);
  const regular=angles.length===4 && step>=22 && step<=90 && step%2===0 &&
    angles.every((a,i)=>a===wrap(angles[0]+i*step));
  return {d,circular,major,along,across,trial,uniform,centre:regular?centre:63,step:regular?step:null};
}
export function gnssSummary(p:Props){
  if(p.focus==='circles') return '二维已知钟差示意。A、B 相距 120 m，各测得 75 m，交点相距 90 m。'+
    (p.third?'C 测得 60 m，排除距 C 150 m 的上方交点。':'两处候选均可，需第三个独立约束。');
  if(p.focus==='bands') return '二维已知钟差。三段距离 75、75、60 m 各允许 ±'+p.tolerance+' m，公共区域满足全部距离界限，不表示置信概率。';
  const {d,circular,major,along,across,trial,uniform}=gnssReading(p);
  if(d.illConditioned) return 'GNSS 二维交会方向不足或接近退化，无法可靠估计定位精度。请分散卫星方向。';
  const geometry='二维位置与钟差，方向角从右逆时针 '+p.satAngles.join('°/')+'°。独立等精度伪距 σ='+p.rangeSigmaM+' m，预计平面均方根误差 '+d.positionSigmaM.toFixed(2)+' m。';
  if(p.focus==='cluster') return geometry+'同星数均匀分布 '+uniform.toFixed(2)+' m。沿 '+Number((p.direction??63).toFixed(1))+'° 移动 1 m，距离一阶变化 '+trial.changes.map(c=>c.toFixed(2)).join('、')+' m。扣除共同变化后，差异量为 '+trial.contrast.toFixed(3)+' m。';
  if(p.focus==='ellipse') return geometry+(circular?'各向标准差相同，无唯一长轴。':'长轴方向 '+major.toFixed(1)+'°，长短半轴为 '+d.semiMajorM.toFixed(2)+'、'+d.semiMinorM.toFixed(2)+' m。沿两轴各走 1 m，扣除平均值后的变化量分别为 '+along.contrast.toFixed(3)+'、'+across.contrast.toFixed(3)+' m。')+'半轴表示主方向标准差，不是 95% 置信边界。';
  return geometry+'HDOP = '+d.hdop.toFixed(2)+'，TDOP = '+d.tdop.toFixed(2)+'，二维 GDOP = '+d.gdop.toFixed(2)+'。未计高程。';
}
