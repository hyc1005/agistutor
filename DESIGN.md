# AGISTutor Frontend Design Spec (`DESIGN.md`)

> 融合 **Designed to Scale（触感交互工作台）**、**Emil Kowalski（设计工程微工艺）** 与 **Zachary Zhang（去 AI 套盒底线护栏）**，采用**清爽冷中性工作室色阶 + 宽松页边距 + 全按键立体触感 + 步骤/舞台严格双向同步**。

---

## 1. Materiality & Color System（清爽冷中性工作室色阶）
- **外壳与面板**：
  - 页面外壳：`#F4F6F8`（通透浅灰雾底，零泛黄、零灰绿）
  - 工作台面板：`#FFFFFF`（纯白主面，配 `1px solid #E2E8F0` 极细边框）
  - 绘图微网格：交互舞台底层铺设 `#DDE4EE` 极淡坐标点阵
- **文字与强调色**：
  - 主墨色：`#111827` / 次墨色：`#525D6E` / 辅助色：`#8892A2`
  - 单一主强调色：深青绿 `#0F766E`（`var(--accent)`），配清爽浅薄荷 `#E6F4F1` 用于激活态。

## 2. Page Margins & All-Button Tactile Depth（宽松页边距与全按键立体感）
- **宽松页边距**：桌面主容器锁定 `width: min(1060px, calc(100% - 112px))`（每侧至少 `56px` 呼吸区，宽屏约 `150px+`），顶栏与主内容左右严格齐平。
- **全按键立体触感**：所有可点击 `.button` 统一具备 `1.5px` 描边 + `0 2px 0` 硬质底影；按下 `:active` 时下压 `translateY(1.5px)` 并收拢底影；禁用态自动去阴影并降透明度。

## 3. Single Source of Truth Step Sync（步骤条、讲义与主视图双向同步）
- 所有交互课程中，`本课步骤` 时间轴、右侧 `上一步 / 下一步` 讲义栏与主视图内操作必须**严格双向联动**：在舞台内完成动作时自动推进步骤并点亮 `你将学到`；点击步骤条或上下步时平滑同步主视图状态且不丢弃已观测数据。

## 4. Typography & Copywriting Discipline（主题字体、13px 字号底线与文案分级）
- **科学制图主题字体栈**：正文字体 `"IBM Plex Sans", "PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei", system-ui, sans-serif`；数据/坐标/步骤编号 `"IBM Plex Mono", ui-monospace, Consolas, monospace` + `tabular-nums`。
- **13px 最小可读字号底线**：全站 UI 可读文字严格不低于 `13px`，正文 `14.5px–15px`，杜绝 `10px–12px` 蚂蚁字。
- **杜绝提示性小字**：不写教用户点击/拖拽的辅助提示语；让按钮与画布自解释。
- **文案克制分级**：
  - **非讲解页（首页 / 范例 / 自定义课程）**：高度克制，删去分区解释段落与装饰副标，单卡描述 ≤ 1 句。
  - **讲解页（交互课程）**：克制高效地教学，采用冷静准确的科学编辑体，每步 ≤ 2 句直击原理与关键量化指标。

## 5. Precision Obsidian Dark Mode（夜间模式色阶与后续课程铁律）
- 外壳 `#0C1116` / 面板 `#131A22` / 绘图底托 `#0F151C` / 细线 `#212C38`。
- 主文字 `#EDF2F7` / 次文字 `#94A3B8` / 强调色青绿 `#14B8A6` + 激活描边 `#2DD4BF`。
- 顶栏右侧一键切换并持久化至 `localStorage`，首屏 3D 点阵地球仪与进入后的 RustGIS 工作台均自动同步当前主题模式。
- **后续课程铁律**：所有新建或精修的课程舞台、SVG 图解与组件严禁写死 `#fff` 背景或深色文字，必须使用主题 CSS 变量并同时验收日间与夜间对比度。

---

