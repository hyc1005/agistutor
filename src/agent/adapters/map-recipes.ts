// One short, relevant example per request. No model call or uploaded data.
const recipes=[
  [/系列地图|地图集|逐页|每.{0,3}一张|atlas|map series/i,
   '图集：先核对索引层、页名和页数。统一页面网格与分级断点，抽查首尾页和最狭长区域。未确认系列命令可用前只生成样页，不能宣称整套已导出。'],
  [/柱状图|柱形图|bar chart/i,
   '柱状专题：先检查字段和单位。密集区域优先用 layer.diagram 的默认尺寸与白边，未要求逐点数值时用 labels=none，配 aligned 侧栏排行。显式要求的标注和配色须保留。'],
  [/分级设色|统计地图|人口密度|choropleth|graduated/i,
   '统计专题：inspect_layer_data 核实数值字段与单位，再 apply_thematic_map。密集面可用 YlGnBu 五级色带配浅色细边（#F8FAFC / 0.35mm）提升相邻面分离度；偏态数据要比较分位数与自然断点。总量不能冒充密度，缺失值不能记为零。出版时用 aligned，长图例优先留足侧栏，核对分级边界与单位，图例标题避免直接暴露下划线字段名。'],
  [/全国完整|完整.{0,6}全国|全国分布|全域分布|整幅地图/i,
   '全域图：保留研究区全貌，突出单类也不自动裁为局部。无需重复定位图时使用 locator=none。'],
  [/区位图|以.{1,16}为中心|定位图|location map|cent(?:er|re)d on/i,
   '区位图：按属性核实目标，避免重复读取已有信息。用 highlight_features 配色与命名，主图用 publish_map.focus，定位图用 inset，强调和定位复用同一字段和值。定位底图置于专题层下方，中文图例把 otherLabel 设为中文（避免 <all other values>）。要求导出时核对 report 后直接 layout.export。只改色不新建版面。用 labels.scaleRange 区分主图与定位图标注，分母取两框比例尺之间。'],
  [/编辑风|画报|极简|全幅|视觉叙事|minimal|editorial/i,
   '编辑级视觉：优先使用 style: "minimal" 全幅无灰侧栏留白；底图压为极浅中性灰（#F5F6F7），背景建筑/次级路网保持不低于 #CBD5E1 的可读灰度差（避免在白底图例中隐形），仅用 1–2 个高对比主题色（如朱红 #C9362B、深海蓝 #1F5C7A）突出核心要素；连续样式修改优先合并进 run_rustgis_batch 减少回合数。'],
  [/比例尺|指北针|图例|整饰|对齐|scale bar|north arrow/i,
   '整饰：新建用 aligned。已有版面先 inspect_layout，按毫米外框计算左边线和垂直中心，比例尺底框、刻度与数字一起移动。回读 overMap 和 review，避免重建。']
] as const;

export function mapRecipe(input:string){
  return recipes.find(([match])=>match.test(input))?.[1]??'';
}
