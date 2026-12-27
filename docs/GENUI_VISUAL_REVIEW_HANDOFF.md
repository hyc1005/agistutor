# AGISTutor GenUI 视觉审阅与美学优化交接说明（供 GPT / 独立审阅）


## P5 · 连续教学实机审阅

运行 node tests/continuation-browser.mjs。用 P5_SHOTS 指定输出目录，另设 P5_BASELINE=1 时以 git show 读取 82a0549 的四个视图组件作为对照，沿用当前应用外壳。不是整仓切回旧提交。

- phone 为 366 px 浏览器视口，card 强制 366 px 实卡，studio 为 1280 px Studio 页面。亮暗两套输出。Studio 只对照初始 IDW 与曲线图。
- 复核 weight 近点比例、two-point 外推说明、ring 围合及剖面、recall 提问时状态、derived 同刻度比较。使用脚本暂停回复，等待期间继续操作。
- 复核 curve、nir、index、red、reset、restore。选红光后刷新并打开历史，引用卡片不得改写原草稿。临时视图可从“返回回答”或 Esc 退出。
- 旧版与新版均为真实浏览器内的离线模拟响应。波段切换耗时包含自动化往返，不能视为纯计算时间。未验证在线模型路由，未做学生理解实验。

## P4.5 · 插图对照

用同名截图比较 water 与 water45 两轮输出。先看 phone-cover-light 的雨线落点，再检查 phone-cycle-light 的径流标注与地下水界线是否分离、phone-cloud-1 的碰并箭头和云滴是否留在放大镜内。河谷切换水头时复核河岸接点，城市实验在 60% 硬化时展开核算并复位。

仅凭 DOM 和像素不能判断题目是否与图一致。人工复核发现两侧树木数量相同，因此把题目从树木数量改为冠幅变化。未开展在线模型路由测试或学生理解实验。
> **日期**：2026-12-26  
> **分支**：`feat/gis-components`（本期审阅基线 `eb4369f`）<br>
> **目标**：把 AGISTutor 的 GenUI（L1.5 交互实验室 + L2 离线 SVG 沙箱）从“功能可用、基本干净”进一步提升到**极简高级感、真正帮助学生一眼看懂**的出版级教学插图水准。

---

