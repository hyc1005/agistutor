# AGISTutor GenUI 出版级视觉与可读性迭代日志（`feat/gis-components`）

> **首期六轮目标**：围绕「极简高级感（Cuvii Typography）+ 真正帮助理解」，仅在 GenUI 白名单目录内完成最多 6 轮高质量迭代，0 在线模型额度、不触碰 RustGIS/主项目制图线、每轮独立提交与截图自审。

---

## 第 1 轮（2026-12-26 01:15）— L2 沙箱出版级 SVG 矿物渐变与地质肌理底座

- **修改文件（均在白名单内）**：
  - [src/agent/gis-diagrams/assemble-gis-document.ts](../src/agent/gis-diagrams/assemble-gis-document.ts)
  - [src/agent/gis-diagrams/guidelines.ts](../src/agent/gis-diagrams/guidelines.ts)
- **解决的具体问题**：
  - 消除 L2 自由 SVG 只能用生硬平涂色块与刺眼原色画地学插图的结构性天花板。
- **核心改动**：
  - 在离线沙箱文档中内置零依赖、CSS 变量驱动、日/夜自动热切换的 `<defs>` 资产库：
    - 6 套自然史低饱和矿物渐变（`#agis-grad-teal / slate / ochre / cobalt / moss / terracotta`）；
    - 4 套物理流体/煤层渐变（`#agis-grad-gas / oil / water / coal`），替代高饱和原色块；
    - 5 套透明地质岩性 `<pattern>` 肌理（`#agis-pat-sandstone` 砂岩点纹、`#agis-pat-shale` 页岩层理、`#agis-pat-limestone` 灰岩砖纹、`#agis-pat-granite` 花岗岩基底、`#agis-pat-peat` 泥炭有机纹）；
    - 2 套极简箭头 marker（`#agis-arrow` / `#agis-arrow-accent`）。
  - 在 `guidelines.ts` 补齐简洁调用规范。
- **门禁结果**：`npm run build` 通过；`npm run test:studio`（127/127）通过。
- **下轮目标**：用新肌理与矿物渐变底座重绘「背斜与向斜（含油气水与侵蚀倒置）」与「石炭纪高氧成煤碳氧循环」两张 L2 示例，Playwright 截日/夜双主题图并读图自审。

---

## 第 2 轮（2026-12-26 01:17）— L2 岩性肌理实测（背斜向斜 + 石炭纪成煤）与像素自审

- **修改文件（均在白名单内）**：
  - [src/agent/gis-diagrams/guidelines.ts](../src/agent/gis-diagrams/guidelines.ts)
  - [src/agent/ui/gis-widget-card.css](../src/agent/ui/gis-widget-card.css)
- **解决的具体问题**：
  - 用第 1 轮新建的矿物渐变与岩性 `<pattern>`（页岩层理、砂岩点纹、灰岩砖纹、泥炭有机纹）实机重绘「背斜与向斜岩层剖面（含油气水与侵蚀倒置）」及「石炭纪高氧成煤碳氧循环」，在 366px 课程抽屉中抓取日/夜 5 张截图并逐像素自审。
- **自审发现与修正**：
  - 背斜/向斜剖面在叠加页岩/砂岩/灰岩肌理与低饱和油气水渐变后，已完全摆脱平涂简笔画感，暗黑模式无缝融合；
  - 石炭纪碳氧循环图暴露出弧线与副标题间距不足（文字轻微压线），已在 `guidelines.ts` 补入「文字与曲线/箭头/标注保持 ≥ 14px 净距，严禁压线或互撞」硬规范；
  - 统一 `.gis-diagram-body` 内边距为 `12px 16px`，与顶栏/底栏对齐。
- **截图证据**：`r2_fold_init_light.png`、`r2_fold_erod_light.png`、`r2_fold_erod_dark.png`、`r2_coal_light.png`、`r2_coal_dark.png`（存于会话 artifact 目录）。
- **门禁结果**：`npm run build` 与 `npm test`（133/133）通过。
- **下轮目标**：进入第 3 轮，截图自审并精修 `spectral_band_lab`、`choropleth_classifier`、`profile_cross_section` 三个 L1.5 实验室在 366px 窄栏与暗黑模式下的排版与留白。

---

## 第 3 轮（2026-12-26 01:18）— L1.5 首批实验室窄栏精修（`spectral_band_lab`、`choropleth_classifier`、`profile_cross_section`）

- **修改文件（均在白名单内）**：
  - [src/agent/ui/gis-primitive-card.css](../src/agent/ui/gis-primitive-card.css)
  - [src/agent/ui/gis-widget-card.css](../src/agent/ui/gis-widget-card.css)
  - [src/agent/ui/GisPrimitiveCard.tsx](../src/agent/ui/GisPrimitiveCard.tsx)
