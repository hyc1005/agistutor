# AGISTutor GenUI / Intelligent UI 交接说明（Task 1 完成 → Task 2 原语选型启动）

> **日期**：2026-12-25  
> **分支**：`feat/gis-components`  
> **基线提交**：`cad2bc5`（`feat(agent): 落地双层 GIS 智能图示底座、锚点追问与 call_0 防撞修复`）  
> **当前状态**：Task 1（L1 锚点派生 + DeepSeek `call_0` 防撞 + L2 纯前端离线沙箱引擎）已全部完成并通过离线验收；**Task 2 尚未编码，下一步核心任务是先系统性做好 14 门课程的 GIS 视觉原语（L1.5）选型与分类体系，再进入实施。**

---

## 一、本轮已完成与已验证基线（Task 1）

### 1. L1 受控权威交互图示增强（`src/agent/gis-widgets/`）
- **工具瘦身与静态门禁**：`RENDER_GIS_WIDGET_TOOL_DEF` 压至 **772 字符 / 1012 UTF-8 字节**，在 [tests/gis-widgets.test.mjs](../tests/gis-widgets.test.mjs) 建立字符/字节上限、注册表 1:1 一致性、归一化幂等性与数值有限性门禁。
- **显式裁剪回执**：仅当模型显式传入越界或非法参数时输出 `[参数已规范化]` 回执（省略默认参数与合法别名不产生噪音）。
- **不可变卡片 + 结构化锚点追问**：
  - 放弃原地改卡，采用“卡片渲染后不可变 + 基于 `<widget_anchor>` 派生新卡”模式；
  - 保留「带当前参数追问」一键直发，新增「引用参数」钉选输入框胶囊；
  - 显示文本（气泡、历史标题）与模型输入严格分离，带锚点时自动绕过 `local_kb` 路由，`setStudioHandoff` 与 `onRegenerate` 完整保真。

### 2. DeepSeek / Ollama `call_0` 撞 ID 缺陷修复
- 在 [src/agent/ui/chat-stream-reducer.ts](../src/agent/ui/chat-stream-reducer.ts) 引入 `allocateUniqueItemId` 与 `findLastIndex` 匹配运行中工具，确保多轮复用 `call_0` 时既不破坏上游协议 `tool_call_id`，也不在聊天流中覆盖旧卡片或产生重复 React key。

### 3. L2 纯前端离线沙箱动态示意引擎（`src/agent/gis-diagrams/` + `src/agent/ui/GisDiagramCard.tsx`）
- **安全与离线底线**：
  - `<iframe sandbox="allow-scripts" referrerPolicy="no-referrer" />`（严禁 `allow-same-origin`、`allow-forms`、`allow-popups`、`allow-top-navigation`）；
  - 严格 100% 离线零 CDN CSP（`default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; connect-src 'none'`）；
  - 静态清洗门禁 [sanitize.ts](../src/agent/gis-diagrams/sanitize.ts)（≤ 24 KB，拦截外链脚本/嵌套框/`javascript:`/`eval`/`localStorage`/未闭合 `<script>`，自动将 `position: fixed` 改为 `position: absolute`）。
- **主题与交互**：
  - [assemble-gis-document.ts](../src/agent/gis-diagrams/assemble-gis-document.ts) 镜像 AGISTutor 15 项日/夜 CSS 变量与 6 套自然史矿物 SVG 色阶（`.c-teal` / `.c-slate` / `.c-ochre` / `.c-cobalt` / `.c-moss` / `.c-terracotta`），切换 `data-theme="dark"` 原地热推不重载；
  - 图内点击下钻 `window.askTutor(prompt)` 经 `userActivation` + 1.5s 节流 + 密码脱敏后**仅填入输入框并聚焦**，等待用户回车确认发送（杜绝死循环刷额度）；
  - 与 L1 共享每轮 1 图上限、最近 2 张活跃休眠池、以及 `gisBlocks` 总开关降级；
  - 已在 `GisDiagramInstance` 预留可选 `groundedTerms?: string[]` 槽位供 Task 2 接入。

### 4. 已通过的离线验收记录（0 在线模型额度消耗）
- `npm run build`（`tsc --noEmit && vite build`）：通过
- `npm run test:studio`：**109 / 109** 通过（含新增 [tests/gis-diagrams.test.mjs](../tests/gis-diagrams.test.mjs)）
- `npm test`：**125 / 125** 通过
- `npm run test:widgets`（Playwright 双主题 × 双宽度 + L1 锚点派生 + L2 沙箱安全与原地切暗黑）：通过

