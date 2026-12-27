export const GIS_PRIMITIVE_IDS = [
  'raster_grid_inspector',
  'spatial_geometry_lab',
  'spectral_band_lab',
  'survey_gnss_geometry',
  'choropleth_classifier',
  'spatial_structure_stepper',
  'profile_cross_section',
  'concept_flow_card',
] as const;

export type GisPrimitiveId = (typeof GIS_PRIMITIVE_IDS)[number];

export type PrimitiveEvidenceTier = 'local-authoritative' | 'structured-primitive';

/* ── 1. raster_grid_inspector ────────────────────────────────────────────── */
export type RasterInspectorMode =
  | 'd8_hydrology'
  | 'terrain_slope_aspect'
  | 'focal_kernel'
  | 'map_algebra';

export type RasterPresetId = 'valley' | 'confluence' | 'ridge' | 'flat';
export type FocalKernelKind = 'mean' | 'gaussian' | 'sobel_x' | 'laplacian' | 'median';
export type MapAlgebraOp = 'weighted_sum' | 'difference' | 'reclassify' | 'ndvi_grid';

export interface RasterGridInspectorProps {
  mode: RasterInspectorMode;
  preset: RasterPresetId;
  kernel: FocalKernelKind;
  algebraOp: MapAlgebraOp;
  cellSize: number;
  riverThreshold: number;
  reclassThreshold: number;
  focusRow: number;
  focusCol: number;
  weightA: number;
}

/* ── 2. spatial_geometry_lab ─────────────────────────────────────────────── */
export type SpatialGeometryMode = 'overlay_ops' | 'de9im_topology' | 'spatial_sql_filter';
export type OverlayOpKind = 'intersection' | 'union' | 'difference' | 'sym_difference' | 'clip' | 'buffer';
export type De9imRelationKind =
  | 'disjoint'
  | 'touches'
  | 'crosses'
  | 'within'
  | 'contains'
  | 'overlaps'
  | 'equals'
  | 'covers';
export type SpatialSqlPredicate = 'ST_Intersects' | 'ST_Within' | 'ST_DWithin';

export interface SpatialGeometryLabProps {
  mode: SpatialGeometryMode;
  overlayOp: OverlayOpKind;
  bufferRadius: number;
  de9imRelation: De9imRelationKind;
  sqlPredicate: SpatialSqlPredicate;
  sqlStage: 'bbox_filter' | 'exact_refine';
  queryX: number;
  queryY: number;
  querySize: number;
  dwithinDist: number;
}

/* ── 3. spectral_band_lab ────────────────────────────────────────────────── */
export type SpectralTargetId =
  | 'healthy_veg'
  | 'stressed_veg'
  | 'clear_water'
  | 'turbid_water'
  | 'dry_soil'
  | 'wet_soil'
  | 'urban'
  | 'snow_ice';

export type SpectralBandId = 'blue' | 'green' | 'red' | 'nir' | 'swir1' | 'swir2';
export type SpectralIndexKind = 'NDVI' | 'NDWI' | 'NDBI';

export interface SpectralBandLabProps {
  observedBand?: SpectralBandId;
  targets: SpectralTargetId[];
  redChannel: SpectralBandId;
  greenChannel: SpectralBandId;
  blueChannel: SpectralBandId;
  view?: 'curve' | 'compare' | 'index';
  indexKind: SpectralIndexKind;
  customRed: number;
  customNir: number;
  showAtmosphere: boolean;
}

/* ── 4. survey_gnss_geometry ─────────────────────────────────────────────── */
export type SurveyGnssMode =
  | 'leveling_traverse'
  | 'gnss_trilateration_dop'
  | 'precision_accuracy_target';

export interface LevelingStationInput {
  from: string;
  to: string;
  backsight: number;
  foresight: number;
  distKm: number;
}

export interface SurveyGnssGeometryProps {
  focus?: import('./gnss-lesson').GnssFocus;
  third?: boolean;
  tolerance?: number;
  direction?: number;
  mode: SurveyGnssMode;
  startElev: number;
  targetEndElev: number;
  closedLoop: boolean;
  stations: LevelingStationInput[];
  satAngles: number[];
  rangeSigmaM: number;
  clockBiasM: number;
  biasX: number;
  biasY: number;
  spreadSigma: number;
}

/* ── 5. choropleth_classifier ────────────────────────────────────────────── */
export type ClassificationMethod = 'equal_interval' | 'quantile' | 'jenks' | 'std_dev';
export type ChoroplethDatasetId = 'skewed_income' | 'urban_density' | 'bimodal_rain';
export type ChoroplethRampId = 'teal' | 'ochre' | 'cobalt' | 'diverging';

export interface ChoroplethClassifierProps {
  dataset: ChoroplethDatasetId;
  method: ClassificationMethod;
  classes: number;
  ramp: ChoroplethRampId;
  customValues?: number[];
  unitLabel: string;
}

