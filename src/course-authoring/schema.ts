import type { ToolDefinition } from '../agent/types';

export type PresetDatasetId = 'uc-davis' | 'usgs-2025-m5' | 'pb2002-boundaries';

export interface PresetDatasetSpec {
  id: PresetDatasetId;
  label: string;
  path: string;
  geometryType: 'Mixed' | 'Point' | 'LineString';
  keyFields: readonly string[];
  description: string;
}

export const PRESET_DATASET_SPECS: readonly PresetDatasetSpec[] = [
  {
    id: 'uc-davis',
    label: '校园建筑与步道 GeoJSON',
    path: 'data/uc-davis.geojson',
    geometryType: 'Mixed',
    keyFields: ['name', 'kind'],
    description: '真实开放街道地图校园矢量要素（含道路、建筑、绿地等），适合校园空间查询与制图教学。',
  },
  {
    id: 'usgs-2025-m5',
    label: 'USGS 2025 M≥5.0 地震目录',
    path: 'data/earth/usgs-2025-m5.json',
    geometryType: 'Point',
    keyFields: ['mag', 'depth_km', 'depth_band', 'lon', 'lat'],
    description: '真实全球地震点位（含震级 mag、震源深度 depth_km 与浅/中/深源分级 depth_band）。',
  },
  {
    id: 'pb2002-boundaries',
    label: 'PB2002 全球板块边界',
    path: 'data/earth/pb2002-boundaries.json',
    geometryType: 'LineString',
    keyFields: ['regime'],
    description: 'Bird (2003) 全球板块边界线（俯冲带/扩张洋脊/转换断层等 regime 分类）。',
  },
];

