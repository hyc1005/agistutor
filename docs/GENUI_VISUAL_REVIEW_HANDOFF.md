# AGISTutor GenUI 视觉审阅与美学优化交接说明（供 GPT / 独立审阅）

> **日期**：2026-12-26  
> **分支**：`feat/gis-components`（最新提交 `b724a68`）  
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

## 二、当前已做工作与坦诚的残余丑点（请重点审阅）

### 已完成基线（详见 [GENUI_ITERATION_LOG.md](GENUI_ITERATION_LOG.md)）
- 撤下 `concept_flow_card` 默认路由，前置“默认纯文字、宁缺毋滥”提示词；
- 为 L2 离线沙箱内置双主题矿物渐变（`#agis-grad-*`）与 5 套地质岩性 `<pattern>`（砂岩/页岩/灰岩/花岗岩/泥炭），修复暗黑模式 iframe 白底问题；
- 卡片外壳去重、中文正文与等宽数字分轨、修复 `TactileSlider` 160px 异常拉伸 Bug、表格去外框、底栏 2 行截断、凹多边形 `F1` 标注避让。

### 仍然觉得“不够高级 / 还有些丑”的真实痛点（重点攻坚）
1. **366px 窄栏顶部控件区偏碎、抢主图风头**：部分 L1.5 实验室（如 `raster_grid_inspector`、`spectral_band_lab`、`spatial_geometry_lab`）在图形上方或下方仍堆了 2–3 排切换胶囊（模式 + 预设 + 参数），视觉重心被按钮分散，不够像“一眼看到主图的教科书插图”。
2. **SVG 图形本身的审美精细度不足**：
   - L1.5 几个手写 SVG（光谱曲线、GNSS 星空图、地形剖面、PostGIS 几何过滤、D8 栅格）虽然数值精准，但配色、线宽层级、坐标轴留白、图例融合度仍偏“工程工具/前端 Demo”，缺少自然史版画或现代极简信息图（如 Stripe / Cuvii / 科学出版插图）的精致感；
   - L2 自由 SVG（如背斜/向斜剖面、石炭纪碳氧循环）虽已有岩性肌理与 `<clipPath>` 裁切，但构图比例、图例排布、按钮与画布的融合度、以及自然元素（树冠/地形/流体边界）的造型仍显生硬。
3. **卡片顶栏与底栏存在感仍略强**：顶栏在 366px 窄栏中经常折成两行（标题一行、`复位 / 放大原图` 另起一行），占去较多垂直高度；底栏「2 行截断摘要 + 按当前状态追问」与上方主图仍有轻微割裂感。

---

## 三、核心代码文件清单（按审阅优先级排序）

### 1. 卡片外壳与全局排版样式
- `src/agent/ui/gis-widget-card.css` — L1 / L1.5 / L2 共用的卡片外壳、顶栏、底栏与按钮样式
- `src/agent/ui/gis-primitive-card.css` — L1.5 原语主体布局、指标区、表格、滑条约束与双主题色板
- `src/agent/ui/GisPrimitiveCard.tsx` — L1.5 卡片外壳（顶栏按钮、底栏追问、休眠与放大弹窗）
- `src/agent/ui/GisDiagramCard.tsx` — L2 沙箱卡片外壳（查看源码、放大原图、暗黑热推送）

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
