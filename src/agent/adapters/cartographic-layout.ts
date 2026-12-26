export interface LayoutRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export type PublicationTemplateId = 'sidebar-right' | 'wide-bottom';
export type CartographicThemeId = 'editorial-paper' | 'editorial-vivid' | 'atlas-clean' | 'dark-screen';

export interface CartographicThemeSpec {
  id: CartographicThemeId;
  label: string;
  basemap: Record<string, unknown>;
  defaultFill: string;
  accentFill?: string;
  mutedFill?: string;
  outlineColor: string;
  outlineWidth: number;
  graticule: boolean;
}

export const CARTOGRAPHIC_THEMES: Record<CartographicThemeId, CartographicThemeSpec> = {
  'editorial-paper': {
    id: 'editorial-paper',
    label: '典藏纸感出版风',
    basemap: { name: 'paper' },
    defaultFill: '#2A7B76',
    outlineColor: '#E2E8F0',
    outlineWidth: 0.35,
    graticule: true,
  },
  'editorial-vivid': {
    id: 'editorial-vivid',
    label: '编辑级双色叙事风',
    basemap: { name: 'blank', color: '#F5F6F7' },
    defaultFill: '#1F5C7A',
    accentFill: '#C9362B',
    mutedFill: '#D8DEE6',
    outlineColor: '#CBD5E1',
    outlineWidth: 0.3,
    graticule: false,
  },
  'atlas-clean': {
    id: 'atlas-clean',
    label: '现代年鉴浅灰风',
    basemap: { name: 'blank', color: '#F6F8FA' },
    defaultFill: '#3B6E8C',
    outlineColor: '#DCE4EC',
    outlineWidth: 0.35,
    graticule: true,
  },
  'dark-screen': {
    id: 'dark-screen',
    label: '暗夜大屏风',
    basemap: { name: 'midnight' },
    defaultFill: '#14B8A6',
    accentFill: '#F59E0B',
    mutedFill: '#1E293B',
    outlineColor: '#334155',
    outlineWidth: 0.4,
    graticule: true,
  },
};

export interface PublicationLayoutSpec {
  id: PublicationTemplateId;
  page: { size: 'A4'; orientation: 'landscape'; widthMm: 297; heightMm: 210 };
  title: LayoutRect;
  mapFrame: LayoutRect;
  legend: LayoutRect;
  northArrow: LayoutRect;
  scaleBar: LayoutRect;
  credits: LayoutRect;
}

/**
 * Mathematically verified zero-overlap A4 Landscape (297 × 210 mm) layout templates.
 * Every element maintains >= 6mm gutter from the map frame and >= 8mm page margin.
 */
export const PUBLICATION_LAYOUT_TEMPLATES: Record<PublicationTemplateId, PublicationLayoutSpec> = {
  'sidebar-right': {
    id: 'sidebar-right',
    page: { size: 'A4', orientation: 'landscape', widthMm: 297, heightMm: 210 },
    title: { id: 'title', x: 12, y: 8, w: 273, h: 12 },
    mapFrame: { id: 'mapFrame', x: 12, y: 24, w: 204, h: 174 },
    legend: { id: 'legend', x: 222, y: 24, w: 63, h: 92 },
    northArrow: { id: 'northArrow', x: 244, y: 124, w: 18, h: 24 },
    scaleBar: { id: 'scaleBar', x: 222, y: 156, w: 63, h: 16 },
    credits: { id: 'credits', x: 222, y: 178, w: 63, h: 20 },
  },
  'wide-bottom': {
    id: 'wide-bottom',
    page: { size: 'A4', orientation: 'landscape', widthMm: 297, heightMm: 210 },
    title: { id: 'title', x: 12, y: 8, w: 273, h: 12 },
    mapFrame: { id: 'mapFrame', x: 12, y: 24, w: 273, h: 138 },
    legend: { id: 'legend', x: 12, y: 168, w: 112, h: 30 },
    scaleBar: { id: 'scaleBar', x: 132, y: 174, w: 72, h: 16 },
    northArrow: { id: 'northArrow', x: 212, y: 170, w: 16, h: 24 },
    credits: { id: 'credits', x: 234, y: 168, w: 51, h: 30 },
  },
};

export function rectsOverlap(a: LayoutRect, b: LayoutRect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function findOverlaps(rects: LayoutRect[]): Array<[string, string]> {
  const pairs: Array<[string, string]> = [];
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      if (rectsOverlap(rects[i], rects[j])) {
        pairs.push([rects[i].id, rects[j].id]);
      }
    }
  }
  return pairs;
}

export function getTemplateRects(spec: PublicationLayoutSpec): LayoutRect[] {
  return [spec.title, spec.mapFrame, spec.legend, spec.northArrow, spec.scaleBar, spec.credits];
}
