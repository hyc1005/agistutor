/**
 * 「滨河公园巡检」作者练习：元数据与四步制作指南。
 *
 * 这里只放静态文案与文件描述，不导入任何业务模块，方便 Node 单测直接读取，
 * 也避免指南与真实数据文件（public/data/author-exercises/riverside-inspection）
 * 各写一份常量而互相漂移。
 */

export type ExerciseFile = {
  key: 'zones' | 'routes' | 'sites';
  order: number;
  label: string;
  filename: string;
  href: string;
  geometry: 'Polygon' | 'Polyline' | 'Point';
  geometryLabel: string;
  count: number;
  layerName: string;
};

export type GuideBlock =
  | { kind: 'paragraph'; text: string }
  | { kind: 'steps'; items: string[] }
  | { kind: 'fields'; rows: [string, string][] }
  | { kind: 'note'; text: string }
  | { kind: 'expected'; text: string }
  | { kind: 'sql'; text: string }
  | { kind: 'checklist'; items: string[] };

export type GuideSection = { title: string; blocks: GuideBlock[] };
export type GuideStep = { label: string; intro: string; sections: GuideSection[] };

const BASE = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
const DIRECTORY = `${BASE.endsWith('/') ? BASE : `${BASE}/`}data/author-exercises/riverside-inspection`;

export const RIVERSIDE_EXERCISE = {
  title: '滨河公园巡检',
  summary: '认识巡检点、巡检路线和管理片区怎样组成一张地图，并通过属性表了解巡检点的问题记录。',
  note: '教学用合成公园巡检数据，非真实公园、设施或巡检记录。',
  attribution: '教学用合成公园巡检数据，非真实公园、设施或巡检记录。',
  goal: '完成后，你将得到 3 个讲解步骤和 2 个实操关卡。',
  uploadInstruction: '下载后，请在「GeoJSON 文件」中一次选择一个文件，按 ① → ② → ③ 的顺序上传；一次选中多个文件时浏览器可能按文件名排序，面会盖住点和线。',
  files: [
    { key: 'zones', order: 1, label: '下载管理片区', filename: 'management-zones.geojson', href: `${DIRECTORY}/management-zones.geojson`, geometry: 'Polygon', geometryLabel: '面要素', count: 2, layerName: '管理片区' },
    { key: 'routes', order: 2, label: '下载巡检路线', filename: 'inspection-routes.geojson', href: `${DIRECTORY}/inspection-routes.geojson`, geometry: 'Polyline', geometryLabel: '线要素', count: 2, layerName: '巡检路线' },
    { key: 'sites', order: 3, label: '下载巡检点', filename: 'inspection-sites.geojson', href: `${DIRECTORY}/inspection-sites.geojson`, geometry: 'Point', geometryLabel: '点要素', count: 3, layerName: '巡检点' },
  ] as ExerciseFile[],
};

const GUIDE_INTRO = '本指南只说明操作，不会修改草稿或自动完成步骤；表格里的文案可以直接复制。';

