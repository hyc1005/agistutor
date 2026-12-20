import {
  ACHIEVEMENTS,
  type AchievementId,
  type CustomCourseCompletion,
  type SealIconKind,
} from './achievements.ts';
import type { CapabilityDomain } from './curriculum.ts';
import type { Locale } from './i18n.ts';
import { assetUrl } from './base-url.ts';

export type { SealIconKind };

export type ArchiveSkin = 'archival' | 'obsidian';
export type ArchiveFormat = 'desktop' | 'mobile';
export type ArchivePlateStyle = 'duotone' | 'relief';

export type ArchiveScene = {
  index: string;
  id: string;
  style: ArchivePlateStyle;
  epsgNum: string;
  epsg: string;
  crsName: string;
  regionEn: string;
  landmarkZh: string;
  coords: string;
  metaLine: string;
};

export type ArchiveSkinTokens = {
  id: ArchiveSkin;
  isDark: boolean;
  labelZh: string;
  labelEn: string;
  bg: string;
  ink: string;
  inkSoft: string;
  inkFaint: string;
  rule: string;
  accent: string;
  accentAlt: string;
  ringInner: string;
  fillUnlocked: string;
  ringLocked: string;
  textLocked: string;
};

export type ArchiveLayoutSpec = {
  format: ArchiveFormat;
  labelZh: string;
  labelEn: string;
  logicalWidth: number;
  logicalHeight: number;
  exportScale: number;
  exportWidth: number;
  exportHeight: number;
  safeZone: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
};

export type ArchiveSealItem = {
  id: string;
  code: string;
  name: string;
  unlocked: boolean;
  icon: SealIconKind;
  isGuest?: boolean;
};

export const ARCHIVE_SKIN_TOKENS: Record<ArchiveSkin, ArchiveSkinTokens> = {
  archival: {
    id: 'archival',
    isDark: false,
    labelZh: '白昼典藏',
    labelEn: 'Archival Light',
    bg: '#F4F1EA',
    ink: '#1A1C1B',
    inkSoft: 'rgba(26, 28, 27, 0.73)',
    inkFaint: 'rgba(26, 28, 27, 0.56)',
    rule: 'rgba(26, 28, 27, 0.11)',
    accent: '#1E3A5F',
    accentAlt: '#2E527D',
    ringInner: 'rgba(30, 58, 95, 0.28)',
    fillUnlocked: 'rgba(30, 58, 95, 0.035)',
    ringLocked: 'rgba(26, 28, 27, 0.29)',
    textLocked: 'rgba(26, 28, 27, 0.52)',
  },
  obsidian: {
    id: 'obsidian',
    isDark: true,
    labelZh: '暗黑铜版',
    labelEn: 'Obsidian Brass',
    bg: '#0E1216',
    ink: '#EFECE4',
    inkSoft: 'rgba(239, 236, 228, 0.74)',
    inkFaint: 'rgba(239, 236, 228, 0.56)',
    rule: 'rgba(239, 236, 228, 0.11)',
    accent: '#C9A96E',
    accentAlt: '#A68852',
    ringInner: 'rgba(201, 169, 110, 0.34)',
    fillUnlocked: 'rgba(201, 169, 110, 0.055)',
    ringLocked: 'rgba(239, 236, 228, 0.28)',
    textLocked: 'rgba(239, 236, 228, 0.54)',
  },
};

export const ARCHIVE_LAYOUTS: Record<ArchiveFormat, ArchiveLayoutSpec> = {
  desktop: {
    format: 'desktop',
    labelZh: '桌面 16:9',
    labelEn: 'Desktop 16:9',
    logicalWidth: 1600,
    logicalHeight: 900,
    exportScale: 1.5,
    exportWidth: 2400,
    exportHeight: 1350,
    safeZone: {
      left: 52,
      top: 96,
      width: 636,
      height: 720,
    },
  },
  mobile: {
    format: 'mobile',
    labelZh: '手机 9:16',
    labelEn: 'Mobile 9:16',
    logicalWidth: 900,
    logicalHeight: 1600,
    exportScale: 1.5,
    exportWidth: 1350,
    exportHeight: 2400,
    safeZone: {
      left: 48,
      top: 86,
      width: 804,
      height: 654,
    },
  },
};

