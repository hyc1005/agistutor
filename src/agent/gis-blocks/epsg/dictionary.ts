import type { EvidenceTier } from '../types';

export type EpsgKind = 'geographic' | 'projected';
export type EpsgAreaSuitability = 'direct' | 'caution' | 'no';

export interface EpsgEntry {
  code: number;
  canonical: string;
  name: string;
  nameZh: string;
  kind: EpsgKind;
  kindLabel: string;
  unit: string;
  datum: string;
  areaCalculation: EpsgAreaSuitability;
  areaLabel: string;
  areaNote: string;
  scope: string;
  source: string;
  evidenceTier: EvidenceTier;
}

const IOGP_SOURCE = 'IOGP EPSG Geodetic Parameter Dataset';
const CGCS2000_SOURCE = 'IOGP EPSG / GB/T 22021 (CGCS2000)';

/**
 * Curated authoritative EPSG entries covering geographic CRS, Web Mercator,
 * CGCS2000 Gauss-Kruger zones, and standard equal-area projections.
 * Standard WGS 84 UTM zones (32601–32660, 32701–32760) are resolved via
 * exact IOGP zone definitions in `lookupEpsg`.
 */
export const EPSG_DICTIONARY: Readonly<Record<number, EpsgEntry>> = {
  4326: {
    code: 4326,
    canonical: 'EPSG:4326',
    name: 'WGS 84',
    nameZh: 'WGS 84 地理坐标系',
    kind: 'geographic',
    kindLabel: '地理坐标系（经纬度）',
    unit: '度（°）',
    datum: 'World Geodetic System 1984 (WGS 84)',
    areaCalculation: 'no',
    areaLabel: '不可直接计算',
    areaNote: '坐标单位为经纬度（度），不同纬度下 1° 经度对应的地面距离不同，直接按平面公式算面积会产生严重误差；应先重投影到合适的米制等面积或分带投影，或改用椭球面测地面积计算。',
    scope: '全球通用，GPS 定位、GeoJSON 默认交换与全球矢量数据存储。',
    source: IOGP_SOURCE,
    evidenceTier: 'local-authoritative',
  },
  4490: {
    code: 4490,
    canonical: 'EPSG:4490',
    name: 'China Geodetic Coordinate System 2000',
    nameZh: 'CGCS2000 国家大地坐标系',
    kind: 'geographic',
    kindLabel: '地理坐标系（经纬度）',
    unit: '度（°）',
    datum: 'China Geodetic Coordinate System 2000',
    areaCalculation: 'no',
    areaLabel: '不可直接计算',
    areaNote: '属于地理坐标系，坐标单位为度，不可直接用平面面积公式计算；需转换为对应的 CGCS2000 高斯-克吕格分带投影或等面积投影，或使用椭球面面积算法。',
    scope: '中国陆地与近海法定大地基准，国家级与地方测绘地理信息数据存储。',
    source: CGCS2000_SOURCE,
    evidenceTier: 'local-authoritative',
  },
  3857: {
    code: 3857,
    canonical: 'EPSG:3857',
    name: 'WGS 84 / Pseudo-Mercator',
    nameZh: 'Web 墨卡托投影（伪墨卡托）',
    kind: 'projected',
    kindLabel: '投影坐标系（平面）',
    unit: '米（m）',
    datum: 'WGS 84（球体近似投影）',
    areaCalculation: 'no',
    areaLabel: '不可直接计算',
    areaNote: '尽管单位名义上为米，但中高纬度面积放大畸变极剧烈（比例尺变形随 sec²φ 增长，如北纬 60° 面积放大约 4 倍），严禁直接用于面积或长距离量算。',
    scope: '在线瓦片底图与 Web 地图浏览（南北纬 85.06° 以内）。',
    source: IOGP_SOURCE,
    evidenceTier: 'local-authoritative',
  },
  4269: {
    code: 4269,
    canonical: 'EPSG:4269',
    name: 'NAD83',
    nameZh: 'NAD83 北美地理坐标系',
    kind: 'geographic',
    kindLabel: '地理坐标系（经纬度）',
    unit: '度（°）',
    datum: 'North American Datum 1983',
    areaCalculation: 'no',
    areaLabel: '不可直接计算',
    areaNote: '坐标单位为度，不可直接按平面公式计算面积；北美大范围面积统计通常重投影至 EPSG:5070 等面积投影。',
    scope: '北美地区（美国、加拿大、墨西哥）基础地理数据存储。',
    source: IOGP_SOURCE,
    evidenceTier: 'local-authoritative',
  },
  4258: {
    code: 4258,
    canonical: 'EPSG:4258',
    name: 'ETRS89',
    nameZh: 'ETRS89 欧洲地理坐标系',
    kind: 'geographic',
    kindLabel: '地理坐标系（经纬度）',
    unit: '度（°）',
    datum: 'European Terrestrial Reference System 1989',
    areaCalculation: 'no',
    areaLabel: '不可直接计算',
    areaNote: '坐标单位为度，不可直接用于平面面积计算；欧洲全境面积统计建议转换至 EPSG:3035 等面积投影。',
    scope: '欧洲地区大地基准与空间数据交换。',
    source: IOGP_SOURCE,
    evidenceTier: 'local-authoritative',
  },
  4214: {
    code: 4214,
    canonical: 'EPSG:4214',
    name: 'Beijing 1954',
    nameZh: '北京 54 地理坐标系',
    kind: 'geographic',
    kindLabel: '地理坐标系（经纬度）',
    unit: '度（°）',
    datum: 'Beijing 1954（克拉索夫斯基椭球）',
    areaCalculation: 'no',
    areaLabel: '不可直接计算',
    areaNote: '属于历史参心地理坐标系，单位为度，不可直接用于平面面积计算；新项目通常需按七参数/格网转换至 CGCS2000。',
    scope: '中国历史测绘与旧档案资料（已被 CGCS2000 替代）。',
    source: IOGP_SOURCE,
    evidenceTier: 'local-authoritative',
  },
  4610: {
    code: 4610,
    canonical: 'EPSG:4610',
    name: 'Xian 1980',
    nameZh: '西安 80 地理坐标系',
    kind: 'geographic',
    kindLabel: '地理坐标系（经纬度）',
    unit: '度（°）',
    datum: 'Xian 1980（IAG 1975 椭球）',
    areaCalculation: 'no',
    areaLabel: '不可直接计算',
    areaNote: '属于历史参心地理坐标系，单位为度，不可直接用于平面面积计算；需先投影或转换至 CGCS2000 体系。',
    scope: '中国历史测绘成果与既有行业数据（现行标准已过渡至 CGCS2000）。',
    source: IOGP_SOURCE,
    evidenceTier: 'local-authoritative',
  },

  // Equal-Area Projections (authoritative EPSG codes)
  6933: {
    code: 6933,
    canonical: 'EPSG:6933',
    name: 'WGS 84 / NSIDC EASE-Grid 2.0 Global',
    nameZh: 'WGS 84 全球等面积圆柱投影 (EASE-Grid 2.0)',
    kind: 'projected',
    kindLabel: '投影坐标系（等面积）',
    unit: '米（m）',
    datum: 'WGS 84',
    areaCalculation: 'direct',
    areaLabel: '可直接计算（等面积）',
    areaNote: '采用等面积圆柱投影（标准纬线 ±30°），单位为米，在有效范围内严格保持面积比例，适合全球或大尺度栅格/矢量面积统计。',
    scope: '全球范围（南北纬 86° 以内）遥感格网与大尺度面积分析。',
    source: IOGP_SOURCE,
    evidenceTier: 'local-authoritative',
  },
  8857: {
    code: 8857,
    canonical: 'EPSG:8857',
    name: 'WGS 84 / Equal Earth Greenwich',
    nameZh: 'WGS 84 等面积地球投影 (Equal Earth)',
    kind: 'projected',
    kindLabel: '投影坐标系（等面积）',
    unit: '米（m）',
    datum: 'WGS 84',
    areaCalculation: 'direct',
    areaLabel: '可直接计算（等面积）',
    areaNote: '伪圆柱等面积投影，单位为米，在保持全球各区域面积准确的同时兼顾较自然的陆地轮廓观感。',
    scope: '全球专题制图与洲际面积比较。',
    source: IOGP_SOURCE,
    evidenceTier: 'local-authoritative',
  },
  3035: {
    code: 3035,
    canonical: 'EPSG:3035',
    name: 'ETRS89-extended / LAEA Europe',
    nameZh: 'ETRS89 欧洲兰伯特方位等面积投影',
    kind: 'projected',
    kindLabel: '投影坐标系（等面积）',
    unit: '米（m）',
    datum: 'ETRS89',
    areaCalculation: 'direct',
    areaLabel: '可直接计算（等面积）',
    areaNote: '兰伯特方位等面积投影，单位为米，是欧盟 INSPIRE 与 Eurostat 推荐的泛欧统计与面积量算标准投影。',
    scope: '欧洲全境空间统计与土地覆盖面积核算。',
    source: IOGP_SOURCE,
    evidenceTier: 'local-authoritative',
  },
  5070: {
    code: 5070,
    canonical: 'EPSG:5070',
    name: 'NAD83 / Conus Albers',
    nameZh: 'NAD83 美国本土阿尔伯斯等面积圆锥投影',
    kind: 'projected',
    kindLabel: '投影坐标系（等面积）',
    unit: '米（m）',
    datum: 'NAD83',
    areaCalculation: 'direct',
    areaLabel: '可直接计算（等面积）',
    areaNote: '双标准纬线阿尔伯斯等面积圆锥投影，单位为米，适合美国本土大范围土地利用与生态面积统计。',
    scope: '美国本土（CONUS）国家级面积分析与专题制图。',
    source: IOGP_SOURCE,
    evidenceTier: 'local-authoritative',
  },
  3577: {
    code: 3577,
    canonical: 'EPSG:3577',
    name: 'GDA94 / Australian Albers',
    nameZh: 'GDA94 澳大利亚阿尔伯斯等面积投影',
    kind: 'projected',
    kindLabel: '投影坐标系（等面积）',
    unit: '米（m）',
    datum: 'GDA94',
    areaCalculation: 'direct',
    areaLabel: '可直接计算（等面积）',
    areaNote: '阿尔伯斯等面积圆锥投影，单位为米，可直接用于澳大利亚全国尺度面积计算。',
    scope: '澳大利亚大陆及周边海域面积统计。',
    source: IOGP_SOURCE,
    evidenceTier: 'local-authoritative',
  },

  // CGCS2000 3-degree Gauss-Kruger (with zone number: 35–41)
  4523: {
    code: 4523,
    canonical: 'EPSG:4523',
    name: 'CGCS2000 / 3-degree Gauss-Kruger zone 35',
    nameZh: 'CGCS2000 / 3 度分带高斯-克吕格 35 带（含带号）',
    kind: 'projected',
    kindLabel: '投影坐标系（平面）',
    unit: '米（m）',
    datum: 'CGCS2000',
    areaCalculation: 'caution',
    areaLabel: '分带内可直接估算',
    areaNote: '高斯克吕格为等角投影而非严格等面积投影，但在本 3 度带（103.5°E–106.5°E）内长度与面积变形极小，常用于大比例尺工程面积量算；跨带大范围统计应改用等面积投影。',
    scope: '中国 103.5°E–106.5°E（中央经线 105°E，如成都、重庆、贵阳一带）。',
    source: CGCS2000_SOURCE,
    evidenceTier: 'local-authoritative',
  },
  4524: {
    code: 4524,
    canonical: 'EPSG:4524',
    name: 'CGCS2000 / 3-degree Gauss-Kruger zone 36',
    nameZh: 'CGCS2000 / 3 度分带高斯-克吕格 36 带（含带号）',
    kind: 'projected',
    kindLabel: '投影坐标系（平面）',
    unit: '米（m）',
    datum: 'CGCS2000',
    areaCalculation: 'caution',
    areaLabel: '分带内可直接估算',
    areaNote: '3 度分带内面积变形极小，可用于带内城市与工程面积计算；跨多个分带时不建议直接叠加算面积。',
    scope: '中国 106.5°E–109.5°E（中央经线 108°E，如西安、南宁一带）。',
    source: CGCS2000_SOURCE,
    evidenceTier: 'local-authoritative',
  },
  4525: {
    code: 4525,
    canonical: 'EPSG:4525',
    name: 'CGCS2000 / 3-degree Gauss-Kruger zone 37',
    nameZh: 'CGCS2000 / 3 度分带高斯-克吕格 37 带（含带号）',
    kind: 'projected',
    kindLabel: '投影坐标系（平面）',
    unit: '米（m）',
    datum: 'CGCS2000',
    areaCalculation: 'caution',
    areaLabel: '分带内可直接估算',
    areaNote: '3 度分带内面积变形极小，可用于带内测绘与面积量算；跨带大区域分析宜改用等面积投影。',
    scope: '中国 109.5°E–112.5°E（中央经线 111°E，如太原、呼和浩特、洛阳一带）。',
    source: CGCS2000_SOURCE,
    evidenceTier: 'local-authoritative',
  },
  4526: {
    code: 4526,
    canonical: 'EPSG:4526',
    name: 'CGCS2000 / 3-degree Gauss-Kruger zone 38',
    nameZh: 'CGCS2000 / 3 度分带高斯-克吕格 38 带（含带号）',
    kind: 'projected',
    kindLabel: '投影坐标系（平面）',
    unit: '米（m）',
    datum: 'CGCS2000',
    areaCalculation: 'caution',
    areaLabel: '分带内可直接估算',
    areaNote: '3 度分带内变形很小，适合带内大比例尺量算；超出 112.5°E–115.5°E 后变形迅速增大。',
    scope: '中国 112.5°E–115.5°E（中央经线 114°E，如武汉、长沙、广州、深圳、郑州一带）。',
    source: CGCS2000_SOURCE,
    evidenceTier: 'local-authoritative',
  },
  4527: {
    code: 4527,
    canonical: 'EPSG:4527',
    name: 'CGCS2000 / 3-degree Gauss-Kruger zone 39',
    nameZh: 'CGCS2000 / 3 度分带高斯-克吕格 39 带（含带号）',
    kind: 'projected',
    kindLabel: '投影坐标系（平面）',
    unit: '米（m）',
    datum: 'CGCS2000',
    areaCalculation: 'caution',
    areaLabel: '分带内可直接估算',
    areaNote: '3 度分带内面积变形极小，常用于带内规划与宗地面积量算；大尺度跨带统计建议用等面积投影。',
    scope: '中国 115.5°E–118.5°E（中央经线 117°E，如北京、天津、济南、合肥一带）。',
    source: CGCS2000_SOURCE,
    evidenceTier: 'local-authoritative',
  },
  4528: {
    code: 4528,
    canonical: 'EPSG:4528',
    name: 'CGCS2000 / 3-degree Gauss-Kruger zone 40',
    nameZh: 'CGCS2000 / 3 度分带高斯-克吕格 40 带（含带号）',
    kind: 'projected',
    kindLabel: '投影坐标系（平面）',
    unit: '米（m）',
    datum: 'CGCS2000',
    areaCalculation: 'caution',
    areaLabel: '分带内可直接估算',
    areaNote: '3 度分带内变形很小，可用于带内测绘与面积量算；跨带统计需选用等面积投影。',
    scope: '中国 118.5°E–121.5°E（中央经线 120°E，如南京、杭州、苏州、上海西侧及青岛一带）。',
    source: CGCS2000_SOURCE,
    evidenceTier: 'local-authoritative',
  },
  4529: {
    code: 4529,
    canonical: 'EPSG:4529',
    name: 'CGCS2000 / 3-degree Gauss-Kruger zone 41',
    nameZh: 'CGCS2000 / 3 度分带高斯-克吕格 41 带（含带号）',
    kind: 'projected',
    kindLabel: '投影坐标系（平面）',
    unit: '米（m）',
    datum: 'CGCS2000',
    areaCalculation: 'caution',
    areaLabel: '分带内可直接估算',
    areaNote: '3 度分带内变形很小，可用于带内测绘与面积量算；跨带大范围统计宜选等面积投影。',
    scope: '中国 121.5°E–124.5°E（中央经线 123°E，如沈阳、大连、上海东侧一带）。',
    source: CGCS2000_SOURCE,
    evidenceTier: 'local-authoritative',
  },

  // CGCS2000 3-degree Gauss-Kruger (without zone number: CM 105E–123E)
  4544: {
    code: 4544,
    canonical: 'EPSG:4544',
    name: 'CGCS2000 / 3-degree Gauss-Kruger CM 105E',
    nameZh: 'CGCS2000 / 3 度分带高斯-克吕格（中央经线 105°E，无带号）',
    kind: 'projected',
    kindLabel: '投影坐标系（平面）',
    unit: '米（m）',
    datum: 'CGCS2000',
    areaCalculation: 'caution',
    areaLabel: '分带内可直接估算',
    areaNote: '东伪偏移 500,000 m（不含带号），带内面积变形极小，适合局部工程与城市量算。',
    scope: '中国 103.5°E–106.5°E（中央经线 105°E）。',
    source: CGCS2000_SOURCE,
    evidenceTier: 'local-authoritative',
  },
  4547: {
    code: 4547,
    canonical: 'EPSG:4547',
    name: 'CGCS2000 / 3-degree Gauss-Kruger CM 114E',
    nameZh: 'CGCS2000 / 3 度分带高斯-克吕格（中央经线 114°E，无带号）',
    kind: 'projected',
    kindLabel: '投影坐标系（平面）',
    unit: '米（m）',
    datum: 'CGCS2000',
    areaCalculation: 'caution',
    areaLabel: '分带内可直接估算',
    areaNote: '东伪偏移 500,000 m（不含带号），带内面积变形极小，常用于武汉、广州等区域工程测绘。',
    scope: '中国 112.5°E–115.5°E（中央经线 114°E）。',
    source: CGCS2000_SOURCE,
    evidenceTier: 'local-authoritative',
  },
  4548: {
    code: 4548,
    canonical: 'EPSG:4548',
    name: 'CGCS2000 / 3-degree Gauss-Kruger CM 117E',
    nameZh: 'CGCS2000 / 3 度分带高斯-克吕格（中央经线 117°E，无带号）',
    kind: 'projected',
    kindLabel: '投影坐标系（平面）',
    unit: '米（m）',
    datum: 'CGCS2000',
    areaCalculation: 'caution',
    areaLabel: '分带内可直接估算',
    areaNote: '东伪偏移 500,000 m（不含带号），带内面积变形极小，常用于京津冀一带大比例尺量算。',
    scope: '中国 115.5°E–118.5°E（中央经线 117°E）。',
    source: CGCS2000_SOURCE,
    evidenceTier: 'local-authoritative',
  },
  4549: {
    code: 4549,
    canonical: 'EPSG:4549',
    name: 'CGCS2000 / 3-degree Gauss-Kruger CM 120E',
    nameZh: 'CGCS2000 / 3 度分带高斯-克吕格（中央经线 120°E，无带号）',
    kind: 'projected',
    kindLabel: '投影坐标系（平面）',
    unit: '米（m）',
    datum: 'CGCS2000',
    areaCalculation: 'caution',
    areaLabel: '分带内可直接估算',
    areaNote: '东伪偏移 500,000 m（不含带号），带内面积变形极小，常用于长三角一带工程量算。',
    scope: '中国 118.5°E–121.5°E（中央经线 120°E）。',
    source: CGCS2000_SOURCE,
    evidenceTier: 'local-authoritative',
  },

  // CGCS2000 6-degree Gauss-Kruger (common zones 20–21)
  4498: {
    code: 4498,
    canonical: 'EPSG:4498',
    name: 'CGCS2000 / Gauss-Kruger zone 20',
    nameZh: 'CGCS2000 / 6 度分带高斯-克吕格 20 带（含带号）',
    kind: 'projected',
    kindLabel: '投影坐标系（平面）',
    unit: '米（m）',
    datum: 'CGCS2000',
    areaCalculation: 'caution',
    areaLabel: '分带内可近似估算',
    areaNote: '6 度分带（114°E–120°E）内米制量算误差较小，适合中小比例尺地形图与区域分析；高精度大范围面积统计仍建议等面积投影。',
    scope: '中国 114°E–120°E（中央经线 117°E，6 度分带）。',
    source: CGCS2000_SOURCE,
    evidenceTier: 'local-authoritative',
  },
  4499: {
    code: 4499,
    canonical: 'EPSG:4499',
    name: 'CGCS2000 / Gauss-Kruger zone 21',
    nameZh: 'CGCS2000 / 6 度分带高斯-克吕格 21 带（含带号）',
    kind: 'projected',
    kindLabel: '投影坐标系（平面）',
    unit: '米（m）',
    datum: 'CGCS2000',
    areaCalculation: 'caution',
    areaLabel: '分带内可近似估算',
    areaNote: '6 度分带（120°E–126°E）内米制量算误差较小，适合带内区域分析；跨带面积统计建议改用等面积投影。',
    scope: '中国 120°E–126°E（中央经线 123°E，6 度分带）。',
    source: CGCS2000_SOURCE,
    evidenceTier: 'local-authoritative',
  },
};

