# 地球科学概论 · 开发交接与 Agent 构建前置说明

2026-12-17 · 课程 ID `earth` · 路由 `#/curriculum/earth`

本轮重构与多轮审阅修复已在本地 `main` 分支提交（尚未推送远端与部署）。工作区仍保留与本轮无关的未跟踪归档文件 `docs/archive/course-deck-redesign-brief.md` 与 `docs/archive/droplet-home-2026-12-13/`，未纳入提交。

## 1. 本轮最终交付范围

- **全课程视觉克制升级**：地概课程采用下划线章节导航、去外层卡片边框与阴影、精简自然教学文案，并适配桌面（1440px）、778×621 内置浏览器与 390px 手机及日夜双主题。所有覆写限定在 `[data-agent-course="earth"]` 作用域内，零污染其他课程。
- **01 外部圈层**：五模式切换（整体循环 / 大气 / 水 / 生物 / 岩石圈表层）与 3D 流域点选同步，全球水体储量口径为海洋 96.5% / 其他咸水 1% / 淡水 2.5%。
- **02 内部圈层**：3D 剖切地球 + 径向深度选择器（0 / 33 / 2891 / 5150 / 6371 km），古登堡面与外核展示横波消失证据。
- **03 岩浆与三大岩转化**：非线性岩石循环分支图 + 6 张 320×240 WebP 缩略图与高清 2× 放大标本预览，修正“岩浆岩直接变质”任务完成条件。
- **04 板块俯冲与动力**：
  - 全球地震带 3D 地球接入真实 **USGS 2025 全球 M≥5.0 地震目录（2,129 次）** 与 **Bird PB2002 全球板块边界（241 段）**，采用 `InstancedMesh`（3×3 构造×深度分桶）与 `LineSegments` 高性能渲染。
  - 按震源深度着色（浅源 `<70 km` 85.6% / 中源 `70–300 km` 11.8% / 深源 `≥300 km` 2.6%），支持 16 次 `M≥7.0` 脉动强震点击查看震中浮标；二级筛选收进 `<details>` 并支持一键重置筛选。
- **05 地质年代**：对齐 **ICS v2024/12**，13 张独立古环境画板（新增奥陶、志留、三叠、古近、新近 5 张经 Nano Banana 重绘以与原有 8 张博物志水粉线稿画风统一，并配套 768 / 1152px WebP 预览）；支持代总览与单纪切换、4,567 Ma 真实比例尺与持续时间动态计算。
- **06 章节自测与延伸图解**：重写 5 道自测题中文题干与解析；重构延伸图解「层序律与切割律」（[earth-visual-plates.tsx](../src/earth-visual-plates.tsx)），新增地质岩性花纹、深部岩浆房 → 岩脉切穿 → 古地表喷出熔岩层 → 侵蚀截断残影 → 水平覆层 4 幕交互与右侧“由老到新”排序面板。

## 2. Agent 构建就绪状态

所有 Agent 桥接接口均已完成前置加固，可直接进入 Stage 2 并排式（Split-Pane）Agent 构建：

- **上下文同步**（[earth-workbench.tsx](../src/earth-workbench.tsx)）：`setAgentActivity('earth', ...)` 完整上报 `chapterIdx`、`sphere`、`solarPower`、`layer`、`rockState`、`igneousMode`、`carbonateProtolith`、`plateScene`、`boundaryFilter`、`depthFilter`、`showBoundaries`、`subductionPct`、`selectedQuakeId`、`selectedQuakeSummary`、`eraId`、`quizAnsweredCount`、`quizWrongIds`。
- **生命周期清理**：离课卸载带 `getAgentContext().courseId === 'earth'` 守卫防跨课竞态；[CourseChapterDeck.tsx](../src/ui/CourseChapterDeck.tsx) 切章时同步清空 `activeMedia: null`。
- **Split-Pane 友好灯箱**：[earth-time-gallery.tsx](../src/earth-time-gallery.tsx) 与 [SpecimenPreview.tsx](../src/ui/SpecimenPreview.tsx) 均已统一使用 `createPortal`（无原生 `<dialog>` Top Layer `inert` 阻断问题），均通过 `setAgentActiveMedia` 与 `requestAgentAssist` 派发 `agis:agent-assist` 事件。

## 3. 验证记录

| 检查项 | 结果 |
|---|---|
| `VITE_BASE='/agistutor/' npm.cmd run build` | 通过（`tsc --noEmit && vite build`） |
| `npm.cmd test` | 118 / 118 通过（含 `tests/earth-seismic.test.mjs`） |
| `npm.cmd run test:earth` | 通过（双主题、零溢出、13 画板、Portal 灯箱、5 题自测、窄屏、WebGL 降级） |
| `npm.cmd run test:theme` | 通过（12 路由 × 日夜双主题） |