/** 24-Series AGISTutor CRS Atlas Master Catalog (aligned with catalog_24.mjs). */
export const ARCHIVE_ATLAS_24: readonly ArchiveScene[] = [
  {
    index: '01',
    id: '01-epsg-6676-fuji',
    style: 'duotone',
    epsgNum: '6676',
    epsg: 'EPSG:6676',
    crsName: 'JGD2011 / Japan Plane Rectangular CS VIII',
    regionEn: 'JAPAN · HONSHU',
    landmarkZh: '富士山 · 静冈 / 山梨',
    coords: '35.3606°N  138.7274°E',
    metaLine: 'TRANSVERSE MERCATOR · GRS 1980 · 3,776M',
  },
  {
    index: '02',
    id: '02-epsg-2154-paris',
    style: 'relief',
    epsgNum: '2154',
    epsg: 'EPSG:2154',
    crsName: 'RGF93 v1 / Lambert-93',
    regionEn: 'FRANCE · ÎLE-DE-FRANCE',
    landmarkZh: '巴黎 · 埃菲尔铁塔与塞纳河',
    coords: '48.8584°N  2.2945°E',
    metaLine: 'LAMBERT CONFORMAL CONIC · GRS 1980 · 330M',
  },
  {
    index: '03',
    id: '03-epsg-4546-guilin',
    style: 'duotone',
    epsgNum: '4546',
    epsg: 'EPSG:4546',
    crsName: 'CGCS2000 / 3-degree Gauss-Kruger CM 111E',
    regionEn: 'CHINA · GUANGXI',
    landmarkZh: '桂林 · 漓江喀斯特峰林',
    coords: '24.7784°N  110.4966°E',
    metaLine: 'GAUSS-KRUGER 3° · CGCS2000 · KARST',
  },
  {
    index: '04',
    id: '04-epsg-4548-beijing',
    style: 'relief',
    epsgNum: '4548',
    epsg: 'EPSG:4548',
    crsName: 'CGCS2000 / 3-degree Gauss-Kruger CM 117E',
    regionEn: 'CHINA · BEIJING',
    landmarkZh: '北京 · 中轴线与紫禁城',
    coords: '39.9163°N  116.3972°E',
    metaLine: 'GAUSS-KRUGER 3° · CGCS2000 · CENTRAL AXIS',
  },
  {
    index: '05',
    id: '05-epsg-2056-matterhorn',
    style: 'duotone',
    epsgNum: '2056',
    epsg: 'EPSG:2056',
    crsName: 'CH1903+ / LV95',
    regionEn: 'SWITZERLAND · VALAIS ALPS',
    landmarkZh: '采尔马特 · 马特洪峰',
    coords: '45.9763°N  7.6586°E',
    metaLine: 'SWISS OBLIQUE MERCATOR · BESSEL 1841 · 4,478M',
  },
  {
    index: '06',
    id: '06-epsg-4549-shanghai',
    style: 'relief',
    epsgNum: '4549',
    epsg: 'EPSG:4549',
    crsName: 'CGCS2000 / 3-degree Gauss-Kruger CM 120E',
    regionEn: 'CHINA · SHANGHAI',
    landmarkZh: '上海 · 外滩与黄浦江湾',
    coords: '31.2397°N  121.4900°E',
    metaLine: 'GAUSS-KRUGER 3° · CGCS2000 · HUANGPU BEND',
  },
  {
    index: '07',
    id: '07-epsg-25832-fjord',
    style: 'duotone',
    epsgNum: '25832',
    epsg: 'EPSG:25832',
    crsName: 'ETRS89 / UTM zone 32N',
    regionEn: 'NORWAY · VESTLAND',
    landmarkZh: '挪威 · 松恩 / 艾于兰峡湾',
    coords: '60.9300°N  7.0600°E',
    metaLine: 'UTM ZONE 32N · GRS 1980 · FJORD',
  },
  {
    index: '08',
    id: '08-epsg-27700-london',
    style: 'relief',
    epsgNum: '27700',
    epsg: 'EPSG:27700',
    crsName: 'OSGB36 / British National Grid',
    regionEn: 'UNITED KINGDOM · LONDON',
    landmarkZh: '伦敦 · 泰晤士河与塔桥',
    coords: '51.5055°N  0.0754°W',
    metaLine: 'TRANSVERSE MERCATOR · AIRY 1830 · THAMES',
  },
  {
    index: '09',
    id: '09-epsg-4539-lhasa',
    style: 'duotone',
    epsgNum: '4539',
    epsg: 'EPSG:4539',
    crsName: 'CGCS2000 / 3-degree Gauss-Kruger CM 90E',
    regionEn: 'CHINA · TIBET',
    landmarkZh: '拉萨 · 布达拉宫与雪域高原',
    coords: '29.6555°N  91.1186°E',
    metaLine: 'GAUSS-KRUGER 3° · CGCS2000 · 3,650M',
  },
  {
    index: '10',
    id: '10-epsg-2263-newyork',
    style: 'relief',
    epsgNum: '2263',
    epsg: 'EPSG:2263',
    crsName: 'NAD83 / New York Long Island (ftUS)',
    regionEn: 'UNITED STATES · NEW YORK',
    landmarkZh: '纽约 · 曼哈顿与中央公园',
    coords: '40.7580°N  73.9855°W',
    metaLine: 'LAMBERT CONFORMAL CONIC · GRS 1980 · MANHATTAN',
  },
  {
    index: '11',
    id: '11-epsg-8088-iceland',
    style: 'duotone',
    epsgNum: '8088',
    epsg: 'EPSG:8088',
    crsName: 'ISN2016 / Lambert 2016',
    regionEn: 'ICELAND · SNÆFELLSNES',
    landmarkZh: '冰岛 · 教会山与冰原瀑布',
    coords: '64.9245°N  23.3069°W',
    metaLine: 'LAMBERT CONFORMAL CONIC · GRS 1980 · 463M',
  },
  {
    index: '12',
    id: '12-epsg-28992-amsterdam',
    style: 'relief',
    epsgNum: '28992',
    epsg: 'EPSG:28992',
    crsName: 'Amersfoort / RD New',
    regionEn: 'NETHERLANDS · AMSTERDAM',
    landmarkZh: '阿姆斯特丹 · 扇形运河环网',
    coords: '52.3676°N  4.9041°E',
    metaLine: 'OBLIQUE STEREOGRAPHIC · BESSEL 1841 · CANALS',
  },
  {
    index: '13',
    id: '13-epsg-26912-grandcanyon',
    style: 'duotone',
    epsgNum: '26912',
    epsg: 'EPSG:26912',
    crsName: 'NAD83 / UTM zone 12N',
    regionEn: 'UNITED STATES · ARIZONA',
    landmarkZh: '亚利桑那 · 科罗拉多大峡谷',
    coords: '36.1069°N  112.1129°W',
    metaLine: 'UTM ZONE 12N · GRS 1980 · GRAND CANYON',
  },
  {
    index: '14',
    id: '14-epsg-6875-venice',
    style: 'relief',
    epsgNum: '6875',
    epsg: 'EPSG:6875',
    crsName: 'RDN2008 / Italy zone (N-E)',
    regionEn: 'ITALY · VENETO',
    landmarkZh: '威尼斯 · 泻湖岛屿与大运河',
    coords: '45.4371°N  12.3326°E',
    metaLine: 'TRANSVERSE MERCATOR · GRS 1980 · LAGOON',
  },
  {
    index: '15',
    id: '15-epsg-3978-banff',
    style: 'duotone',
    epsgNum: '3978',
    epsg: 'EPSG:3978',
    crsName: 'NAD83 / Canada Atlas Lambert',
    regionEn: 'CANADA · ALBERTA ROCKIES',
    landmarkZh: '班夫 · 落基山脉露易丝湖',
    coords: '51.4254°N  116.1773°W',
    metaLine: 'LAMBERT CONFORMAL CONIC · GRS 1980 · ROCKIES',
  },
  {
    index: '16',
    id: '16-epsg-2326-hongkong',
    style: 'relief',
    epsgNum: '2326',
    epsg: 'EPSG:2326',
    crsName: 'Hong Kong 1980 Grid System',
    regionEn: 'CHINA · HONG KONG',
    landmarkZh: '香港 · 维多利亚港与太平山',
    coords: '22.2855°N  114.1577°E',
    metaLine: 'TRANSVERSE MERCATOR · INTL 1924 · HARBOUR',
  },
  {
    index: '17',
    id: '17-epsg-32718-machupicchu',
    style: 'duotone',
    epsgNum: '32718',
    epsg: 'EPSG:32718',
    crsName: 'WGS 84 / UTM zone 18S',
    regionEn: 'PERU · ANDES',
    landmarkZh: '秘鲁 · 安第斯山脉马丘比丘',
    coords: '13.1631°S  72.5450°W',
    metaLine: 'UTM ZONE 18S · WGS 84 · 2,430M',
  },
  {
    index: '18',
    id: '18-epsg-7856-sydney',
    style: 'relief',
    epsgNum: '7856',
    epsg: 'EPSG:7856',
    crsName: 'GDA2020 / MGA zone 56',
    regionEn: 'AUSTRALIA · NEW SOUTH WALES',
    landmarkZh: '悉尼 · 悉尼港与歌剧院',
    coords: '33.8568°S  151.2153°E',
    metaLine: 'MGA ZONE 56 · GRS 1980 · SYDNEY HARBOUR',
  },
  {
    index: '19',
    id: '19-epsg-2193-milford',
    style: 'duotone',
    epsgNum: '2193',
    epsg: 'EPSG:2193',
    crsName: 'NZGD2000 / New Zealand Transverse Mercator 2000',
    regionEn: 'NEW ZEALAND · FIORDLAND',
    landmarkZh: '新西兰 · 米尔福德峡湾',
    coords: '44.6331°S  167.8565°E',
    metaLine: 'TRANSVERSE MERCATOR · GRS 1980 · MITRE PEAK',
  },
  {
    index: '20',
    id: '20-epsg-22992-giza',
    style: 'relief',
    epsgNum: '22992',
    epsg: 'EPSG:22992',
    crsName: 'Egypt 1907 / Red Belt',
    regionEn: 'EGYPT · GIZA PLATEAU',
    landmarkZh: '开罗 · 吉萨金字塔与尼罗河',
    coords: '29.9792°N  31.1342°E',
    metaLine: 'TRANSVERSE MERCATOR · HELMERT 1906 · PYRAMIDS',
  },
  {
    index: '21',
    id: '21-epsg-3413-greenland',
    style: 'duotone',
    epsgNum: '3413',
    epsg: 'EPSG:3413',
    crsName: 'WGS 84 / NSIDC Sea Ice Polar Stereographic North',
    regionEn: 'GREENLAND · ARCTIC CIRCLE',
    landmarkZh: '格陵兰 · 伊卢利萨特冰峡湾',
    coords: '69.2198°N  51.0986°W',
    metaLine: 'POLAR STEREOGRAPHIC · WGS 84 · ARCTIC ICE',
  },
  {
    index: '22',
    id: '22-epsg-5179-seoul',
    style: 'relief',
    epsgNum: '5179',
    epsg: 'EPSG:5179',
    crsName: 'KGD2002 / Unified CS',
    regionEn: 'SOUTH KOREA · SEOUL',
    landmarkZh: '首尔 · 汉江与南山首尔塔',
    coords: '37.5512°N  126.9882°E',
    metaLine: 'TRANSVERSE MERCATOR · GRS 1980 · HAN RIVER',
  },
  {
    index: '23',
    id: '23-epsg-3031-antarctica',
    style: 'duotone',
    epsgNum: '3031',
    epsg: 'EPSG:3031',
    crsName: 'WGS 84 / Antarctic Polar Stereographic',
    regionEn: 'ANTARCTICA · ROSS SEA',
    landmarkZh: '南极 · 罗斯岛与麦克默多湾',
    coords: '77.8419°S  166.6863°E',
    metaLine: 'POLAR STEREOGRAPHIC · WGS 84 · ANTARCTIC',
  },
  {
    index: '24',
    id: '24-epsg-3414-singapore',
    style: 'relief',
    epsgNum: '3414',
    epsg: 'EPSG:3414',
    crsName: 'SVY21 / Singapore TM',
    regionEn: 'SINGAPORE · MARINA BAY',
    landmarkZh: '新加坡 · 滨海湾与新加坡河',
    coords: '1.2834°N  103.8607°E',
    metaLine: 'TRANSVERSE MERCATOR · WGS 84 · EQUATORIAL',
  },
];