const DATA_STEP: GuideStep = {
  label: '数据',
  intro: '先填写课程信息、上传三份数据并改好图层名称，右侧地图能同时看见点、线、面。',
  sections: [
    {
      title: '开始之前',
      blocks: [
        { kind: 'paragraph', text: '三份数据都是教学合成数据，经纬度只用于摆放示意地图；名称、设施和问题记录都不对应真实公园。' },
        { kind: 'note', text: '本练习使用图层显隐、属性查询（SQL 条件）、地图浏览和属性表。第一关手动确认完成；第二关在编辑器里配置「检查属性查询结果」，由系统核对选中对象。' },
      ],
    },
    {
      title: '填写课程信息',
      blocks: [
        {
          kind: 'fields',
          rows: [
            ['课程名称', '滨河公园巡检入门'],
            ['数据来源与署名', '教学用合成公园巡检数据，非真实公园、设施或巡检记录。'],
          ],
        },
      ],
    },
    {
      title: '上传与命名',
      blocks: [
        {
          kind: 'steps',
          items: [
            '在「GeoJSON 文件」中一次选择一个文件，按 ① 管理片区 → ② 巡检路线 → ③ 巡检点 的顺序上传。',
            '上传后把三个图层名称分别改为「巡检点」「巡检路线」「管理片区」。',
            '核对类型与数量：Point · 3、Polyline · 2、Polygon · 2。',
            '观察右侧地图：三个巡检点、两条巡检路线、左右两个管理片区都应可见。',
          ],
        },
        {
          kind: 'note',
          text: '渲染器按图层列表顺序绘制：第一项在最底层，末项在最上层。推荐按「管理片区 → 巡检路线 → 巡检点」添加，点线自然显示在片区之上；也可以一次多选三个文件，再到「已读取图层」用 ↑↓ 调整层序。',
        },
      ],
    },
    {
      title: '三个概念',
      blocks: [
        {
          kind: 'fields',
          rows: [
            ['图层名称', '给作者和学生看的名称，可随时修改，不改变数据本身。'],
            ['数据中的 id', 'site-1、route-1、zone-west 等，用来稳定地找到对象；本练习不要求你改动。'],
            ['issue 与 priority', 'issue 保存问题描述；priority 是本练习自定义的巡检优先级，3 高于 2，2 高于 1。'],
          ],
        },
      ],
    },
    {
      title: '预期结果',
      blocks: [
        { kind: 'expected', text: '三个图层都有效，右侧地图能同时看见点、线、面；点在线之上，线在面之上。' },
      ],
    },
  ],
};

const SCENE_STEP: GuideStep = {
  label: '概念讲解',
  intro: '逐个点击「添加讲解步骤」，完成下面三个场景。每个场景都填写文字、设置地图，并对照预期画面。',
  sections: [
    {
      title: '场景 1：看整体',
      blocks: [
        {
          kind: 'fields',
          rows: [
            ['导航短标题', '看整体'],
            ['讲解标题', '巡检信息怎样放在一张地图上'],
            ['正文', '点表示巡检位置，线表示巡检路线，面表示管理片区。它们来自三个图层，可以分别显示或隐藏。'],
            ['本步骤的问题', '优先级最高的巡检点在哪里，它属于哪个管理片区？'],
            ['观察提示', '先找到左、右两个片区，再看路线怎样经过三个巡检点。'],
          ],
        },
        {
          kind: 'steps',
          items: [
            '在「本步骤包含的图层」中勾选三个图层，并全部保持「初始显示」。',
            '点击「适配本步骤数据范围」。',
            '不设置重点对象、标注和教学属性表。',
            '「步骤切换」选择「平滑过渡（800 ms）」。',
          ],
        },
        { kind: 'expected', text: '完整数据范围；三个点在两条线上方，线在两个片区上方。' },
      ],
    },
    {
      title: '场景 2：查记录',
      blocks: [
        {
          kind: 'fields',
          rows: [
            ['导航短标题', '查记录'],
            ['讲解标题', '一个巡检点对应一条问题记录'],
            ['正文', '巡检点的属性表记录保存名称、发现的问题和优先级。priority 的数值 3 在本练习中表示最高优先级。'],
            ['本步骤的问题', '不填写'],
            ['观察提示', '实操时用 priority = 3 查询高优先级巡检点，再核对选中记录和地图位置。这里可以点记录查看图形与属性的对应关系。'],
          ],
        },
        {
          kind: 'steps',
          items: [
            '勾选三个图层并全部初始显示，点击「适配本步骤数据范围」，等镜头停稳后点击「保存当前讲解视野」。',
            '展开「从图层要素列表中选择重点对象」，勾选「观景平台」（site-2）。',
            '在重点列表里勾选「显示标注」，字段选择 name。',
            '勾选「在本步骤显示教学属性表」，表格图层选择「巡检点」。',
            '勾选全部三个巡检点记录；属性字段勾选 name、issue、priority。',
            '「步骤切换」保持平滑。',
          ],
        },
        { kind: 'expected', text: '观景平台受到强调并带名称标注；表格显示三条真实数据记录；点表格行与点地图能够互相选中。' },
      ],
    },
    {
      title: '场景 3：看片区',
      blocks: [
        {
          kind: 'fields',
          rows: [
            ['导航短标题', '看片区'],
            ['讲解标题', '用片区说明巡检责任范围'],
            ['正文', '巡检点的位置可以和管理片区叠加阅读。观景平台位于西侧管理片区，由甲组负责。本练习通过查看地图判断位置关系。'],
            ['本步骤的问题', '不填写'],
            ['观察提示', '对照片区边界与观景平台的位置，再查看片区名称和负责班组。'],
          ],
        },
        {
          kind: 'steps',
          items: [
            '三个图层都保留勾选；把「巡检路线」的「初始显示」取消，让路线隐藏。',
            '用「从图层要素列表中选择重点对象」依次加入「西侧管理片区」（zone-west）和「观景平台」（site-2）。',
            '给两个重点对象都勾选「显示标注」，字段都选择 name。',
            '「重点面填充」选择「斜线纹理」。',
            '教学属性表选择「管理片区」，勾选两个片区，字段勾选 name、team。',
            '用地图的加减号和拖动，把镜头放到西侧片区与观景平台，保留少量东侧片区作参照，然后点击「保存当前讲解视野」。',
            '「步骤切换」保持平滑。',
          ],
        },
        { kind: 'expected', text: '西侧片区有斜线纹理，观景平台仍然可见，巡检路线已隐藏；表格能读出片区与班组的对应关系。' },
        { kind: 'note', text: '这是人工读图：不要把结果描述成已经运行过空间连接或点面包含分析。' },
      ],
    },
  ],
};

