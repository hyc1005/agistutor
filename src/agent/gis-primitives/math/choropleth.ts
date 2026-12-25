import type {
  ChoroplethDatasetId,
  ChoroplethRampId,
  ClassificationMethod,
} from '../types.ts';

export interface ChoroplethDatasetMeta {
  id: ChoroplethDatasetId;
  label: string;
  unit: string;
  values: readonly number[];
  regionNames: readonly string[];
}

const REGION_NAMES_16: readonly string[] = [
  '北区', '北东', '东岗', '港湾',
  '西坡', '老城', '核心', '新湾',
  '南林', '文教', '科园', '滨海',
  '郊西', '农田', '谷地', '南岬',
];

export const CHOROPLETH_DATASETS: Record<ChoroplethDatasetId, ChoroplethDatasetMeta> = {
  skewed_income: {
    id: 'skewed_income',
    label: '右偏态：区域人均 GDP',
    unit: '万元',
    // Classic heavily right-skewed distribution where Equal Interval hides variation among low regions!
    values: [3.2, 3.8, 4.1, 4.5, 4.9, 5.4, 6.2, 6.8, 7.5, 8.9, 10.4, 12.1, 16.5, 22.8, 34.0, 48.5],
    regionNames: REGION_NAMES_16,
  },
  urban_density: {
    id: 'urban_density',
    label: '单核集聚：人口密度',
    unit: '百人/km²',
    values: [4, 7, 11, 9, 14, 38, 86, 44, 12, 29, 52, 21, 5, 8, 15, 6],
    regionNames: REGION_NAMES_16,
  },
  bimodal_rain: {
    id: 'bimodal_rain',
    label: '双峰分布：年降水量',
    unit: 'mm',
    values: [310, 345, 380, 410, 360, 420, 455, 490, 920, 965, 1040, 1120, 980, 1090, 1185, 1260],
    regionNames: REGION_NAMES_16,
  },
};

export interface ClassificationResult {
  method: ClassificationMethod;
  methodLabel: string;
  classes: number;
  values: number[];
  min: number;
  max: number;
  mean: number;
  stdDev: number;
  /** Length = classes + 1: [min, b1, b2, ..., max] */
  breaks: number[];
  /** Per-datum class index in [0..classes-1] */
  assignments: number[];
  /** Per-class element count */
  counts: number[];
  /** Goodness of Variance Fit in [0..1] */
  gvf: number;
  sdam: number;
  sdcm: number;
}

const METHOD_LABELS: Record<ClassificationMethod, string> = {
  equal_interval: '等间距 (Equal Interval)',
  quantile: '分位数 (Quantile)',
  jenks: '自然断点 (Fisher-Jenks)',
  std_dev: '标准差 (Std Dev)',
};

/** Exact Fisher-Jenks 1D dynamic programming optimal k-means breaks. */
function computeJenksBreaks(sorted: number[], k: number): number[] {
  const n = sorted.length;
  const kk = Math.max(2, Math.min(k, n));
  // lowerClassLimits[i][j] = 1-based start index of class j ending at i (1-based)
  const lower: number[][] = Array.from({ length: n + 1 }, () => Array(kk + 1).fill(1));
  const variance: number[][] = Array.from({ length: n + 1 }, () => Array(kk + 1).fill(Infinity));

  for (let j = 1; j <= kk; j++) {
    lower[1][j] = 1;
    variance[1][j] = 0;
  }
  for (let i = 1; i <= n; i++) {
    let sum = 0;
    let sumSq = 0;
    for (let m = 1; m <= i; m++) {
      const idx = i - m + 1;
      const val = sorted[idx - 1];
      sum += val;
      sumSq += val * val;
      const v = Math.max(0, sumSq - (sum * sum) / m);
      if (idx === 1) {
        variance[i][1] = v;
        lower[i][1] = 1;
      } else {
        for (let j = 2; j <= kk; j++) {
          const candidate = v + variance[idx - 1][j - 1];
          if (candidate < variance[i][j]) {
            variance[i][j] = candidate;
            lower[i][j] = idx;
          }
        }
      }
    }
  }

  const breaks = new Array<number>(kk + 1);
  breaks[0] = sorted[0];
  breaks[kk] = sorted[n - 1];
  let idx = n;
  for (let j = kk; j >= 2; j--) {
    const startIdx = lower[idx][j]; // 1-based start of class j
    const prevEnd = Math.max(1, startIdx - 1);
    breaks[j - 1] = sorted[prevEnd - 1];
    idx = prevEnd;
  }
  return breaks;
}