- **自审发现与解决的具体问题**：
  1. **窄栏表格断字与外框沉重**：366px 下 `spectral_band_lab` 表格第一列「健康植被 / 干燥裸土」被挤成两行断字且外层带粗边框；改为无外框极简水平细线表 + 首尾列 `white-space: nowrap` + 透明极简表头。
  2. **三指标孤儿换行**：`profile_cross_section` 3 个核心指标（净空 / 爬升 / 坡度）在 366px 下第 3 项被挤到第二行孤立；将 `.gis-prim-metrics` 最小列宽收至 `92px`，3 项指标齐平排成一行，视觉更干练并省出 ~56px 高度。
  3. **底栏摘要文字墙**：未传短 `caption` 时底栏把 5 行技术摘要全量铺开，与主图重复；对 `.gis-widget-caption` 做 2 行优雅截断并保留 `title` 完整悬浮提示，底栏恢复呼吸感。
- **截图证据**：`audit_profile_cross_section_light.png`、`audit_profile_cross_section_dark.png`、`audit_spectral_band_lab_light.png`、`audit_choropleth_classifier_light.png`（重截复核通过）。
- **门禁结果**：`npm run build` 与 `npm test`（133/133）通过。
- **下轮目标**：进入第 4 轮，截图自审并精修 `survey_gnss_geometry` 与 `raster_grid_inspector` 两个实验室。

---

## 第 4 轮（2026-12-26 01:21）— L1.5 第二批实验室窄栏精修（`survey_gnss_geometry`、`raster_grid_inspector`）

- **修改文件（均在白名单内）**：
  - [src/agent/ui/gis-primitive-card.css](../src/agent/ui/gis-primitive-card.css)
- **自审发现与解决的重大视觉缺陷**：
  - **滑块高度异常拉伸 Bug**：在 366px 窄栏中，`survey_gnss_geometry` 与 `raster_grid_inspector` 内的 `.tactile-slider` 被拉伸为 ~160px 高的巨大方块（3 个滑块占满 480px，把 GNSS 星空图直接顶出首屏）。
  - **修复**：在 `.gis-prim-body .tactile-slider` 施加 `flex: 0 0 auto; height: 40px; min-height: 40px; max-height: 42px;`，彻底锁定 40px 精密刻度滑条高度。
- **重截复核结果**：
  - `audit_survey_gnss_geometry_light.png`：GNSS 星空交会图 + 3 个构型预设 + 3 条 40px 滑条 + 3 项指标一屏完整呈现，清爽高级；
  - `audit_raster_grid_inspector_light.png`：7×7 D8 流向格网 + 40px 阈值滑条 + 焦点指标一屏完整呈现。
- **门禁结果**：`npm run build` 与 `npm test`（133/133）通过。
- **下轮目标**：进入第 5 轮，截图自审并精修最后两个实验室：`spatial_geometry_lab` 与 `spatial_structure_stepper`。

---

## 第 5 轮（2026-12-26 01:22）— L1.5 第三批实验室窄栏精修（`spatial_geometry_lab`、`spatial_structure_stepper`）

- **修改文件（均在白名单内）**：
  - [src/agent/ui/primitives/SpatialGeometryPrimitive.tsx](../src/agent/ui/primitives/SpatialGeometryPrimitive.tsx)
  - [src/agent/ui/gis-primitive-card.css](../src/agent/ui/gis-primitive-card.css)
- **自审发现与解决的具体问题**：
  1. **凹多边形标签错位压字**：`spatial_geometry_lab` 的 PostGIS 两阶段过滤图中，L 型建筑 `F1` 的标注原按外包框中心放置，导致 `F1` 落进凹角空白区并压在蓝色 `查询 Q` 框内；已将 `F1` 标注移入其左上实心楼翼内，清晰区分「要素本体」与「外包框假阳性」。
  2. **SQL 代码块去外框统一质感**：将 `.gis-prim-code` 改为无硬边框柔和底面（`color-mix(in srgb, var(--gp-ink) 3.5%, transparent)`），与卡片其余区域的极简层次一致。
  3. **`spatial_structure_stepper` 自审确认**：Dijkstra 路网图与无外框距离表在 366px 日/夜双主题下层次清晰、零溢出。
- **截图证据**：`audit_spatial_geometry_lab_light.png`、`audit_spatial_geometry_lab_dark.png`、`audit_spatial_structure_stepper_light.png`、`audit_spatial_structure_stepper_dark.png`。
- **门禁结果**：`npm run build` 与 `npm test`（133/133）通过。
- **下轮目标**：进入第 6 轮（终轮），运行全套 5 项离线门禁总回归并生成最终视觉对比汇总 artifact。