const FORMAT_DIR_SUFFIX: Record<ArchiveFormat, string> = {
  desktop: 'desktop_16x9',
  mobile: 'mobile_9x16',
};

type PlateCaption = readonly [region: string, landmark: string];
const CAPTIONS: Record<string, { zh: PlateCaption; en: PlateCaption }> = {
  '01': { zh: ['日本', '富士山'], en: ['Japan', 'Mount Fuji'] },
  '02': { zh: ['法国', '埃菲尔铁塔'], en: ['France', 'Eiffel Tower'] },
  '03': { zh: ['中国', '桂林峰林'], en: ['China', 'Guilin Karst'] },
  '04': { zh: ['中国', '北京故宫'], en: ['China', 'Forbidden City'] },
  '05': { zh: ['瑞士', '马特洪峰'], en: ['Switzerland', 'Matterhorn'] },
  '06': { zh: ['中国', '上海黄浦江'], en: ['China', 'Huangpu River'] },
  '07': { zh: ['挪威', '艾于兰峡湾'], en: ['Norway', 'Aurlandsfjord'] },
  '08': { zh: ['英国', '伦敦塔桥'], en: ['United Kingdom', 'Tower Bridge'] },
  '09': { zh: ['中国', '拉萨'], en: ['China', 'Lhasa'] },
  '10': { zh: ['美国', '曼哈顿'], en: ['United States', 'Manhattan'] },
  '11': { zh: ['冰岛', '教会山'], en: ['Iceland', 'Kirkjufell'] },
  '12': { zh: ['荷兰', '阿姆斯特丹'], en: ['Netherlands', 'Amsterdam'] },
  '13': { zh: ['美国', '科罗拉多大峡谷'], en: ['United States', 'Grand Canyon'] },
  '14': { zh: ['意大利', '威尼斯'], en: ['Italy', 'Venice'] },
  '15': { zh: ['加拿大', '露易丝湖'], en: ['Canada', 'Lake Louise'] },
  '16': { zh: ['中国', '维多利亚港'], en: ['China', 'Victoria Harbour'] },
  '17': { zh: ['秘鲁', '马丘比丘'], en: ['Peru', 'Machu Picchu'] },
  '18': { zh: ['澳大利亚', '悉尼港'], en: ['Australia', 'Sydney Harbour'] },
  '19': { zh: ['新西兰', '米尔福德峡湾'], en: ['New Zealand', 'Milford Sound'] },
  '20': { zh: ['埃及', '吉萨金字塔'], en: ['Egypt', 'Pyramids of Giza'] },
  '21': { zh: ['格陵兰', '伊卢利萨特'], en: ['Greenland', 'Ilulissat'] },
  '22': { zh: ['韩国', '首尔南山'], en: ['South Korea', 'Namsan'] },
  '23': { zh: ['南极洲', '罗斯岛'], en: ['Antarctica', 'Ross Island'] },
  '24': { zh: ['新加坡', '滨海湾'], en: ['Singapore', 'Marina Bay'] },
};