/* ── 6. spatial_structure_stepper ────────────────────────────────────────── */
export type StructureStepperMode = 'quadtree' | 'rtree' | 'dijkstra' | 'bfs_dfs' | 'linear_heap';

export interface SpatialStructureStepperProps {
  mode: StructureStepperMode;
  step: number;
  quadCapacity: number;
  traversalKind: 'bfs' | 'dfs';
  linearKind: 'stack' | 'queue' | 'min_heap';
  blockFastEdge: boolean;
}

/* ── 7. profile_cross_section ────────────────────────────────────────────── */
export type ProfileMode = 'terrain_profile' | 'stratified_layers';
export type StratifiedPresetId =
  | 'earth_interior'
  | 'soil_horizons'
  | 'atmosphere_layers'
  | 'geologic_strata';

export interface StratifiedLayerItem {
  name: string;
  depthLabel: string;
  thickness: number;
  summary: string;
  tone: 'teal' | 'slate' | 'ochre' | 'cobalt' | 'moss' | 'terracotta';
}

export interface ProfileCrossSectionProps {
  mode: ProfileMode;
  elevations: number[];
  stepDistM: number;
  observerIdx: number;
  targetIdx: number;
  observerHeightM: number;
  stratifiedPreset: StratifiedPresetId;
  selectedLayerIdx: number;
  customLayers?: StratifiedLayerItem[];
}

/* ── 8. concept_flow_card ────────────────────────────────────────────────── */
export type ConceptFlowMode = 'compare' | 'pipeline';

export interface ConceptCompareRow {
  label: string;
  value: string;
}

export interface ConceptCompareItem {
  name: string;
  badge?: string;
  rows: ConceptCompareRow[];
  /** @deprecated Legacy fallback fields, normalized into `rows` */
  essence?: string;
  /** @deprecated Legacy fallback fields, normalized into `rows` */
  useCase?: string;
  /** @deprecated Legacy fallback fields, normalized into `rows` */
  limitation?: string;
}

export interface ConceptPipelineStep {
  title: string;
  /** Compact 1-line preview shown on the step card (optional, <= 24 chars) */
  summary?: string;
  /** 2-3 discipline-adaptive detail rows (e.g. 触发条件/关键过程/地质结果 or 输入数据/处理步骤/输出成果) */
  rows: ConceptCompareRow[];
  askPrompt?: string;
  /** @deprecated Legacy fallback fields, normalized into `rows` */
  input?: string;
  /** @deprecated Legacy fallback fields, normalized into `rows` */
  operator?: string;
  /** @deprecated Legacy fallback fields, normalized into `rows` */
  output?: string;
}

export interface ConceptFlowCardProps {
  mode: ConceptFlowMode;
  topic: string;
  items: ConceptCompareItem[];
  steps: ConceptPipelineStep[];
  activeStep: number;
}

export interface GisPrimitivePropsMap {
  raster_grid_inspector: RasterGridInspectorProps;
  spatial_geometry_lab: SpatialGeometryLabProps;
  spectral_band_lab: SpectralBandLabProps;
  survey_gnss_geometry: SurveyGnssGeometryProps;
  choropleth_classifier: ChoroplethClassifierProps;
  spatial_structure_stepper: SpatialStructureStepperProps;
  profile_cross_section: ProfileCrossSectionProps;
  concept_flow_card: ConceptFlowCardProps;
}

export interface PrimitivePropAdjustment {
  field: string;
  from: unknown;
  to: unknown;
  hint: string;
}

export interface GisPrimitiveInstance<T extends GisPrimitiveId = GisPrimitiveId> {
  callId: string;
  primitiveId: T;
  title: string;
  props: GisPrimitivePropsMap[T];
  caption?: string;
  summary: string;
  evidenceTier: PrimitiveEvidenceTier;
  groundedTerms?: string[];
}

export interface GisPrimitiveSpec<T extends GisPrimitiveId = GisPrimitiveId> {
  id: T;
  title: string;
  getEvidenceTier(props: GisPrimitivePropsMap[T]): PrimitiveEvidenceTier;
  propHints: Record<string, string>;
  validateAndNormalize(raw: Record<string, unknown> | undefined): GisPrimitivePropsMap[T];
  computeGroundTruthSummary(props: GisPrimitivePropsMap[T]): string;
  extractGroundingText(props: GisPrimitivePropsMap[T]): string;
}

const VALID_PRIMITIVE_IDS = new Set<string>(GIS_PRIMITIVE_IDS);

export function isGisPrimitiveId(value: unknown): value is GisPrimitiveId {
  return typeof value === 'string' && VALID_PRIMITIVE_IDS.has(value);
}

export function isGisPrimitiveInstance(value: unknown): value is GisPrimitiveInstance {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    isGisPrimitiveId(v.primitiveId) &&
    typeof v.title === 'string' &&
    typeof v.summary === 'string' &&
    (v.evidenceTier === 'local-authoritative' || v.evidenceTier === 'structured-primitive') &&
    typeof v.props === 'object' &&
    v.props !== null &&
    !Array.isArray(v.props)
  );
}
