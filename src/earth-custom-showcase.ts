import {
  courseConfigToJson,
  resolveCourseData,
  stabilizeColorSlots,
  validateCourseConfig,
  type CustomCourse,
} from './custom-course.ts';
import { savedLayerOf } from './scene-data.ts';
import type { Draft } from './editor-types.ts';

export const EARTH_SHOWCASE_ID = 'showcase-earth-tectonics';

/**
 * 地概官方自定义课程示范样板：《地球科学概论 · 板块构造与全球地震带》。
 * 空间坐标精选自仓库内置真实数据：
 * - Bird, P. (2003) PB2002 Global Plate Boundaries（public/data/earth/pb2002-boundaries.json）
 * - USGS FDSN Event API 2025 M>=5.0 地震目录（public/data/earth/usgs-2025-m5.json）
 * 完全符合 version: 1 便携课程包格式，可直接体验、复制改写或导出分享。
 */
export const earthShowcaseConfig = {
  version: 1 as const,
  title: '地球科学概论 · 板块构造与全球地震带（官方示范）',
  attribution: '精选自 Bird (2003) PB2002 全球板块边界与 USGS 2025 M≥5.0 地震目录，用于 GIS 自定义课程示范。',
  layers: [
    {
      id: 'tectonic-zones',
      name: '典型构造活动区',
      colorSlot: 2,
      data: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            id: 'zone-west-pacific',
            properties: {
              name: '西太平洋俯冲带',
              zone_type: '洋陆/洋洋俯冲',
              motion_cm_yr: 8.5,
              summary: '太平洋板块向西高速俯冲，形成深海沟、岛弧火山与 300 km 以上深源地震。',
            },
            geometry: {
              type: 'Polygon',
              coordinates: [[
                [132.0, 22.0], [148.0, 22.0], [166.0, 56.0], [150.0, 57.0], [134.0, 40.0], [132.0, 22.0],
              ]],
            },
          },
          {
            type: 'Feature',
            id: 'zone-himalaya',
            properties: {
              name: '喜马拉雅—青藏碰撞带',
              zone_type: '陆陆碰撞造山',
              motion_cm_yr: 4.5,
              summary: '印度板块持续北推挤入欧亚板块，地壳加厚隆升至 4,000 m 以上，以浅中源强震为主。',
            },
            geometry: {
              type: 'Polygon',
              coordinates: [[
                [66.0, 24.5], [99.0, 24.5], [102.0, 36.5], [70.0, 38.0], [66.0, 24.5],
              ]],
            },
          },
          {
            type: 'Feature',
            id: 'zone-andes',
            properties: {
              name: '安第斯俯冲造山带',
              zone_type: '洋陆俯冲造山',
              motion_cm_yr: 7.2,
              summary: '纳斯卡板块向东俯冲至南美板块之下，沿海岸形成秘鲁—智利海沟与深源贝尼奥夫带。',
            },
            geometry: {
              type: 'Polygon',
              coordinates: [[
                [-83.0, -3.0], [-70.0, -3.0], [-61.0, -35.0], [-77.0, -46.0], [-83.0, -3.0],
              ]],
            },
          },
          {
            type: 'Feature',
            id: 'zone-mid-atlantic',
            properties: {
              name: '北大西洋中脊扩张带',
              zone_type: '大洋中脊拉张',
              motion_cm_yr: 2.5,
              summary: '美洲板块与欧亚/非洲板块相背分离，地幔岩浆上涌生成新洋壳，地震多浅于 15 km。',
            },
            geometry: {
              type: 'Polygon',
              coordinates: [[
                [-50.0, 12.0], [-22.0, 12.0], [-11.0, 68.0], [-38.0, 68.0], [-50.0, 12.0],
              ]],
            },
          },
        ],
      },
    },
    {
      id: 'plate-boundaries',
      name: '全球主要板块边界',
      colorSlot: 1,
      data: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            id: 'pb-kuril-japan',
            properties: {
              name: '千岛—日本—伊豆海沟',
              regime: '俯冲带',
              plates: '太平洋板块 / 欧亚—鄂霍次克板块',
              boundary_type: '汇聚边界',
            },
            geometry: {
              type: 'LineString',
              coordinates: [
                [164.07, 55.21], [162.46, 53.0], [160.6, 51.49], [159.17, 50.15], [157.02, 48.66],
                [155.14, 47.26], [153.53, 45.9], [151.42, 44.7], [149.31, 43.72], [146.69, 42.36],
                [144.45, 40.85], [144.19, 39.12], [143.64, 37.29], [142.56, 35.94], [141.88, 34.21],
                [141.99, 32.56], [142.47, 30.13], [143.17, 27.94], [143.07, 25.61], [143.52, 24.39],
              ],
            },
          },
          {
            type: 'Feature',
            id: 'pb-mariana',
            properties: {
              name: '马里亚纳海沟',
              regime: '俯冲带',
              plates: '太平洋板块 / 菲律宾海板块',
              boundary_type: '汇聚边界',
            },
            geometry: {
              type: 'LineString',
              coordinates: [
                [143.1, 11.57], [145.02, 12.21], [147.2, 14.22], [147.79, 16.52],
                [147.62, 19.17], [146.82, 21.33], [145.29, 22.71], [143.52, 24.39],
              ],
            },
          },
          {
            type: 'Feature',
            id: 'pb-himalaya',
            properties: {
              name: '喜马拉雅主逆冲带',
              regime: '俯冲带',
              plates: '印度板块 / 欧亚板块',
              boundary_type: '汇聚边界',
            },
            geometry: {
              type: 'LineString',
              coordinates: [
                [65.03, 24.38], [67.1, 25.5], [67.33, 27.91], [67.85, 30.07], [69.88, 29.26],
                [70.1, 31.46], [71.39, 33.48], [73.59, 33.67], [75.09, 32.88], [76.52, 31.15],
                [78.42, 29.89], [80.23, 29.09], [82.2, 28.17], [84.65, 27.31], [86.48, 26.74],
                [89.28, 27.03], [91.26, 27.01], [93.23, 27.12], [95.47, 28.18], [97.35, 28.08],
              ],
            },
          },
          {
            type: 'Feature',
            id: 'pb-andes',
            properties: {
              name: '秘鲁—智利海沟',
              regime: '俯冲带',
              plates: '纳斯卡板块 / 南美板块',
              boundary_type: '汇聚边界',
            },
            geometry: {
              type: 'LineString',
              coordinates: [
                [-76.01, -45.66], [-75.4, -42.28], [-74.99, -39.07], [-73.9, -35.58],
                [-72.76, -32.32], [-72.17, -28.28], [-71.47, -24.26], [-71.32, -20.76],
                [-73.4, -17.75], [-75.92, -15.74], [-78.41, -13.01], [-80.7, -9.43],
                [-81.95, -6.0], [-81.6, -3.24],
              ],
            },
          },
          {
            type: 'Feature',
            id: 'pb-mid-atlantic-n',
            properties: {
              name: '北大西洋中脊',
              regime: '洋中脊',
              plates: '北美板块 / 欧亚—非洲板块',
              boundary_type: '离散边界',
            },
            geometry: {
              type: 'LineString',
              coordinates: [
                [-15.72, 69.55], [-18.76, 67.44], [-17.82, 64.49], [-22.54, 63.84], [-25.87, 62.38],
                [-29.12, 60.27], [-31.04, 58.89], [-33.8, 56.88], [-35.2, 54.11], [-32.65, 52.58],
                [-29.77, 50.69], [-27.64, 47.99], [-28.14, 44.81], [-29.2, 41.8], [-29.91, 39.39],
                [-33.59, 36.74], [-36.62, 34.69], [-39.59, 33.07], [-42.14, 29.97], [-44.51, 27.25],
                [-45.7, 23.78], [-46.09, 19.38], [-46.77, 15.45],
              ],
            },
          },
          {
            type: 'Feature',
            id: 'pb-mid-atlantic-s',
            properties: {
              name: '南大西洋中脊',
              regime: '洋中脊',
              plates: '南美板块 / 非洲板块',
              boundary_type: '离散边界',
            },
            geometry: {
              type: 'LineString',
              coordinates: [
                [-46.77, 15.45], [-44.28, 12.1], [-41.08, 9.98], [-37.54, 7.68], [-33.51, 5.65],
                [-30.89, 3.25], [-27.32, 1.06], [-23.49, -0.96], [-18.85, -0.18], [-14.66, -1.3],
                [-12.02, -5.03], [-13.62, -7.37], [-14.02, -11.66], [-13.44, -14.85], [-12.76, -18.78],
                [-13.83, -22.83], [-13.48, -27.44], [-12.53, -28.94],
              ],
            },
          },
          {
            type: 'Feature',
            id: 'pb-san-andreas',
            properties: {
              name: '圣安德烈亚斯转换断层系',
              regime: '转换断层',
              plates: '太平洋板块 / 北美板块',
              boundary_type: '剪切边界',
            },
            geometry: {
              type: 'LineString',
              coordinates: [
                [-124.74, 40.31], [-123.31, 38.54], [-122.0, 37.2], [-120.44, 35.91],
                [-118.4, 34.66], [-116.66, 34.04], [-115.21, 32.51], [-114.3, 30.91],
                [-113.52, 29.21], [-112.02, 27.91], [-110.96, 26.54], [-109.79, 25.18],
                [-108.61, 23.81], [-108.23, 22.71],
              ],
            },
          },
          {
            type: 'Feature',
            id: 'pb-anatolian',
            properties: {
              name: '北安纳托利亚走滑断层',
              regime: '转换断层',
              plates: '安纳托利亚微板块 / 欧亚板块',
              boundary_type: '剪切边界',
            },
            geometry: {
              type: 'LineString',
              coordinates: [
                [41.0, 39.08], [38.79, 40.01], [37.06, 40.6], [34.83, 41.12],
                [32.39, 40.86], [30.01, 40.77], [27.99, 40.62], [25.42, 40.16],
              ],
            },
          },
          {
            type: 'Feature',
            id: 'pb-java',
            properties: {
              name: '爪哇—巽他海沟',
              regime: '俯冲带',
              plates: '澳大利亚板块 / 巽他板块',
              boundary_type: '汇聚边界',
            },
            geometry: {
              type: 'LineString',
              coordinates: [
                [104.58, -8.17], [106.34, -9.37], [108.36, -10.18], [110.61, -10.48],
                [112.56, -10.76], [115.01, -11.15], [117.58, -11.34], [119.84, -11.46], [120.89, -11.49],
              ],
            },
          },
        ],
      },
    },
    {
      id: 'major-quakes',
      name: '强震与深源震例',
      colorSlot: 0,
      data: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature', id: 'eq-kamchatka-88',
            properties: { name: '堪察加近海 M8.8', region: '西太平洋', mag: 8.8, depth_km: 35.0, depth_band: '浅源', regime: '俯冲带' },
            geometry: { type: 'Point', coordinates: [160.24, 52.49] },
          },
          {
            type: 'Feature', id: 'eq-japan-76',
            properties: { name: '本州东岸 M7.6', region: '西太平洋', mag: 7.6, depth_km: 40.7, depth_band: '浅源', regime: '俯冲带' },
            geometry: { type: 'Point', coordinates: [142.18, 41.0] },
          },
          {
            type: 'Feature', id: 'eq-izu-deep-491',
            properties: { name: '伊豆小笠原深震', region: '西太平洋', mag: 5.1, depth_km: 490.6, depth_band: '深源', regime: '俯冲带' },
            geometry: { type: 'Point', coordinates: [139.74, 27.75] },
          },
          {
            type: 'Feature', id: 'eq-okhotsk-deep-369',
            properties: { name: '鄂霍次克海深震', region: '西太平洋', mag: 5.9, depth_km: 369.0, depth_band: '深源', regime: '俯冲带' },
            geometry: { type: 'Point', coordinates: [149.79, 48.73] },
          },
          {
            type: 'Feature', id: 'eq-japan-deep-367',
            properties: { name: '日本海西缘深震', region: '西太平洋', mag: 5.3, depth_km: 367.0, depth_band: '深源', regime: '俯冲带' },
            geometry: { type: 'Point', coordinates: [137.52, 32.39] },
          },
          {
            type: 'Feature', id: 'eq-banda-deep-524',
            properties: { name: '班达海深震', region: '东南亚岛弧', mag: 5.4, depth_km: 524.1, depth_band: '深源', regime: '俯冲带' },
            geometry: { type: 'Point', coordinates: [125.26, -6.86] },
          },
          {
            type: 'Feature', id: 'eq-andes-deep-593',
            properties: { name: '阿根廷北部深震', region: '安第斯', mag: 5.6, depth_km: 593.4, depth_band: '深源', regime: '俯冲带' },
            geometry: { type: 'Point', coordinates: [-63.13, -28.26] },
          },
          {
            type: 'Feature', id: 'eq-andes-deep-559',
            properties: { name: '圣地亚哥德尔埃斯特罗深震', region: '安第斯', mag: 5.7, depth_km: 559.2, depth_band: '深源', regime: '俯冲带' },
            geometry: { type: 'Point', coordinates: [-63.39, -27.06] },
          },
          {
            type: 'Feature', id: 'eq-chile-64',
            properties: { name: '智利阿塔卡马 M6.4', region: '安第斯', mag: 6.4, depth_km: 75.0, depth_band: '中源', regime: '俯冲带' },
            geometry: { type: 'Point', coordinates: [-70.4, -26.64] },
          },
          {
            type: 'Feature', id: 'eq-himalaya-60',
            properties: { name: '兴都库什西缘 M6.0', region: '喜马拉雅—青藏', mag: 6.0, depth_km: 8.0, depth_band: '浅源', regime: '俯冲带' },
            geometry: { type: 'Point', coordinates: [70.81, 34.71] },
          },
          {
            type: 'Feature', id: 'eq-tibet-55',
            properties: { name: '西藏日喀则 M5.5', region: '喜马拉雅—青藏', mag: 5.5, depth_km: 9.0, depth_band: '浅源', regime: '俯冲带' },
            geometry: { type: 'Point', coordinates: [87.61, 29.05] },
          },
          {
            type: 'Feature', id: 'eq-assam-55',
            properties: { name: '喜马拉雅东段 M5.5', region: '喜马拉雅—青藏', mag: 5.5, depth_km: 29.0, depth_band: '浅源', regime: '俯冲带' },
            geometry: { type: 'Point', coordinates: [92.21, 26.71] },
          },
          {
            type: 'Feature', id: 'eq-hindukush-57',
            properties: { name: '兴都库什中源震', region: '喜马拉雅—青藏', mag: 5.7, depth_km: 98.0, depth_band: '中源', regime: '俯冲带' },
            geometry: { type: 'Point', coordinates: [71.22, 36.22] },
          },
          {
            type: 'Feature', id: 'eq-atlantic-69',
            properties: { name: '雷克雅内斯海岭 M6.9', region: '北大西洋中脊', mag: 6.9, depth_km: 10.0, depth_band: '浅源', regime: '洋中脊' },
            geometry: { type: 'Point', coordinates: [-32.11, 52.45] },
          },
          {
            type: 'Feature', id: 'eq-atlantic-66',
            properties: { name: '赤道大西洋中脊 M6.6', region: '大西洋中脊', mag: 6.6, depth_km: 12.3, depth_band: '浅源', regime: '洋中脊' },
            geometry: { type: 'Point', coordinates: [-29.76, 0.76] },
          },
          {
            type: 'Feature', id: 'eq-iceland-54',
            properties: { name: '冰岛裂谷 M5.4', region: '北大西洋中脊', mag: 5.4, depth_km: 10.0, depth_band: '浅源', regime: '洋中脊' },
            geometry: { type: 'Point', coordinates: [-17.28, 64.62] },
          },
          {
            type: 'Feature', id: 'eq-gulf-cal-56',
            properties: { name: '加利福尼亚湾走滑震', region: '北美西缘', mag: 5.6, depth_km: 10.0, depth_band: '浅源', regime: '转换断层' },
            geometry: { type: 'Point', coordinates: [-111.89, 27.93] },
          },
          {
            type: 'Feature', id: 'eq-anatolia-62',
            properties: { name: '马尔马拉海走滑 M6.2', region: '地中海—安纳托利亚', mag: 6.2, depth_km: 12.7, depth_band: '浅源', regime: '转换断层' },
            geometry: { type: 'Point', coordinates: [28.19, 40.83] },
          },
        ],
      },
    },
  ],
  scenes: [
    {
      id: 'earth-scene-overview',
      label: '看全球格局',
      title: '地震带为什么勾勒出了板块边界？',
      body: '这门示范课叠加了三类最常见的 GIS 矢量图层：绿色多边形代表四大典型构造活动区，蓝色折线是 PB2002 全球主要板块边界，红色圆点是 USGS 2025 年真实强震与深源震例。你会发现绝大多数地震并非随机散布，而是紧贴板块交界处呈带状聚集。',
      question: '面、线、点三个图层分别表达了哪一类地理要素？',
      observation: '先看全局，再留意：板块内部的大片区域几乎没有震中，能量主要在边界释放。',
      map: {
        bounds: [[-130, -48], [170, 72]] as [[number, number], [number, number]],
        layers: [
          { id: 'tectonic-zones', visible: true },
          { id: 'plate-boundaries', visible: true },
          { id: 'major-quakes', visible: true },
        ],
      },
      transition: 'smooth' as const,
    },
    {
      id: 'earth-scene-subduction',
      label: '俯冲与深源震',
      title: '300 km 以下的深源地震只出现在俯冲带',
      body: '在西太平洋俯冲带，较冷且致密的海洋岩石圈斜插进软流圈，可以一直向下延伸到 600 km 深度（贝尼奥夫带）。因此除了海沟附近的特大浅源地震（如堪察加 M8.8），在靠近陆地一侧还会出现 360–500 km 的深源地震。',
      question: '对比表格里的震源深度：海沟正上方与海沟西侧的地震深度有什么规律？',
      observation: '点击下方属性表的任意一行，地图会同步定位对应震中；注意三处标注的深度数值差异。',
      map: {
        bounds: [[126, 20], [168, 58]] as [[number, number], [number, number]],
        layers: [
          { id: 'tectonic-zones', visible: true },
          { id: 'plate-boundaries', visible: true },
          { id: 'major-quakes', visible: true },
        ],
        focus: [
          { layerId: 'plate-boundaries', featureId: 'pb-kuril-japan' },
          { layerId: 'major-quakes', featureId: 'eq-kamchatka-88' },
          { layerId: 'major-quakes', featureId: 'eq-okhotsk-deep-369' },
          { layerId: 'major-quakes', featureId: 'eq-izu-deep-491' },
        ],
        labels: [
          { feature: { layerId: 'major-quakes', featureId: 'eq-kamchatka-88' }, field: 'name' },
          { feature: { layerId: 'major-quakes', featureId: 'eq-okhotsk-deep-369' }, field: 'name' },
          { feature: { layerId: 'major-quakes', featureId: 'eq-izu-deep-491' }, field: 'name' },
        ],
      },
      table: {
        layerId: 'major-quakes',
        featureIds: ['eq-kamchatka-88', 'eq-japan-76', 'eq-okhotsk-deep-369', 'eq-japan-deep-367', 'eq-izu-deep-491'],
        fields: ['name', 'mag', 'depth_km', 'depth_band'],
      },
      transition: 'smooth' as const,
    },
    {
      id: 'earth-scene-ridge',
      label: '洋中脊浅源震',
      title: '离散边界的大洋中脊为什么只有浅源地震？',
      body: '这一步我们刻意隐藏了「典型构造活动区」面图层，只保留板块边界与震例，以便更清楚地聚焦大西洋中脊。这里高温软流圈上涌、脆性岩石圈很薄，张裂释放的地震震源深度大多只有 10–12 km，极少超过 30 km。',
      question: '与上一步西太平洋俯冲带相比，大西洋中脊的震源深度少了哪一类？',
      observation: '在自定义课程里，可以通过“关闭非必要图层 + 锁定局部视野”帮学生把注意力集中到核心对比上。',
      map: {
        bounds: [[-52, -5], [-10, 70]] as [[number, number], [number, number]],
        layers: [
          { id: 'tectonic-zones', visible: false },
          { id: 'plate-boundaries', visible: true },
          { id: 'major-quakes', visible: true },
        ],
        focus: [
          { layerId: 'plate-boundaries', featureId: 'pb-mid-atlantic-n' },
          { layerId: 'major-quakes', featureId: 'eq-atlantic-69' },
          { layerId: 'major-quakes', featureId: 'eq-iceland-54' },
        ],
        labels: [
          { feature: { layerId: 'major-quakes', featureId: 'eq-atlantic-69' }, field: 'name' },
          { feature: { layerId: 'major-quakes', featureId: 'eq-iceland-54' }, field: 'name' },
        ],
      },
      table: {
        layerId: 'major-quakes',
        featureIds: ['eq-atlantic-69', 'eq-atlantic-66', 'eq-iceland-54'],
        fields: ['name', 'mag', 'depth_km', 'regime'],
      },
      transition: 'smooth' as const,
    },
    {
      id: 'earth-scene-collision',
      label: '喜马拉雅碰撞',
      title: '陆陆碰撞带如何用面图层与斜线填充强调？',
      body: '当两个轻质大陆板块迎头相撞（印度板块 vs 欧亚板块），双方都难以沉入地幔，只能通过逆冲推覆让地壳加厚隆升，造就青藏高原与喜马拉雅山脉。地图上启用了斜线填充（hatch）来突出整个碰撞造山区域。',
      question: '碰撞带的地震主要集中在浅层还是深层？',
      observation: '本步骤示范了“多边形聚焦 + 斜线填充 + 属性表展示构造速率（motion_cm_yr）”的组合用法。',
      map: {
        bounds: [[62, 21], [105, 40]] as [[number, number], [number, number]],
        layers: [
          { id: 'tectonic-zones', visible: true },
          { id: 'plate-boundaries', visible: true },
          { id: 'major-quakes', visible: true },
        ],
        focus: [
          { layerId: 'tectonic-zones', featureId: 'zone-himalaya' },
          { layerId: 'plate-boundaries', featureId: 'pb-himalaya' },
        ],
        labels: [
          { feature: { layerId: 'tectonic-zones', featureId: 'zone-himalaya' }, field: 'name' },
        ],
        fillPattern: 'hatch' as const,
      },
      table: {
        layerId: 'tectonic-zones',
        featureIds: ['zone-himalaya', 'zone-west-pacific', 'zone-mid-atlantic'],
        fields: ['name', 'zone_type', 'motion_cm_yr'],
      },
      transition: 'smooth' as const,
    },
  ],
  stages: [
    {
      title: '打开地震图层，对照板块边界',
      body: '进入实操台时，「强震与深源震例」点图层默认隐藏，只显示构造区和板块边界。请在左侧图层列表中勾选显示地震点，观察它们与汇聚/离散边界的空间贴合关系。',
      hints: [
        '在左侧图层列表中找到「强震与深源震例」。',
        '勾选图层名前的可见性方框，地图上会出现 18 个震中圆点。',
        '缩放查看西太平洋与大西洋中脊，体会不同边界的地震密集程度。',
      ],
      layers: [
        { id: 'tectonic-zones', visible: true },
        { id: 'plate-boundaries', visible: true },
        { id: 'major-quakes', visible: false },
      ],
      view: { center: [95, 22] as [number, number], metersPerPixel: 26000 },
      reviewSceneId: 'earth-scene-overview',
    },
    {
      title: '用 SQL 属性查询筛出全部深源地震',
      body: '深源地震（震源深度 >= 300 km）是俯冲带岩石圈深插地幔的直接证据。请对「强震与深源震例」图层运行条件 depth_km >= 300，选出全部 6 个深源震例，然后点击「检查选择结果」核对。',
      hints: [
        '点击任务卡中的「打开按属性查询」，或在顶部菜单打开「主页 › 选择 › 按属性选择」。',
        '确认目标图层为「强震与深源震例」，在条件框中输入 depth_km >= 300（数值字段不加引号）。',
        '点击应用后应选中 6 个要素，再按 Ctrl+T 打开属性表确认它们全部位于俯冲带，最后点击「检查选择结果」。',
      ],
      layers: [
        { id: 'tectonic-zones', visible: true },
        { id: 'plate-boundaries', visible: true },
        { id: 'major-quakes', visible: true },
      ],
      view: { center: [135, 18] as [number, number], metersPerPixel: 28000 },
      reviewSceneId: 'earth-scene-subduction',
      attributeQuery: {
        layerId: 'major-quakes',
        where: 'depth_km >= 300',
        expectedFeatureIds: [
          'eq-izu-deep-491',
          'eq-okhotsk-deep-369',
          'eq-japan-deep-367',
          'eq-banda-deep-524',
          'eq-andes-deep-593',
          'eq-andes-deep-559',
        ],
      },
    },
  ],
};

