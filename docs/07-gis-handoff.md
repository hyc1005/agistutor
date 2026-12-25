# 地理信息系统原理 · 开发交接说明

2026-12-25 · 课程 ID `gis` · 路由 `#/curriculum/gis` · 分支 `feat/gis-principles`

## 1. 本轮交付范围

- **6 节工作台**（`src/gis-workbench.tsx` + `src/styles/stage-gis.css`）：01 组成与空间数据 → 02 矢量 → 03 栅格 → 04 空间查询 → 05 图层叠加 → 06 章节自测。
- **自测**（`src/gis-quiz.ts`）：5 题与 01–05 一对应，`onReviewChapter` 回看。
- **延伸图解**（`src/gis-visual-plates.tsx`）：`VectorAttrPlate`、`QueryOverlayPlate`，经 `visual-cards.tsx` 的 `gis` 条目挂载为 `<EditorialPlate>`。
- **手册** `docs/handbook/07-gis.md`，并更新 handbook README / GLOSSARY。
- **保留案例**：`#/lab/building-area` / `#/learn/building-area` 仍可用；工作台 `practiceHref` 与页内链接指向该实操。
- **未改**：`public/rustgis/`、仓库内 `.whl`、`D:\github\agistutor` 与 `D:\github\agistutor-notebook`。

## 2. 接入点

- `curriculum-detail.tsx`：`id === 'gis'` 懒加载 `GisWorkbench`；不再走原 ConceptGuide 主舞台（概念速查折叠仍保留）。
- Agent：`setAgentActivity('gis', …)` 上报章节与交互状态；卸载时按 `courseId === 'gis'` 清理。

## 3. 验证记录

| 检查项 | 结果 |
|---|---|
| `npm.cmd run build` | 通过（`tsc --noEmit && vite build`） |
| `VITE_BASE=/agistutor/ npm.cmd run build` | 通过 |
| `npm.cmd test` | 127 / 127 通过 |
| `DEMO_URL=http://127.0.0.1:5174 npm.cmd run test:gis` | 通过（01–05 双栏高度差 0px、2 张延伸图解齐平、日夜与 390 窄屏） |
| `DEMO_URL=http://127.0.0.1:5174 npm.cmd run test:theme` | 通过（12 路由 × 日夜双主题） |

本地开发：`http://127.0.0.1:5174/#/curriculum/gis`