## 一、核心产品原则与审美标准
1. **核心初心**：**让组件帮助理解，而非刷存在感**。纯文字/简洁 Markdown 表格能讲清的问题绝不出图；必须出图时，图形本身占绝对主视觉，文字与控件退后一步。
2. **排版与视觉标杆**：参考 [Notes by Cuvii · Typography](https://cuvii.dev/notes/zh/typography/)：
   - 克制（少拉排版杠杆：不要同时堆叠边框、底纹、粗体、彩色胶囊、重阴影）；
   - 结构优先（靠留白、对齐和柔和底面分层，而非边框套边框）；
   - 严格双字重（Regular 400 + Semibold ~560–580），无单位行高，中文正文严禁用等宽粗体，等宽字体严格仅用于短数字与公式；
   - 适配 **366px 课程抽屉窄栏** 与 **1280px Studio 宽屏**，同时适配 **Light Studio** 与 **Precision Obsidian Dark** 双主题。

---

## 二、P0–P3 后的视觉结论与接手顺序

[迭代日志](GENUI_ITERATION_LOG.md)保留四轮过程、七组前后测量和全部门禁结果。此前最明显的三个问题是顶栏折行、按钮占据首屏、SVG 缩小后字比正文小。现在默认态先读图，再调参数，最后按需读证据和细节。请保留这一顺序。

### 复核样板

- **地形通视**。先找通视虚线与第一个遮挡点，再改变观察塔高度，核对净空、遮挡标记和追问摘要同步。保留真实地形采样，避免修饰性平滑改变交点。
- **光谱**。先沿图例追踪地物，再对照波段与指数。图起点由 342px 提到 95px。展开「更换」加入湿润土壤，切换 NDWI，检查图例、曲线、表格、滑条和复位。
- **量测**。区分 366px 卡宽与 366px 浏览器视口。前者七个默认样本图起点为 95–97px，最小图内字号约 13.2px。后者卡宽约 333px。两者都要看日夜主题，再到 1280px Studio 检查宽图比例。按计算字号乘实际 SVG 显示缩放复核，不能只看 CSS 声明。

### 剩余问题（按优先级）

1. **任意 L2 输出仍需抽检**。内置文本类与生成指引无法保证自定义字号、嵌套变换和长标注均达标。优先检查遮挡、裁切、夜间对比与有效字号。原交接的两张地质原图未随仓库提供，本轮褶皱、成煤为新离线样例，仅验证呈现链路。取得原始 HTML/SVG 后再做同源对比。
2. **追踪载入时偶发的 ResizeObserver 通知延迟**。基线已有，尚未定位根因。保留控制台记录，分别复现抽屉展开、主题切换和放大，关联尺寸变化与实际溢出，避免全局屏蔽警告。
3. **验证展开态与发现性**。紧凑默认态降低首屏高度，也增加寻找次要参数的操作。复核长标题、多地物、SQL 与距离表展开、键盘焦点和追问预填。当前数据来自浏览器测量，尚无学生可用性测试结论。

---

## 三、核心代码文件清单（按审阅优先级排序）

### 1. 卡片外壳与全局排版样式
- `src/agent/ui/gis-widget-card.css` — L1 / L1.5 / L2 共用的卡片外壳、顶栏、底栏与按钮样式
- `src/agent/ui/gis-primitive-card.css` — L1.5 原语主体布局、指标区、表格、滑条约束与双主题色板
- `src/agent/ui/GisPrimitiveCard.tsx` — L1.5 卡片外壳（顶栏按钮、底栏追问、休眠与放大弹窗）
- `src/agent/ui/GisDiagramCard.tsx` — L2 沙箱卡片外壳（查看源码、放大原图、暗黑热推送）
- `src/agent/ui/GisCardTools.tsx`、`src/agent/ui/primitives/PlotChoice.tsx`、`PlotSvg.tsx` — 工具按钮、紧凑选择器与屏显字号补偿
- `src/agent/gis-primitives/registry.ts` — 参数规范、证据类型与实时摘要，步进显示从 1 开始

### 2. L2 离线 SVG 沙箱与审美规范
- `src/agent/gis-diagrams/assemble-gis-document.ts` — L2 iframe 基础样式、15 项日/夜 CSS 变量与预置矿物渐变/地质 `<pattern>` 库
- `src/agent/gis-diagrams/guidelines.ts` — 给大模型的 L2 SVG 构图与审美硬规范

### 3. L1.5 七大交互实验室 UI 组件
- `src/agent/ui/primitives/SpectralBandPrimitive.tsx` — 遥感光谱曲线与波段合成
- `src/agent/ui/primitives/ChoroplethPrimitive.tsx` — 专题分级设色与直方图断点
- `src/agent/ui/primitives/ProfileCrossSectionPrimitive.tsx` — 地形纵断面/通视线与地学圈层
- `src/agent/ui/primitives/SurveyGnssPrimitive.tsx` — 水准平差、GNSS DOP 与精度靶
- `src/agent/ui/primitives/RasterGridPrimitive.tsx` — D8 水文、坡度坡向、卷积与地图代数
- `src/agent/ui/primitives/SpatialGeometryPrimitive.tsx` — 矢量叠加、DE-9IM 与 PostGIS 两阶段过滤
- `src/agent/ui/primitives/SpatialStructurePrimitive.tsx` — 四叉树、R-Tree、Dijkstra 与数据结构步进

### 4. 三层路由提示词
- `src/agent/adapters/course-page-adapter.ts`（第 9 条路由规则）
- `src/studio/panel-registry.ts`（`WORKSPACE_SYSTEM_PROMPT`）

---

## 四、不可触碰的工程红线与离线验收命令
- **严禁触碰**：`src/studio/StudioPage.tsx`（RustGIS 制图线）、`public/rustgis/`、`src/agent/adapters/rustgis-*`、`src/earth-*.tsx`、本地私有 `ocr/` / `kb/`。
- **技术底线**：纯前端零后端、0 在线付费模型调用、不引入 MCP、正文字号 ≥ 13px、禁止原生 `<input type="range">`（必须用 `<TactileSlider>`）、保持 L2 `sandbox="allow-scripts"` 与零外链 CSP、保持 Light & Precision Obsidian Dark 双主题适配。
- **全套离线门禁（改完必须全绿）**：
  ```powershell
  npm.cmd run build
  npm.cmd run test:studio
  npm.cmd test
  npm.cmd run test:primitives
  npm.cmd run test:widgets
  ```

## 五、第三期接手说明

当前教学实验沿用 `render_gis_widget`、`render_gis_primitive`、`render_gis_diagram`。一轮最多一图。先看 [36 条验收问题](GENUI_TEACHING_AUDIT.md)，再复核下面的链路。

### 从样点到估计

- 给 `idw_surface` 或 `variogram_curve` 的 props 传入 `{"study":{"scene":"smooth","seed":37,"count":36,"scale":18,"noise":1}}`。相同的场景、种子、版本和 edits 可复现同一组模拟观测。未提供 study 或适用 goal 的旧调用仍使用旧展示。
- 场景有 smooth、hotspot、trend、noisy、random 和 symmetric。最后一种固定四点，其他默认 36 点，上限 100。坐标为 100 m 正方形，地图明确标注纵向压缩，距离在未压缩坐标中计算。模拟含水量单位为 %，半变异值单位为 %²。
- `experiment.ts` 提供生成、分组与球状模型拟合。每对不同位置仅计算一次，按 8m 左闭右开分组。选中经验点时最多画 5 条代表性连线，平均值使用全组。自动拟合在 1–150 m 整数网格上搜索变程，对块金和偏基台做非负加权最小二乘。残差按点对数加权，只衡量经验点与曲线的偏离。
- 用修改观测值、撤销、恢复、切换场景检查拟合更新，特别注意恒定值、四点不足、随机场与远距离稀疏组。滑动手调参数不应该重复构造点对。模拟样点不能当成实测数据。没有跨会话外部数据导入。

### 教学视图与提示

- `src/agent/teaching-intent.ts` 根据 props.goal 补充视图缺省值，显式参数优先。光谱可用 curve、compare、index，分别查看曲线、表格对比、NDVI 算式。GNSS 对照基于二维模型和相同测距误差。切换星座后核对参考椭圆与数值。
- 课程抽屉操作后出现短建议。Tab 或点按接受，Esc 忽略，用户确认发送。L1 携带参数引用，L1.5 附带实时摘要。旧 Studio 操作保留，L2 节点仍可预填。确认中文输入法、已有草稿、会话切换和放大后的行为。

### 科学图解

- `src/agent/gis-diagrams/science.ts` 用地表、岩层、水体、树木、流向与标注组合六个原创样例。指定 subject 和非空 title、summary，或继续提供自由 html。fold 的 intensity 控制褶皱幅度。所有输出经过原有内容预检及隔离沙箱。
- `#agis-root[data-audit]` 为 ok、review 或 fallback。字体和视口严重异常显示摘要。重叠和低对比供复核，背景色估算不能代表复杂纹理下的局部对比。自动检查限前 160 个 SVG 文本。务必复核地学关系和引线指向。
- 设计参考 [Observable Plot](https://observablehq.com/plot/features/marks)、[visx](https://github.com/airbnb/visx) 和 [Penrose](https://github.com/penrose/penrose)，仅借鉴组合方式。无新增绘图库或外部素材请求。

## 四期 P0–P1 接手说明

入口为 `src/agent/visual-plan.ts`、`gis-widgets/idw-lesson.ts` 和 `ui/visual-lab/IdwLesson.tsx`。工具仍为 render_gis_widget。传 widgetId=idw_surface 和 props.focus，取 distance、power、hand、bullseye、density。焦点枚举同时决定关系、默认采样方案、首控和追问建议。旧历史没有 focus 时仍交给旧渲染器。已有 goal=calculate 与 explore 的新调用分别默认手算与牛眼，显式 study 和探针优先。普通定义仍应直接用 Markdown。

- 课程页在已选 IDW 工具后按问题补充焦点。上一幅图为 IDW 且有延续语义，或 props.inherit=true 时，按当前会话中唯一消息条目读取最新操作。明确引用优先。更换采样方案后不沿用旧样点编辑。清空或换章节后不能从其他会话取数据。重复教学关系及相同有效参数返回已有图的摘要，显式重画除外。Studio 可以传 focus，不具备课程抽屉自动继承。
- pair、peak、cluster 是固定几何教学样本，另有原有 symmetric 和随机场。固定样本的点数由构型决定。reduced 用于在 peak 或 cluster 中移除对照点，恢复后保留其原观测编辑。新 IDW 视图不经过点对缓存，仅局部极值视图生成 101×101 色面。验证移动探针时栅格图像不重建。
- 截图时用 399px 测试抽屉得到 366px 卡片。366×860 视口得到约 333px 卡片，1280×860 Studio 约 768px 卡片。另以 1650px 高视口拍摄完整卡片。分开检查 HTML 文字、SVG 屏显字号和横向滚动。幂次对照用 HTML 份额条，牛眼底图没有 SVG 文本，不能把空标签列表当成字号通过的依据。
- 现有 study 地图已改为等比例，顶层 range 只在没有显式 study.manual.range 时补充为米。块金与偏基台仍使用模拟数据单位。下一步应让学生能从一对样点直接追踪到所属组和经验点。自动跨工具继承、拟合推导分步、GNSS 误差传播图及水文场景编译尚未交付。
- 已知限制包括实验编辑不跨刷新、卡片放大时局部选择和撤销历史可能重置、Vite 偶发 ResizeObserver 通知延迟。尚无在线选图或真实学生学习结果。

## P1 科学复核交接

打开本地 .verification/phase4/Science.html 对照上一版与复核版。证据目录分别为 final 与 verified。保留旧探针参数时仍会得到旧读数。只比较默认截图时，注意探针从 (55,50) 移到了 (65,50)。A7 反转高低值，A8 把探针放到凸包外。实线是估值等值线，虚线是外推分界，不能混为同一种边界。重测日夜时检查四个外围数值、色标、橙色探针和等值线图例。此版牛眼图已包含 SVG 文字。

试验 GNSS 时先看均匀四星，再切窄角聚簇。椭圆使用独立比例尺，青色伪距弧仅作示意。改变共同钟差时椭圆不应缩放。回归测试区分数值求逆失败和仍可求解的大 DOP。水循环样例仅核对一条地表回流路径。

最新标注避让截图在 labels 目录，覆盖 verified 中同名案例。A9 为精确命中，探针显示为空心圈。A8 与 A9 在三种宽度下检查了探针和文字包围盒不相交。使用 science-final-gallery.mjs 汇总。

## P2 · 半变异教学卡与独立验收

本地打开 `.verification/phase4/Variogram.html`，对照新图、操作后和 P1 综合卡。原图参数为手调变程 80 m，新版默认 50 m。证据在 `.verification/phase4/p2/`。B1 到 B5 沿用最初问题编号，推导视图将 B5 拟合排在 B4 变程之前。另有 B3 换组和 B5 采用拟合参数后的截图。

- 在课程页离线回执中选择 `render_gis_widget`，widgetId 为 `variogram_curve`。可传 `props: {focus:'group',pair:['S1','S4'],width:8}`。focus 取 pair、group、point、fit、range。参数 width 仅支持 8 或 16 m。有效点对优先决定所属组。省略点对则按 study.group 选择，组缺失时选点对最多的一组。
- 新调用 goal=explore 从样点对进入，goal=calculate 从拟合进入。旧消息无 focus 保留原综合卡或理论曲线。课程抽屉在工具已选中后补充问题焦点，可显式传 inherit=true 沿用 IDW 或半变异样本。还要核对 seed、edits 和选中的点对。Studio 可直接指定视图，不具备抽屉的自动跨轮继承。
- 手调参数使用 study.manual，单位为米和平方百分点。顶层 range 会补充缺失的嵌套变程。旧版顶层 nugget 和 sill 仍属于另一套无量纲模型。点击“采用拟合参数查看相关性”会将拟合结果复制为当前模型，复位可回到初始状态。
- 目检第一步的 50 m 比例尺和端点选框，第二步的组带是否覆盖橙点，第三步的平均坐标与叠加点云，第四步实线和虚线的归属，最后一步协方差归零及变程边界。窄屏需要滚动才能读完拟合说明。复核时保留系留追问、草稿保护和放大同步。
- 科学门禁入口为 `npm run test:science`，包括 17 项 Node 检查和独立 Edge 课程抽屉流程，需本机有可启动的 Edge。离线脚本只模拟模型回执。切换放大窗口时，已修改的观测保留，但局部撤销栈和叠加显示状态可能重置。

## P3 · GNSS 的几何约束与误差传播

打开本地 `.verification/phase4/GNSS.html`，默认进入卫星聚簇。49 张本次离线实机截图在 `.verification/phase4/p3/`。对照用 P2 同一聚簇四星的旧版综合卡。报告的五个页面和三种显示环境均已用 Edge 验证可加载。

1. 课程抽屉先问卫星集中，再追问椭圆方向。离线回执仅需选择 `render_gis_primitive` 与 `primitiveId: "survey_gnss_geometry"`。可显式传入 props.focus，取 circles、bands、cluster、ellipse、dop。goal=compare 进入 cluster。历史无 focus 卡及水准、精度靶心沿用原视图。
2. 先把相邻夹角从 22° 拉到 90°。检查四条变化条是否从同向变成正负都有。回到集中四星，仅改变走动方向，预计平面均方根误差应不变。角度从正右逆时针读取。
3. 在椭圆视图点长短轴差异条，回到对应方向的四星读数。转动星组时验证方向和轴长，切换均匀四星时核对比例尺和唯一主轴消失。自动缩放只在需要容纳更大的自定义椭圆或改变测距标准差时调整，两组标准预设在相同 σ 下共用尺度。
4. 课程抽屉以消息条目标识跟踪当前 GNSS 状态。可传 inherit=true 沿用最近 GNSS 卡，inherit=false 明确开始新实验。Studio 可给出 focus，无课程抽屉的自动跨轮继承。过密的自定义方向会省略拥挤的星号标注，角度在“核对星位与模型假设”内。
5. 366 px 浏览器视口的实际卡宽约 333 px，需滚动阅读聚簇和椭圆的完整说明。初始、复位五组文字一致，C1 复位按钮存在悬停底色，C2 重建裁剪 ID 后 SVG 哈希不同，但卡片 PNG 文件逐字节相同。

## P4 · 水循环交接

运行 node tests/water-browser.mjs，按需设置 WATER_SHOTS 指向截图目录。用本地 Vite、Edge 和脚本化工具响应复核 phone（366 px 视口）、card（366 px 卡宽）和 studio（1280 px 视口）。legacy 为旧构图基线。cycle、cloud、river、cover、urban 对应五题。paths 组合不同水流路径。

初次复核发现 iframe 淡入未结束时截图空白、穿透雨字样与箭头重合、展开收支被输入框挡住。等待不透明度为 1、移动标签、增加截图视口高度。复核亮暗主题、切换、键盘两端、放大同步、展开和复位。侧栏调至 21% 后恢复历史，追问解释不增卡，60% 派生卡不回写旧卡。截图与离线工具回放不能证明在线模型路由或学生理解。

最终 79 张截图，卡宽和 Studio 各 26 张，手机 27 张。浏览器脚本同时检查文字尺寸、横向溢出、iframe 审计和采样区像素变化。像素检查只排查空白，仍需人工检查语义和标注。