let cachedShowcaseCourse: CustomCourse | null = null;

/** 返回可直接用于学生视角体验的内置地概示范课程（不写入 localStorage）。 */
export function getEarthShowcaseCourse(): CustomCourse {
  if (cachedShowcaseCourse) return cachedShowcaseCourse;
  const config = validateCourseConfig(earthShowcaseConfig);
  const { layers } = resolveCourseData(config, new Map());
  cachedShowcaseCourse = {
    id: EARTH_SHOWCASE_ID,
    title: config.title,
    attribution: config.attribution,
    scenes: config.scenes,
    stages: config.stages,
    layers: config.layers.map((source, index) => ({
      ...savedLayerOf(layers.get(source.id)!),
      colorSlot: source.colorSlot ?? index,
    })),
  };
  return cachedShowcaseCourse;
}

/** 按路由 ID 查找内置示范课程（供 custom-course-page 兜底渲染）。 */
export function findBuiltinShowcaseCourse(id: string): CustomCourse | null {
  return id === EARTH_SHOWCASE_ID ? getEarthShowcaseCourse() : null;
}

/** 生成一份供 4 步编辑器直接载入的地概示范草稿。 */
export function earthShowcaseDraft(): Draft {
  const config = validateCourseConfig(earthShowcaseConfig);
  return {
    config: { ...config, layers: stabilizeColorSlots(config.layers) },
    uploads: new Map(),
  };
}

/** 生成标准 version: 1 便携课程包 JSON 字符串，用于一键下载范例包。 */
export function earthShowcasePackageJson(): string {
  return JSON.stringify(courseConfigToJson(validateCourseConfig(earthShowcaseConfig)), null, 2);
}
