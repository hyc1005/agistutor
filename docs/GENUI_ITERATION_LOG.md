# AGISTutor GenUI 出版级视觉与可读性迭代日志（`feat/gis-components`）


## 第四期 P5 · IDW 与遥感光谱连续教学

P5.0–P5.5 逐阶段离线门禁完成。最终 build、npm test 133/133、Studio 128/128、课程 6/6、genui-study 11/11、science 36/36（含 genui-study）、8 类原语、4 类组件、水循环与双样板浏览器通过。新版截图 56 张，基线 12 张。末次波段切换到下一帧各采一次，手机视口 30 ms，实际卡宽 37 ms，包含自动化操作，不作性能基准。早期 Vite 回放偶见 ResizeObserver 延迟通知，未屏蔽。

课程侧栏沿用原来的工具调用。发送时冻结实验依据，回答后的“在原图查看”让学生主动定位，返回恢复键盘焦点。原图数据已变时，只提供历史回看。Studio 做初始渲染兼容检查。没有改变 StudioPage、core、RustGIS 或 L2 沙箱协议。

- P5.0 在 experiment-memory.ts 分离卡片实时状态与问题快照。构建暴露类型声明位置错误，修复后重跑。
- P5.1 以会话和卡片定位，支持手动指定、自动关联和歧义候选。history-store 在单会话内复用相同快照，写入失败向学生提示。恢复以历史入口打开同一会话。未实现跨会话学习档案。
- P5.2 continuation.ts 按受限规则选择解释、强调、视图切换或派生。仅在教学摘要中处理浮点尾差。真正派生新卡仍依赖既有模型回合选择正确工具。
- P5.3 用实际样点计算权重、检验围合并绘制东西向剖面。原图临时视图由学生点击触发，避免回答自动跳走。
- P5.4 曲线视图分离观察波段与合成通道。按已选地物核算差值和 NDVI，保留自定义像元实验。
- P5.5 增加本地脚本回放、旧版组件同壳对照、历史恢复和冻结时序检查。修正旧样式造成的 11.5 px 正文与 11 px 按钮，补充两点等值线反例。

限制包括存储配额、30 条会话上限、规则对自然语言指代的覆盖范围和数据生成版本。恢复不匹配时保留初始图并提示，不用新生成的数据冒充历史数值。

## 第四期 P4.5 · 水循环插图复核

重绘流域剖面、暖云放大图、河谷交会处、硬化铺装和树冠对照。组合路径复用局部图元。保留工具协议、沙箱及 D4 面积加权算法。新增三项渲染几何回归，分别检查坡面流向、放大图边界、同场雨的路径差异。

离线门禁通过 build、npm test 133/133、Studio 128/128、课程 6/6、genui-study 11/11、水循环 9/9（已包含在 science 30/30 内）。浏览器检查使用脚本化工具响应。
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

## 第四期 · P0–P1 自适应教学表达（2026-12-26）

以 f821518 为基线。没有合并、推送或提交。P0 处理会改变学生判断的错误，P1 以 IDW 验证教学计划、单变量对照和课程追问。详见[教学矩阵](GENUI_TEACHING_AUDIT.md)与[视觉交接](GENUI_VISUAL_REVIEW_HANDOFF.md)。

### P0

先复现三处失败。等距点不能描述为前两点主导，实验变程不能让顶层 80 m 与内层 50 m 同时生效，卫星方向退化时不能把占位数当定位精度。修正工具摘要、引用、渲染和 GNSS 复位。旧版 IDW 与理论曲线的 SVG 最小屏显由 11.33 和 8.03 提升至约 13.20 px。病态计算保留旧接口的有限数值与标记，卡片和文字回执不展示占位精度。

### P1

