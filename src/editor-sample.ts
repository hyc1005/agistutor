export const sampleCourse = {
  version: 1,
  title: '认识校园设施（示例）',
  attribution: '教学用合成校园设施数据，非真实设施位置。',
  layers: [
    {
      id: 'example-buildings',
      name: '示例建筑',
      data: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature', id: 'b1', properties: { name: '教学楼', floors: 4 },
            geometry: { type: 'Polygon', coordinates: [[[116.2996, 39.8996], [116.3004, 39.8996], [116.3004, 39.9002], [116.2996, 39.9002], [116.2996, 39.8996]]] },
          },
          {
            type: 'Feature', id: 'b2', properties: { name: '图书馆', floors: 3 },
            geometry: { type: 'Polygon', coordinates: [[[116.3007, 39.8997], [116.3013, 39.8997], [116.3013, 39.9001], [116.3007, 39.9001], [116.3007, 39.8997]]] },
          },
        ],
      },
    },
    {
      id: 'example-sites',
      name: '示例设施',
      data: {
        type: 'FeatureCollection',
        features: [
          { type: 'Feature', id: 'p1', properties: { name: '饮水点' }, geometry: { type: 'Point', coordinates: [116.3001, 39.8999] } },
          { type: 'Feature', id: 'p2', properties: { name: '自行车棚' }, geometry: { type: 'Point', coordinates: [116.3009, 39.8999] } },
        ],
      },
    },
  ],
  scenes: [
    {
      id: 'scene-1',
      label: '查看全部对象',
      title: '先看清数据里有哪几类对象',
      body: '这份合成数据包含一个建筑面图层和一个设施点图层。图层可以分别显示或隐藏，点、线、面在属性表里各自是一条记录。',
      question: '两栋建筑和两个设施，分属哪个图层？',
      observation: '先看整体范围，再注意两栋建筑是实心面，两个设施是圆点。',
      map: { layers: [{ id: 'example-buildings', visible: true }, { id: 'example-sites', visible: true }] },
      transition: 'smooth',
    },
    {
      id: 'scene-2',
      label: '聚焦一栋建筑',
      title: '一个多边形就是一条记录',
      body: '高亮的这栋建筑是一个多边形要素。它的属性表记录里保存了名称，面积还可以按轮廓计算。',
      observation: '表格里只有一条记录；点表格行或点建筑，两边会互相选中。',
      map: {
        bounds: [[116.2995, 39.8994], [116.3005, 39.9003]],
        layers: [{ id: 'example-buildings', visible: true }, { id: 'example-sites', visible: false }],
        focus: [{ layerId: 'example-buildings', featureId: 'b1' }],
        labels: [{ feature: { layerId: 'example-buildings', featureId: 'b1' }, field: 'name' }],
        fillPattern: 'hatch',
      },
      table: { layerId: 'example-buildings', featureIds: ['b1'], fields: ['name'] },
      transition: 'smooth',
    },
  ],
  stages: [
    {
      title: '打开被隐藏的设施图层',
      body: '设施图层进入时是隐藏的。在图层列表中把它打开，观察两栋建筑与设施的位置关系。',
      hints: ['在左侧图层列表找到「示例设施」。', '勾选它的可见性方框。'],
      layers: [{ id: 'example-buildings', visible: true }, { id: 'example-sites', visible: false }],
    },
    {
      title: '比较对象位置并切换显隐',
      body: '比较两栋建筑与两个设施的位置，再试着隐藏其中一个图层，确认地图与属性表仍然可用。',
      hints: ['先确认两个图层都可见。', '再隐藏设施图层，观察建筑轮廓是否还在。'],
      layers: [{ id: 'example-buildings', visible: true }, { id: 'example-sites', visible: true }],
    },
  ],
};
