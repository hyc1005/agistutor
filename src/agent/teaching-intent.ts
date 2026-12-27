import { fan,isGnssFocus } from './gis-primitives/gnss-lesson.ts';
import { planIdwProps, planVariogramProps } from './visual-plan.ts';
// Resolve teaching goals only when a caller did not specify a view.
// The tool still validates props and derives evidence from its registry.
type Props=Record<string,unknown>;
const capabilities:Record<string,Record<string,Props>>={
  spectral_band_lab:{compare:{view:'compare'},explore:{view:'curve'},calculate:{view:'index',indexKind:'NDVI'}},
  spatial_structure_stepper:{trace:{mode:'dijkstra',step:0}},
  profile_cross_section:{explore:{mode:'terrain_profile'}},
  raster_grid_inspector:{trace:{mode:'d8_hydrology'}},
  spatial_geometry_lab:{trace:{mode:'spatial_sql_filter'}},
};
export function teachingProps(id:string,raw?:Props){
  if (id==='idw_surface') return planIdwProps(raw);
  if (id==='variogram_curve') return planVariogramProps(raw);
  if(id==='survey_gnss_geometry' && (!raw?.mode || raw.mode==='gnss_trilateration_dop')){
    const focus=isGnssFocus(raw?.focus)?raw.focus:raw?.goal==='compare'?'cluster':undefined;
    if(focus) return {mode:'gnss_trilateration_dop',satAngles:fan(22),...raw,focus};
  }
  const goal=raw?.goal;
  if(typeof goal!=='string'||!Object.hasOwn(capabilities,id)||!Object.hasOwn(capabilities[id],goal))return raw;
  const defaults=capabilities[id][goal];
  const result={...defaults,...raw};
  if(defaults.study && raw?.study && typeof raw.study==='object') result.study={...defaults.study as Props,...raw.study};
  if(id==='spectral_band_lab' && result.view==='index' && result.indexKind!=='NDVI') result.view='compare';
  return result;
}
