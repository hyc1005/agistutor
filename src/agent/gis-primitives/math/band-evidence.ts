import type { SpectralBandLabProps, SpectralBandId } from '../types.ts';
import { SPECTRAL_TARGETS, computeSpectralIndex } from './spectral.ts';

export function ndviEvidence(red:number,nir:number){
  if(![red,nir].every(v=>Number.isFinite(v)&&v>=0&&v<=1)||red+nir<1e-6)return undefined;
  return computeSpectralIndex('NDVI',{red,nir,green:0,swir1:0});
}
export function bandReadings(p:SpectralBandLabProps,id:SpectralBandId){
  const rows=p.targets.map(t=>{
    const {label,bands,strokeVar}=SPECTRAL_TARGETS[t];
    return {label,value:bands[id],strokeVar};
  });
  const difference=rows.length===2?Number((Math.abs(rows[0].value-rows[1].value)*100).toFixed(2)):undefined;
  return {rows,difference};
}