const VISUAL_SCHEMA: Record<string, unknown> = {
  type: 'object',
  required: ['kind'],
  description:
    '舞台可视化配置。优先使用纯数据驱动原语：geo-sketch / bars / formula / compare-matrix / profile-chart / timeline（严禁编造不存在的外部图片 URL）。',
  properties: {
    kind: {
      type: 'string',
      enum: ['geo-sketch', 'bars', 'formula', 'compare-matrix', 'profile-chart', 'timeline', 'diagram'],
      description: '可视化类型。geo-sketch=受控SVG空间几何画布（0-100坐标，适合泰森多边形/中垂线/缓冲区/叠置/三角网）；bars=一维柱状对比；formula=多滑条公式实验室；compare-matrix=多维对照矩阵；profile-chart=二维剖面/气候/光谱曲线；timeline=演化/流程步骤轨；diagram=地学内置剖面（仅地球科学题材）。',
    },
    // geo-sketch
    caption: { type: 'string', description: '[geo-sketch] 底部简短图注（可选）。' },
    polygons: {
      type: 'array',
      description: '[geo-sketch] 多边形数组（0-12个，坐标为 0-100 画布百分比 [x,y]）。',
      items: {
        type: 'object',
        required: ['points'],
        properties: {
          id: { type: 'string' },
          points: { type: 'array', items: { type: 'array', items: { type: 'number' } } },
          label: { type: 'string' },
          tone: { type: 'string', enum: ['accent', 'secondary', 'muted', 'highlight'] },
        },
      },
    },
    lines: {
      type: 'array',
      description: '[geo-sketch] 线段/中垂线/边界数组（0-16条，坐标为 0-100 [x,y]）。',
      items: {
        type: 'object',
        required: ['points'],
        properties: {
          id: { type: 'string' },
          points: { type: 'array', items: { type: 'array', items: { type: 'number' } } },
          label: { type: 'string' },
          dashed: { type: 'boolean' },
          tone: { type: 'string', enum: ['accent', 'secondary', 'muted'] },
        },
      },
    },
    points: {
      type: 'array',
      description: '[geo-sketch] 可点击控制点数组（0-20个，x/y 为 0-100，点击后显示 detail 解读）。',
      items: {
        type: 'object',
        required: ['x', 'y', 'label'],
        properties: {
          id: { type: 'string' },
          x: { type: 'number' },
          y: { type: 'number' },
          label: { type: 'string' },
          detail: { type: 'string' },
          tone: { type: 'string', enum: ['accent', 'secondary', 'muted'] },
        },
      },
    },
    // bars
    unit: { type: 'string', description: '[bars] 数值单位，如 "°C"、"%"、"km"。' },
    items: {
      type: 'array',
      description: '[bars] 柱状项数组（1-8项）。',
      items: {
        type: 'object',
        required: ['label', 'value'],
        properties: {
          label: { type: 'string' },
          value: { type: 'number' },
          note: { type: 'string' },
          accent: { type: 'boolean' },
        },
      },
    },
    // formula
    expression: { type: 'string', description: '[formula] 安全数学表达式，如 "(nir - red) / (nir + red)"，支持 + - * / ^ () 及 sqrt/abs/sin/cos/log/ln/exp/min/max/pow/pi。' },
    resultLabel: { type: 'string', description: '[formula] 计算结果名称，如 "NDVI 植被指数"。' },
    resultUnit: { type: 'string', description: '[formula] 结果单位（可选）。' },
    minResult: { type: 'number', description: '[formula] 进度条下界（可选）。' },
    maxResult: { type: 'number', description: '[formula] 进度条上界（可选）。' },
    params: {
      type: 'array',
      description: '[formula] 滑条参数数组（1-3个）。',
      items: {
        type: 'object',
        required: ['name', 'label', 'min', 'max', 'defaultValue'],
        properties: {
          id: { type: 'string' },
          name: { type: 'string', description: '表达式变量名（仅字母/下划线），如 "nir"。' },
          label: { type: 'string', description: '中文显示名，如 "近红外反射率"。' },
          min: { type: 'number' },
          max: { type: 'number' },
          step: { type: 'number' },
          defaultValue: { type: 'number' },
          unit: { type: 'string' },
        },
      },
    },
    bands: {
      type: 'array',
      description: '[formula] 可选阈值分级徽章（按 max 升序），或 [profile-chart] 可选参考区间带（含 min/max/label）。',
      items: {
        type: 'object',
        properties: {
          min: { type: 'number', description: '[profile-chart] 参考带下界。' },
          max: { type: 'number', description: '[formula/profile-chart] 区间上界。' },
          label: { type: 'string', description: '区间标签，如 "健康植被"。' },
          tone: { type: 'string', enum: ['good', 'warn', 'neutral'], description: '[formula] 徽章语义色。' },
        },
      },
    },
    // compare-matrix
    columns: {
      type: 'array',
      description: '[compare-matrix] 对比维度列（2-6列）。',
      items: {
        type: 'object',
        required: ['id', 'label'],
        properties: {
          id: { type: 'string' },
          label: { type: 'string' },
        },
      },
    },
    rows: {
      type: 'array',
      description: '[compare-matrix] 对比对象行（1-8行）。',
      items: {
        type: 'object',
        required: ['label', 'values'],
        properties: {
          id: { type: 'string' },
          label: { type: 'string' },
          values: { type: 'object', description: '键为列 id、值为单元格文本的映射对象。' },
          highlight: { type: 'boolean' },
          badge: { type: 'string' },
        },
      },
    },
    footnote: { type: 'string', description: '[compare-matrix] 底部注释（可选）。' },
    // profile-chart
    xLabel: { type: 'string', description: '[profile-chart] 横轴名称，如 "距离 (km)"、"月份"、"波长 (nm)"。' },
    yLabel: { type: 'string', description: '[profile-chart] 纵轴名称，如 "高程"、"气温"、"反射率"。' },
    yUnit: { type: 'string', description: '[profile-chart] 纵轴单位（可选）。' },
    series: {
      type: 'array',
      description: '[profile-chart] 曲线序列数组（1-3条，每条 2-24 个点）。',
      items: {
        type: 'object',
        required: ['label', 'points'],
        properties: {
          id: { type: 'string' },
          label: { type: 'string' },
          color: { type: 'string', enum: ['accent', 'secondary', 'muted'] },
          points: {
            type: 'array',
            items: {
              type: 'object',
              required: ['x', 'y'],
              properties: {
                x: { type: 'string', description: '横轴标签（可传短文本或数字字符串）。' },
                y: { type: 'number', description: '纵轴数值。' },
                note: { type: 'string', description: '点击该节点时显示的解读说明（可选）。' },
              },
            },
          },
        },
      },
    },
    // timeline
    steps: {
      type: 'array',
      description: '[timeline] 演化/步骤节点数组（1-8步）。',
      items: {
        type: 'object',
        required: ['title', 'detail'],
        properties: {
          id: { type: 'string' },
          tag: { type: 'string', description: '短标签，如 "步骤 01"。' },
          title: { type: 'string' },
          detail: { type: 'string' },
          metric: { type: 'string' },
        },
      },
    },
    // diagram
    preset: {
      type: 'string',
      enum: ['subduction', 'ridge', 'collision', 'transform', 'depth-profile', 'earth-layers'],
      description: '[diagram] 地球科学内置剖面预设（仅在讲板块/地球圈层时使用）。',
    },
    focus: { type: 'string', description: '[diagram] earth-layers 高亮圈层（crust/mantle/outer-core/inner-core）。' },
    depthKm: { type: 'number', description: '[diagram] depth-profile 震源深度（10-650）。' },
  },
};

