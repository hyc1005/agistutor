import {mapRecipe} from './adapters/map-recipes.ts';

// Keep full precision and the original report in the local UI. Only compact
// successful layout results in the model conversation, before caching them.
export function layoutMessage(name:string,content:string){
  if(name!=='publish_map'&&name!=='inspect_layout')return content;
  try{
    const data=JSON.parse(content);
    const report=name==='publish_map'?data.report:data;
    if(!Array.isArray(report?.boxes)||!report.boxes.length)return content;
    const keys=['id','kind','x','y','w','h','scale'];
    const rows=report.boxes.map((b:Record<string,unknown>)=>{
      if(Object.keys(b).some(k=>!keys.includes(k)))throw Error('unknown layout schema');
      return keys.slice(0,b.scale===undefined?6:7).map(k=>{
        const value=b[k];
        return typeof value==='number'&&['x','y','w','h'].includes(k)?Math.round(value*1000)/1000:value;
      });
    });
    report.boxColumns=keys;
    report.boxes=rows;
    const result=JSON.stringify(data);
    return result.length<content.length?result:content;
  }catch{return content}
}

export type PauseReport = {
  reason: string;
  completed: string[];
  pending: string[];
  elapsed: number;
  commands: number;
  estimate: string;
};

const skills: [RegExp, string][] = [
  [/颜色|换色|改色|填充色|配色|线宽|调细|调粗|透明|样式|标注|美化|colou?r|style/i,
    '样式：按当前图层和已有样式，仅提交变化的属性。用户要求换色未指定色值时，自主选择不同且有对比度的新颜色，执行并验证。保留其他图层、投影和底图。'],
  [/专题|分级|分布|统计|密度|字段|分析|graduated/i,
    '专题：确认字段、类型与单位。缺少指定指标先询问，禁止自行换字段或编造统计。分级设色保留分级渲染。'],
  [/布局|出版|版面|图例|论文|A4|导出|layout/i,
    '出版：核对已有版面与元素，区分创建、激活和导出。避免重建已有成果，按需要协调图例与标注。'],
  [/DEM|高程|地形|晕渲|等高线|山体阴影|坡度|栅格|缓冲|裁剪|叠加|插值|分区统计|raster|contour|hillshade|buffer|clip|zonal/i,
    '栅格与处理：先核对图层 kind(raster/vector) 与可用工具（discover_gp_tools），DEM 晕渲优先用 style_dem_relief，空间处理用 run_geoprocessing；如返回 GIS 静默错误告警（如 GIS102/GIS404）必须在答复中明示。'],
];

export function planTurn(input: string, paused?: PauseReport) {
  const question = /^(什么是|请解释|解释一下|为什么|如何|怎么|请问|what is)|是什么|有什么用|有何区别|有什么区别|了吗[？?]?$|了多少|还剩多少|能否继续|可以继续吗|是否完成|可以撤销吗|能否撤销|撤销会|撤销了什么/i.test(input)
    && !/帮我|请执行|直接操作|并将/.test(input);
  const resume = !!paused && !question && /继续|恢复|撤销|重做|回到上一视图|更换|放大|缩小|改成|改为|调整|移到|取消|跳过|删除|添加|只做|完成|执行|换成|设为|使用|换用|调细|调粗|打开|关闭|隐藏|显示|生成|导出|不要|去掉|resume|continue/i.test(input);
  const clarify = !!paused && !resume && !question;
  const matched = skills.filter(([pattern])=>pattern.test(input)).map(([,rule])=>rule);
  return {
    readOnly: question || clarify,
    resume,
    limit: 64,
    steps: question || clarify ? 4 : 32,
    prompt: [
      question ? '仅回答问题，不操作画布。' : clarify ? '仍在暂停，确认用户希望执行的操作，不改变工程。' :
        '结合当前请求、最近明确的操作对象和画布判断任务。可组合专业工具与原生命令。目标不明确时先问。只在请求范围内主动优化。',
      ...matched,
      question || clarify ? '' : mapRecipe(input),
      resume && !/继续|恢复|resume|continue/i.test(input)?'仅执行这次明确要求的改动，不自动恢复无关的旧步骤。':'',
      paused ? '暂停记录（以最新要求和画布为准，保留手动修改）：'+JSON.stringify(paused) : '',
      '简单操作一句话。先给结论，省略过程和固定建议。仅按工具结果报告成功，未解决的问题说明原因和处理办法。根据需要选用 Markdown：操作按步骤编号，普通提示融入正文，不固定追加检查点。只在确需核对时单列「**检查**　具体动作」，范围限制和未完成状态要写清楚。不要用引用块包装提示，分析先给关键发现与数据单位，多项比较用带表头的短表格，代码用带语言名的围栏。短答无需标题。'
    ].join('\n')
  };
}

export function actionLabel(name: string, args: Record<string, unknown> = {}) {
  const labels:Record<string,string>={
    publish_map:'自动编排地图',inspect_layout:'检查版面',
    inspect_layer_data:'核对字段值',highlight_features:'突出目标区域',
    inspect_project:'读取工程',list_engine_commands:'查询可用命令',open_workspace_panel:'打开画布',close_workspace_panel:'收起画布',
    list_workspace_panels:'查看可用画布',apply_publication_layout:'编排出版版面',
    render_gis_widget:'生成交互图示',render_gis_primitive:'生成 GIS 原语图解',get_gis_primitive_guide:'查询原语规范',render_gis_diagram:'绘制教学示意',get_gis_diagram_guide:'读取图示规范',inspect_current_page:'读取当前页面',
    load_sample_or_geojson:'加载图层',edit_layer_style:'调整图层样式',apply_thematic_map:'生成专题图',
    discover_gp_tools:'检索空间处理工具',run_geoprocessing:'执行空间处理',style_dem_relief:'配置 DEM 地形晕渲',
    run_rustgis_batch:'批量更新地图',undo_redo:'更新编辑历史',
    'layer.color':'调整图层颜色','layer.outline':'调整轮廓','layer.symbology':'设置符号',
    'layer.ramp':'设置栅格色带','layer.invertRamp':'反转色带','layer.blend':'设置图层混合模式','layer.addDataBytes':'导入栅格图层',
    'gp.run':'执行地理处理','gp.tools':'查询处理工具','map.terrain':'配置三维地形',
    'map.prevExtent':'恢复上一视图','map.nextExtent':'恢复下一视图','map.zoomToExtent':'定位地图范围',
    'map.basemap':'更新底图','labels.enable':'设置标注','layer.transparency':'调整透明度',
    'select.byAttributes':'按属性选择','select.clear':'清除选择',
    'map.zoomFull':'调整地图范围','layout.activate':'打开预览','layout.new':'创建版面',
    'layout.page':'设置页面','layout.addFrame':'添加地图框','layout.addElement':'添加版面元素'
  };
  const key=name==='run_rustgis_command'?String(args.command):name;
  return labels[key] ?? (key.startsWith('gp.')?'执行地理处理':key.startsWith('raster.')?'调整栅格样式':key.startsWith('layer.')?'更新图层':key.startsWith('layout.')?'更新版面':'更新地图');
}
