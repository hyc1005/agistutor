/**
 * Single-source local registry & pre-flight validator for RustGIS native commands.
 * Drives both `list_engine_commands` and automatic pre-flight validation before
 * dispatching any native command to the WASM bridge (0 extra LLM round-trips).
 */

export type CommandNamespace =
  | 'select'
  | 'layer'
  | 'map'
  | 'labels'
  | 'layout'
  | 'share'
  | 'edit'
  | 'table'
  | 'gp'
  | 'raster'
  | 'analysis';

type ParamType = 'string' | 'number' | 'boolean' | 'array' | 'object';

export interface ParamRule {
  type?: ParamType;
  enum?: readonly string[];
  min?: number;
  max?: number;
}

export interface RustGisCommandSpec {
  command: string;
  namespace: CommandNamespace;
  catalogLine: string;
  required?: readonly string[];
  params?: Record<string, ParamRule>;
  aliases?: Record<string, string>;
  example: string;
  /** Optional custom preflight check for known WASM gaps or cross-field rules. */
  validate?: (params: Record<string, unknown>) => string | null;
}

/** Top-level Studio tool names that models sometimes mistakenly pass to run_rustgis_command. */
const STUDIO_TOOL_NAMES = new Set([
  'inspect_layout',
  'publish_map',
  'inspect_layer_data',
  'highlight_features',
  'edit_layer_style',
  'apply_thematic_map',
  'list_engine_commands',
  'inspect_project',
  'run_rustgis_command',
  'run_rustgis_batch',
  'undo_redo',
  'load_sample_or_geojson',
  'discover_gp_tools',
  'run_geoprocessing',
  'style_dem_relief',
]);

/** Curated editorial cartographic palette for diagram bars/slices when caller omits explicit colors. */
export const DIAGRAM_EDITORIAL_PALETTE = [
  '#096F73', // deep teal
  '#CF681C', // warm amber
  '#2563EB', // cobalt blue
  '#BE123C', // crimson rose
  '#7C3AED', // muted violet
  '#059669', // emerald
] as const;

/** Safe, unambiguous command-name aliases normalized locally before dispatch. */
export const COMMAND_ALIASES: Record<string, string> = {
  'file.sample': 'layer.addSample',
  'map.loadSample': 'layer.addSample',
};

