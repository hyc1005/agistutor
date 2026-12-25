import type { SpectralBandId, SpectralIndexKind, SpectralTargetId } from '../types.ts';

export interface SpectralBandDef {
  id: SpectralBandId;
  label: string;
  shortLabel: string;
  centerUm: number;
  minUm: number;
  maxUm: number;
}

export const SPECTRAL_BANDS: readonly SpectralBandDef[] = [
  { id: 'blue', label: '蓝光 Blue (B2)', shortLabel: 'Blue', centerUm: 0.48, minUm: 0.45, maxUm: 0.51 },
  { id: 'green', label: '绿光 Green (B3)', shortLabel: 'Green', centerUm: 0.56, minUm: 0.53, maxUm: 0.59 },
  { id: 'red', label: '红光 Red (B4)', shortLabel: 'Red', centerUm: 0.66, minUm: 0.64, maxUm: 0.67 },
  { id: 'nir', label: '近红外 NIR (B5)', shortLabel: 'NIR', centerUm: 0.86, minUm: 0.85, maxUm: 0.88 },
  { id: 'swir1', label: '短波红外1 SWIR1 (B6)', shortLabel: 'SWIR1', centerUm: 1.61, minUm: 1.57, maxUm: 1.65 },
  { id: 'swir2', label: '短波红外2 SWIR2 (B7)', shortLabel: 'SWIR2', centerUm: 2.20, minUm: 2.11, maxUm: 2.29 },
];

export const ATMOSPHERE_ABSORPTION_BANDS: readonly { minUm: number; maxUm: number; label: string }[] = [
  { minUm: 1.35, maxUm: 1.46, label: 'H₂O 强吸收' },
  { minUm: 1.80, maxUm: 1.96, label: 'H₂O 强吸收' },
];

/** Sampled wavelengths in micrometers (μm), 0.40 – 2.40 μm. */
export const SPECTRAL_WAVELENGTHS_UM: readonly number[] = [
  0.40, 0.48, 0.56, 0.66, 0.72, 0.78, 0.86, 1.00, 1.20, 1.40, 1.61, 1.88, 2.05, 2.20, 2.40,
];

export interface SpectralTargetProfile {
  id: SpectralTargetId;
  label: string;
  strokeVar: string;
  /** Reflectance [0..1] at each wavelength in SPECTRAL_WAVELENGTHS_UM */
  curve: readonly number[];
  /** Representative reflectance at each discrete band */
  bands: Record<SpectralBandId, number>;
}

function buildBands(curve: readonly number[]): Record<SpectralBandId, number> {
  // Indices in SPECTRAL_WAVELENGTHS_UM: 1=0.48(B), 2=0.56(G), 3=0.66(R), 6=0.86(NIR), 10=1.61(SWIR1), 13=2.20(SWIR2)
  return {
    blue: curve[1],
    green: curve[2],
    red: curve[3],
    nir: curve[6],
    swir1: curve[10],
    swir2: curve[13],
  };
}

const RAW_PROFILES: Record<
  SpectralTargetId,
  { label: string; strokeVar: string; curve: readonly number[] }
