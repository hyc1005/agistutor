import type { GisInlineMatch } from '../types.ts';

export interface ParsedCoordsData {
  /** Signed decimal latitude (-90 to 90; N positive, S negative). */
  lat: number;
  /** Signed decimal longitude (-180 to 180; E positive, W negative). */
  lon: number;
  /** Which axis appeared first in the original text. */
  inputOrder: 'lat-lon' | 'lon-lat';
  /** Original input format family. */
  inputFormat: 'dd' | 'dms';
  /** Formatted unsigned DD with hemisphere, e.g. "39.9042°N, 116.4074°E". */
  ddLabel: string;
  /** Formatted DMS string, e.g. "39°54′15.1″N, 116°24′26.6″E". */
  dmsLabel: string;
  /** GeoJSON coordinate array string: "[lon, lat]". */
  geojsonText: string;
  /** WKT point string: "POINT(lon lat)". */
  wktText: string;
  /** Ground precision estimate derived strictly from input decimal places / DMS seconds. */
  precisionNote: string;
}

function countDecimals(numStr: string): number {
  const dot = numStr.indexOf('.');
  return dot === -1 ? 0 : numStr.length - dot - 1;
}

function estimateDdPrecision(decimals: number): string {
  if (decimals <= 0) return '约 111 km（整数度，区域级）';
  if (decimals === 1) return '约 11.1 km（1 位小数，城市级）';
  if (decimals === 2) return '约 1.1 km（2 位小数，街区级）';
  if (decimals === 3) return '约 110 m（3 位小数，小区级）';
  if (decimals === 4) return '约 11 m（4 位小数，建筑/地块级）';
  if (decimals === 5) return '约 1.1 m（5 位小数，车道/树冠级）';
  return `约 0.11 m 以内（${decimals} 位小数，高精度测绘级）`;
}

function toDmsString(signedVal: number, posHemi: 'N' | 'E', negHemi: 'S' | 'W'): string {
  const hemi = signedVal >= 0 ? posHemi : negHemi;
  const abs = Math.abs(signedVal);
  let deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  let min = Math.floor(minFloat);
  let sec = Number(((minFloat - min) * 60).toFixed(1));
  if (sec >= 60) {
    sec = 0;
    min += 1;
  }
  if (min >= 60) {
    min = 0;
    deg += 1;
  }
  const secStr = Number.isInteger(sec) ? String(sec) : sec.toFixed(1);
  return `${deg}°${String(min).padStart(2, '0')}′${secStr.padStart(sec < 10 ? 2 : 0, '0')}″${hemi}`;
}

function buildCoordsData(
  lat: number,
  lon: number,
  inputOrder: 'lat-lon' | 'lon-lat',
  inputFormat: 'dd' | 'dms',
  precisionNote: string,
  ddDecimals = 4,
): ParsedCoordsData | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;

  const fixed = Math.min(Math.max(ddDecimals, 2), 6);
  const latSigned = Number(lat.toFixed(fixed));
  const lonSigned = Number(lon.toFixed(fixed));
  const latHemi = latSigned >= 0 ? 'N' : 'S';
  const lonHemi = lonSigned >= 0 ? 'E' : 'W';

  return {
    lat: latSigned,
    lon: lonSigned,
    inputOrder,
    inputFormat,
    ddLabel: `${Math.abs(latSigned)}°${latHemi}, ${Math.abs(lonSigned)}°${lonHemi}`,
    dmsLabel: `${toDmsString(latSigned, 'N', 'S')}, ${toDmsString(lonSigned, 'E', 'W')}`,
    geojsonText: `[${lonSigned}, ${latSigned}]`,
    wktText: `POINT(${lonSigned} ${latSigned})`,
    precisionNote,
  };
}

/**
 * Matches unambiguous geographic coordinate pairs with explicit hemisphere markers:
 * 1) Decimal degrees with N/S & E/W (either order): `39.9042°N, 116.4074°E` or `116.4074°E, 39.9042°N`
 * 2) Chinese hemisphere labels (either order): `北纬 39.9042°，东经 116.4074°` or `东经 116.4074°、北纬 39.9042°`
 * 3) DMS with N/S & E/W: `39°54'15"N, 116°24'27"E`
 *
 * Bare unlabeled number pairs like `(39.9, 116.4)` are intentionally NOT matched to avoid false positives.
 */
const DD_EN_PAIR =
  /(?<![A-Za-z0-9_.])(\d{1,3}(?:\.\d+)?)\s*°?\s*([NSEW])\s*[,，、;；\s]\s*(\d{1,3}(?:\.\d+)?)\s*°?\s*([NSEW])(?![A-Za-z0-9_])/gi;

const DD_ZH_PAIR =
  /([南北]纬|[东西]经)\s*(\d{1,3}(?:\.\d+)?)\s*°?\s*[,，、;；\s]\s*([南北]纬|[东西]经)\s*(\d{1,3}(?:\.\d+)?)\s*°?/g;