const INTERACTIVE_CHAPTER_SCHEMA: Record<string, unknown> = {
  type: 'object',
  required: ['title', 'question', 'states'],
  description: '[kind="interactive"] 交互式教学章节。若 states 超过 1 个且省略 control，系统将自动补齐分段切换按钮。',
  properties: {
    id: { type: 'string', description: '章节 ID（省略则自动生成）。' },
    title: { type: 'string', description: '导航短标题（≤40字）。' },
    exhibitTitle: { type: 'string', description: '左侧展品标题（可选，默认复用 title）。' },
    exhibitMeta: { type: 'string', description: '展品副标签（可选，自动按 visual.kind 推断）。' },
    question: { type: 'string', description: '引导学生观察的启发式问题（≤180字）。' },
    missionPrompt: { type: 'string', description: '探索任务提示（可选）。' },
    control: {
      type: 'object',
      description: '右侧交互控件（可选；多 state 时推荐 buttons / select / slider）。',
      properties: {
        kind: { type: 'string', enum: ['buttons', 'select', 'slider'] },
        label: { type: 'string' },
        options: {
          type: 'array',
          description: '[buttons/select] 选项数组，id 需与 states[].id 对应。',
          items: {
            type: 'object',
            required: ['id', 'label'],
            properties: {
              id: { type: 'string' },
              label: { type: 'string' },
              meta: { type: 'string' },
            },
          },
        },
        min: { type: 'number' },
        max: { type: 'number' },
        step: { type: 'number' },
        unit: { type: 'string' },
        defaultValue: { type: 'number' },
        stops: {
          type: 'array',
          description: '[slider] 数值上限到 stateId 的分段映射。',
          items: {
            type: 'object',
            required: ['max', 'stateId'],
            properties: {
              max: { type: 'number' },
              stateId: { type: 'string' },
              badge: { type: 'string' },
            },
          },
        },
      },
    },
    states: {
      type: 'array',
      description: '展示状态数组（1-10个）。',
      items: {
        type: 'object',
        required: ['title', 'conclusion', 'visual'],
        properties: {
          id: { type: 'string', description: '状态 ID（省略自动生成）。' },
          title: { type: 'string', description: '右侧结论主标题（≤80字）。' },
          tag: { type: 'string', description: '状态标签（可选）。' },
          conclusion: { type: 'string', description: '1-2句准确地理结论（≤400字）。' },
          metrics: {
            type: 'array',
            description: '关键定量读数（0-3项）。',
            items: {
              type: 'object',
              required: ['label', 'value'],
              properties: {
                label: { type: 'string' },
                value: { type: 'string', description: '读数文本（如 "38.2 °C"；传数字也会自动转为文本）。' },
              },
            },
          },
          visual: VISUAL_SCHEMA,
          meter: {
            type: 'object',
            properties: {
              label: { type: 'string' },
              value: { type: 'string' },
            },
          },
          footerNote: { type: 'string' },
        },
      },
    },
  },
};