> = {
  healthy_veg: {
    label: '健康植被',
    strokeVar: 'var(--gp-moss)',
    curve: [0.04, 0.05, 0.12, 0.05, 0.30, 0.48, 0.52, 0.50, 0.44, 0.16, 0.24, 0.09, 0.15, 0.11, 0.08],
  },
  stressed_veg: {
    label: '胁迫/枯黄植被',
    strokeVar: 'var(--gp-ochre)',
    curve: [0.06, 0.08, 0.14, 0.16, 0.24, 0.30, 0.33, 0.34, 0.32, 0.18, 0.28, 0.14, 0.21, 0.19, 0.15],
  },
  clear_water: {
    label: '清澈水体',
    strokeVar: 'var(--gp-cobalt)',
    curve: [0.06, 0.07, 0.05, 0.03, 0.02, 0.01, 0.01, 0.005, 0.005, 0.002, 0.002, 0.002, 0.002, 0.002, 0.002],
  },
  turbid_water: {
    label: '浑浊泥沙水体',
    strokeVar: 'var(--gp-teal)',
    curve: [0.07, 0.09, 0.13, 0.11, 0.07, 0.04, 0.03, 0.02, 0.01, 0.005, 0.005, 0.004, 0.004, 0.004, 0.003],
  },
  dry_soil: {
    label: '干燥裸土',
    strokeVar: 'var(--gp-terracotta)',
    curve: [0.10, 0.14, 0.19, 0.24, 0.27, 0.29, 0.31, 0.35, 0.39, 0.34, 0.43, 0.35, 0.41, 0.39, 0.36],
  },
  wet_soil: {
    label: '湿润土壤',
    strokeVar: 'var(--gp-slate)',
    curve: [0.06, 0.08, 0.11, 0.14, 0.16, 0.18, 0.19, 0.22, 0.24, 0.14, 0.25, 0.12, 0.20, 0.18, 0.15],
  },
  urban: {
    label: '城市不透水面',
    strokeVar: 'var(--ink-soft, #525d6e)',
    curve: [0.16, 0.18, 0.20, 0.21, 0.22, 0.23, 0.24, 0.26, 0.28, 0.27, 0.31, 0.28, 0.29, 0.27, 0.24],
  },
  snow_ice: {
    label: '新雪/冰雪',
    strokeVar: '#64748b',
    curve: [0.90, 0.92, 0.91, 0.89, 0.86, 0.82, 0.76, 0.62, 0.35, 0.12, 0.06, 0.04, 0.04, 0.03, 0.03],
  },
};

export const SPECTRAL_TARGETS: Record<SpectralTargetId, SpectralTargetProfile> = Object.fromEntries(
  Object.entries(RAW_PROFILES).map(([id, def]) => [
    id,
    {
      id: id as SpectralTargetId,
      label: def.label,
      strokeVar: def.strokeVar,
      curve: def.curve,
      bands: buildBands(def.curve),
    },
  ]),
) as Record<SpectralTargetId, SpectralTargetProfile>;

export const COMPOSITE_PRESETS: readonly {
  id: string;
  label: string;
  r: SpectralBandId;
  g: SpectralBandId;
  b: SpectralBandId;
}[] = [
  { id: 'true_color', label: '真彩色 (R-G-B)', r: 'red', g: 'green', b: 'blue' },
  { id: 'std_false', label: '标准假彩色 (NIR-R-G)', r: 'nir', g: 'red', b: 'green' },
  { id: 'swir_false', label: '短波红外 (SWIR1-NIR-R)', r: 'swir1', g: 'nir', b: 'red' },
];

/** Deterministic display-stretched RGB hex color for a target under (R,G,B) band assignment. */
export function synthesizeBandColor(
  targetId: SpectralTargetId,
  redChannel: SpectralBandId,
  greenChannel: SpectralBandId,
  blueChannel: SpectralBandId,
): string {
  const bands = SPECTRAL_TARGETS[targetId].bands;
  const toByte = (refl: number) => {
    // 2% linear stretch + gamma 0.72 typical of remote sensing visualization
    const norm = Math.max(0, Math.min(1, refl / 0.62));
    const gamma = Math.pow(norm, 0.72);
    return Math.round(gamma * 245);
  };
  const r = toByte(bands[redChannel]);
  const g = toByte(bands[greenChannel]);
  const b = toByte(bands[blueChannel]);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function computeSpectralIndex(
  kind: SpectralIndexKind,
  bands: { red: number; green: number; nir: number; swir1: number },
): number {
  const safeRatio = (num: number, den: number) => (Math.abs(den) < 1e-6 ? 0 : num / den);
  if (kind === 'NDVI') return safeRatio(bands.nir - bands.red, bands.nir + bands.red);
  if (kind === 'NDWI') return safeRatio(bands.green - bands.nir, bands.green + bands.nir);
  return safeRatio(bands.swir1 - bands.nir, bands.swir1 + bands.nir);
}

export function interpretNdvi(ndvi: number): string {
  if (ndvi >= 0.6) return '高郁闭度健康植被（高值区易饱和）';
  if (ndvi >= 0.3) return '中等覆盖植被或农作物';
  if (ndvi >= 0.1) return '稀疏植被 / 裸土过渡区';
  if (ndvi >= -0.1) return '裸土 / 建筑不透水面';
  return '水体 / 冰雪（近红外强吸收）';
}