const DMS_EN_PAIR =
  /(?<![A-Za-z0-9_.])(\d{1,3})°\s*(\d{1,2})[′']\s*(\d{1,2}(?:\.\d+)?)[″"]?\s*([NSEW])\s*[,，、;；\s]\s*(\d{1,3})°\s*(\d{1,2})[′']\s*(\d{1,2}(?:\.\d+)?)[″"]?\s*([NSEW])(?![A-Za-z0-9_])/gi;

function parseAxisPair(
  v1: number,
  h1: 'N' | 'S' | 'E' | 'W',
  v2: number,
  h2: 'N' | 'S' | 'E' | 'W',
  inputFormat: 'dd' | 'dms',
  precisionNote: string,
  decimals: number,
): ParsedCoordsData | null {
  const isLat1 = h1 === 'N' || h1 === 'S';
  const isLat2 = h2 === 'N' || h2 === 'S';
  if (isLat1 === isLat2) return null; // Must be one lat + one lon

  const latVal = (isLat1 ? v1 : v2) * ((isLat1 ? h1 : h2) === 'S' ? -1 : 1);
  const lonVal = (isLat1 ? v2 : v1) * ((isLat1 ? h2 : h1) === 'W' ? -1 : 1);
  const order = isLat1 ? 'lat-lon' : 'lon-lat';
  return buildCoordsData(latVal, lonVal, order, inputFormat, precisionNote, decimals);
}

function zhToHemi(label: string): 'N' | 'S' | 'E' | 'W' | null {
  if (label === '北纬') return 'N';
  if (label === '南纬') return 'S';
  if (label === '东经') return 'E';
  if (label === '西经') return 'W';
  return null;
}

export function matchCoordsInProse(plainText: string): GisInlineMatch<ParsedCoordsData>[] {
  if (!plainText) return [];
  const matches: GisInlineMatch<ParsedCoordsData>[] = [];

  // 1. DMS pairs (checked first so they win over shorter DD substrings)
  if (plainText.includes('°')) {
    DMS_EN_PAIR.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = DMS_EN_PAIR.exec(plainText)) !== null) {
      const d1 = Number(m[1]), min1 = Number(m[2]), sec1 = Number(m[3]);
      const d2 = Number(m[5]), min2 = Number(m[6]), sec2 = Number(m[7]);
      if (min1 >= 60 || sec1 >= 60 || min2 >= 60 || sec2 >= 60) continue;
      const v1 = d1 + min1 / 60 + sec1 / 3600;
      const v2 = d2 + min2 / 60 + sec2 / 3600;
      const h1 = m[4].toUpperCase() as 'N' | 'S' | 'E' | 'W';
      const h2 = m[8].toUpperCase() as 'N' | 'S' | 'E' | 'W';
      const data = parseAxisPair(v1, h1, v2, h2, 'dms', '约 30 m（秒级度分秒）', 5);
      if (!data) continue;
      matches.push({
        blockId: 'coords',
        key: `${data.lat},${data.lon}`,
        start: m.index,
        end: m.index + m[0].length,
        rawText: m[0],
        data,
      });
    }
  }

  // 2. English hemisphere decimal degree pairs
  if (/[NSEW]/i.test(plainText)) {
    DD_EN_PAIR.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = DD_EN_PAIR.exec(plainText)) !== null) {
      const v1 = Number(m[1]);
      const h1 = m[2].toUpperCase() as 'N' | 'S' | 'E' | 'W';
      const v2 = Number(m[3]);
      const h2 = m[4].toUpperCase() as 'N' | 'S' | 'E' | 'W';
      const decimals = Math.min(countDecimals(m[1]), countDecimals(m[3]));
      const data = parseAxisPair(v1, h1, v2, h2, 'dd', estimateDdPrecision(decimals), Math.max(decimals, 2));
      if (!data) continue;
      matches.push({
        blockId: 'coords',
        key: `${data.lat},${data.lon}`,
        start: m.index,
        end: m.index + m[0].length,
        rawText: m[0],
        data,
      });
    }
  }

  // 3. Chinese hemisphere decimal degree pairs
  if (/[南北]纬/.test(plainText) && /[东西]经/.test(plainText)) {
    DD_ZH_PAIR.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = DD_ZH_PAIR.exec(plainText)) !== null) {
      const h1 = zhToHemi(m[1]);
      const h2 = zhToHemi(m[3]);
      if (!h1 || !h2) continue;
      const v1 = Number(m[2]);
      const v2 = Number(m[4]);
      const decimals = Math.min(countDecimals(m[2]), countDecimals(m[4]));
      const data = parseAxisPair(v1, h1, v2, h2, 'dd', estimateDdPrecision(decimals), Math.max(decimals, 2));
      if (!data) continue;
      matches.push({
        blockId: 'coords',
        key: `${data.lat},${data.lon}`,
        start: m.index,
        end: m.index + m[0].length,
        rawText: m[0],
        data,
      });
    }
  }

  return matches;
}
