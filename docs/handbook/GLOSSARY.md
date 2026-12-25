# AGISTutor 全站术语表（GLOSSARY）

本表集中维护跨课程使用的 GIS 专业术语、标准英文、简明定义与首见课程，作为双语翻译与小智能体术语一致性的唯一基准。

| 中文术语 | 标准英文 | 简明定义 | 首见课程 |
| :--- | :--- | :--- | :--- |
| 岩石圈 | Lithosphere | 地壳与上地幔顶部组成的刚性外层，对应地形起伏、地质构造与 DEM 观测对象 | `earth` |
| 大地水准面 | Geoid | 与全球平均海平面吻合的重力等位面，受地球内部质量分布不均影响呈轻微起伏，是正高（海拔）的起算基准 | `earth` |
| 参考椭球体 | Reference Ellipsoid | 用平滑数学旋转椭球近似地球形状的几何模型（如 WGS84、CGCS2000），用于定义经纬度与椭球高 | `earth` |
| 地理坐标系 | Geographic Coordinate System (GCS) | 以参考椭球体为基础、用经度与纬度（单位：度）表达地球表面位置的球面坐标体系（如 EPSG:4326） | `earth` |
| 投影坐标系 | Projected Coordinate System (PCS) | 通过地图投影将椭球面展平到二维平面，以线性单位（通常为米）表达 X/Y 坐标的体系（如 EPSG:3857、UTM） | `earth` |
| 地图投影 | Map Projection | 将地球球面或椭球面上的点按数学规律映射到二维平面的过程；必然在面积、角度或距离上产生取舍 | `earth` |
| 等面积投影 | Equal-Area Projection | 保持图上任意区域面积与实地面积成固定比例的投影（如 Equal Earth、Albers），代价是形状与角度变形 | `earth` |
| 等角投影 | Conformal Projection | 保持局部小范围内夹角与方向正确的投影（如墨卡托、立体投影），代价是尺度与面积随位置变化 | `earth` |
| 等距投影 | Equidistant Projection | 保持从特定中心点或沿特定方向距离比例正确的投影（如方位等距投影） | `earth` |
| Tissot 变形圆 | Tissot's Indicatrix | 铺在球面上的等大极小圆，经投影后变为大小或扁率不同的椭圆，用来直观展示各处面积与角度变形 | `earth` |
| 大圆航线 | Great Circle Route | 球面上两点之间经过球心的大圆弧，是地球表面真正的最短距离路径 | `earth` |
| 恒向线 | Rhumb Line (Loxodrome) | 与所有经线保持恒定夹角的航线，在墨卡托投影上表现为直线，但高纬度跨洋时比大圆航线更长 | `earth` |
| WGS84 | World Geodetic System 1984 | GPS 采用的全球地心参考椭球与大地基准（EPSG:4326） | `earth` |
| CGCS2000 | China Geodetic Coordinate System 2000 | 中国 2000 国家大地坐标系（EPSG:4490），与 WGS84 在厘米级内极接近，工程测绘需按标准严格区分 | `earth` |

| 矢量数据模型 | Vector Data Model | 用点、线、面几何加属性表描述离散地理对象，并可用拓扑表达邻接、连通与包含 | `gis` |
| 栅格数据模型 | Raster Data Model | 用规则格网像元存贮连续场（高程、影像等）；像元边长即空间分辨率 | `gis` |
| 拓扑 | Topology | 地理对象之间的邻接、连通、包含等空间关系，独立于具体坐标度量 | `gis` |
| 空间查询 | Spatial Query | 按几何关系（如 Within、Intersects、距离邻近）筛选要素，常与属性条件组合 | `gis` |
| 图层叠加 | Overlay Analysis | 将多图层几何求交/并/裁剪等，生成同时携带多源属性的结果要素 | `gis` |
| 混合像元 | Mixed Pixel | 一个栅格像元覆盖多种地物类别时，像元值被混淆或综合的现象 | `gis` |
| 属性绑定 | Attribute Binding | 地图几何要素与属性表记录通过唯一标识一一对应，保证图查表、表查图 | `gis` |

