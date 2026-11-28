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
