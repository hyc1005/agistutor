export type WebgisLayerId = 'basemap' | 'data' | 'view';

export interface WebgisLayerSpec {
  id: WebgisLayerId;
  order: number;
  code: string;
  name: string;
  shortName: string;
  format: string;
  contents: string;
  swatchVar: string;
  summary: string;
}

export const WEBGIS_LAYERS: readonly WebgisLayerSpec[] = [
  {
    id: 'basemap',
    order: 1,
    code: '01',
    name: '底图层',
    shortName: '底图层',
    format: 'XYZ 预切片瓦片',
    contents: '坐标网格 · 校园基底',
    swatchVar: '--wg-swatch-basemap',
    summary: '静态缓存的地理底座，负责标定经纬度与空间参照，不承载具体业务状态。',
  },
  {
    id: 'data',
    order: 2,
    code: '02',
    name: '数据层',
    shortName: '数据层',
    format: '真实 OSM GeoJSON',
    contents: '89 栋建筑 · 382 条步道',
    swatchVar: '--wg-swatch-data',
    summary: '来自 OpenStreetMap 的真实校园矢量面与线要素，经墨卡托投影在浏览器中绘制。',
  },
  {
    id: 'view',
    order: 3,
    code: '03',
    name: '视图层',
    shortName: '视图层',
    format: '交互点位叠加',
    contents: '真实地标 · 标注 · 高亮',
    swatchVar: '--wg-swatch-view',
    summary: '叠在最上方的业务交互层，把 Walker Hall、Olson Hall 等真实建筑点位呈现给用户。',
  },
] as const;

export const CAMPUS_TILE_LABELS: readonly { x: number; y: number; code: string }[] = [
  { x: 10, y: 20, code: '16/10602/25224' },
  { x: 210, y: 20, code: '16/10603/25224' },
  { x: 10, y: 220, code: '16/10602/25225' },
  { x: 210, y: 220, code: '16/10603/25225' },
];