const MAP_SCENE_SCHEMA: Record<string, unknown> = {
  type: 'object',
  required: ['title', 'body'],
  description: '[kind="map-scene"] 真实 GeoJSON MapLibre 实景地图讲解（需课程已通过 attach_course_layer 挂载至少 1 个图层）。',
  properties: {
    id: { type: 'string' },
    label: { type: 'string', description: '导航短标题（省略则复用 title）。' },
    title: { type: 'string', description: '场景主标题（≤120字）。' },
    body: { type: 'string', description: '地图空间分布讲解正文。' },
    question: { type: 'string', description: '引导观察问题（可选）。' },
    observation: { type: 'string', description: '观察提示（可选）。' },
    map: {
      type: 'object',
      description: '地图图层与高亮配置（省略 layers 时默认显示课程全部图层）。',
      properties: {
        layers: {
          type: 'array',
          items: {
            type: 'object',
            required: ['id'],
            properties: {
              id: { type: 'string' },
              visible: { type: 'boolean' },
            },
          },
        },
        focus: {
          type: 'array',
          description: '重点高亮要素引用列表（可选）。',
          items: {
            type: 'object',
            required: ['layerId', 'featureId'],
            properties: {
              layerId: { type: 'string' },
              featureId: { type: 'string' },
            },
          },
        },
        labels: {
          type: 'array',
          description: '地图标注列表（可选）。',
          items: {
            type: 'object',
            required: ['feature', 'field'],
            properties: {
              feature: {
                type: 'object',
                required: ['layerId', 'featureId'],
                properties: {
                  layerId: { type: 'string' },
                  featureId: { type: 'string' },
                },
              },
              field: { type: 'string' },
            },
          },
        },
      },
    },
    table: {
      type: 'object',
      description: '可选属性联动表（省略 featureIds 时默认取前 8 条要素）。',
      properties: {
        layerId: { type: 'string' },
        featureIds: { type: 'array', items: { type: 'string' } },
        fields: { type: 'array', items: { type: 'string' } },
      },
    },
  },
};

const GIS_LAB_SCHEMA: Record<string, unknown> = {
  type: 'object',
  required: ['title', 'body'],
  description: '[kind="gis-lab"] RustGIS WASM 实操与 SQL 自动判题关卡（需课程已挂载至少 1 个图层）。',
  properties: {
    title: { type: 'string', description: '关卡标题（≤100字）。' },
    body: { type: 'string', description: '实操任务说明。' },
    steps: {
      type: 'array',
      description: '分步操作指导（1-6条）。',
      items: { type: 'string' },
    },
    layers: {
      type: 'array',
      description: '关卡加载图层（省略则默认加载课程全部图层）。',
      items: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string' },
          visible: { type: 'boolean' },
        },
      },
    },
    attributeQuery: {
      type: 'object',
      description: 'SQL 自动判题条件：只需提供 layerId 与 where（如 "score >= 80"），系统将自动计算 expectedFeatureIds。',
      required: ['layerId', 'where'],
      properties: {
        layerId: { type: 'string' },
        where: { type: 'string', description: '支持 =, !=, >, >=, <, <=, LIKE, AND, OR。' },
        expectedFeatureIds: { type: 'array', items: { type: 'string' }, description: '可选，省略时由系统按 where 自动计算。' },
      },
    },
  },
};

const MODULE_ITEM_SCHEMA: Record<string, unknown> = {
  type: 'object',
  required: ['kind'],
  description: '单个课程章节：kind="interactive" 传 chapter；kind="map-scene" 传 scene；kind="gis-lab" 传 stage。',
  properties: {
    id: { type: 'string', description: '章节 ID（省略则自动生成）。' },
    kind: {
      type: 'string',
      enum: ['interactive', 'map-scene', 'gis-lab'],
      description: '模块类型。',
    },
    chapter: INTERACTIVE_CHAPTER_SCHEMA,
    scene: MAP_SCENE_SCHEMA,
    stage: GIS_LAB_SCHEMA,
  },
};