export function archiveCaption(scene: ArchiveScene, locale: Locale): PlateCaption {
  return CAPTIONS[scene.index][locale === 'en' ? 'en' : 'zh'];
}

export function archivePlateUrl(
  scene: ArchiveScene,
  skin: ArchiveSkin,
  format: ArchiveFormat,
): string {
  const dir = `${skin}_${FORMAT_DIR_SUFFIX[format]}`;
  return assetUrl(`/data/archive-plates/bilingual/${dir}/${scene.id}-${skin}-${format}.webp`);
}

export function canonicalPlateId(id: string): string {
  return id === '07-epsg-25833-fjord' ? '07-epsg-25832-fjord' : id;
}

export function findArchiveScene(idOrEpsg: string): ArchiveScene {
  return (
    ARCHIVE_ATLAS_24.find((s) => s.id === canonicalPlateId(idOrEpsg) || s.epsgNum === idOrEpsg) ??
    ARCHIVE_ATLAS_24[7] // Default: 08-epsg-27700-london
  );
}

/** Recommended EPSG plate IDs per capability domain (Scheme A: soft recommendation, all 24 open). */
export const DOMAIN_RECOMMENDED_PLATES: Record<CapabilityDomain, readonly string[]> = {
  geodesy: ['05-epsg-2056-matterhorn', '08-epsg-27700-london', '21-epsg-3413-greenland', '23-epsg-3031-antarctica'],
  sensing: ['01-epsg-6676-fuji', '03-epsg-4546-guilin', '09-epsg-4539-lhasa', '13-epsg-26912-grandcanyon'],
  analysis: ['04-epsg-4548-beijing', '06-epsg-4549-shanghai', '10-epsg-2263-newyork', '12-epsg-28992-amsterdam'],
  engineering: ['02-epsg-2154-paris', '16-epsg-2326-hongkong', '22-epsg-5179-seoul', '24-epsg-3414-singapore'],
};

