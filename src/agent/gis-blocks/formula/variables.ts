import type { MathNode } from './parser.ts';

export interface FormulaVariableInfo {
  /** Key used for deduplication and matching, e.g. "w_i", "d_i", "phi". */
  key: string;
  /** Compact plain symbol label (for accessibility/fallback), e.g. "wᵢ", "dᵢ", "φ". */
  symbol: string;
  /** Structured math typography parts so the legend matches the formula font & true subscripts. */
  symBase: string;
  symSub?: string;
  symSuffix?: string;
  /** Short 2–5 char label for the compact single-line strip. */
  shortLabel: string;
  /** Detailed GIS explanation including unit / zero-denominator caveat when relevant. */
  detail: string;
}

interface FormulaProfile {
  /** Returns true when the formula unambiguously matches this standard GIS formula family. */
  matches(latex: string, tokens: Set<string>): boolean;
  /** Ordered list of grounded variable explanations for this formula family. */
  variables: FormulaVariableInfo[];
}

/**
 * Local authoritative GIS formula symbol profiles.
 * Variables are ONLY explained when the formula context is unambiguous (never guessed for arbitrary algebra).
 */
const GIS_FORMULA_PROFILES: readonly FormulaProfile[] = [
  {
    // Web Mercator / Mercator area scale distortion: k_A = sec^2(phi) or A_proj = A_true * sec^2(phi)
    matches: (latex) => /\\sec\^2\s*\\(?:var)?phi/.test(latex),
    variables: [
      {
        key: 'A_proj',
        symbol: 'A_proj',
        symBase: 'A',
        symSub: 'proj',
        shortLabel: '投影面积',
        detail: '投影面积：在 Web 墨卡托平面上直接量算得到的表观面积（高纬度会被严重放大）。',
      },
      {
        key: 'A_true',
        symbol: 'A_true',
        symBase: 'A',
        symSub: 'true',
        shortLabel: '实地面积',
        detail: '实地面积：椭球面或等面积投影下的真实地表参考面积。',
      },
      {
        key: 'k_A',
        symbol: 'k_A',
        symBase: 'k',
        symSub: 'A',
        shortLabel: '面积畸变倍数',
        detail: '面积畸变倍数：投影面积与实地面积之比；无畸变为 1，北纬 60° 处约为 4。',
      },
      {
        key: 'phi',
        symbol: 'φ',
        symBase: 'φ',
        shortLabel: '地理纬度',
        detail: '地理纬度 φ（°）：越接近两极，sec²φ 趋于无穷大。',
      },
    ],
  },
  {
    // Inverse Distance Weighting (IDW): \hat{z}(x_0) = \frac{\sum w_i z_i}{\sum w_i}, w_i = 1 / d_i^p
    matches: (latex) =>
      /w_i/.test(latex) && (/d_i/.test(latex) || /z_i/.test(latex)),
    variables: [
      {
        key: 'w_i',
        symbol: 'wᵢ',
        symBase: 'w',
        symSub: 'i',
        shortLabel: '距离权重',
        detail: 'wᵢ：第 i 个已知样本点的权重，随距离增大而衰减，通常取 wᵢ = 1 / dᵢᵖ。',
      },
      {
        key: 'd_i',
        symbol: 'dᵢ',
        symBase: 'd',
        symSub: 'i',
        shortLabel: '样本距离',
        detail: 'dᵢ：待插值点 x₀ 到第 i 个样本点的平面距离（通常为米）；当 dᵢ = 0 时分母为零，直接取该点观测值 zᵢ。',
      },
      {
        key: 'z_hat',
        symbol: 'ẑ(x₀)',
        symBase: 'ẑ',
        symSuffix: '(x₀)',
        shortLabel: '待估测值',
        detail: 'ẑ(x₀)：待插值位置 x₀ 处的预测属性值（与样本观测值 zᵢ 单位一致）。',
      },
      {
        key: 'z_i',
        symbol: 'zᵢ',
        symBase: 'z',
        symSub: 'i',
        shortLabel: '样本观测值',
        detail: 'zᵢ：第 i 个已知样点的实测属性值（如高程、降雨量或污染物浓度）。',
      },
      {
        key: 'p',
        symbol: 'p',
        symBase: 'p',
        shortLabel: '距离衰减幂',
        detail: 'p：幂参数（通常 p ≥ 1，常用 p = 2）；p 越大，近邻样点权重占比越集中。',
      },
      {
        key: 'n',
        symbol: 'n',
        symBase: 'n',
        shortLabel: '参与样点数',
        detail: 'n：纳入本次局部或全局插值计算的已知样本点总数。',
      },
    ],
  },
  {
    // NDVI: (NIR - Red) / (NIR + Red)
    matches: (latex) => /NIR/.test(latex) && /Red|RED/.test(latex),
    variables: [
      {
        key: 'NIR',
        symbol: 'NIR',
        symBase: 'NIR',
        shortLabel: '近红外反射率',
        detail: 'NIR：近红外波段地表反射率（健康植被在此波段呈强反射）。',
      },
      {
        key: 'Red',
        symbol: 'Red',
        symBase: 'Red',
        shortLabel: '红光反射率',
        detail: 'Red：红光波段地表反射率（叶绿素强烈吸收红光）；当 NIR + Red = 0 时分母为零，需标记为无数据。',
      },
    ],
  },
];

function collectPresentKeys(latex: string, _ast: MathNode[]): Set<string> {
  const present = new Set<string>();
  if (/A_\{?\\text\{proj\}|A_\{?proj\}?/.test(latex)) present.add('A_proj');
  if (/A_\{?\\text\{true\}|A_\{?true\}?/.test(latex)) present.add('A_true');
  if (/k_A/.test(latex)) present.add('k_A');
  if (/\\(?:var)?phi/.test(latex)) present.add('phi');
  if (/\\hat\{?z\}?/.test(latex)) present.add('z_hat');
  if (/w_i/.test(latex)) present.add('w_i');
  if (/z_i/.test(latex)) present.add('z_i');
  if (/d_i/.test(latex)) present.add('d_i');
  if (/\^\{?p\}?/.test(latex)) present.add('p');
  if (/\^\{?n\}?/.test(latex)) present.add('n');
  if (/NIR/.test(latex)) present.add('NIR');
  if (/Red|RED/.test(latex)) present.add('Red');
  return present;
}

/**
 * Resolves grounded variable explanations for a parsed GIS display formula.
 * Returns only variables that BOTH appear in this formula AND belong to a verified GIS formula profile.
 * Never fabricates meanings for unknown symbols.
 */
export function resolveFormulaVariables(latex: string, ast: MathNode[]): FormulaVariableInfo[] {
  const present = collectPresentKeys(latex, ast);
  const out: FormulaVariableInfo[] = [];
  const seen = new Set<string>();

  for (const profile of GIS_FORMULA_PROFILES) {
    if (!profile.matches(latex, present)) continue;
    for (const v of profile.variables) {
      if (present.has(v.key) && !seen.has(v.key)) {
        seen.add(v.key);
        out.push(v);
      }
    }
  }
  return out;
}