const QUIZ_ITEM_SCHEMA: Record<string, unknown> = {
  type: 'object',
  required: ['prompt', 'choices', 'answer', 'explain'],
  properties: {
    id: { type: 'string' },
    prompt: { type: 'string', description: '题干（≤240字）。' },
    choices: {
      type: 'array',
      description: '2-5 个选项。',
      items: {
        type: 'object',
        required: ['label'],
        properties: {
          id: { type: 'string', description: '选项 ID（如 "a"/"b"/"c"，省略自动按顺序分配）。' },
          label: { type: 'string', description: '选项文案。' },
        },
      },
    },
    answer: { type: 'string', description: '正确选项 ID（如 "a"）。' },
    explain: { type: 'string', description: '答案解析（≤300字）。' },
    chapterId: { type: 'string', description: '关联回跳的章节 ID（可选）。' },
  },
};

const GLOSSARY_ITEM_SCHEMA: Record<string, unknown> = {
  type: 'object',
  required: ['term', 'detail'],
  properties: {
    term: { type: 'string', description: '术语名称（≤60字）。' },
    detail: { type: 'string', description: '简明准确释义（≤300字）。' },
  },
};

export const COURSE_AUTHORING_TOOLS: readonly ToolDefinition[] = [
  {
    name: 'list_custom_courses',
    description: '列出当前浏览器已保存的自定义课程摘要，同时返回可供 attach_course_layer 绑定的内置公共地学数据集目录。',
    parameters: { type: 'object', properties: {} },
    risk: 'safe',
  },
  {
    name: 'get_custom_course',
    description: '按 courseId 读取某门自定义课程的完整章节、测验、术语与脱敏图层元数据（不含原始坐标，修改课程前应先调用此工具）。',
    parameters: {
      type: 'object',
      required: ['courseId'],
      properties: {
        courseId: { type: 'string', description: '目标课程 ID。' },
      },
    },
    risk: 'safe',
  },
  {
    name: 'create_custom_course',
    description: '创建并保存一门新的 UnifiedCourse v3 自定义课程，返回 courseId 与学生视角链接 #/lesson/<id>。可先传入 1-N 个章节，再配合 attach_course_layer / upsert_course_module / patch_course_extras 增量扩展。',
    parameters: {
      type: 'object',
      required: ['title', 'modules'],
      properties: {
        title: { type: 'string', description: '课程标题（≤100字）。' },
        subtitle: { type: 'string', description: '课程简介（可选，≤240字）。' },
        attribution: { type: 'string', description: '数据与资料来源说明（可选）。' },
        presetLayers: {
          type: 'array',
          description: '可选：建课时一次性绑定的内置公共地学数据集列表（绑定后即可在同一次调用的 modules 中直接编写 map-scene / gis-lab）。',
          items: {
            type: 'object',
            required: ['presetId'],
            properties: {
              presetId: { type: 'string', enum: ['uc-davis', 'usgs-2025-m5', 'pb2002-boundaries'] },
              where: { type: 'string', description: '可选属性筛选条件。' },
              maxFeatures: { type: 'number', description: '可选最大要素数（默认 40，上限 100）。' },
              layerId: { type: 'string' },
              layerName: { type: 'string' },
            },
          },
        },
        modules: {
          type: 'array',
          description: '教学章节数组（1-12节，建议精简为 2-4 节）。若已传 presetLayers，可直接包含 map-scene 与 gis-lab 节。',
          items: MODULE_ITEM_SCHEMA,
        },
        quiz: {
          type: 'array',
          description: '可选随堂自测题数组。',
          items: QUIZ_ITEM_SCHEMA,
        },
        glossary: {
          type: 'array',
          description: '可选概念速查数组。',
          items: GLOSSARY_ITEM_SCHEMA,
        },
      },
    },
    risk: 'safe',
  },
  {
    name: 'attach_course_layer',
    description: '为指定课程挂载一个 GeoJSON 矢量图层（支持绑定内置公共数据集 uc-davis / usgs-2025-m5 / pb2002-boundaries，或直接提供 ≤60 要素的轻量 WGS84 教学 GeoJSON），返回 layerId、可用字段与样例 featureId，供 map-scene 与 gis-lab 引用。',
    parameters: {
      type: 'object',
      required: ['courseId', 'source'],
      properties: {
        courseId: { type: 'string', description: '目标课程 ID。' },
        source: {
          type: 'string',
          enum: ['preset', 'inline'],
          description: 'preset=绑定内置公共地学数据集；inline=直接注入轻量 WGS84 GeoJSON。',
        },
        presetId: {
          type: 'string',
          enum: ['uc-davis', 'usgs-2025-m5', 'pb2002-boundaries'],
          description: '[source="preset"] 必填，内置数据集 ID。',
        },
        where: {
          type: 'string',
          description: '[source="preset"] 可选属性筛选条件（如 "mag >= 6" 或 "kind = \'path\'"）。',
        },
        maxFeatures: {
          type: 'number',
          description: '[source="preset"] 可选最大要素数量（默认 40，上限 100）。',
        },
        layerId: { type: 'string', description: '自定义图层 ID（省略自动生成）。' },
        layerName: { type: 'string', description: '图层展示名称（如 "校园观测点"）。' },
        data: {
          type: 'object',
          description: '[source="inline"] 必填，标准 WGS84 GeoJSON FeatureCollection（1-60 个要素，经度 [-180,180]、纬度 [-90,90]）。',
          properties: {
            type: { type: 'string', enum: ['FeatureCollection'] },
            features: { type: 'array', items: { type: 'object' } },
          },
        },
      },
    },
    risk: 'safe',
  },
  {
    name: 'upsert_course_module',
    description: '增量操作课程的单个章节（追加、替换、删除或移动顺序），无需重传整门课程 JSON。支持 interactive / map-scene / gis-lab 三类模块。',
    parameters: {
      type: 'object',
      required: ['courseId', 'action'],
      properties: {
        courseId: { type: 'string', description: '目标课程 ID。' },
        action: {
          type: 'string',
          enum: ['append', 'replace', 'remove', 'move'],
          description: 'append=追加新章节（可选 index 插入位置）；replace=按 moduleId 或 index 替换单个章节；remove=删除单个章节；move=移动章节到 targetIndex。',
        },
        moduleId: { type: 'string', description: '[replace/remove/move] 目标章节 ID（也可通过 index 指定）。' },
        index: { type: 'number', description: '0-based 章节位置索引（append 时为插入位置；replace/remove/move 时可替代 moduleId）。' },
        targetIndex: { type: 'number', description: '[move] 目标 0-based 位置索引。' },
        module: MODULE_ITEM_SCHEMA,
      },
    },
    risk: 'safe',
  },
  {
    name: 'patch_course_extras',
    description: '增量更新课程元信息（标题/简介/来源）、随堂自测题（quiz）或概念速查（glossary），不影响已有章节与图层。',
    parameters: {
      type: 'object',
      required: ['courseId'],
      properties: {
        courseId: { type: 'string', description: '目标课程 ID。' },
        title: { type: 'string', description: '新课程标题（可选）。' },
        subtitle: { type: 'string', description: '新课程简介（可选）。' },
        attribution: { type: 'string', description: '新数据来源说明（可选）。' },
        quizMode: {
          type: 'string',
          enum: ['append', 'replace'],
          description: 'quiz 合并模式：append=按 id 更新或追加（默认）；replace=整体替换自测题列表。',
        },
        quiz: {
          type: 'array',
          description: '要追加/更新/替换的自测题数组（可选）。',
          items: QUIZ_ITEM_SCHEMA,
        },
        removeQuizIds: {
          type: 'array',
          description: '要删除的自测题 ID 列表（可选）。',
          items: { type: 'string' },
        },
        glossaryMode: {
          type: 'string',
          enum: ['append', 'replace'],
          description: 'glossary 合并模式：append=按 term 更新或追加（默认）；replace=整体替换术语列表。',
        },
        glossary: {
          type: 'array',
          description: '要追加/更新/替换的术语数组（可选）。',
          items: GLOSSARY_ITEM_SCHEMA,
        },
        removeGlossaryTerms: {
          type: 'array',
          description: '要删除的术语名称列表（可选）。',
          items: { type: 'string' },
        },
      },
    },
    risk: 'safe',
  },
  {
    name: 'delete_custom_course',
    description: '按 courseId 删除一门已保存的自定义课程（仅在用户明确要求删除时调用）。',
    parameters: {
      type: 'object',
      required: ['courseId'],
      properties: {
        courseId: { type: 'string', description: '要删除的课程 ID。' },
      },
    },
    risk: 'safe',
  },
];
