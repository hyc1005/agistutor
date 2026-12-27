import { estimateIDW, type SamplePoint } from '../../geostat-math.ts';
import { samplesFor, type Study } from './experiment.ts';
import type { IdwSurfaceProps } from './types.ts';

// One numerical source for the inline view, zoom, tool receipt and follow-up.
export function idwLesson(props: IdwSurfaceProps, study: Study, points: readonly SamplePoint[] = samplesFor(study)) {
  const { power, probeX:x, probeY:y, referencePower = 1 } = props;
  const current = estimateIDW(x,y,points,power);
  const before = estimateIDW(x,y,points,referencePower);
  const rows = points.map((point,i) => ({
    ...point, distance: Math.hypot(point.x-x,point.y-y),
    weight:current.weights[i], reference:before.weights[i],
  }));
  const nearest = rows.reduce((a,b)=>a.distance <= b.distance ? a : b);
  const equal = rows.every(row => Math.abs(row.distance-nearest.distance) < 1e-8);
  const right = rows.filter(row=>row.x>50);
  const share = right.reduce((total,row)=>total+row.weight,0);
  const exact = nearest.distance < 1e-6;
  const pct = (w:number) => (100*w).toFixed(1)+'%';
  let reason: string;
  if (exact) reason = '命中 '+nearest.id+'，直接取该点观测值，其他样点权重为零。';
  else if (equal) reason = '样点等距，各占 '+pct(nearest.weight)+'。改变幂次不会改变估值。';
  else {
    const far = rows.reduce((a,b)=>a.distance >= b.distance ? a : b);
    const ratio = (far.distance/nearest.distance)**power;
    reason = nearest.id+' 的权重是 '+far.id+' 的 '+Number(ratio.toPrecision(4))+' 倍，因为权重与距离的 '+power+' 次方成反比。';
  }
  if (props.focus === 'density') {
    reason = (exact ? reason : '') + '右半区（X > 50 m）有 '+right.length+' 点，合计权重 '+pct(share)+'。'+
      (equal ? '各点等距，每个观测单独计权。' : '点数和各点到探针的距离共同决定份额。');
  }
  if (props.focus === 'bullseye') {
    const constant = points.every(p=>p.z===points[0].z);
    const center = study.scene==='peak' ? rows[4] : undefined;
    const rim = rows.slice(0,4);
    const isolated = center && (rim.every(r=>r.z<center.z) || rim.every(r=>r.z>center.z));
    const outside = study.scene==='peak' && Math.abs(x-50)+Math.abs(y-50)>30;
    reason = (outside ? '探针在样点凸包外，读数为外推。' : '') + (exact ? reason : '');
    if (constant) reason += '所有观测值相同，整个插值面等值，牛眼消失。';
    else if (isolated) {
      reason += '中心观测 '+center.z+'%，在中心处权重为 100%。'+
        (center.distance ? '探针距中心 '+Number(center.distance.toFixed(1))+' m，中心权重为 '+pct(center.weight)+'。' : '')+
        '从中心走向外围样点，该点相对中心的权重增大，估值趋向该点的观测值'+'。围住极值的闭合等值线可能来自插值，不能当作实测边界。';
    } else reason += 'IDW 在样点处取原值。局部高值或低值附近可能出现闭合等值线，但并非必然。';
  }
  if (props.focus==='power') {
    reason = '参考 p = '+referencePower+' 时估值 '+before.value.toFixed(2)+'%。'+
      (equal || exact ? reason : nearest.id+' 的权重由 '+pct(nearest.reference)+' 变为 '+pct(nearest.weight)+'。距离不变，幂次越大，近点相对远点越占优势。');
  }
  return {rows,nearest,equal,exact,share,reason,value:current.value};
}
