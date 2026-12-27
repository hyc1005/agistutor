import { analysisFor, gamma, loss, type Model, type Study } from './experiment.ts';
import type { VariogramCurveProps } from './types.ts';

export function variogramLesson(p:VariogramCurveProps,s:Study) {
  const width=p.width??8;
  const data=analysisFor(s,width,p.pair);
  const {bin,pair,auto,bins,pairs}=data;
  const model=s.manual!;
  const interval='['+bin.k*width+', '+(bin.k+1)*width+') m';
  const ids=pair.a.id+'、'+pair.b.id;
  const total=bin.g*bin.n;
  const rms=(m:Model)=>Math.sqrt(loss(bins,m)/pairs.length);
  const sill=model.nugget+model.partialSill;
  const g=gamma(p.distance,model);
  const covariance=sill-g;
  const rho=sill>0?covariance/sill:null;
  const identifiable=auto && auto.range>bins[0].h && auto.range<150 && auto.partialSill>1e-6;
  const fitText=auto?'自动变程'+(identifiable?' '+auto.range+' m':'难以确定')+'，块金 '+auto.nugget.toFixed(2)+
    '，偏基台 '+auto.partialSill.toFixed(2):
    s.auto?'有效组不足四组或所有半平方差为零，无法可靠拟合。':'未开启自动对照';
  const pairText=ids+' 相距 '+pair.h.toFixed(2)+' m，半平方差 ('+pair.a.z+' − '+pair.b.z+')² / 2 = '+pair.g.toFixed(2);
  const groupText=interval+' 共 '+bin.n+' 对，经验点 ('+bin.h.toFixed(2)+' m, '+bin.g.toFixed(2)+' 平方百分点)';
  const fitted=!!auto && identifiable && model.range===auto.range && model.nugget===auto.nugget && model.partialSill===auto.partialSill;
  const modelText=(fitted?'与自动拟合相同的变程 ':'手调变程 ')+model.range+' m，块金 '+model.nugget+'，偏基台 '+model.partialSill+
    (model.partialSill===0?'，变程不可辨识':'');
  const hText='h = '+p.distance+' m，γ = '+g.toFixed(2)+'，协方差 '+covariance.toFixed(2)+
    (rho===null?'，相关系数未定义':'，相关系数 '+rho.toFixed(3));
  const fitSummary=modelText+'，手调加权均方根残差 '+rms(model).toFixed(2)+'。'+fitText+(auto?'，加权均方根残差 '+rms(auto).toFixed(2):'');
  const summary='模拟含水量 · '+s.count+' 点。'+(p.focus==='fit'?fitSummary+'。'+groupText:
    p.focus==='range'?modelText+'。'+hText:pairText+'。'+groupText+'。'+modelText);
  return {...data,identifiable,fitted,width,model,interval,ids,total,rms,sill,g,covariance,rho,fitText,summary};
}