export function classifyValues(
  rawValues: readonly number[],
  method: ClassificationMethod,
  classes: number,
): ClassificationResult {
  const values = rawValues.filter((v) => Number.isFinite(v));
  const safeValues = values.length >= 4 ? values : [...CHOROPLETH_DATASETS.skewed_income.values];
  const sorted = [...safeValues].sort((a, b) => a - b);
  const n = sorted.length;
  const min = sorted[0];
  const max = sorted[n - 1];
  const mean = safeValues.reduce((a, b) => a + b, 0) / n;
  const sdam = safeValues.reduce((a, v) => a + (v - mean) ** 2, 0);
  const stdDev = Math.sqrt(sdam / n);
  const k = Math.max(3, Math.min(7, Math.min(classes, n)));

  let breaks: number[];
  if (max - min < 1e-9) {
    breaks = Array.from({ length: k + 1 }, () => min);
  } else if (method === 'equal_interval') {
    const step = (max - min) / k;
    breaks = Array.from({ length: k + 1 }, (_, i) => (i === k ? max : min + i * step));
  } else if (method === 'quantile') {
    breaks = [min];
    for (let c = 1; c < k; c++) {
      const pos = (c * n) / k;
      const idx = Math.min(n - 1, Math.max(0, Math.floor(pos) - 1));
      breaks.push(sorted[idx]);
    }
    breaks.push(max);
  } else if (method === 'jenks') {
    breaks = computeJenksBreaks(sorted, k);
  } else {
    // std_dev centered around mean
    const half = k / 2;
    const stepSd = Math.max(1e-6, stdDev);
    breaks = [min];
    for (let c = 1; c < k; c++) {
      const b = mean + (c - half) * stepSd;
      breaks.push(Math.max(min, Math.min(max, b)));
    }
    breaks.push(max);
    breaks.sort((a, b) => a - b);
  }

  // Assign each datum deterministically
  const assignments = safeValues.map((v) => {
    for (let c = 0; c < k; c++) {
      if (c === k - 1 || v <= breaks[c + 1] + 1e-9) return c;
    }
    return k - 1;
  });

  const counts = Array(k).fill(0);
  const classSums = Array(k).fill(0);
  for (let i = 0; i < safeValues.length; i++) {
    const c = assignments[i];
    counts[c] += 1;
    classSums[c] += safeValues[i];
  }
  const classMeans = classSums.map((s, c) => (counts[c] > 0 ? s / counts[c] : 0));
  let sdcm = 0;
  for (let i = 0; i < safeValues.length; i++) {
    const c = assignments[i];
    sdcm += (safeValues[i] - classMeans[c]) ** 2;
  }
  const gvf = sdam > 1e-9 ? Math.max(0, Math.min(1, (sdam - sdcm) / sdam)) : 1;

  return {
    method,
    methodLabel: METHOD_LABELS[method],
    classes: k,
    values: safeValues,
    min,
    max,
    mean,
    stdDev,
    breaks,
    assignments,
    counts,
    gvf,
    sdam,
    sdcm,
  };
}

/** Curated Editorial-Diorama mineral color ramps (light & dark compatible). */
const RAMP_STOPS: Record<ChoroplethRampId, readonly string[]> = {
  teal: ['#d7f0eb', '#9bd8ce', '#56b8ab', '#1f9185', '#0f6a62', '#0a4a45', '#063330'],
  ochre: ['#f7ecd4', '#ebd29d', '#dcb068', '#c5873a', '#9f6321', '#784616', '#542f0d'],
  cobalt: ['#dce7f7', '#abc4ec', '#749bdd', '#4572c4', '#28519d', '#193873', '#10254f'],
  diverging: ['#28519d', '#6b94d6', '#bdd2ef', '#e7eaee', '#e6b88a', '#c97a40', '#96421d'],
};

export function sampleRampColors(ramp: ChoroplethRampId, classes: number): string[] {
  const palette = RAMP_STOPS[ramp];
  const k = Math.max(3, Math.min(7, classes));
  return Array.from({ length: k }, (_, i) => {
    const idx = Math.round((i * (palette.length - 1)) / (k - 1));
    return palette[idx];
  });
}
