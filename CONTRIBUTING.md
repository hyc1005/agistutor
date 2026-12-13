# 参与 AGISTutor 贡献指南

感谢关注 **AGISTutor**。AGISTutor 是一个纯前端静态 GIS 交互学习应用（`React 19` + `TypeScript` + `Vite 8`），在浏览器内提供 14 门系统化 GIS 课程与内嵌 RustGIS WASM 实操工作台，通过 GitHub Actions 自动部署至 GitHub Pages（`/agistutor/`）。

开始改动前，建议先阅读 [README.md](README.md) 了解项目全貌，以及前端规范 [DESIGN.md](DESIGN.md)。

> [!IMPORTANT]
> **许可与数据边界说明**
> - **仓库许可**：AGISTutor 当前处于课程体系打磨期，自有代码**尚未最终选定开源许可证**。欢迎随时提交 Issue、教学反馈与小范围修正；在发起大型功能 PR 或在外部复用/分发代码前，请先通过 [GitHub Issues](https://github.com/hyc1005/agistutor/issues) 与维护者确认贡献意向与后续许可安排。
> - **第三方引擎边界**：`public/rustgis/` 为固定版本 [RustGIS](https://github.com/opengeos/RustGIS) 预编译 WASM 包（Apache-2.0，见 [provenance.json](public/rustgis/provenance.json) 与 [LICENSE.txt](public/rustgis/LICENSE.txt)），请勿手工修改预编译产物；RustGIS 底层问题请直接向其上游仓库反馈。
> - **地理数据合规**：新增教学数据须注明合法来源与授权协议（参考校园数据 © OpenStreetMap contributors ODbL、Landsat 影像归属 USGS、合成案例位于 `public/data/author-exercises/`），**严禁**上传涉密、未授权或含个人隐私的高精度坐标数据。

---

## 1. 参与方式与 Issue 反馈

无论是否编写代码，你都可以通过以下方式参与改进：

- **提交 Bug 报告**：在 [GitHub Issues](https://github.com/hyc1005/agistutor/issues) 注明复现路由（如 `#/curriculum/earth`）、浏览器与系统版本、当前主题（Light / Dark）与语言、控制台报错及复现步骤/截图。
- **课程与教学建议**：提出 GIS 概念或公式勘误、学生高频困惑点、交互可视化点子或实操案例建议，写明对应课程 ID（共 14 门，见 [src/curriculum.ts](src/curriculum.ts)）。
- **课程手册编写与校对**：在 [docs/handbook/](docs/handbook/README.md) 编写或完善符合 8 段 Schema 的课程手册，并维护跨课程术语表 [docs/handbook/GLOSSARY.md](docs/handbook/GLOSSARY.md)。
- **代码与测试贡献**：精修课程交互工作台、补充单元测试/属性不变量测试、完善 Playwright 浏览器回归或双语本地化对齐。

---

## 2. 本地开发环境

### 环境要求

- **Node.js 22+**（与 [.github/workflows/deploy.yml](.github/workflows/deploy.yml) CI 一致；单元测试依赖 Node 原生 TypeScript 执行）
- **npm**（仓库锁定 `package-lock.json`，CI 使用 `npm ci`，请勿提交其他包管理器锁文件）
- **Chromium 内核浏览器**（仅运行 Playwright 测试时需要；`tests/helpers.mjs` 默认以 `channel: 'msedge'` 并开启 `--use-angle=swiftshader --enable-webgl` 启动）
- **Python 3（可选）**：仅在重新生成校园 OSM 数据（`scripts/prepare-campus.py`）或 Landsat 影像（`scripts/landsat-tools.py`，需 `numpy`、`Pillow`、`tifffile`）时需要

### Fork、克隆与启动

```bash
# 1. 先在 GitHub Fork 本仓库，再克隆你的 Fork
git clone https://github.com/<your-username>/agistutor.git
cd agistutor
git remote add upstream https://github.com/hyc1005/agistutor.git

# 2. 安装依赖并启动本地服务（与浏览器测试默认端口一致）
npm ci
npm run dev -- --port 5183 --strictPort
```

浏览器打开 `http://127.0.0.1:5183/`。

> [!TIP]
> 直接运行 `npm run dev` 默认监听 `5173`，而 Playwright 测试默认连接 `http://127.0.0.1:5183`。如需指定其他端口，请设置环境变量 `DEMO_URL`：
> - Bash：`DEMO_URL=http://127.0.0.1:5173 npm run test:theme`
> - PowerShell：`$env:DEMO_URL='http://127.0.0.1:5173'; npm run test:theme`

---

## 3. 仓库结构速览

```text
src/
  main.tsx                 Hash 路由、顶栏、主题/语言切换与路由级 React.lazy() 入口
  curriculum.ts            14 门课程元数据、4 阶段、4 大能力域与先修 DAG 注册表
  curriculum-detail.tsx    课程详情装配页与各交互工作台懒加载挂载点
  achievements.ts          16 枚测绘检定印章总库与交互解锁信号
  progress-store.ts        localStorage 进度持久化、导入/导出与自定义课程命名空间隔离
  i18n.ts                  中英文状态管理（agistutor:locale）与 pickText()
  i18n-curriculum.ts       课程、阶段、案例与印章的英文映射字典
  base-url.ts              assetUrl() 静态资源路径工具（兼容 / 与 /agistutor/ 子路径）
  motion.ts                教学 SVG 动画时钟 MotionClock（响应 prefers-reduced-motion）
  ui/                      统一原语（CourseChapterDeck、TactileSlider、ExercismQuiz、StageShell、Base UI 封装）
  styles/                  模块化 CSS（src/style.css 维护层叠顺序；课程专属样式为 stage-<id>.css）
docs/handbook/             14 门课程结构化手册（README.md、SCHEMA.md、GLOSSARY.md、NN-<courseId>.md）
public/rustgis/            固定版本 RustGIS WASM 发行包、SHA-256 清单与许可证
public/data/               校园 GeoJSON、Landsat 影像、合成教学数据与 96 张 v4 EPSG 典藏底图
scripts/                   可复现数据准备脚本（prepare-campus.py、landsat-tools.py）
tests/                     node:test 单元测试与 Playwright 浏览器回归脚本
.github/workflows/         PR 自动验证 CI（ci.yml）与 GitHub Pages 部署工作流（deploy.yml）
.coderabbit.yaml           CodeRabbit 自动 PR 审阅配置（辅助提醒，非强制合入门禁）
```

---

## 4. 设计与工程红线

所有界面、交互与文案改动均须遵守 [DESIGN.md](DESIGN.md)，以下为评审重点：

- **统一交互原语**：
  - 交互课程统一使用 `<CourseChapterDeck>`（`src/ui/CourseChapterDeck.tsx`，固定高度单屏三区工作台、内部零套盒）：左区 `canvas` 仅放可视化画布；右区 `readout` 按「问题行 → 结论标题 → 核心结论 → 读数 → 本节专属控件」排布；底栏 `footer` 仅放翻页与实操入口（历史 `controls` 槽位已弃用）。
  - 参数滑条统一使用 `<TactileSlider>`（`src/ui/TactileSlider.tsx`），禁用原生 `<input type="range">`；自测题统一使用 `<ExercismQuiz>`（`src/ui/ExercismQuiz.tsx`）；Tooltip / 折叠 / Tabs 复用 `src/ui/` Headless 封装，非阻塞提示使用 `sonner`。
- **双主题与排版无障碍**：
  - 严禁硬编码 `#fff` 背景或深色文字，组件与 SVG 必须使用 `src/styles/base.css` / `src/styles/dark-mode.css` 主题变量，同时验证 **Light Studio** 与 **Precision Obsidian Dark** 对比度。
  - 全站可读文字不低于 `13px`，数值与坐标采用等宽字体与 `tabular-nums`。
  - 高频过渡仅使用 `transform` / `opacity`，`:hover` 限定在 `@media (hover: hover) and (pointer: fine)` 内，新增动效须响应 `@media (prefers-reduced-motion: reduce)`（教学 SVG 走 `MotionClock`）。
  - 文案保持冷静准确的科学编辑体，避免教用户「点击/拖拽」的提示性小字和空泛套话。
- **架构与兼容性**：
  - 引用 `public/` 静态资源必须经过 `assetUrl()`（`src/base-url.ts`），确保 GitHub Pages `/agistutor/` 子路径下不 404。
  - 较重的可视化工作台在 `src/curriculum-detail.tsx` 或 `src/main.tsx` 中通过 `React.lazy()` 懒加载。
  - 保持纯前端零后端，不破坏既有 `localStorage` 键名与结构；自定义课程完成态与官方掌握度分母保持隔离。
  - RustGIS 实操的 `checkStep` 校验须抽离为纯函数并附带真实 WASM 序列化样本单测（参考 `src/projection-check.ts` 与 `tests/projection-check.test.mjs`）。
- **双语开发顺序（Chinese-First，见 [DESIGN.md](DESIGN.md) 第 7 节）**：
  - 新功能、新课程与文案改版**先完成中文版**，待审阅确认后再补齐英文版并接入 `src/i18n.ts` / `src/i18n-curriculum.ts`；英文术语对齐 [docs/handbook/GLOSSARY.md](docs/handbook/GLOSSARY.md)。
  - 若增改 `src/curriculum.ts` 的课程目标数量、阶段、案例或印章，须同步维护 `src/i18n-curriculum.ts` 以通过 `tests/i18n.test.mjs`。

---

## 5. 典型贡献工作流

- **新增或精修交互课程**：核对 `src/curriculum.ts` 元数据（主干固定 14 门且先修图无环，受 `tests/curriculum.test.mjs` 校验）→ 按三区契约编写工作台组件与 `src/styles/stage-<id>.css` → 在 `src/curriculum-detail.tsx` 懒加载挂载 → 如含新印章或交互信号则同步 `src/achievements.ts` 与 `tests/progress-achievements.test.mjs` → 落一份手册底稿。
- **编写或校对课程手册**：严格遵循 [docs/handbook/SCHEMA.md](docs/handbook/SCHEMA.md)（命名 `docs/handbook/NN-<courseId>.md`、13 项 YAML Frontmatter、固定 8 个二级标题、唯一 `### [<courseId>-NN]` 锚点、第 6 节不少于 6 组 `### Q1：` 问答种子）→ 跨课程术语登记至 [docs/handbook/GLOSSARY.md](docs/handbook/GLOSSARY.md) 并更新 [docs/handbook/README.md](docs/handbook/README.md) → 运行 `npm test` 通过 `tests/handbook.test.mjs`。
- **算法模块、建课器与教学数据**：空间/数学纯算法改动须在 `tests/property-invariants.test.mjs` 或对应单测补充不变量校验；教学 GeoJSON 须为 WGS84、单图层几何类型一致且具备唯一 `id`（受 `tests/feature-id.test.mjs` 与 `tests/exercise-data.test.mjs` 校验）。

> [!NOTE]
> 新增 `tests/<name>.test.mjs` 单元测试文件时，务必同步加入 `package.json` 的 `"test"` 脚本列表，否则 `npm test` 与 CI 不会执行该文件。

---

## 6. 测试与提交前验收

### 基础构建与单元测试（所有代码与手册 PR 必跑）

面向 `main` 的每个 PR 都会由 [.github/workflows/ci.yml](.github/workflows/ci.yml) 自动执行以下检查（与 [.github/workflows/deploy.yml](.github/workflows/deploy.yml) 保持一致）：

```bash
npm run build   # TypeScript 严格类型检查 (tsc --noEmit) + Vite 生产构建
npm test        # 运行全部 node:test 单元测试
```

涉及静态资源或路由改动时，建议额外验证 GitHub Pages 子路径构建：

```bash
# Bash
VITE_BASE=/agistutor/ npm run build

# PowerShell
$env:VITE_BASE='/agistutor/'; npm run build
```

### 双主题与 Playwright 浏览器回归（涉及 UI / 样式 / 舞台改动时必跑）

在一个终端启动 `npm run dev -- --port 5183 --strictPort`，再在另一终端执行：

```bash
npm run test:theme      # 12 路由 × 日/夜间双主题巡检（校验横向溢出、暗色背景与 0 报错）
npm run test:browser    # 完整 Playwright 浏览器回归套件
```

<details>
<summary><b>按模块运行单项浏览器测试（点击展开）</b></summary>

| 命令 | 覆盖范围 |
| :--- | :--- |
| `npm run test:curriculum` | 课程路线图与详情页回归 |
| `npm run test:study` | 课程学习流程回归 |
| `npm run test:lessons` | 内置案例讲解与实操回归 |
| `npm run test:editor` | 4 步自定义建课编辑器回归 |
| `npm run test:exercise` | 自定义练习数据导入与关卡回归 |
| `npm run test:queries` / `npm run test:custom-query` | 属性查询与自定义查询校验 |
| `npm run test:cartography` | 制图整饰工作台回归 |
| `npm run test:e2e` / `npm run test:review` | 场景地图与历史回归项 |
| `node tests/home-p0-browser.mjs` | 首页布局、减动与移动端护栏巡检 |

> 浏览器测试截图写入 `.verification/`（已被 `.gitignore` 忽略），请勿提交临时验证产物。

</details>

---

## 7. 分支、Commit 与 PR 规范

- **分支命名**：从最新 `main` 切出单主题分支，例如 `feat/survey-deck`、`fix/dark-contrast`、`docs/handbook-02-survey`。
- **提交信息**：遵循 **Conventional Commits**（`<type>(<scope>): <简洁描述>`）：
  - 常用 `type`：`feat`、`fix`、`refactor`、`docs`、`test`、`style`、`chore`
  - 常用 `scope`：`home`、`deck`、`earth`、`survey`、`ui`、`courses`、`archive`、`handbook`、`readme`、`deploy`
  - 示例：`feat(survey): align leveling workbench with three-zone deck contract`
- **AI 辅助贡献说明**：可以使用 AI 工具辅助编码或文档整理，但提交者须自行核验 GIS 专业概念、代码逻辑、双主题实机效果与文案风格，不提交未经验证的生成内容。
- **PR 自动验证与审阅机制**：
  - **CI 门禁**：向 `main` 发起 PR 后，[.github/workflows/ci.yml](.github/workflows/ci.yml) 会自动运行 `VITE_BASE=/agistutor/ npm run build && npm test`，构建与全部单测通过后方可合入。
  - **CodeRabbit 辅助审阅**：非 Draft PR 会由 CodeRabbit 按 [.coderabbit.yaml](.coderabbit.yaml) 自动给出中文审阅建议（重点检查子路径资源、双主题变量、13px 底线与手册 Schema）。CodeRabbit 仅作辅助提示（`request_changes_workflow: false`），不作为硬性合入门禁，如遇到误报或风格偏好建议可在评论中说明理由并由维护者最终拍板。

### PR 提交前检查清单

- [ ] 单个 PR 聚焦单一明确目标；涉及课程路线或架构调整已先在 Issue 讨论。
- [ ] `npm run build`（含 `tsc --noEmit`）与 `npm test` 全部通过。
- [ ] UI / 交互改动已通过 `npm run test:theme`（日/夜双主题 0 报错、无横向溢出），并在 PR 描述中附关键页面截图。
- [ ] 新增静态资源路径已通过 `assetUrl()` 封装，兼容 `/agistutor/` 子路径部署。
- [ ] 未提交无关锁文件、`public/rustgis/` 预编译改动或临时验证产物。