## 6. Motion, Headless Primitives & Design Engineering Craft（微工艺与无障碍护栏）
> 吸收 `emilkowalski/skills`（`emil-design-eng`、`animation-performance`）与 `vercel-labs/agent-skills`（`web-design-guidelines`）核心规范：
- **GPU 合成优先**：严禁在高频交互组件上对 `width` / `height` / `padding` 做 CSS 过渡；统一使用 `transform`、`opacity` 与 `var(--ease-emil)`（`cubic-bezier(0.23, 1, 0.32, 1)`）。
- **触感与触屏隔离**：所有 `:hover` 视觉变化限制在 `@media (hover: hover) and (pointer: fine)` 内；按键 `:active` 保持 `translateY(1.5px) scale(0.985)` 的 100ms 干脆按压反馈。
- **Headless 原语优先**：Tooltip（`UiTooltip`）、折叠面板（`UiDisclosure`）、带共享指示条的选项卡（`TactileTabs`）统一基于 `@base-ui/react` + `motion` 封装，保证键盘焦点与 WAI-ARIA 语义；非阻塞瞬态反馈（导入/导出/保存）使用 `sonner` Toast，不滥用于直接操纵动作。
- **唯一滑条范式（`<TactileSlider>`）**：全站所有数值/参数调节滑条统一使用 `<TactileSlider>`（[TactileSlider.tsx](file:///c:/testfileplace/ai_repo/agistutor/agistutor/src/ui/TactileSlider.tsx)），禁用浏览器原生圆点 `<input type="range">`；采用无圆点精密游标槽（GPU `scaleX` 柔和填充 + 2px 竖直游标线 + 槽内左标签/右等宽读数 + 双极零点刻度 + `touch-action: pan-y`），步进优先细化为 `1`（或 `0.1`），并在 3D/画布渲染层配合阻尼插值（lerp）消除滞涩跳变。
- **减弱动态效果兜底**：所有新增 CSS 过渡与循环动效必须响应 `@media (prefers-reduced-motion: reduce)`，教学 SVG 动画统一走 `src/motion.ts` 的 `MotionClock`。
- **新课标准接入范式（`<CourseChapterDeck>` 三区契约）**：所有新建或精修的交互课程统一使用 `<CourseChapterDeck>`（单一固定高度 `540px` 工作台，内部零套盒），并严格遵循三区槽位契约：
  1. **左区 `canvas`**：仅放可视化画布与直接操纵（3D 模型、SVG 地图/示意）；
  2. **右区 `readout`**：按「强调色问题行 → `h3` 结论标题 → 1 句核心结论 → 实时读数 → 本节专属控件（滑条 / 分段芯片 / 切换）」排布，强制 `align-self: start` 与固定预留高度槽位防抖动；
  3. **底栏 `footer`**：**只放翻页（`← 上一节 / 下一节 →`）与实操入口**，禁止塞入各节专属操作控件。
  参数滑条统一使用 `<TactileSlider>`、自测题统一使用 `<ExercismQuiz>`（[ExercismQuiz.tsx](file:///c:/testfileplace/ai_repo/agistutor/agistutor/src/ui/ExercismQuiz.tsx)）单题专注流范式，通过 `React.lazy()` 按路由懒加载，专属样式独立存放于 `src/styles/stage-<id>.css` 并由对应舞台组件自行引入，上线前运行 `npm run test:theme` 通过日/夜间双主题巡检。

---

## 7. Bilingual Localization Workflow（双语开发铁律：先中文、后英文）
> [!IMPORTANT]
> **后续所有新任务（包括新课程设计、旗舰交互舞台、功能模块与文案改版）必须严格遵守以下顺序：**
> 1. **只先准备中文版**：开发阶段仅实现完整、准确的中文文案与交互体验，**不要**提前自行编写未经用户审阅的英文版。
> 2. **经用户确认后再补英文版**：待用户亲自验收中文版、确认逻辑与教学文案无误并明确批准后，再统一补齐对应英文版并接入 `src/i18n.ts`。
> 3. **双语一致性底线**：英文版必须使用标准 GIS 学术与工程术语（如 *Semivariogram / Nugget / Sill / Range*、*Spatial Autocorrelation*、*Coordinate Reference System*），并同步通过日/夜间双主题及中/英文布局巡检（防英文长词撑破按钮或节点）。