const STAGE_STEP: GuideStep = {
  label: '实操关卡',
  intro: '点击「添加实操关卡」，完成两关。每关都从自己的初始状态开始。',
  sections: [
    {
      title: '关卡 1：打开巡检数据',
      blocks: [
        {
          kind: 'fields',
          rows: [
            ['任务标题', '把巡检点和路线显示出来'],
            ['任务正文', '进入时只显示管理片区。请在左侧图层列表打开巡检路线和巡检点，观察三个点与两条线的位置。'],
            ['提示 1', '找到巡检路线，勾选图层名前的可见性方框。'],
            ['提示 2', '打开巡检点，确认看见三个点。'],
            ['提示 3', '试着隐藏巡检路线，再重新显示，观察点和面仍然存在。'],
            ['返回讲解', '看整体'],
          ],
        },
        {
          kind: 'steps',
          items: [
            '三个图层都保留勾选；只让「管理片区」保持「初始显示」，取消「巡检路线」「巡检点」的初始显示。',
            '右侧「初始地图」应能看到片区并适配全部数据；确认后点击「设为本关初始视野」。',
            '「从本关返回讲解时对应场景」选择「看整体」。',
          ],
        },
        { kind: 'expected', text: '预览里只画片区；点、线仍保留在工程中，进入 RustGIS 后可以在图层列表里打开。' },
        { kind: 'note', text: '第一关的地图只显示面是有意设置。' },
      ],
    },
    {
      title: '关卡 2：按属性查询优先巡检对象',
      blocks: [
        {
          kind: 'fields',
          rows: [
            ['任务标题', '按属性查询优先巡检点'],
            ['任务正文', '对巡检点运行条件 priority = 3，选出高优先级对象。只填写条件，不加 SELECT 或 WHERE；priority 是数值字段，3 不加引号。预期选中 1 个点，再在属性表核对 name、issue、priority。'],
            ['提示 1', '点击巡检点图层名称，打开「主页 › 选择 › 按属性选择」。输入行选择巡检点，选择类型保持「创建新选择内容」。也可以点任务卡上的「打开按属性查询」预填图层。'],
            ['提示 2', '在「条件」中输入 priority = 3，点击「应用」。图层旁或底部应显示选中 1 个要素。'],
            ['提示 3', '按 Ctrl+T 打开属性表并查看选中记录；核对 priority 为 3，再用「主页 › 选择 › 缩放至」定位选中点，对照片区边界读图。'],
            ['完成方式', '检查属性查询结果'],
            ['查询图层', '巡检点'],
            ['SQL 条件', 'priority = 3'],
            ['预期对象', '观景平台（原始 ID 为 site-2）'],
            ['返回讲解', '查记录'],
          ],
        },
        { kind: 'paragraph', text: '主练习条件如下。字段名区分实际拼写，运算符 = 表示相等。这个输入框接收 SQL WHERE 子句中的条件表达式。' },
        { kind: 'sql', text: 'priority = 3' },
        { kind: 'note', text: "进阶可试 priority = 3 AND issue = '护栏松动'。AND 要求两个条件同时满足，文本使用英文单引号。零结果时先检查图层、字段拼写和条件，不要直接跳过任务。" },
        {
          kind: 'steps',
          items: [
            '「完成方式」选择「检查属性查询结果」；查询图层选「巡检点」，SQL 条件填 priority = 3。',
            '在「预期选中对象」勾选「观景平台」，确认显示的数量为 1。系统按对象身份核对，不判断具体输入过哪段 SQL。',
            '三个图层都勾选，并全部保持「初始显示」。',
            '确认右侧「初始地图」适配全部数据后，点击「设为本关初始视野」。',
            '「从本关返回讲解时对应场景」选择「查记录」。',
          ],
        },
        { kind: 'expected', text: '三个图层全部显示。查询 priority = 3 后只选中观景平台这一个点，属性为 issue=护栏松动、priority=3。选中记录和地图高亮对应。' },
        { kind: 'note', text: '第二关改为「检查属性查询结果」：学生运行查询后点「检查选择结果」，选中对象与预期一致才进入下一步。' },
      ],
    },
  ],
};