---

## 第 6 轮（2026-12-26 01:24）— 全套 5 项离线门禁总回归与最终视觉汇总

- **修改文件（均在白名单内）**：
  - [docs/GENUI_ITERATION_LOG.md](GENUI_ITERATION_LOG.md)
- **复核确认**：
  - 重截 `audit_spatial_geometry_lab_light.png` 确认 `F1` 标注已精准落入 L 型红色楼翼内部，与 `查询 Q` 零重叠，SQL 代码块柔和无硬框。
- **全套 5 项离线门禁总回归（0 报错全绿，总耗时 38s）**：
  - `npm run build`（`tsc --noEmit && vite build`）：**通过**
  - `npm run test:studio`：**127 / 127 通过**
  - `npm test`：**133 / 133 通过**
  - `npm run test:primitives`：**通过**（8 原语 × 窄/宽屏 × 日/夜双主题 + 本地 KB fail-closed）
  - `npm run test:widgets`：**通过**（4 个 L1 图示 + L2 离线沙箱暗黑热切换与安全追问）
- **白名单审计**：全部 6 轮提交严格限定在 GenUI 白名单目录内，未触碰任何 `src/studio/`、`public/rustgis/`、`src/earth-*.tsx` 或主项目制图线文件，未合并 `main`，未 `push`。
- **最终视觉汇总**：见会话 artifact `genui_final_gallery.md`。

---

## 第二期 · P0–P3 视觉重构（2026-12-26）

基线为 `eb4369f`。首期六轮保留作历史记录。本期先用地形通视和光谱建立样板，再推广到七个实验室及 L2 外壳。四轮分别验收，合并为一次分支提交。

### 四轮决策与自审

| 轮次 | 读图障碍 | 处理与复核 |
| --- | --- | --- |
| P0 | SVG 随窄栏缩小，声明字号达标但屏显低至 9.78px。最短路图示第 3/7 步时，摘要显示 2/6 | PlotSvg 根据显示变换补偿字号，调整双主题对比度。注册表摘要统一从 1 计数，核对前后步进及追问摘要 |
| P1 | 复位和放大挤到第二行，底栏重复解释主图 | GisCardTools 统一图标与可访问名称，底栏保留证据类型、详情和追问。样板顶栏 85 → 46px，底栏 62 → 42px。核对复位、放大、Esc 和追问仅预填 |
| P2 | 光谱先出现多排选项，曲线在卡顶以下 342px 才开始 | 图例显示当前对象，按需更换。PlotChoice 承载模式选择，参数、SQL 和明细按需展开。保留 TactileSlider，回测增减地物、切换指数与复位 |
| P3 | 线条权重相近，难以区分有效信息与辅助几何 | 剖面直标遮挡点，光谱对齐波段与表格。D8 用方向箭头，PostGIS 分清候选和精筛，最短路突出当前边，GNSS 等比例绘制误差轴并加标尺，分级色带衔接直方图与地图。L2 更新内置字号与构图指引 |

### 366px 卡宽的前后对照

本地 Edge + Playwright 模拟工具返回，逐轮截取日夜两套图并读图。下表使用同一默认样本、未展开明细的 CSS 像素值。图起点为卡顶到首个主图 SVG 顶边的距离。高度减少包含信息折叠的收益，不能代表全部展开后的高度。

| 样本 | 图起点（基线 → P3） | 卡高（基线 → P3） |
| --- | ---: | ---: |
| 地形通视 | 182 → 97 | 601 → 538 |
| 光谱曲线 | 342 → 95 | 991 → 597 |
| D8 流向 | 262 → 97 | 827 → 622 |
| PostGIS 精筛 | 188 → 97 | 916 → 686 |
| Dijkstra | 270 → 97 | 887 → 508 |
| GNSS 均匀四星 | 188 → 97 | 855 → 710 |
| 分级设色 | 190 → 97 | 1060 → 765 |

七个默认样本的主图起点收敛到 95–97px，实际最小图内字号约 13.2px，卡片无横向溢出。另验 366 × 860 视口（卡宽约 333px）及 1280 × 860 Studio。会话交付的 GenUI-final-review.html 内嵌 86 张图，未将截图和日志加入仓库。

### 离线门禁与遗留项