const SEAL_SHORT_EN: Record<AchievementId, string> = {
  'survey-starter': 'Foundations',
  'core-bridge': 'Core Bridge',
  'spatial-analyst': 'Analyst',
  'full-atlas': 'Full Atlas',
  'projection-breaker': 'Projection',
  'leveling-zero': 'Leveling',
  'nir-eye': 'NIR Eye',
  'd8-hydrologist': 'D8 Hydro',
  'spatial-querier': 'Spatial SQL',
  'geostat-kriger': 'Kriging',
  'course-architect': 'Architect',
  'custom-voyager': 'Voyager',
  'custom-curator': 'Curator',
  'dam-builder': 'Impoundment',
  'polar-voyager': 'Polar',
  'bilingual-cartographer': 'Bilingual',
};

/** Build all eligible seals (official public + unlocked secrets + unlocked custom guest badges). */
export function buildAllDisplaySeals(
  unlockedIds: ReadonlySet<AchievementId>,
  customCompleted?: Record<string, CustomCourseCompletion>,
  locale: Locale = 'zh',
): ArchiveSealItem[] {
  const official: ArchiveSealItem[] = ACHIEVEMENTS
    .filter((a) => a.visibility === 'public' || unlockedIds.has(a.id))
    .map((a) => ({
      id: a.id,
      code: a.stampCode,
      name: locale === 'en' ? SEAL_SHORT_EN[a.id] : a.shortName,
      unlocked: unlockedIds.has(a.id),
      icon: a.icon,
    }));

  const guest: ArchiveSealItem[] = Object.entries(customCompleted ?? {})
    .filter(([, rec]) => Boolean(rec.badge))
    .map(([courseId, rec], idx) => ({
      id: `guest:${courseId}`,
      code: rec.badge?.code ?? `C-${padTwo(idx + 1)}`,
      name: rec.badge?.title ?? rec.title.slice(0, 6),
      unlocked: true,
      icon: rec.badge?.icon ?? 'waypoint',
      isGuest: true,
    }));

  return [...official, ...guest];
}

