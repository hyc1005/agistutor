/** `paper` marks a no-software exercise: the reader writes an answer and compares it with the reference; nothing is auto-scored. */
export type CourseUnit = { title: string; goal: string; explanation: string; practice: string; paper?: { task: string; reference: string } };

export const courseUnits: Record<string, CourseUnit[]> = {
  "earth": [
    {
      "title": "地球与地图",
      "goal": "理解位置从球面转换到平面。",
      "explanation": "投影是一套转换规则。",
      "practice": "切换现有球面与平面示意，观察大陆位置。"
    },
    {
      "title": "为什么变形",
      "goal": "认识展开球面不可避免的取舍。",
      "explanation": "面积、形状、距离和方向无法在全球范围同时保持。",
      "practice": "切换投影比较经纬网与大陆轮廓。"
    },
    {
      "title": "投影侧重",
      "goal": "区分等面积与等角。",
      "explanation": "等角保持局部角度，不意味着全球形状不变。",
      "practice": "使用现有投影选择器比较显示。"
    },
    {
      "title": "非洲与格陵兰",
      "goal": "识别地图外观导致的面积误读。",
      "explanation": "不同投影的相对视觉大小不同。",
      "practice": "切换现有墨卡托与 Equal Earth 案例。"
    }
  ],
  "survey": [
    {
      "title": "位置与坐标",
      "goal": "知道坐标需要参考系统和单位。",
      "explanation": "",
      "practice": "辨认示例坐标及单位，暂不要求 RustGIS。"
    },
    {
      "title": "距离与高差",
      "goal": "区分水平距离、斜距、高程、高差和楼高。",
      "explanation": "",
      "practice": "在示意图中指出各量。"
    },
    {
      "title": "高程传递",
      "goal": "理解后视、前视及两站水准测量。",
      "explanation": "",
      "practice": "根据给定读数计算高程；模拟交互待设计。"
    },
    {
      "title": "检查测量",
      "goal": "认识闭合差与重复观测。",
      "explanation": "",
      "practice": "计算示例闭合差并指出应复核的位置。"
    }
  ],
  "gnss": [
    {
      "title": "距离约束位置",
      "goal": "理解多个距离约束交会。",
      "explanation": "",
      "practice": "观察约束增加后候选位置的变化。"
    },
    {
      "title": "卫星定位",
      "goal": "理解卫星信号、传播时间与接收机时钟误差。",
      "explanation": "",
      "practice": "在示意图标出观测与未知量。"
    },
    {
      "title": "卫星分布",
      "goal": "理解观测几何影响定位质量。",
      "explanation": "",
      "practice": "对比两种布设的示意结果。"
    },
    {
      "title": "定位误差",
      "goal": "识别遮挡、多路径等影响。",
      "explanation": "",
      "practice": "标出现场可能产生误差的位置。"
    }
  ],
  "cartography": [
    {
      "title": "地图目的",
      "goal": "根据读者与问题选择信息。",
      "explanation": "同一地区可表达不同主题。",
      "practice": "比较两幅主题地图的重点。"
    },
    {
      "title": "分类符号",
      "goal": "为类别选取可辨符号。",
      "explanation": "",
      "practice": "在 RustGIS 为三个图层选择不同符号，检查可辨性。"
    },
    {
      "title": "数值分级",
      "goal": "理解有序颜色和分级边界。",
      "explanation": "",
      "practice": "使用教学数值设置分级并比较；练习尚在准备中。"
    },
    {
      "title": "地图整体表达",
      "goal": "识别标题、图例、比例尺、方向、来源及视觉层次，理解其随地图用途而变化。",
      "explanation": "",
      "practice": "打开下列候选地图，指出图例与比例尺及地图服务的读者；正式嵌入前核实具体文件来源与标注。"
    }
  ],
  "gis": [
    {
      "title": "GIS 的问题",
      "goal": "区分位置、对象和关系。",
      "explanation": "",
      "practice": "浏览现有校园场景。"
    },
    {
      "title": "点线面和图层",
      "goal": "认识不同空间表达。",
      "explanation": "",
      "practice": "在现有 AED 案例切换图层。"
    },
    {
      "title": "属性与位置",
      "goal": "理解要素与属性记录对应。",
      "explanation": "",
      "practice": "查看建筑名称字段。"
    },
    {
      "title": "按名称查询",
      "goal": "理解字段、文本值及 OR。",
      "explanation": "",
      "practice": "现有 Campus Buildings 属性查询，选 Walker Hall 和 Olson Hall；英文单引号。"
    },
    {
      "title": "面积测量",
      "goal": "比较地图轮廓占地而非楼面总面积。",
      "explanation": "",
      "practice": "现有样课清除选择、计算几何属性，再选出两栋建筑并比较 area_km2。"
    }
  ],
  "database": [
    {
      "title": "对象和记录",
      "goal": "理解表、字段、几何与参考系统。",
      "explanation": "",
      "practice": "打开属性表识别名称与类别。"
    },
    {
      "title": "数据库设计",
      "goal": "按任务设计表、字段、类型、标识及关系。",
      "explanation": "",
      "practice": "为校园设施设计数据结构；软件操作练习尚在准备中。",
      "paper": {
        "task": "教学设施表含字段 id、name、category、priority、geometry。请说明：哪个字段作唯一标识；各字段的类型；坐标参考系统应如何写明；哪些字段允许缺失，缺失时如何处理。这是教学示例，不是真实建库。",
        "reference": "id 为整数主键，编号稳定、不随导入顺序变化，删除后不复用；name 为文本，不允许为空；category 为文本或枚举，列出可选值；priority 为整数（如 1–3），需写明数值含义，缺失时单独说明；geometry 为点，坐标参考系统需写明代码与单位（如 EPSG:4326 度，或某投影坐标系米）；name 缺失时应补录而不是用空字符串代替。"
      }
    },
    {
      "title": "属性查询",
      "goal": "组合文本、数值和逻辑条件。",
      "explanation": "",
      "practice": "现有按属性选择可作为基础，设计明确预期记录的数据集。"
    },
    {
      "title": "空间查询",
      "goal": "理解包含、相交、距离及边界。",
      "explanation": "",
      "practice": "空间选择界面和边界行为待验证后设计。",
      "paper": {
        "task": "以教学设施表为例，写出三条空间条件的自然语言定义：点是否在某个片区内、两条线是否相交、设施与某点的距离不超过多少米。说明边界上的点如何处理，以及距离使用什么单位。本练习只要求写出判断规则；未在固定版本 RustGIS 中验证空间查询结果，验证前不开放实际操作。",
        "reference": "包含：点在面内则计入，落在边界上是否计入须事先规定（如统一按计入或不计入）；相交：线与线、线与面是否有公共点，端点接触是否算相交需说明；距离：必须写明坐标单位（如米）和距离类型（直线距离或路网距离），不可混用。"
      }
    },
    {
      "title": "组合查询",
      "goal": "同时考虑空间与属性并核对结果。",
      "explanation": "",
      "practice": "筛选范围内特定类别设施，工具链和数据待验证。"
    }
  ],
  "remote": [
    {
      "title": "影像与像元",
      "goal": "认识传感器、像元、分辨率。",
      "explanation": "",
      "practice": "查看同一地区不同尺度示意。"
    },
    {
      "title": "波段",
      "goal": "理解不同波段记录不同波长的信息。",
      "explanation": "",
      "practice": "查看 Landsat 7 ETM+ 不同单波段亮暗；需准备真实影像。"
    },
    {
      "title": "真彩色与标准假彩色",
      "goal": "掌握波段到 RGB 显示通道的映射。",
      "explanation": "以 Landsat 7 ETM+ 为例，真彩色将波段 3/2/1 分别映射到红、绿、蓝通道；标准假彩色使用 4/3/2，植被通常呈红色。",
      "practice": "在本页切换真彩色与假彩色裁片，记录白框内同一地块的颜色变化。",
      "paper": {
        "task": "两组 RGB 映射：真彩色 R/G/B = 3/2/1；标准假彩色 R/G/B = 4/3/2。请先写出：在每组映射下，植被、水体、建筑通常呈现的颜色倾向；再观察页面上的两幅真实裁片，核对实际颜色，并说明为什么不能只凭颜色断定地物类型。影像来自同一景 Landsat 7 ETM+，只改变通道对应关系。",
        "reference": "真彩色下植被多呈绿色、水体偏深色、建筑偏灰白；标准假彩色下植被因近红外反射强而通常呈红色，水体偏深色或黑色，建筑偏青灰。颜色还受显示拉伸、季节、云和阴影影响，不能单凭颜色断定地物类型；不得用普通 RGB 照片冒充近红外影像。"
      }
    },
    {
      "title": "自选组合",
      "goal": "理解显示颜色不等于地物本色。",
      "explanation": "",
      "practice": "选另一组，记录同一地物与前两组的变化。"
    },
    {
      "title": "判读的局限",
      "goal": "认识云、阴影、季节、分辨率和显示拉伸。",
      "explanation": "",
      "practice": "标出不宜直接判定的区域。"
    }
  ],
  "analysis": [
    {
      "title": "分析问题",
      "goal": "拆分目标、数据和约束。",
      "explanation": "",
      "practice": "设计候选区流程。"
    },
    {
      "title": "距离与范围",
      "goal": "复习缓冲区与裁剪。",
      "explanation": "",
      "practice": "现有 AED 案例，区分直线范围与步行可达。"
    },
    {
      "title": "多条件筛选",
      "goal": "理解叠加、交集和排除。",
      "explanation": "",
      "practice": "构思选址流程，工具待核实。"
    },
    {
      "title": "邻近与可达",
      "goal": "比较直线距离和路网距离。",
      "explanation": "",
      "practice": "设计两种距离比较，路网工具待核实。"
    },
    {
      "title": "参数与尺度",
      "goal": "理解阈值变化对结果的影响。",
      "explanation": "",
      "practice": "比较不同参数，具体验证待定。"
    },
    {
      "title": "结果验证",
      "goal": "检查数据质量和假设。",
      "explanation": "",
      "practice": "识别遗漏与不合理候选地。"
    }
  ],
  "development": [
    {
      "title": "需求",
      "goal": "从用户任务识别输入与输出。",
      "explanation": "",
      "practice": "列出设施查询需求。"
    },
    {
      "title": "数据与分析",
      "goal": "设计图层、字段和处理流程。",
      "explanation": "",
      "practice": "绘制数据清单与流程。"
    },
    {
      "title": "交互",
      "goal": "设计条件、结果和异常提示。",
      "explanation": "",
      "practice": "画出查询及无结果界面。"
    },
    {
      "title": "系统数据流",
      "goal": "认识浏览器、服务、数据库与分析模块。",
      "explanation": "",
      "practice": "标明一次查询经过的环节。"
    },
    {
      "title": "质量与维护",
      "goal": "理解数据更新、性能和错误处理。",
      "explanation": "",
      "practice": "查找方案风险。"
    },
    {
      "title": "应用方案",
      "goal": "汇总需求、数据、功能和验证。",
      "explanation": "",
      "practice": "提交方案，不强制编程。"
    }
  ],
  "web3d": [
    {
      "title": "二维与三维",
      "goal": "理解高度、视角与遮挡。",
      "explanation": "",
      "practice": "如支持则切换视角观察。"
    },
    {
      "title": "网络地图",
      "goal": "区分数据加载、图层显隐与视野。",
      "explanation": "",
      "practice": "浏览地图并切换图层。"
    },
    {
      "title": "DEM",
      "goal": "认识高程栅格及分辨率。",
      "explanation": "",
      "practice": "若支持则加载 DEM 查看高程。"
    },
    {
      "title": "坡度坡向",
      "goal": "理解倾斜程度和最陡下降方向。",
      "explanation": "",
      "practice": "若支持则生成并比较坡度、坡向；平地坡向需谨慎解释。"
    },
    {
      "title": "山谷山脊",
      "goal": "结合等高线和地形形态识别山谷、山脊。",
      "explanation": "",
      "practice": "在示例图上辨认，不预设自动提取。"
    },
    {
      "title": "应用与局限",
      "goal": "用地形信息讨论选址并认识分辨率误差。",
      "explanation": "",
      "practice": "比较候选位置，能力待核实。"
    }
  ],
  "software": [
    {
      "title": "工程与数据",
      "goal": "理解工程、图层和数据源。",
      "explanation": "",
      "practice": "加载数据、保存并重开检查，依实际工作流配置。"
    },
    {
      "title": "浏览与符号",
      "goal": "调整显隐、顺序与样式。",
      "explanation": "",
      "practice": "修改符号与图层顺序。"
    },
    {
      "title": "属性与查询",
      "goal": "核对字段和选择结果。",
      "explanation": "",
      "practice": "按属性查询指定对象。"
    },
    {
      "title": "数据检查与编辑",
      "goal": "检查字段、坐标和数据质量。",
      "explanation": "",
      "practice": "在副本中检查或编辑，具体能力待验证。"
    },
    {
      "title": "空间分析",
      "goal": "理解输入、参数和输出。",
      "explanation": "",
      "practice": "使用现有 Buffer、Clip 操作并检查输出。"
    },
    {
      "title": "成果整理",
      "goal": "形成可复查结果。",
      "explanation": "",
      "practice": "保存工程、重新打开检查，导出形式待验证。"
    }
  ]
};