---

## 四、Task 2 已完成基线与首轮实测待修清单（2026-12-25 · 基线 `ddcd4e4`）

### 1. 本轮已完成（已提交本地分支 `feat/gis-components`，提交 `ddcd4e4`）
- **8 个正交 L1.5 声明式 GIS 视觉原语**（`src/agent/gis-primitives/` + `src/agent/ui/primitives/`）：
  - `raster_grid_inspector`、`spatial_geometry_lab`、`spectral_band_lab`、`survey_gnss_geometry`、`choropleth_classifier`、`spatial_structure_stepper`、`profile_cross_section`、`concept_flow_card`。
- **Token 预算控制**：`render_gis_primitive`（810 字符 / 1,070 字节）+ 按需 `get_gis_primitive_guide`（436 字符 / 506 字节）。
- **`dev-only` 严格 `fail-closed` 本地 KB 核验**（[kb-grounding.ts](../src/agent/gis-primitives/kb-grounding.ts) + [KbGroundingBar.tsx](../src/agent/ui/primitives/KbGroundingBar.tsx)）：同步接入 L1.5 与 L2，生产构建零依赖、无 `AGIS_LOCAL_KB_DIR` 时静默省略、绝不透出 `local-private` 原文 `excerpt`。
- **离线门禁全绿**：`npm run build`、`npm run test:studio`（114/114）、`npm test`（125/125）、`npm run test:primitives`、`npm run test:widgets`。

### 2. 首轮人工实测发现的 GenUI 专属待修项（暂未修改，下一轮优先处理）
1. **[P0 逻辑串台] `concept_flow_card` 单模式传参时不应暴露无关的另一模式 Tab**
   - **现象**：模型回答「生物碎屑石灰岩 vs 大理岩」调用 `concept_flow_card(mode: 'compare', items: [...])` 时，卡片仍显示「处理流水线」Tab；点击后切出默认兜底的「原始多光谱影像 → NDVI」遥感流水线，严重串台。
   - **根因**：[registry.ts](../src/agent/gis-primitives/registry.ts) 在未传 `steps` 时无条件填充 `DEFAULT_PIPELINE_STEPS`，且 [ConceptFlowPrimitive.tsx](../src/agent/ui/primitives/ConceptFlowPrimitive.tsx) 无条件渲染双 Tab。
   - **修复方案**：记录 `hasCustomItems` / `hasCustomSteps`（或单模式传参时另一侧置空）；当仅提供对比项（或仅提供流水线步骤）时**隐藏模式切换 Tab**，杜绝跨学科串台。
2. **[P0 语义建模缺陷] `concept_flow_card` 对比卡片字段写死工程口径，套用到自然地学实体明显错位**
   - **现象**：石灰岩 / 大理岩对比卡强制出现「典型适用」「边界与易错」栏，对岩石/地貌/自然现象类概念语义不通。
   - **根因**：[types.ts](../src/agent/gis-primitives/types.ts) 与 [ConceptFlowPrimitive.tsx](../src/agent/ui/primitives/ConceptFlowPrimitive.tsx) 硬编码了 `essence` / `useCase` / `limitation` 三栏标签。
   - **修复方案**：升级 `ConceptCompareItem` 支持动态语义键值对 `rows: Array<{ label: string; value: string }>`（2–4 行，由模型按学科自定义，如地质岩石用「成因环境 / 结构构造 / 判别要点」，空间算法用「核心原理 / 适用场景 / 易错边界」），仅在旧字段回退时兼容展示。
3. **[P1 交互冗余] 移除对比卡片内每项底部的「深入追问此概念」按钮**
   - **现象**：每张对比项底部重复出现「深入追问此概念」按钮，在 366px 窄栏中挤占高度且与卡片底栏「按当前状态追问」及划词追问重复。
   - **修复方案**：删除 [ConceptFlowPrimitive.tsx](../src/agent/ui/primitives/ConceptFlowPrimitive.tsx) 各对比项内嵌的「深入追问此概念」按钮，保持视觉清爽。

