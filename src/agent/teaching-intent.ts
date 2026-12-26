// Resolve teaching goals only when a caller did not specify a view.
// The tool still validates props and derives evidence from its registry.
type Props=Record<string,unknown>;
const capabilities:Record<string,Record<string,Props>>={
  spectral_band_lab:{compare:{view:'compare'},explore:{view:'curve'},calculate:{view:'index',indexKind:'NDVI'}},
  survey_gnss_geometry:{compare:{mode:'gnss_trilateration_dop',satAngles:[30,52,74,96]}},
  spatial_structure_stepper:{trace:{mode:'dijkstra',step:0}},
  profile_cross_section:{explore:{mode:'terrain_profile'}},
  raster_grid_inspector:{trace:{mode:'d8_hydrology'}},
  spatial_geometry_lab:{trace:{mode:'spatial_sql_filter'}},
  idw_surface:{explore:{study:{scene:'hotspot'}},calculate:{study:{scene:'symmetric'},probeX:50,probeY:50,showWeights:true}},
  variogram_curve:{explore:{study:{scene:'smooth'}},calculate:{study:{scene:'smooth',auto:true}}},
};
export function teachingProps(id:string,raw?:Props){
  const goal=raw?.goal;
  if(typeof goal!=='string'||!Object.hasOwn(capabilities,id)||!Object.hasOwn(capabilities[id],goal))return raw;
  const defaults=capabilities[id][goal];
  const result={...defaults,...raw};
  if(defaults.study && raw?.study && typeof raw.study==='object') result.study={...defaults.study as Props,...raw.study};
  if(id==='spectral_band_lab' && result.view==='index' && result.indexKind!=='NDVI') result.view='compare';
  return result;
}