export const RUSTGIS_COMMANDS: readonly RustGisCommandSpec[] = [
  // select.*
  {
    command: 'select.byAttributes',
    namespace: 'select',
    catalogLine: 'select.byAttributes — 按属性表达式选择要素，示例: {"layer":"china","where":"name = \'北京市\'"}',
    required: ['where'],
    aliases: { filter: 'where', sql: 'where', expression: 'where' },
    params: { layer: { type: 'string' }, where: { type: 'string' } },
    example: '{"layer":"china","where":"name = \'北京市\'"}',
  },
  {
    command: 'select.clear',
    namespace: 'select',
    catalogLine: 'select.clear — 清除选择集，示例: {"layer"?: "china"}',
    params: { layer: { type: 'string' } },
    example: '{}',
  },
  {
    command: 'select.all',
    namespace: 'select',
    catalogLine: 'select.all — 全选要素，示例: {"layer"?: "china"}',
    params: { layer: { type: 'string' } },
    example: '{}',
  },
  {
    command: 'select.invert',
    namespace: 'select',
    catalogLine: 'select.invert — 反选要素，示例: {"layer"?: "china"}',
    params: { layer: { type: 'string' } },
    example: '{}',
  },

  // layer.*
  {
    command: 'layer.visibility',
    namespace: 'layer',
    catalogLine: 'layer.visibility — 显示/隐藏图层 {"layer","visible":true|false}',
    required: ['visible'],
    aliases: { on: 'visible', show: 'visible' },
    params: { layer: { type: 'string' }, visible: { type: 'boolean' } },
    example: '{"layer":"china","visible":true}',
  },
  {
    command: 'layer.color',
    namespace: 'layer',
    catalogLine: 'layer.color — 修改单色填充 {"layer","color":"#RRGGBB"}',
    required: ['color'],
    aliases: { fill: 'color' },
    params: { layer: { type: 'string' }, color: { type: 'string' } },
    example: '{"layer":"china","color":"#2563eb"}',
  },
  {
    command: 'layer.outline',
    namespace: 'layer',
    catalogLine: 'layer.outline — 修改轮廓 {"layer","color":"#RRGGBB","width":0.8}',
    params: { layer: { type: 'string' }, color: { type: 'string' }, width: { type: 'number', min: 0 } },
    example: '{"layer":"china","color":"#334155","width":0.8}',
  },
  {
    command: 'layer.transparency',
    namespace: 'layer',
    catalogLine: 'layer.transparency — 设置透明度 0..100 {"layer","value":30}',
    required: ['value'],
    aliases: { transparency: 'value', opacity: 'value' },
    params: { layer: { type: 'string' }, value: { type: 'number', min: 0, max: 100 } },
    example: '{"layer":"china","value":30}',
  },
  {
    command: 'layer.symbology',
    namespace: 'layer',
    catalogLine: 'layer.symbology — 渲染器 {"layer","type":"single"|"unique"|"graduated","field"?,"classes"?,"method"?,"ramp"?}',
    required: ['type'],
    params: {
      layer: { type: 'string' },
      type: { type: 'string', enum: ['single', 'unique', 'graduated', 'proportional'] },
      field: { type: 'string' },
      classes: { type: 'number', min: 2, max: 12 },
      method: { type: 'string', enum: ['naturalBreaks', 'quantile', 'equalInterval'] },
    },
    example: '{"layer":"Countries","type":"graduated","field":"pop_est","classes":5,"method":"naturalBreaks","ramp":"YlGnBu"}',
    validate: (params) => {
      if (params.type === 'proportional') {
        return '当前 WASM 构建暂不支持 proportional 渲染器，请改用 graduated（分级设色）或 layer.diagram（柱状/饼图）';
      }
      if ((params.type === 'unique' || params.type === 'graduated') && (!params.field || typeof params.field !== 'string')) {
        return `layer.symbology(type="${params.type}") 必须指定数值/分类字段 field`;
      }
      return null;
    },
  },
  {
    command: 'layer.diagram',
    namespace: 'layer',
    catalogLine: 'layer.diagram — 要素统计图表/柱状图/饼图(chart/bar/pie，无独立频数histogram时可替代) {"layer","kind":"bar"|"pie","fields":["f1"]|[{"field":"f1","color":"#4A90D9"}],"size"?:{"from":6,"to":40},"labels"?:"none"|"value"|"percent"|"both"}',
    required: ['kind', 'fields'],
    aliases: { type: 'kind' },
    params: {
      layer: { type: 'string' },
      kind: { type: 'string', enum: ['bar', 'pie'] },
      fields: { type: 'array' },
      labels: { type: 'string', enum: ['none', 'value', 'percent', 'both'] },
    },
    example: '{"layer":"Countries","kind":"bar","fields":[{"field":"gdp_md","color":"#0f766e"}],"labels":"value"}',
  },
  {
    command: 'layer.clearDiagram',
    namespace: 'layer',
    catalogLine: 'layer.clearDiagram — 清除要素统计图 {"layer"}',
    params: { layer: { type: 'string' } },
    example: '{"layer":"Countries"}',
  },
  {
    command: 'layer.classStyle',
    namespace: 'layer',
    catalogLine: 'layer.classStyle — 唯一值样式 {"layer","field","value","create":true,"color":"#RRGGBBAA"} 或 {"layer","other":true,"color":"#RRGGBBAA"}',
    params: { layer: { type: 'string' }, field: { type: 'string' }, other: { type: 'boolean' }, create: { type: 'boolean' }, color: { type: 'string' } },
    example: '{"layer":"china","field":"name","value":"北京市","create":true,"color":"#2563ebff"}',
  },
  {
    command: 'layer.definitionQuery',
    namespace: 'layer',
    catalogLine: 'layer.definitionQuery — {"layer","where":"SQL"} 空字符串清除过滤',
    required: ['where'],
    aliases: { filter: 'where', sql: 'where', expression: 'where' },
    params: { layer: { type: 'string' }, where: { type: 'string' } },
    example: '{"layer":"Countries","where":"continent = \'Asia\'"}',
  },
  {
    command: 'layer.copy',
    namespace: 'layer',
    catalogLine: 'layer.copy {"layer"} / layer.paste {}',
    params: { layer: { type: 'string' } },
    example: '{"layer":"china"}',
  },
  {
    command: 'layer.paste',
    namespace: 'layer',
    catalogLine: '',
    example: '{}',
  },
  {
    command: 'layer.rename',
    namespace: 'layer',
    catalogLine: 'layer.rename {"layer","name"} / layer.move {"layer","index"} / layer.zoomTo {"layer"} / layer.remove {"layer"}',
    required: ['name'],
    params: { layer: { type: 'string' }, name: { type: 'string' } },
    example: '{"layer":"china","name":"中国省界"}',
  },
  {
    command: 'layer.move',
    namespace: 'layer',
    catalogLine: '',
    required: ['index'],
    params: { layer: { type: 'string' }, index: { type: 'number', min: 0 } },
    example: '{"layer":"china","index":0}',
  },
  {
    command: 'layer.zoomTo',
    namespace: 'layer',
    catalogLine: '',
    params: { layer: { type: 'string' } },
    example: '{"layer":"china"}',
  },
  {
    command: 'layer.remove',
    namespace: 'layer',
    catalogLine: '',
    params: { layer: { type: 'string' } },
    example: '{"layer":"china"}',
  },
  {
    command: 'layer.addSample',
    namespace: 'layer',
    catalogLine: '',
    required: ['name'],
    params: { name: { type: 'string' } },
    example: '{"name":"countries"}',
  },
  {
    command: 'layer.addDataText',
    namespace: 'layer',
    catalogLine: '',
    required: ['fileName', 'text'],
    params: { fileName: { type: 'string' }, text: { type: 'string' } },
    example: '{"fileName":"layer.geojson","text":"..."}',
  },
  {
    command: 'layer.addDataBytes',
    namespace: 'layer',
    catalogLine: 'layer.addDataBytes — 导入二进制 GeoTIFF 等栅格 {"fileName","data":"<base64>"}',
    required: ['fileName', 'data'],
    params: { fileName: { type: 'string' }, data: { type: 'string' } },
    example: '{"fileName":"dem.tif","data":"<base64>"}',
  },
  {
    command: 'layer.ramp',
    namespace: 'layer',
    catalogLine: 'layer.ramp / layer.invertRamp — 切换/反转栅格或分级色带 {"layer","ramp":"Terrain"|"Viridis"}',
    required: ['ramp'],
    params: { layer: { type: 'string' }, ramp: { type: 'string' } },
    example: '{"layer":"dem","ramp":"Terrain"}',
  },
  {
    command: 'layer.invertRamp',
    namespace: 'layer',
    catalogLine: '',
    params: { layer: { type: 'string' } },
    example: '{"layer":"dem"}',
  },
  {
    command: 'layer.blend',
    namespace: 'layer',
    catalogLine: 'layer.blend — 设置图层混合模式（如晕渲叠底）{"layer","mode":"normal"|"multiply"|"screen"|"overlay"}',
    required: ['mode'],
    params: { layer: { type: 'string' }, mode: { type: 'string' } },
    example: '{"layer":"dem_relief","mode":"multiply"}',
  },

  // map.*
  {
    command: 'map.projections',
    namespace: 'map',
    catalogLine: 'map.projections — 列出可用投影 presets',
    example: '{}',
  },
  {
    command: 'map.projection',
    namespace: 'map',
    catalogLine: 'map.projection — 切换投影 {"type":"mercator"|"globe"|"equalEarth"|<presetId>}',
    required: ['type'],
    aliases: { projection: 'type', preset: 'type' },
    params: { type: { type: 'string' } },
    example: '{"type":"equalEarth"}',
  },
  {
    command: 'map.basemap',
    namespace: 'map',
    catalogLine: 'map.basemap — 切换底图 {"name":"paper"|"ocean"|"blank"|"midnight","color"?: "#RRGGBB"}',
    required: ['name'],
    aliases: { basemap: 'name', style: 'name' },
    params: { name: { type: 'string', enum: ['paper', 'ocean', 'blank', 'midnight'] }, color: { type: 'string' } },
    example: '{"name":"blank","color":"#eef2f6"}',
  },
  {
    command: 'map.graticule',
    namespace: 'map',
    catalogLine: 'map.graticule — 开关经纬网 {"on":true|false}',
    required: ['on'],
    aliases: { visible: 'on', enabled: 'on' },
    params: { on: { type: 'boolean' } },
    example: '{"on":true}',
  },
  {
    command: 'map.zoomFull',
    namespace: 'map',
    catalogLine: 'map.zoomFull — 缩放到全图范围 {}',
    example: '{}',
  },
  {
    command: 'map.zoomToExtent',
    namespace: 'map',
    catalogLine: 'map.zoomToExtent — 缩放到指定范围 {"extent":[minLon,minLat,maxLon,maxLat]}',
    required: ['extent'],
    params: { extent: { type: 'array' } },
    example: '{"extent":[73,18,135,54]}',
  },
  {
    command: 'map.prevExtent',
    namespace: 'map',
    catalogLine: 'map.prevExtent / map.nextExtent — 撤销/重做视图相机',
    example: '{}',
  },
  {
    command: 'map.nextExtent',
    namespace: 'map',
    catalogLine: '',
    example: '{}',
  },
  {
    command: 'map.terrain',
    namespace: 'map',
    catalogLine: 'map.terrain — 绑定/开关 DEM 地形高程源 {"layer"?,"on"?:true|false,"exaggeration"?:1.5}',
    params: { layer: { type: 'string' }, on: { type: 'boolean' }, exaggeration: { type: 'number', min: 0.1, max: 20 } },
    example: '{"layer":"dem","on":true}',
  },
  {
    command: 'map.viewMode',
    namespace: 'map',
    catalogLine: 'map.viewMode — 切换 2D/3D 视图模式 {"mode":"2d"|"3d"}',
    required: ['mode'],
    params: { mode: { type: 'string' } },
    example: '{"mode":"3d"}',
  },

  // labels.*
  {
    command: 'labels.enable',
    namespace: 'labels',
    catalogLine: 'labels.enable — 开关标注 {"layer","on":true|false}',
    required: ['on'],
    aliases: { enabled: 'on', visible: 'on' },
    params: { layer: { type: 'string' }, on: { type: 'boolean' } },
    example: '{"layer":"china","on":true}',
  },
  {
    command: 'labels.field',
    namespace: 'labels',
    catalogLine: 'labels.field — 设置标注字段 {"layer","field":"name"}',
    required: ['field'],
    params: { layer: { type: 'string' }, field: { type: 'string' } },
    example: '{"layer":"china","field":"name"}',
  },
  {
    command: 'labels.class.update',
    namespace: 'labels',
    catalogLine: 'labels.class.update — {"layer","where":"SQL"} 仅标注匹配项',
    aliases: { filter: 'where', sql: 'where' },
    params: { layer: { type: 'string' }, where: { type: 'string' } },
    example: '{"layer":"china","where":"name = \'北京市\'"}',
  },
  {
    command: 'labels.style',
    namespace: 'labels',
    catalogLine: 'labels.style — 设置标注样式 {"layer","size"?:11,"color"?:"#1e293b","haloColor"?:"#ffffff","haloWidth"?:1.5}',
    params: { layer: { type: 'string' }, size: { type: 'number', min: 4, max: 72 }, color: { type: 'string' }, haloColor: { type: 'string' }, haloWidth: { type: 'number', min: 0 } },
    example: '{"layer":"china","size":11,"color":"#1e293b","haloColor":"#ffffff","haloWidth":1.5}',
  },
  {
    command: 'labels.scaleRange',
    namespace: 'labels',
    catalogLine: 'labels.scaleRange — {layer,min?,max?,clear?} 指定比例尺分母范围，避免定位图重复标注',
    params: { layer: { type: 'string' }, min: { type: 'number', min: 1 }, max: { type: 'number', min: 1 }, clear: { type: 'boolean' } },
    example: '{"layer":"china","max":15000000}',
  },

  // layout.*
  {
    command: 'layout.publication',
    namespace: 'layout',
    catalogLine: 'layout.publication — 优先使用 publish_map，传 focus 以属性匹配方式居中目标，或指定 extent，自动编排主图、定位图、图例和页脚',
    params: { name: { type: 'string' }, title: { type: 'string' } },
    example: '{"name":"Map","title":"专题图"}',
  },
  {
    command: 'layout.update',
    namespace: 'layout',
    catalogLine: 'layout.update — {layout,element,x?,y?,w?,h?,visible?} 左上角毫米；设 visible:false 可隐藏整饰/数据来源；主图框可传 center:[经度,纬度],scale:比例尺分母；图例 title,showLayerNames,textSize,wrapWidth',
    required: ['element'],
    params: { layout: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number', min: 0.1 }, h: { type: 'number', min: 0.1 }, visible: { type: 'boolean' } },
    example: '{"layout":"Map","element":2,"visible":false}',
  },
  {
    command: 'layout.frameZoom',
    namespace: 'layout',
    catalogLine: 'layout.frameZoom — {layout,frame,to:"view"|"full"|"selection"|"layer",layer?}',
    required: ['frame', 'to'],
    params: { layout: { type: 'string' }, to: { type: 'string', enum: ['view', 'full', 'selection', 'layer'] }, layer: { type: 'string' } },
    example: '{"layout":"Map","frame":1,"to":"full"}',
  },
  {
    command: 'layout.addFrame',
    namespace: 'layout',
    catalogLine: 'layout.addFrame / layout.addElement — {layout,x,y,w,h,kind?,frame?} 返回 element ID',
    params: { layout: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number', min: 1 }, h: { type: 'number', min: 1 } },
    example: '{"layout":"Map","x":12,"y":24,"w":204,"h":174}',
  },
  {
    command: 'layout.addElement',
    namespace: 'layout',
    catalogLine: '',
    aliases: { type: 'kind' },
    params: { layout: { type: 'string' }, kind: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number', min: 1 }, h: { type: 'number', min: 1 } },
    example: '{"layout":"Map","kind":"text","text":"标题","x":12,"y":8,"w":120,"h":12}',
  },
  {
    command: 'layout.new',
    namespace: 'layout',
    catalogLine: 'layout.new {"name","template"?: "blank","page"?: "a4","orientation"?: "landscape"} / layout.page {"layout","page","orientation"}',
    params: { name: { type: 'string' }, template: { type: 'string' }, page: { type: 'string' }, orientation: { type: 'string' } },
    example: '{"name":"Map","template":"blank","page":"a4","orientation":"landscape"}',
  },
  {
    command: 'layout.page',
    namespace: 'layout',
    catalogLine: '',
    params: { layout: { type: 'string' }, page: { type: 'string' }, orientation: { type: 'string' } },
    example: '{"layout":"Map","page":"a4","orientation":"landscape"}',
  },
  {
    command: 'layout.activate',
    namespace: 'layout',
    catalogLine: 'layout.activate {"layout"} / layout.export {"layout"?,"path":"map.png"|"map.pdf"|"map.svg","dpi"?:150}',
    required: ['layout'],
    params: { layout: { type: 'string' } },
    example: '{"layout":"Map"}',
  },
  {
    command: 'layout.export',
    namespace: 'layout',
    catalogLine: '',
    params: { layout: { type: 'string' }, path: { type: 'string' }, dpi: { type: 'number', min: 36, max: 600 } },
    example: '{"layout":"Map","path":"map.png","dpi":150}',
  },

  // share.*
  {
    command: 'share.exportMap',
    namespace: 'share',
    catalogLine: 'share.exportMap — 导出地图图片 {"path":"map.png","dpi"?:150}',
    params: { path: { type: 'string' }, dpi: { type: 'number', min: 36, max: 600 } },
    example: '{"path":"map.png","dpi":150}',
  },
  {
    command: 'share.exportRaster',
    namespace: 'share',
    catalogLine: 'share.exportRaster — 导出栅格图层 {"layer"?,"path":"dem.tif"}',
    required: ['path'],
    params: { layer: { type: 'string' }, path: { type: 'string' } },
    example: '{"layer":"dem","path":"dem.tif"}',
  },
  {
    command: 'share.exportLayer',
    namespace: 'share',
    catalogLine: 'share.exportLayer — 导出矢量图层 {"layer"?,"path":"out.geojson"}',
    required: ['path'],
    params: { layer: { type: 'string' }, path: { type: 'string' } },
    example: '{"layer":"contours","path":"contours.geojson"}',
  },

  // edit.*
  {
    command: 'edit.undo',
    namespace: 'edit',
    catalogLine: 'edit.undo / edit.redo — 撤销/重做工程编辑（不含视图相机）',
    example: '{}',
  },
  {
    command: 'edit.redo',
    namespace: 'edit',
    catalogLine: '',
    example: '{}',
  },

  // table.*
  {
    command: 'table.statistics',
    namespace: 'table',
    catalogLine: 'table.statistics — 计算数值字段统计摘要 {"layer","field"}',
    required: ['field'],
    params: { layer: { type: 'string' }, field: { type: 'string' } },
    example: '{"layer":"Countries","field":"gdp_md"}',
  },

  // gp.* (native 52+ geoprocessing tools; prefer discover_gp_tools + run_geoprocessing)
  {
    command: 'gp.tools',
    namespace: 'gp',
    catalogLine: 'gp.tools / gp.env / gp.geolibre — 查询地理处理工具清单、计算上限与 GeoLibre 状态（优先用 discover_gp_tools）',
    example: '{}',
  },
  {
    command: 'gp.run',
    namespace: 'gp',
    catalogLine: 'gp.run — 执行地理处理工具（优先用 run_geoprocessing）{"tool":"contour","params":{"input":"dem","interval":200}}',
    required: ['tool'],
    params: { tool: { type: 'string' }, params: { type: 'object' } },
    example: '{"tool":"contour","params":{"input":"dem","interval":200,"outputType":"Lines"}}',
  },
  {
    command: 'gp.env',
    namespace: 'gp',
    catalogLine: '',
    example: '{}',
  },
  {
    command: 'gp.geolibre',
    namespace: 'gp',
    catalogLine: '',
    example: '{}',
  },

  // raster.* (requires WASM embed allowlist for raster.*; gated dynamically by bridge.capabilities.raster)
  {
    command: 'raster.info',
    namespace: 'raster',
    catalogLine: 'raster.info — 读取栅格元数据/波段统计/CRS/像元大小 {"layer"}（优先用 inspect_layer_data）',
    params: { layer: { type: 'string' } },
    example: '{"layer":"dem"}',
  },
  {
    command: 'raster.symbology',
    namespace: 'raster',
    catalogLine: 'raster.symbology — 切换栅格渲染模式 {"layer","type":"stretch"|"rgb"|"unique"|"classify"|"shadedRelief"|"hillshade"|"colormap"}',
    required: ['type'],
    aliases: { mode: 'type' },
    params: {
      layer: { type: 'string' },
      type: {
        type: 'string',
        enum: ['stretch', 'rgb', 'unique', 'classify', 'shadedRelief', 'hillshade', 'colormap'],
      },
    },
    example: '{"layer":"dem","type":"shadedRelief"}',
  },
  {
    command: 'raster.stretch',
    namespace: 'raster',
    catalogLine: 'raster.stretch — 设置栅格拉伸 {"layer","type":"none"|"minMax"|"percentClip"|"stdDev"|"standardDeviation"|"histogramEqualize","low"?,"high"?}',
    required: ['type'],
    aliases: { method: 'type' },
    params: {
      layer: { type: 'string' },
      type: {
        type: 'string',
        enum: ['none', 'minMax', 'percentClip', 'stdDev', 'standardDeviation', 'histogramEqualize'],
      },
      low: { type: 'number', min: 0, max: 50 },
      high: { type: 'number', min: 0, max: 50 },
    },
    example: '{"layer":"dem","type":"percentClip","low":2,"high":2}',
  },
  {
    command: 'raster.reliefPreset',
    namespace: 'raster',
    catalogLine: 'raster.reliefPreset — 应用内置地形晕渲预设 {"layer","preset":"classic"|"alpine"|"plain"|"softPrint"|"rollingHills"|"coastalEscarpment"}',
    required: ['preset'],
    aliases: { name: 'preset' },
    params: {
      layer: { type: 'string' },
      preset: {
        type: 'string',
        enum: ['classic', 'alpine', 'plain', 'softPrint', 'rollingHills', 'coastalEscarpment'],
      },
    },
    example: '{"layer":"dem","preset":"alpine"}',
  },
  {
    command: 'raster.dra',
    namespace: 'raster',
    catalogLine: 'raster.dra — 开关动态范围调整(DRA) {"layer","on":true|false}',
    aliases: { enabled: 'on', visible: 'on' },
    params: { layer: { type: 'string' }, on: { type: 'boolean' } },
    example: '{"layer":"dem","on":true}',
  },
  {
    command: 'raster.resampling',
    namespace: 'raster',
    catalogLine: 'raster.resampling — 切换栅格重采样 {"layer","type":"nearest"|"bilinear"}',
    required: ['type'],
    aliases: { method: 'type' },
    params: {
      layer: { type: 'string' },
      type: { type: 'string', enum: ['nearest', 'bilinear'] },
    },
    example: '{"layer":"dem","type":"bilinear"}',
  },
  {
    command: 'raster.index',
    namespace: 'raster',
    catalogLine: 'raster.index — 光谱指数计算 {"layer","index":"ndvi"|"ndwi"|"savi"|"nbr"|"ndbi"|"evi"|"ci"|"gemi","red"?,"green"?,"blue"?,"nir"?,"swir"?,"name"?}（波段号为 1-based）',
    required: ['index'],
    params: {
      layer: { type: 'string' },
      index: { type: 'string', enum: ['ndvi', 'ndwi', 'savi', 'nbr', 'ndbi', 'evi', 'ci', 'gemi'] },
      red: { type: 'number', min: 1 },
      green: { type: 'number', min: 1 },
      blue: { type: 'number', min: 1 },
      nir: { type: 'number', min: 1 },
      swir: { type: 'number', min: 1 },
      name: { type: 'string' },
    },
    example: '{"layer":"imagery","index":"ndvi","red":1,"nir":4}',
  },
  {
    command: 'raster.process',
    namespace: 'raster',
    catalogLine: 'raster.process — 栅格裁剪或重采样 {"layer","operation":"clip"|"resample","extent"?,"polygon"?,"factor"?,"name"?}',
    required: ['operation'],
    params: {
      layer: { type: 'string' },
      operation: { type: 'string', enum: ['clip', 'resample'] },
      polygon: { type: 'string' },
      factor: { type: 'number', min: 2, max: 64 },
      name: { type: 'string' },
    },
    example: '{"layer":"dem","operation":"clip","polygon":"study_area"}',
  },
  {
    command: 'raster.project',
    namespace: 'raster',
    catalogLine: 'raster.project — 栅格重投影 {"layer","crs"?,"cellSize"?,"resampling"?:"nearest"|"bilinear"|"cubic"|"average"|"mode","name"?}',
    params: {
      layer: { type: 'string' },
      resampling: { type: 'string', enum: ['nearest', 'bilinear', 'cubic', 'average', 'mode'] },
      name: { type: 'string' },
    },
    example: '{"layer":"dem","crs":"EPSG:3857"}',
  },
  {
    command: 'raster.rasterize',
    namespace: 'raster',
    catalogLine: 'raster.rasterize — 面矢量转栅格 {"layer","field"?,"cellSize"?,"grid"?,"value"?,"nodata"?,"name"?}',
    params: {
      layer: { type: 'string' },
      field: { type: 'string' },
      grid: { type: 'string' },
      name: { type: 'string' },
    },
    example: '{"layer":"zones","field":"pop_est","cellSize":0.01}',
  },
  {
    command: 'raster.change',
    namespace: 'raster',
    catalogLine: 'raster.change — 两期栅格变化检测 {"before","after","band"?,"method"?:"difference"|"ratio"|"percent","name"?}',
    required: ['before', 'after'],
    params: {
      before: { type: 'string' },
      after: { type: 'string' },
      band: { type: 'number', min: 1 },
      method: { type: 'string', enum: ['difference', 'ratio', 'percent'] },
      name: { type: 'string' },
    },
    example: '{"before":"img_2020","after":"img_2025","method":"difference"}',
  },
  {
    command: 'raster.classify',
    namespace: 'raster',
    catalogLine: 'raster.classify — 栅格非监督分类(K-Means) {"layer","classes"?:2..50,"bands"?,"name"?}',
    params: {
      layer: { type: 'string' },
      classes: { type: 'number', min: 2, max: 50 },
      bands: { type: 'array' },
      name: { type: 'string' },
    },
    example: '{"layer":"imagery","classes":5}',
  },

  // analysis.* (requires WASM embed allowlist for analysis.*; gated dynamically by bridge.capabilities.analysis)
  {
    command: 'analysis.viewshed',
    namespace: 'analysis',
    catalogLine: 'analysis.viewshed — 视域分析 {"layer","lon","lat","height"?,"radius"?} 返回可见像元数与新图层 ID',
    required: ['layer', 'lon', 'lat'],
    params: {
      layer: { type: 'string' },
      lon: { type: 'number', min: -180, max: 180 },
      lat: { type: 'number', min: -90, max: 90 },
      height: { type: 'number', min: 0 },
      radius: { type: 'number', min: 1 },
    },
    example: '{"layer":"dem","lon":116.16,"lat":39.84,"height":10,"radius":5000}',
  },
  {
    command: 'analysis.lineOfSight',
    namespace: 'analysis',
    catalogLine: 'analysis.lineOfSight — 两点通视剖面 {"layer","from":[lon,lat],"to":[lon,lat]} 返回压缩后的通视摘要与采样剖面',
    required: ['layer', 'from', 'to'],
    params: {
      layer: { type: 'string' },
      from: { type: 'array' },
      to: { type: 'array' },
    },
    example: '{"layer":"dem","from":[116.05,39.75],"to":[116.25,39.95]}',
  },
  {
    command: 'analysis.suitability',
    namespace: 'analysis',
    catalogLine: 'analysis.suitability — 多准则适宜性叠加/栅格重分类 {"criteria":[{"layer","weight"?,"ranges":[[lo,hi,score],...]}]}（1..20 条准则）',
    required: ['criteria'],
    params: {
      criteria: { type: 'array' },
    },
    example: '{"criteria":[{"layer":"dem","weight":1,"ranges":[[0,1000,1],[1000,2500,5]]}]}',
  },
];

const COMMAND_MAP = new Map<string, RustGisCommandSpec>(
  RUSTGIS_COMMANDS.map((spec) => [spec.command, spec]),
);

const CATALOG_BY_NS: Record<string, string[]> = {};
const SPECS_BY_NS: Record<string, RustGisCommandSpec[]> = {};
for (const spec of RUSTGIS_COMMANDS) {
  if (!CATALOG_BY_NS[spec.namespace]) CATALOG_BY_NS[spec.namespace] = [];
  if (!SPECS_BY_NS[spec.namespace]) SPECS_BY_NS[spec.namespace] = [];
  if (spec.catalogLine) CATALOG_BY_NS[spec.namespace].push(spec.catalogLine);
  SPECS_BY_NS[spec.namespace].push(spec);
}

export function listNamespaces(): string[] {
  return Object.keys(CATALOG_BY_NS);
}

export function renderCommandCatalog(namespace?: string): Record<string, string[]> {
  const ns = namespace?.trim().toLowerCase().replace(/\.$/, '');
  if (!ns || ns === 'all' || ns === '*') {
    return Object.fromEntries(Object.entries(CATALOG_BY_NS).map(([k, v]) => [k, [...v]]));
  }
  const hit = Object.hasOwn(CATALOG_BY_NS, ns) ? CATALOG_BY_NS[ns] : undefined;
  return hit ? { [ns]: [...hit] } : {};
}

/**
 * Render an ultra-compact, name-only command catalog grouped by namespace for the system prompt.
 * Follows the all-or-count budget rule: a namespace is either listed in full or collapsed to its
 * command count (never truncated mid-group) so the model never assumes a partial list is complete.
 */
export function renderCompactCommandCatalog(maxChars = 1200): string {
  const lines: string[] = [];
  let used = 0;
  for (const [ns, specs] of Object.entries(SPECS_BY_NS)) {
    const names = specs.map((s) =>
      s.command.startsWith(`${ns}.`) ? s.command.slice(ns.length + 1) : s.command,
    );
    const fullLine = `- ${ns}.*: ${names.join(', ')}`;
    const summaryLine = `- ${ns}.* (${names.length}条，按 namespace="${ns}" 查询)`;
    const sep = lines.length > 0 ? 1 : 0;
    const chosen = used + sep + fullLine.length <= maxChars ? fullLine : summaryLine;
    lines.push(chosen);
    used += sep + chosen.length;
  }
  return lines.join('\n');
}

function formatSpecCatalogLine(spec: RustGisCommandSpec): string {
  return spec.catalogLine || `${spec.command} — 示例: ${spec.example}`;
}

const COMMAND_ZH_SYNONYMS: readonly [RegExp, readonly string[]][] = [
  [/视域|可视域|瞭望/, ['viewshed']],
  [/通视|视线|剖面/, ['lineofsight']],
  [/适宜性|重分类|选址|加权叠加/, ['suitability']],
  [/晕渲|山体阴影|地形阴影/, ['reliefpreset', 'shadedrelief', 'hillshade']],
  [/拉伸|对比度|百分位/, ['stretch', 'dra']],
  [/重采样|双线性|最邻近/, ['resampling', 'process']],
  [/光谱|植被|指数|ndvi|ndwi|evi|savi|nbr|ndbi/i, ['index']],
  [/裁剪|裁切/, ['process', 'clip']],
  [/重投影|转投影|投影变换/, ['project', 'projection']],
  [/栅格化|矢量转栅格/, ['rasterize']],
  [/变化检测|差值|前后对比/, ['change']],
  [/非监督分类|聚类|kmeans/i, ['classify']],
  [/混合模式|正片叠底/, ['blend']],
  [/色带|配色|渐变/, ['ramp']],
];

function expandCommandToken(tok: string): string[] {
  const out = [tok];
  for (const [re, alts] of COMMAND_ZH_SYNONYMS) {
    if (re.test(tok)) out.push(...alts);
  }
  return out;
}

/**
 * Search the local RustGIS command catalog by exact command name, namespace, or multi-token keywords
 * (with local zero-prefix-cost Chinese synonym expansion).
 * Exact command names (including COMMAND_ALIASES) resolve deterministically before fuzzy filtering.
 */
export function searchCommandCatalog(options: {
  command?: string;
  namespace?: string;
  search?: string;
}): Record<string, string[]> {
  const exactInput = (options.command ?? options.search)?.trim();
  if (exactInput) {
    const normalized = Object.hasOwn(COMMAND_ALIASES, exactInput)
      ? COMMAND_ALIASES[exactInput]
      : exactInput;
    const exactSpec = COMMAND_MAP.get(normalized);
    if (exactSpec) {
      return { [exactSpec.namespace]: [formatSpecCatalogLine(exactSpec)] };
    }
    if (options.command) {
      return {};
    }
  }

  const ns = options.namespace?.trim().toLowerCase().replace(/\.$/, '');
  const scopeEntries =
    !ns || ns === 'all' || ns === '*'
      ? Object.entries(SPECS_BY_NS)
      : Object.hasOwn(SPECS_BY_NS, ns)
        ? [[ns, SPECS_BY_NS[ns]] as const]
        : [];

  const rawSearch = options.search?.trim().toLowerCase();
  if (!rawSearch) {
    return Object.fromEntries(
      scopeEntries
        .map(([k, specs]) => [k, specs.map((s) => s.catalogLine).filter(Boolean)])
        .filter(([, lines]) => (lines as string[]).length > 0),
    );
  }

  const tokens = rawSearch.split(/[\s,，、/]+/).filter(Boolean);
  const result: Record<string, string[]> = {};
  for (const [k, specs] of scopeEntries) {
    const matched = specs
      .filter((spec) => {
        const haystack = [
          spec.command,
          spec.catalogLine,
          ...Object.keys(spec.aliases ?? {}),
        ]
          .join(' ')
          .toLowerCase();
        return tokens.every((tok) =>
          expandCommandToken(tok).some((candidate) => haystack.includes(candidate)),
        );
      })
      .map((spec) => formatSpecCatalogLine(spec));
    if (matched.length > 0) {
      result[k] = matched;
    }
  }
  return result;
}

export function knownCommandHint(command: string, errorMsg: string): string {
  if (!/unknown-command|unknown command/i.test(errorMsg)) return errorMsg;
  const ns = command.split('.')[0]?.toLowerCase();
  const known = ns && Object.hasOwn(CATALOG_BY_NS, ns) ? CATALOG_BY_NS[ns] : undefined;
  if (!known?.length) {
    return `${errorMsg}（请先调用 list_engine_commands 查询可用命令，不要盲猜命令名）`;
  }
  return `${errorMsg}。该命名空间「${ns}.*」已知可用命令：\n- ${known.join('\n- ')}\n请直接选用上述命令，或向用户说明能力缺口。`;
}

function checkType(value: unknown, expected: ParamType): boolean {
  if (expected === 'array') return Array.isArray(value);
  if (expected === 'object') return typeof value === 'object' && value !== null && !Array.isArray(value);
  if (expected === 'number') return typeof value === 'number' && Number.isFinite(value);
  return typeof value === expected;
}

/**
 * Local deterministic pre-flight check run before EVERY native RustGIS command.
 * - Normalizes safe command and parameter aliases
 * - Rejects unknown commands with namespace catalog hints (0 WASM calls)
 * - Validates required params, basic types, enums, numeric bounds, and known WASM gaps
 */
export function preflightNativeCommand(
  rawCommand: string,
  rawParams: Record<string, unknown>,
): { command: string; params: Record<string, unknown> } {
  const trimmed = rawCommand.trim();
  if (STUDIO_TOOL_NAMES.has(trimmed)) {
    throw Error(`「${trimmed}」是工作台顶层工具，请直接调用工具 ${trimmed}，不要通过 run_rustgis_command 执行。`);
  }
  const command = Object.hasOwn(COMMAND_ALIASES, trimmed) ? COMMAND_ALIASES[trimmed] : trimmed;
  const spec = COMMAND_MAP.get(command);
  if (!spec) {
    throw Error(knownCommandHint(command, `[error.unknown-command] unknown command: ${command}`));
  }

  const params: Record<string, unknown> = { ...rawParams };
  if (spec.aliases) {
    for (const [from, to] of Object.entries(spec.aliases)) {
      if (from in params) {
        params[to] ??= params[from];
        delete params[from];
      }
    }
  }

  const contractErr = (reason: string) =>
    Error(`命令预检拦截（${command}）：${reason}。正确示例：${spec.example}`);

  if (spec.required) {
    for (const key of spec.required) {
      if (params[key] === undefined || params[key] === null) {
        throw contractErr(`缺少必填参数 "${key}"`);
      }
    }
  }

  if (spec.params) {
    for (const [key, rule] of Object.entries(spec.params)) {
      const value = params[key];
      if (value === undefined) continue;
      if (rule.type && !checkType(value, rule.type)) {
        throw contractErr(`参数 "${key}" 应为 ${rule.type}`);
      }
      if (rule.enum && typeof value === 'string' && !rule.enum.includes(value)) {
        throw contractErr(`参数 "${key}" 仅支持 ${rule.enum.join(' / ')}`);
      }
      if (typeof value === 'number') {
        if (rule.min !== undefined && value < rule.min) throw contractErr(`参数 "${key}" 不能小于 ${rule.min}`);
        if (rule.max !== undefined && value > rule.max) throw contractErr(`参数 "${key}" 不能大于 ${rule.max}`);
      }
    }
  }

  if (spec.validate) {
    const customError = spec.validate(params);
    if (customError) throw contractErr(customError);
  }

  // Enrich layer.symbology(graduated) with a curated default ColorBrewer ramp when omitted
  if (command === 'layer.symbology' && params.type === 'graduated' && !params.ramp) {
    params.ramp = 'YlGnBu';
  }

  // Enrich layer.diagram with refined editorial defaults when omitted
  if (command === 'layer.diagram' && Array.isArray(params.fields)) {
    params.fields = params.fields.map((entry, idx) => {
      if (typeof entry === 'string' && entry.trim()) {
        return { field: entry.trim(), color: DIAGRAM_EDITORIAL_PALETTE[idx % DIAGRAM_EDITORIAL_PALETTE.length] };
      }
      if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        const obj = entry as Record<string, unknown>;
        if (!obj.color) {
          return { ...obj, color: DIAGRAM_EDITORIAL_PALETTE[idx % DIAGRAM_EDITORIAL_PALETTE.length] };
        }
      }
      return entry;
    });
    if (params.outline === undefined) {
      params.outline = { color: '#FFFFFF', width: 0.45 };
    }
    if (params.size === undefined) {
      params.size = params.kind === 'bar' ? { from: 5, to: 32 } : { from: 8, to: 38 };
    }
  }

  return { command, params };
}