IDW 距离、幂次、手算、牛眼和聚集五种表达分别以距离线、参考份额、等半径算式、插值面和区域合计为主视觉。课程页在现有工具调用内补全意图，显式参数优先。模拟测量不依赖外部服务。进一步修正旧版图例 12px、夜间滑杆对比度与样点图纵向压缩。原实验半变异卡保留完整控制，等比例布局增加高度，后续按推导阶段拆分。

- 366px 卡宽首态高度依次为 560、548、636、617、674 px。等距四点手算从 746 降至 636 px。五张卡操作、展开、复位后，复位文字及主 SVG 与首态一致。幂次视图另核对 HTML 数值。
- 等距手算中将 S1 从 10% 调为 11%，追问将 p 调到 4，两个视图都显示 25.25%。重复解释没有新增卡片，移开探针后只有新图改变。浏览器回执复用了 call_0。
- 牛眼图移除中心点时曾因浮点误差在分级边界产生斑点。增加恒定场处理，复测 101×101 栅格仅一种颜色。新断言以机器精度检查归一化结果，原有测试阈值未调整。
- 本地报告 .verification/phase4/Review.html 汇集 81 张本轮截图与历史参考图。366px 实卡、366px 视口、1280px Studio 均测日夜。所测外框横溢出为 0，所测 HTML 文字至少 13px，存在 SVG 标签时约 13.2px。此为离线模拟回执和实机显示结果，不代表在线模型选图能力、学生学习效果或性能达标。

### 两阶段门禁

| 阶段 | npm run build | npm run test:studio | npm test | npm run test:primitives | npm run test:widgets | node --test tests/genui-study.test.mjs | git diff --check |
|---|---|---|---|---|---|---|---|
| P0 | 通过 | 128/128 | 133/133 | 通过 | 通过 | 7/7 | 通过 |
| P1 | 通过 | 128/128 | 133/133 | 通过 | 通过 | 9/9 | 通过 |

P1 中途沙箱切换后 Edge 启动管道中断，两个浏览器脚本未进入断言。改在沙箱外运行原测试，最后整套重跑通过。采集视口时重复加载同一课程曾超时，改为复用已打开页面后重新截图。仍有偶发 ResizeObserver 通知延迟，未屏蔽。

## P1 后续 · 科学复核

- 牛眼视图改为连续定标色面，复用三角剖分等值线，标出四周观测值及固定构型的凸包。默认探针东移到距中心 15 m 的位置，保留显式坐标和旧卡数值。复核高值、低值、移除、恢复、外推、精确命中。栅格恒定场仅一种颜色。新增等值线闭合、解析估值与反转观测测试。
- GNSS 校正均匀参考构型为每隔 90° 一星。方向角从右逆时针计。区分解算失败与较大的有限 DOP，标明预计误差与伪距示意的尺度。半变异视图补充零偏基台提示，修正距离尺措辞和高含水量色阶饱和。水循环地表径流箭头沿坡接回水体。
- 七项门禁两次通过。最终 build 通过、studio 128/128、npm test 133/133、primitives 与 widgets 浏览器套件通过、genui-study 11/11、git diff --check 通过。日志保存在 .verification/phase4/science-final。Vite 偶发 ResizeObserver 通知延迟，未屏蔽。
- .verification/phase4/Science.html 汇集 105 张本轮实机截图，另附复核前同题参考。三种尺寸日夜首屏、操作、展开及复位按案例采集。五种 IDW 视图复位后的 SVG 与文字均与初始一致。所测最小 HTML 字号 13px，SVG 标签约 13.2px，无卡片横向溢出。仅为本地 Edge 与模拟工具回执，未验证在线路由或学习效果。

## 第四期 P2 · 半变异教学推导与科学门禁