/** Select 8 seals for the 4×2 museum grid: honors user-pinned seals first, then unlocked, then locked. */
export function selectArchiveSeals(
  unlockedIds: ReadonlySet<AchievementId>,
  pinnedIds?: readonly string[],
  customCompleted?: Record<string, CustomCourseCompletion>,
  locale: Locale = 'zh',
): ArchiveSealItem[] {
  const pool = buildAllDisplaySeals(unlockedIds, customCompleted, locale);
  const byId = new Map(pool.map((s) => [s.id, s]));
  const picked: ArchiveSealItem[] = [];
  const used = new Set<string>();

  for (const pid of pinnedIds ?? []) {
    const item = byId.get(pid);
    if (item && !used.has(item.id)) {
      picked.push(item);
      used.add(item.id);
    }
    if (picked.length >= 8) return picked;
  }

  for (const item of pool) {
    if (item.unlocked && !used.has(item.id)) {
      picked.push(item);
      used.add(item.id);
    }
    if (picked.length >= 8) return picked;
  }

  for (const item of pool) {
    if (!used.has(item.id)) {
      picked.push(item);
      used.add(item.id);
    }
    if (picked.length >= 8) return picked;
  }

  return picked;
}

export type LearnerRankStep = {
  title: string;
  enTitle: string;
  minMastered: number;
};

export const LEARNER_RANKS: readonly LearnerRankStep[] = [
  { title: '空间测绘见习生', enTitle: 'Survey Apprentice', minMastered: 0 },
  { title: '空间制图入门者', enTitle: 'Cartography Initiate', minMastered: 1 },
  { title: '空间制图探索者', enTitle: 'Cartographic Explorer', minMastered: 4 },
  { title: '空间分析进阶者', enTitle: 'Spatial Analyst', minMastered: 8 },
  { title: '全图鉴制图师', enTitle: 'Master Cartographer', minMastered: 11 },
];

export function deriveLearnerTitle(
  mastered: number,
  interactiveTotal: number,
  locale: Locale = 'zh',
): string {
  const rank = nextLearnerRank(mastered, interactiveTotal).current;
  return locale === 'en' ? rank.enTitle : rank.title;
}

export function nextLearnerRank(mastered: number, interactiveTotal: number): {
  current: LearnerRankStep;
  next: LearnerRankStep | null;
  remaining: number;
} {
  const effective = LEARNER_RANKS.map((r, i) =>
    i === LEARNER_RANKS.length - 1 ? { ...r, minMastered: Math.max(1, interactiveTotal) } : r,
  );
  let idx = 0;
  for (let i = 0; i < effective.length; i++) {
    if (mastered >= effective[i].minMastered) idx = i;
  }
  const current = effective[idx];
  const next = idx + 1 < effective.length ? effective[idx + 1] : null;
  return {
    current,
    next,
    remaining: next ? Math.max(0, next.minMastered - mastered) : 0,
  };
}

export function padTwo(value: number): string {
  return String(Math.max(0, Math.floor(value))).padStart(2, '0');
}