function formatLon(deg: number): string {
  if (deg === 0) return '0°';
  if (Math.abs(deg) === 180) return '180°';
  return deg > 0 ? `${deg}°E` : `${Math.abs(deg)}°W`;
}

/**
 * Authoritative IOGP WGS 84 UTM zone resolution:
 * - EPSG:32601 – EPSG:32660: WGS 84 / UTM zone 1N – 60N
 * - EPSG:32701 – EPSG:32760: WGS 84 / UTM zone 1S – 60S
 */
function resolveWgs84Utm(code: number): EpsgEntry | null {
  let hemi: 'N' | 'S' | null = null;
  let zone = 0;
  if (code >= 32601 && code <= 32660) {
    hemi = 'N';
    zone = code - 32600;
  } else if (code >= 32701 && code <= 32760) {
    hemi = 'S';
    zone = code - 32700;
  }
  if (!hemi || zone < 1 || zone > 60) return null;

  const lonMin = (zone - 1) * 6 - 180;
  const lonMax = lonMin + 6;
  const cm = lonMin + 3;
  const hemiZh = hemi === 'N' ? '北半球' : '南半球';
  const latRange = hemi === 'N' ? '0°–84°N' : '80°S–0°';

  return {
    code,
    canonical: `EPSG:${code}`,
    name: `WGS 84 / UTM zone ${zone}${hemi}`,
    nameZh: `WGS 84 / UTM 第 ${zone}${hemi} 带`,
    kind: 'projected',
    kindLabel: '投影坐标系（平面）',
    unit: '米（m）',
    datum: 'WGS 84',
    areaCalculation: 'caution',
    areaLabel: '分带内可近似估算',
    areaNote: `UTM 为横轴墨卡托等角投影（中央经线比例因子 0.9996）。在 ${zone}${hemi} 带内部面积变形较小，常用于局部/城市尺度量算；若研究区跨多个 UTM 分带或要求严格等面积，应改用等面积投影。`,
    scope: `${hemiZh} ${formatLon(lonMin)} 至 ${formatLon(lonMax)}（中央经线 ${formatLon(cm)}，纬度 ${latRange}）。`,
    source: IOGP_SOURCE,
    evidenceTier: 'local-authoritative',
  };
}

/**
 * Strictly look up an EPSG code from local authoritative data.
 * Returns `null` for any unknown or unverified code so callers fall back to raw text.
 */
export function lookupEpsg(code: number): EpsgEntry | null {
  if (!Number.isInteger(code) || code <= 0) return null;
  const curated = EPSG_DICTIONARY[code];
  if (curated) return curated;
  return resolveWgs84Utm(code);
}
