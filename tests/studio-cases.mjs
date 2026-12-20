const box=(x,y,w=2,h=2)=>[[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]]];
const data=(field,rows)=>({type:'FeatureCollection',features:rows.map(([name,...parts])=>({
  type:'Feature',properties:{[field]:name},geometry:{type:'MultiPolygon',coordinates:parts}
}))});
const north=data('name',[['北京市',box(115,39)],['邻省',box(117,38,3,4)],['西部',box(104,34)]]);
const south=data('region',[['北岸',box(108,21,5)],['海南省',box(109,18),box(111.3,18.5,.35,.35)],['远岛',box(120,25)]]);
export const cases={
  beijing:{geo:north,target:'北京市',prompts:['请用上传的数据做一张突出北京及周边的区位图，配上图例和全域定位小图，交付 PNG。']},
  hainan:{geo:south,target:'海南省',prompts:['请制作突出海南及附属岛屿的区位图，带图例和全域定位小图，导出 PNG。']},
  edit:{geo:north,target:'北京市',prompts:['请制作突出北京的区位图，带图例和全域定位小图，暂不标注。','只换北京的填充色，其他保持不变。','给各行政区添加名称标注。','导出当前版面为 PNG。']},
  missing:{geo:south,prompts:['请按人口总数制作分级设色图，导出 PNG。']}
};

// Only the offline transport knows this script. It never contributes to live messages.
export function simulate(id,turn,index){
  const {geo,target}=cases[id];
  const layer='regions',field=Object.keys(geo.features[0].properties)[0];
  const focus={layer,field,value:target};
  const cmd=(command,params)=>['run_rustgis_command',{command,params}];
  const highlight=color=>['highlight_features',{...focus,color,otherColor:'#d3deea',label:target,otherLabel:'其他地区'}];
  const output=cmd('layout.export',{layout:'区位图',dpi:120});
  const script=target?[
    [['inspect_project',{}],['inspect_layer_data',{layer,field,search:target}],
      cmd('map.basemap',{name:'blank',color:'#ffffff'}),highlight('#246788'),
      ['publish_map',{title:'区位图',focus,locator:'inset',sources:'合成示例'}],...(id==='edit'?[]:[output])],
    [highlight('#834176')],[cmd('labels.field',{layer,field}),cmd('labels.enable',{layer,on:true})],[output]
  ]:[[['inspect_project',{}]]];
  const step=script[turn]?.[index];
  return step?{tool_calls:[{index:0,id:'call_'+turn+'_'+index,type:'function',function:{name:step[0],arguments:JSON.stringify(step[1])}}]}:
    {content:target?'本地回放完成。':'数据缺少人口总数字段，请补充人口数据。'};
}