- 规划层增加五个焦点，复用原工具及球状模型。学生可从任一阶段进入，在同一张卡内切换。实际观察一对样点、半平方差、距离带、组内平均、拟合残差和变程。保留观测编辑、撤销、复位、手调与自动对照。课程追问与 IDW 可沿用同批观测。
- `analysisFor` 在每份样本下分别缓存 8 m 与 16 m 的分组，使用上三角位置读取点对。100 点的 4950 对中改动一个观测只需更新 99 个贡献，距离保持不变。一次本地 Node 测量中包含拟合的冷启动约 11.4 ms，交替组宽和手调变程调用 1000 次缓存分析约 6.5 ms。这不包含 React、实际绘图或完整拖动延迟。
- 原七项门禁和独立的 `npm run test:science` 全部通过。build、studio 128/128、npm test 133/133、primitives 与 widgets 实机脚本、genui-study 11/11、git diff --check 均通过。科学门禁含原 11 项和新增 6 项，并在 Edge 通过推导、编辑、复位、连续追问和重复图示检查。日志在 `.verification/phase4/p2-gates/`。Vite 仍偶发 ResizeObserver 通知延迟，未屏蔽。
- 共 47 张新截图，涵盖 366px 实卡、366px 浏览器视口和 1280px Studio 日夜状态。五种卡片复位后文字和 SVG 与初始相同。采集到的卡片横向溢出为零，HTML 正文字号至少 13px，SVG 标注约 13.2px。首轮发现的夜间导航条浅色背景已修正。未调用在线模型，未验证真实学生学习成效。

## 第四期 P3 · GNSS

- 增加五种教学表达。交会圆和距离带使用已知钟差的平面基站例子。卫星聚簇、椭圆和精度因子使用二维位置与共同钟差模型。复用原 GNSS 计算，将设计矩阵位置列明确写为负视线分量，保持位置协方差及 DOP 不变。课程页可保留手调方向、误差参数和卫星构型。
- 首轮画面按每个椭圆自身的长轴缩放，均匀四星的圆显得过大。复核版将两组预设置于同一比例尺，新增长短轴测距变化对照。重合和退化构型不输出占位精度，圆形协方差不标唯一长轴。
- `npm run test:science` 通过 21 项 Node 检查和 Edge 实机流程。新增平面交会、带状约束、远距离测距差分、去共同分量、独立中心化协方差逆矩阵、SVG 主轴方向、等角旋转、退化、噪声缩放和跨轮继承检查。其余七项通过，包括 build、studio 128/128、npm test 133/133、primitives、widgets、独立 genui-study 11/11 和 git diff --check。日志在 `.verification/phase4/p3-gates/`。
- 49 张日夜、操作、展开、复位及对照截图覆盖 366 px 卡宽、366 px 浏览器视口和 1280 px Studio。实测卡片横向溢出为零，HTML 最小字号 13 px，SVG 标签约 13.2 px。Vite 开发服务仍偶发 ResizeObserver 通知延迟，未屏蔽。测试离线模拟工具回执，不证明在线模型路由或学生理解效果。

## 第四期 P4 · 水循环与 L2 图解

在 82a0549 和已暂存的本地同步之上开发，未改动同步索引。P4.0 给 render_gis_diagram 增加显式 preset / scene / free 模式，旧工具无 mode 时保留 subject 优先。P4.1 引入受限对象、关系及连通河谷水头检查。P4.2 覆盖五种不同构图。P4.3 实现单场降雨面积加权实验。P4.4 支持课程侧栏实验恢复、抑制重复、派生新卡和可组合路径。

原消息识别器保留 illustrative-diagram。静态图经原预检和沙箱。D4 只让通过校验的比例进入固定 React 组件。课程侧栏将确认后的 lastHard 存回对应消息，初始比例保留在 water.hard。Studio 支持显式场景与卡内交互。

P4.0 至 P4.4 分阶段执行离线门禁。最终 build、npm test 133/133、Studio 128/128、课程 6/6、genui-study 11/11、science 27/27 及实机、primitives、widgets、水循环浏览器和 Git 差异检查通过。P4.1 首次工具预算超限后精简说明，并行浏览器超时后改为串行。组合图标注冲突修复后复测。Vite 偶见 ResizeObserver 延迟通知，未屏蔽。