| 轮次 | npm run build | npm run test:studio | npm test | npm run test:primitives | npm run test:widgets |
| --- | --- | --- | --- | --- | --- |
| P0 | 通过 | 128/128 | 133/133 | 通过 | 通过 |
| P1 | 通过 | 128/128 | 133/133 | 通过 | 通过 |
| P2 | 通过 | 128/128 | 133/133 | 通过 | 通过 |
| P3 | 通过 | 128/128 | 133/133 | 通过 | 通过 |

表中记录每轮最终结果。P1、P2 曾遇到 L2 点击时宿主仍在滚动，浏览器测试改为等待回复、主题、iframe 和按钮位置稳定后单击，保留预填内容与请求数不变的断言。四轮均未调用付费模型。基线和复测均偶见 ResizeObserver 通知延迟。L2 两张地质图为离线新样例，原图缺失，不能做同图对照。后续验证范围见[视觉交接](GENUI_VISUAL_REVIEW_HANDOFF.md)。

## 第三期 · 以教学问题组织实验与图解（2026-12-26）

继承 b9ee526。详见[教学验收矩阵](GENUI_TEACHING_AUDIT.md)与[接手说明](GENUI_VISUAL_REVIEW_HANDOFF.md)。每阶段均使用本地模拟回执，未调用付费模型。

| 阶段 | 主要变化与自审证据 | build | test:studio | test | test:primitives | test:widgets |
|---|---|---|---|---|---|---|
| P0 | 36 条教学问题。记录课程抽屉 GNSS 710px、光谱 597px 的默认卡高 | 通过 | 通过 | 通过 | 通过 | 通过 |
| P1 | 六组可复现数据、点对分组与有约束的球状模型。此轮沿用基线界面 | 通过 | 通过 | 通过 | 通过 | 通过 |
| P2 | 接入 IDW 与半变异实验。修正夜间白底与工具长度超限，真实点击拟合、修改和撤销 | 通过 | 通过 | 通过 | 通过 | 通过 |
| P3 | 光谱形态视图约 402px，比较模式将图例并入表格。GNSS 608px，固定 2m 时聚簇误差为均匀四星的约 7.1 倍 | 通过 | 通过 | 通过 | 通过 | 通过 |
| P4 | 目标映射及 L2 六图，修正岩层缺口、引线相交与提示词超限。六图双主题检查 ok，7px 反例两次 fallback | 通过 | 通过 | 通过 | 通过 | 通过 |
| P5 | 课程页幽灵建议、草稿保护与实时引用。复核 Tab、Esc、触屏等效点击及手动发送 | 通过 | 通过 | 通过 | 通过 | 通过 |

表中为复测结果。P0 截图在构建并发时超时，后续分开执行。课程页初始化时章节切换会重新挂载会话，个别用例首次打开抽屉或提交时超时，最终等待本地网络及字体稳定后再交互。仍偶见 ResizeObserver 通知延迟。额外运行 `node --test tests/genui-study.test.mjs`，覆盖可复现性、手算与已知模型、目标映射及六图预检。

默认 36 个模拟样点共 630 对。含水量场景 scale=25 曾触及变程搜索上限，作为边界例。默认 smooth 调整为 18，选中 32–40m 组时有 79 对，经验值 98.27 %²，变程网格最优值 67m。图中不超过五条连线仅用于解释。结果仅对模拟教学场景有效。

会话报告 GenUI-teaching-review.html 汇集阶段对照及最终样板图。工程测试与人工读图尚不能证明真实学生学习效果，也未测线上大模型选图准确率。

### 性能与交互复核

Node 26 本地单进程，预热 5 次后按 100 个种子测量，单位 ms。前列为生成样点、配对及分组，后列为拟合，不含渲染。

| 样点 | 分组中位数 / P95 | 拟合中位数 / P95 |
|---|---:|---:|
| 36 | 0.163 / 0.609 | 0.202 / 1.881 |
| 64 | 0.437 / 1.563 | 0.332 / 1.118 |
| 100 | 0.836 / 2.838 | 0.214 / 0.299 |

366 × 860 默认无头 Edge 复核选组、改单点后拟合失效、撤销恢复、等距四点拒绝拟合，24 步拖动变程至 145m 未记录 ≥50ms 长任务。10 次页内按键各等待两个动画帧，约 33–34ms，无长任务。相同视口强制 SwiftShader 时两帧耗时 52–156ms，存在 52–97ms 长任务，64 点单次分组也出现 97.2ms 离群值。软件渲染环境的流畅度目标未全部达到，应继续分离主线程调度与合成耗时。暂未引入 Worker。

限制包括目标映射按工具与目标补全默认参数，尚不支持任意科学对象自由编排。样点编辑目前按整组重新计算并缓存，未做逐对增量更新。不同工具可显式复用同一份 study 参数，没有自动跨卡同步。