const SAVE_STEP: GuideStep = {
  label: '检查与保存',
  intro: '逐项自查，确认无误后保存，再从学生视角体验。',
  sections: [
    {
      title: '人工检查清单',
      blocks: [
        {
          kind: 'checklist',
          items: [
            '三个数据图层都有效。',
            '三个讲解步骤标题和顺序正确。',
            '第二步能看到三条巡检点记录，表格与点联动。',
            '第三步出现纹理面并隐藏路线。',
            '第三步的保存视野与前两步不同，切换时能平滑到达。',
            '第一实操关初始隐藏点和线，第二关显示全部；运行 priority = 3 后选中一个巡检点。',
            '两关分别返回所选的讲解步骤。',
            '数据来源明确说明为合成数据。',
          ],
        },
      ],
    },
    {
      title: '预览与保存',
      blocks: [
        {
          kind: 'steps',
          items: [
            '点击「从头预览讲解」，逐项检查三个场景的视觉状态。',
            '通过后点击「保存到课程目录」。',
            '保存成功后点击「打开课程」，从学生视角体验，并分别进入两个实操关卡。',
          ],
        },
        { kind: 'expected', text: '学生会先看到三个讲解场景，再进入实操；两关分别从各自初始状态开始。' },
      ],
    },
    {
      title: '反馈建议',
      blocks: [
        { kind: 'paragraph', text: '如果哪一步卡住了，记下卡住的步骤、点过的按钮和期待的画面，反馈给课程维护者。' },
      ],
    },
  ],
};

export const RIVERSIDE_GUIDE: GuideStep[] = [DATA_STEP, SCENE_STEP, STAGE_STEP, SAVE_STEP];

export const RIVERSIDE_GUIDE_INTRO = GUIDE_INTRO;