### 3. 下阶段延伸规划（方案已出，待用户拍板后启动）
- **视觉审美约束与量化展板图谱（Visual Taste & Plate Atlas）**：引入「拆解 → 抽象（双轨品味账本：保留用户原话 + Agent 提炼边界）→ 制作 → 审图检验」闭环与「三色结构块面 + `main% / text% / whitespace%` 量化版式图谱」，统一提升 L1.5 / L2 与 Studio 出版成图美感（详见会话方案稿 `visual_taste_system_plan.md`）。
- **总项目外壳与工作台体验问题**：已剥离并归档至 [PROJECT_UX_FEEDBACK_HANDOFF.md](PROJECT_UX_FEEDBACK_HANDOFF.md)，由总项目线跟进，不与 GenUI 原语改动混杂。

---

## 二、Task 2 核心问题与下个会话目标

### 为什么先暂停编码、优先做「原语选型」？
首版 Task 2 草案只给出了 4 个原语（`concept_compare`、`raster_grid_inspector`、`spatial_overlay_lab`、`gis_pipeline_stepper`），覆盖面仍偏窄，尚未系统核对全部 **14 门课程** 的核心视觉表达需求。如果要把 AGISTutor 的 GenUI 做精细，必须先把 **L1 / L1.5 / L2 三层边界** 和 **L1.5 声明式原语家族** 选准、定稳，再动手写组件。

### 下个会话应按以下顺序推进
1. **全 14 门课视觉母题深度盘点（结合用户本地 `ocr/` + `kb/`，只读分析、不入仓库）**：
   - 逐门审视 14 门课程（地球科学概论、测量学、自然地理学、人文地理学、GIS 原理、地图学、遥感、GNSS、空间分析、地统计学、数据结构基础、Python 基础、PostGIS、三维 GIS）的高频视觉表达需求，特别核对初版 4 个原语尚未覆盖的关键母题：
     - **空间索引与数据结构树/图原语**（Quadtree / R-Tree / B-Tree / 拓扑图 / 最短路径）
     - **遥感光谱曲线与波段组合原语**（地物反射率曲线、大气窗口、真/假彩色波段映射、NDVI）
     - **测绘/GNSS 几何误差与精度原语**（水准闭合差、多星交会 / DOP / 误差椭圆 / 精密度 vs 准确度）
     - **制图分级与符号化原语**（等间距 / 分位数 / 自然断点 Jenks 直方图与色带映射）
     - **剖面/分层/时空演变原语**（地形剖面、地球圈层/地质剖面、3D 表达模型对比）
     - **空间 SQL / 查询执行计划原语**（PostGIS 几何谓词、包围盒粗筛 + 精确几何过滤）
2. **形成克制而完备的 L1.5 原语选型方案（目标 6–8 个正交、可组合原语）**：
   - 明确每个原语的：① 覆盖课程清单；② 哪些含**本地精确数值算子**（`local-authoritative`），哪些为**纯结构化声明原语**（`structured-primitive`）；③ 与 L1（4 个旗舰深度组件）和 L2（自由 HTML/SVG 沙箱）的路由分界线；
   - **Token 预算控制**：当原语达到 6–8 个时，借鉴 Magpie `artifact_guide` 与 Alma `widgetReadme` 思路，采用「主工具 `render_gis_primitive` 常驻极简 + `get_gis_primitive_guide` 按需查 schema」，避免常驻 Tool Schema 膨胀。
3. **设计 `dev-only` 本地 KB 事实核验增强（严格 `fail-closed`）**：
   - 复用 [src/agent/gis-blocks/local-kb.ts](../src/agent/gis-blocks/local-kb.ts)，仅在本地配置 `AGIS_LOCAL_KB_DIR` 时读取已审核 `glossary` / `relations`（`shortDef`、`pitfall`、`confusable`、`prerequisite`），绝不触碰或提交私有语料原文。
4. **经用户拍板原语清单与 `/plan` 后，分批实施与验收**（先核心高收益原语 + 算子单测 + Playwright 双主题双宽度门禁）。

---

## 三、开发与合规约束（务必延续）
- **纯前端零后端、不引入 MCP、不触碰 Studio PR 4 边界**；
- **隐私红线**：任何本地 `ocr/`、`kb/` 原始或编译文件严禁复制、引用进仓库或打入生产包；
- **视觉与双语铁律**（见 [DESIGN.md](../DESIGN.md)）：Editorial Diorama + Precision Obsidian 暗黑模式、最小 13px 字号、无圆点 `<TactileSlider>`、先交付中文版，用户验收后再补齐英文版并接入 `src/i18n.ts`。
