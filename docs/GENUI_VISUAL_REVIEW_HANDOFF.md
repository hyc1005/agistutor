# AGISTutor GenUI 视觉审阅与美学优化交接说明（供 GPT / 独立审阅）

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
