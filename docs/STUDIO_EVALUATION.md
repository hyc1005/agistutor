# Studio 制图评测记录

## 2026-12-22 v6.6（极简无侧栏悬浮图例样式、editorial 比例尺 overMap 修复与专题配色质感升级）

纯离线完成出版排版与视觉审美升级（零新增 Studio 付费调用，4 份历史账本全部冻结未动）：

- **新增极简无侧栏 / 悬浮图例出版样式（`style: "minimal"`）**：
  - 在 `src/agent/adapters/sheet-grid.ts` 新增 `minimalGrid()`，并在 `src/agent/adapters/publication.ts` 与 `src/agent/adapters/rustgis-studio-adapter.ts` 接入 `publicationStyles`（默认样式保持 `aligned` 兼容既有回归）。
  - 自动隐藏外层装饰框、灰底侧栏与默认来源/参考框（仅在显式传入 `sources`/`reference` 时于底部排入单行紧凑小字），主图框扩展至 **`277 × 179.5 mm`**（约占 A4 横版 80%，较 `aligned` 增大约 50%），左下角悬浮半透明图例卡、右下角悬浮紧凑比例尺栏（间距 > 150 mm，`outside/review` 为 0）；已通过真 WASM 导出 `.verification/asia-gdp-minimal.png` 视觉确认。
- **修复非 `aligned` 双栏样式比例尺 `overMap` 冲突**：
  - 在 `src/agent/adapters/sheet-grid.ts` 新增 `dockSidebarScaleBar()` 并在 `publication.ts` 接入非 `aligned` 路径：当 `editorial` / `modular` / `panel` 等双栏样式中 RustGIS 原生将 `Scale Bar` 压盖在 `Map Frame` 上时，自动将比例尺/指北针组停靠至右侧栏底部，真 WASM 实测 `editorial` 达成 `overMap: []`、`outside: []`、`review: []`。
- **专题图默认配色与图表质感优化**：
  - `apply_thematic_map` 色带扩展至 11 种经真 WASM 验证的 ColorBrewer / 感知均匀色带；`layer.symbology(graduated)` 未指定色带时默认注入 `YlGnBu`；`layer.diagram` 自动补齐低饱和出版配色 `DIAGRAM_EDITORIAL_PALETTE`、白边（`#FFFFFF / 0.6`）与均衡尺寸区间（`8..38`）；`CARTOGRAPHIC_THEMES` 收细轮廓线宽（`0.45`）。
- **离线全绿验收**：`npm run test:studio` **74/74**、`npm test` **125/125**、`npm run build`、`node tests/studio-wasm-matrix.mjs` 全部通过。

## 2026-12-22 v6.5（本地命令预检门控、欧洲实测报错修复与设置/用量/交互升级）

基于真实欧洲专题图交互实测暴露的报错与体验反馈，纯离线完成三项工程升级（零新增付费调用，全部离线单测与真 WASM 矩阵全绿）：

- **单一事实源 RustGIS 命令注册表与调用前本地预检门控**（`src/agent/adapters/rustgis-command-registry.ts`）：
  - 在每次原生命令发往 WASM 前本地执行 `< 0.1ms`、0 额外往返预检：归一化安全命令/参数别名（`file.sample→layer.addSample`、`filter/sql→where`、`transparency→value`、`enabled→on`），拦截未知命令、缺必填项、非法枚举与已知 WASM 缺口（`proportional`）。
  - 针对欧洲实测暴露的 4 类报错完成定点修复：① `list_engine_commands({ namespace: 'all' })` 支持返回全目录；② 误将工作台顶层工具（如 `list_engine_commands`/`inspect_layout`/`publish_map`）传入 `run_rustgis_command` 时即时提示直调顶层工具；③ `layout.update` 补齐 `visible: false` 参数契约，支持隐藏数据来源/编制信息等版面元素；④ `layoutReport()` 新增返回 `MapFrame` 的 `center` 经纬度坐标，补齐主图中心可验证证据。
- **工作台「设置」与导航/教学交互升级**：
  - 开屏顶部移除「AI 制图」按钮；主导航更名为「Agent 工作台」；桌面端教学页打开侧栏助教时平滑水平推开页面（`data-agent-drawer="open"`）。
  - 「模型管理」更名为「设置」，搜索置于首位并在右侧主栏以分组卡片展示跨分类（服务连接/模型/免费指引/偏好/用量）搜索结果；新增「用量」面板，支持按 `1天 / 7天 / 30天 / 全部` 汇总总消耗并点击任意会话下钻查看上下文峰值与逐轮明细；新访客默认仅保留本地 Ollama，列表底部提供「智谱 GLM · 通义千问 · OpenRouter（`openrouter/free`）」3 个已验证接入路径的免费可用模型一键指引。
- **离线验收**：`npm run test:studio` **71/71**、`npm test` **125/125**、`npm run build`、`node tests/studio-wasm-matrix.mjs` 全部通过。

## 2026-12-22 v6.4（阶段 C · 真实多模态视觉审校闭环实测）

经用户显式授权仅对公开内置样图（`countries` 亚洲 GDP 柱状图，严禁外发本地纽约数据）外发低清预览缩略图，接入 OpenCode Go 原生支持 `image/png` 的 `deepseek-v4.1-flash` 作为多模态视觉审校模型，使用独立账本 `.verification/studio-round3-vision.sqlite`（实耗 54/60，含首次超时诊断 15 次 + 优化后 `standard`/`refine` 各 19/20 次）完成真实视觉审校闭环实测：

- **实测暴露并当场修复的工程问题**：
  - 首次试跑中，推理型视觉模型默认输出 4,000–9,000 Token 长表格，耗时 30–78s 触发 `StudioReview` 原 25s 超时。
  - 修复：[studio-review.ts](file:///c:/testfileplace/ai_repo/agistutor/agistutor/src/agent/studio-review.ts) 超时放宽至 **45s**，[StudioPage.tsx](file:///c:/testfileplace/ai_repo/agistutor/agistutor/src/studio/StudioPage.tsx) 审校提示词收紧为「最多 3 条、总计 150 字以内、不要表格」，视觉审校单次耗时由 30–78s 骤降至 **11.9–15.5s**（单次视觉输入仅 `477` Token、输出 `1,646–1,884` Token，零超时）。
- **`standard` vs `refine` 实测数据与留存对比图**：

| 模式 | 总请求（主+视觉） | 视觉轮次 | 视觉耗时(s) | 总耗时(s) | 审校核心建议 | 成图与留存文件 |
| --- | :---: | :---: | ---: | ---: | --- | --- |
| `standard` | 19（18+1） | 1 | 14.4 | 71.0 | 指出东亚右缘日本裁切、左侧留白过多、西亚/东南亚柱标叠压 | **delivered**（`outside/review/overMap` 全 0，收尾命中 96.1%）；留存首稿 `draft.png` vs 修订稿 `revised.png`（`.verification/eval-vision-1797899458793/standard__asia_gdp/`） |
| `refine` | 20（18+2） | 2 | 30.8 | 133.4 | 两轮视觉检查分别指出密集区柱标叠压、图例缺大小标尺、页脚换行 | 触发 2 轮视觉复核，第 20 步达单次上限停在最终导出前；留存首稿 `draft.png` vs 1 轮修订后 `preview-2.png`（`.verification/eval-vision-1797899550576/refine__asia_gdp/`），亚洲居中 `1:80,000,000` 且侧栏 Top 5 / Bottom 5 排行完整 |

- **人工主观评审与评分校准（已完成收口）**：
  - 人工评审打分（满分 10 分）：`standard` 约 **5/10**（东亚右缘裁切、留白失衡、配色与柱状图观感一般）；`refine` 约 **7/10**（视野居中较佳，但右侧栏信息/数据说明偏繁杂、配色与柱状图美感仍有提升空间，未达 80 合格线）。
  - **校准 [tests/studio-score.mjs](file:///c:/testfileplace/ai_repo/agistutor/agistutor/tests/studio-score.mjs)**：拉高视觉工艺权重（`presentation`: `intent 20 / gis 20 / standards 10 / layout 15 / hierarchy 15 / distance 20`；`publication`: `intent 20 / gis 20 / sources 5 / units 5 / dimensions 5 / layout 15 / hierarchy 15 / legibility 15`，保持 80 合格 / 90 优秀线）。校准后，`refine` 典型视觉分（`layout 0.5 / hierarchy 0.4 / distance 0.4`）对应 `69.5` 分（不合格），与人工 `7/10` 精准对齐；`standard` 因 `clipped: true` 触发硬淘汰（不合格）。
  - **放开审校期主图视野微调**：改造 [studio-review.ts](file:///c:/testfileplace/ai_repo/agistutor/agistutor/src/agent/studio-review.ts) `patchBox()` 与 [rustgis-studio-adapter.ts](file:///c:/testfileplace/ai_repo/agistutor/agistutor/src/agent/adapters/rustgis-studio-adapter.ts)，审校期允许对 `MapFrame` 执行带经纬度/正比例尺校验的 `center`/`scale` 视野微调（仍严禁移动或缩放 `MapFrame` 框体尺寸）。
  - **离线全绿验证**：`npm run test:studio` **70/70**、`npm test` **120/120**、`npm run build` 全部通过；`tests/studio-token-report.mjs` 已补齐 `vision / visionPasses / avgReviewSec` 视觉分项看板列。

## 2026-12-21 v6.3（阶段 B · Round 3 真实模型评测与多模型横向基准）

使用独立账本 `.verification/studio-round3.sqlite`（实耗 **98/150**，单案硬上限 15 次，禁用 `-fast` 与自动回退，纯文本不外发图片预览；历史账本 `.verification/studio-first-four.sqlite` 42/60 与 `.verification/studio-round2.sqlite` 20/24 均未触碰），通过参数化脚本 `tests/studio-eval-round3.mjs` 在 OpenCode Go 上对 **1 主测 + 2 对照** 共 3 个模型完成了同题 3 案横向评测（`edit` 4 轮连续修改、`asia_gdp` 内置 `countries` 亚洲 GDP 柱状图、`nyc_thematic` 本地纽约公园面积分级设色，原始坐标严禁外发）。

### 按模型横向汇总（`node tests/studio-token-report.mjs`，v7）

| 模型（canonical_id） | 交付率 | 总请求 | 总输入 | 缓存命中 | 未命中 | 总命中率 | 总输出 | 均耗时(s) | 重复调用 |
| --- | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `deepseek/deepseek-v4.1-flash-1214`（主测） | **2/3 (67%)** | 34 | 177,755 | 139,776 | 37,979 | 78.6% | 7,462 | 83.4 | 3 |
| `zhipuai/glm-5.3-flash`（对照 1） | **3/3 (100%)** | **29** | **111,145** | 77,280 | 33,865 | 69.5% | **1,740** | **52.0** | **0** |
| `alibaba/qwen4-max`（对照 2） | **2/3 (67%)** | 35 | 166,705 | 137,984 | **28,721** | **82.8%** | 7,913 | 83.6 | 2 |

### 逐案实测明细与核心发现

| 模型 | 案例 | 请求 | 输入 | 缓存命中 | 命中率 | 收尾轮命中 | 输出 | 总耗时(s) | 结论与实测证据 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `deepseek-v4.1-flash` | `edit` | 14 | 71,540 | 49,664 | 69.4% | **92.7%** (6,656/7,183) | 2,077 | 150.0 | 4 轮全执行并导出可读 PNG；因图例写 `北京（重点）` 未含 `北京市` 触发严格 `legend target` 断言（前 3 次冷缓存为 0 拉低均值） |
| `deepseek-v4.1-flash` | `asia_gdp` | 13 | 73,861 | 64,512 | **87.3%** | **91.7%** (7,424/8,094) | 4,206 | 65.3 | **通过（delivered）**：`definition_query` 过滤亚洲 + `layer.diagram` 柱状图 + 导出 PNG（模型主动加了冗余 `locator: 'inset'`） |
| `deepseek-v4.1-flash` | `nyc_thematic` | 7 | 32,354 | 25,600 | 79.1% | **94.5%** (5,376/5,688) | 1,179 | 34.9 | **通过（delivered）**：5 级自然断点分级设色 + **自动触发阶段 A 侧栏 Top 5 / Bottom 3 排行简表**，零重叠 |
| `glm-5.3-flash` | `edit` | 13 | 52,675 | 41,440 | 78.7% | **85.0%** (4,480/5,270) | 626 | 61.6 | **通过（delivered）**：4 轮全过（改色/标注/图例/像素重心全通过），0 重复 |
| `glm-5.3-flash` | `asia_gdp` | 10 | 36,442 | 24,640 | 67.6% | 69.9% (3,360/4,804) | 698 | 56.4 | **通过（delivered）**：10 次完成过滤 + 柱状图 + 出版导出，0 重复 |
| `glm-5.3-flash` | `nyc_thematic` | 6 | 22,028 | 11,200 | 50.8% | 75.3% (3,360/4,465) | 416 | 38.1 | **通过（delivered）**：仅 6 次交付分级设色专题图，0 重复 |
| `qwen4-max` | `edit` | 14 | 66,106 | 56,832 | **86.0%** | **93.5%** (6,400/6,846) | 1,848 | 77.1 | **通过（delivered）**：4 轮全过，整案命中率 86.0% |
| `qwen4-max` | `asia_gdp` | 15 | 76,468 | 61,440 | 80.3% | 0%（耗尽前末轮） | 5,013 | 130.0 | 未交付：第 12–14 次连续重试 `publish_map` 耗尽 15 次单案上限，未导出 PNG |
| `qwen4-max` | `nyc_thematic` | 6 | 24,131 | 19,712 | 81.7% | **87.6%** (4,352/4,967) | 1,052 | 43.7 | **通过（delivered）**：仅 6 次交付并自动排入侧栏 Top 5 / Bottom 3 排行简表 |

- **核心结论**：
  1. **`tool_choice: 'none'` 彻底消除收尾轮缓存断崖**：`deepseek-v4.1-flash` 收尾轮命中率从 Round 2 的 **5.8%** 跃升至 **91.7%–94.5%**；`qwen4-max` `edit` 整案命中率达 **86.0%**（收尾轮 **93.5%**）。
  2. **多模型性价比与稳定性对比**：`glm-5.3-flash` 以 **3/3（100%）交付率、仅 29 次请求、111K 总输入、52.0s 均耗时、0 重复调用**表现最稳且最省；`qwen4-max` 缓存命中率最高（82.8%）但在陌生 `layer.diagram` 开放题上出现 `publish_map` 连续重试；`deepseek-v4.1-flash` 开放题（`asia_gdp`、`nyc_thematic`）全通过且侧栏排版质量优秀。
  3. **实测暴露的待优化点（供阶段 C 审校参考）**：在 `asia_gdp` 中，真实模型仍倾向对洲际专题图显式传入 `locator: 'inset'`，导致右侧栏出现冗余亚洲定位图并挤掉了侧栏排行简表。

## 2026-12-21 v6.2（阶段 A · 纯离线制图增强：定量侧栏排行简表与过滤图层自动定位）

本轮全程纯离线（零付费 API 调用，未触碰 `.verification/studio-first-four.sqlite` 42/60 与 `.verification/studio-round2.sqlite` 20/24），完成阶段 A 两项核心制图增强：

- **定量专题图侧栏 Top 5 / Bottom 5 排行简表**：
  - 在 `src/agent/adapters/rustgis-layer-data.ts` 新增 `quantitativeRanking()` 与 `formatRankingText()`：面向 `layer.diagram`（适配 RustGIS WASM `diagram.categories` 契约）、`Graduated`、`Proportional` 等定量专题图，在本地基于过滤后真实要素聚合 Top 5 / Bottom 5，严格复用敏感字段黑名单 `SENSITIVE_FIELD` 与值正则过滤、自动避开常量分组字段（如 `continent = 'Asia'`）、严禁编造数据。
  - 在 `src/agent/adapters/sheet-grid.ts` 新增 `sidebarRankingSlot()`，并在 `src/agent/adapters/publication.ts` 的 `aligned` 出版排版中自动接入：仅在无定位小图（`!Locator`）且图例下方剩余高度充足时，自适应排入 `Top 5 + Bottom 5`（空间中等时自动降级为仅 `Top 5`，空间不足时静默跳过，绝不溢出或遮挡图例/比例尺/来源）。
- **`focusExtent` 兼容带 `definition_query` 的图层**：
  - 在 `src/agent/adapters/rustgis-layer-data.ts` 实现零 `eval` 的纯递归下降 SQL `WHERE` 过滤器 `filterFeatures()`（支持 `=`/`!=`/`<>`/`<`/`<=`/`>`/`>=`、`AND`/`OR`/`NOT`、括号、`IN`/`NOT IN`、`LIKE`/`ILIKE`、`IS [NOT] NULL` 及引号转义；非法语法或未知字段仍显式报错）。
  - `focusExtent()` 改为先按 `definition_query` 过滤可见要素再匹配目标并计算范围，不再粗暴拒绝已过滤图层；被过滤排除的目标要素则拒绝定位。
- **离线全量验收结果**：
  - `npm run test:studio` **70/70**、`npm test` **120/120**、`npm run build`（`tsc --noEmit && vite build`）全绿；
  - `node tests/studio-wasm-matrix.mjs` 回归通过：`Asia_GDP_Bar` 自动生成 `gdp_md` 侧栏排行（`topCount: 5, bottomCount: 5`，`outside: []`、`review: []`），重出 `.verification/asia-gdp-bar.png` 实测侧栏排版均衡、数值与图面柱状标签完全一致；真 WASM `continent = 'Asia'` 过滤层上 `focusExtent('Japan')` 通过、`focusExtent('Brazil')` 正确拒绝。

## 2026-12-20 v6.1（P1 离线通用化、排版防溢出与 NYC 5 方向专题图实测）

在 v6 与 Round 2 之后，本轮全部以**纯离线方式**（零付费 API 调用，不触碰 `.verification/studio-first-four.sqlite` 42/60 与 `.verification/studio-round2.sqlite` 20/24）修复了实测与评审暴露的通用化、排版容错与评测过拟合问题：

- **消除收尾轮缓存断崖**：`AgentCore` 在 `closing` 阶段保留 `tools` schema 并下发 `tool_choice: 'none'`（OpenAI `tool_choice: 'none'` / Anthropic `{ type: 'none' }`），避免最后一步删工具导致前缀缓存从 94.9% 跌至 5.8%（待下轮付费复测验证真实命中率）。
- **去中国/单类硬编码**：
  - `inspect_layer_data` 改为敏感字段黑名单 + 通用地理/分类字段白名单 + 安全数值聚合统计（`min/max/distinctCount`），支持含连字符/空格字段的 SQL 双引号转义；
  - `albers` 投影拦截改为基于图层实际经纬度 `bounds()`（放行北美/纽约，拦截无 `adcode` 的中国/欧亚数据）；
  - `rendererSummary` 与 `StudioProgress` 扩展支持 `Graduated` / `Proportional` 色带与分类颜色变化核验；
  - `CommandBudget` 补齐 `layer.symbology` 对渲染器类型与目标 `field` 的双重快照确认，修复连续切换 `Unique(fieldA) → Unique(fieldB)` 时的旧快照竞态；`RustGisBridge.preview()` 串行化并释放 ObjectURL。
- **排版防溢出与孤儿版面清理**：`sheetGrid()` 新增 3 档图例紧凑字号（`11pt → 9.5pt → 8.5pt`）及暗色底图页脚文字对比色（`#CBD5E1`）；`publish()` 遇到极端溢出时自动 `edit.undo` 清理半成品版面。
- **评测体系去过拟合与真实纽约数据验证**：
  - `tests/studio-real.mjs` 升级至 `publish_map`，7 轮浏览器回归与诊断导出全绿；
  - `tests/studio-evidence.mjs` 改造为声明式 `spec`（支持多图层、`Unique` 多类、`Graduated`、`Proportional`、投影切换与标注校验，兼容旧字符串调用）；
  - `tests/studio-cases.mjs` `simulate()` 补齐 `inspect_project` + `inspect_layer_data` 探索步骤；
  - `tests/studio-token-report.mjs` 支持扫描 `eval-*` 与 `eval-r2-*` 并按 `model | promptVersion | mode | purpose` 分组统计（已汇总 Round 1 + Round 2 共 6 次付费记录）。
- **离线全量验收结果**：
  - `npm run test:studio` **69/69**、`npm test` **120/120**、`npm run build`、`node tests/studio-real.mjs after` 全通过；
  - `node tests/studio-eval.mjs`（含探索步骤）**4/4 OK**（29 请求，`.verification/eval-1797771866902`）；`STUDIO_PROBE=1` 故障注入 **OK**（15 请求，`.verification/eval-1797771948351`）；
  - `node tests/studio-nyc-thematic.mjs`（本地真实纽约 `nyc_parks` + `nyc_subway` Shapefile，纯本地不入库不外发）**5 方向专题图全通过**：① `acres` 分级设色 + 地铁点叠加（PNG+SVG，图例高 38.61 mm）、② `Midnight` 暗色英文公园高亮（`Sources` 色 `[203,213,225,255]`）、③ 公园 `typecatego` 多类唯一值、④ 地铁 `entrance_t` 点分类 + `stop_name` 标注、⑤ 北美 `albers` 等面积投影切换；全部 5 张 PNG + 1 张 SVG 有效解码，排版 `outside/review/overMap` 均为 0。

## 2026-12-20 v6（P0-1 ~ P0-3）离线回归与 Round 2 真实验证

本轮完成 P0-1（审校状态机解耦、防压主图框、失败不扣修订次数、跨工程切换 `reset`）、P0-2（目标级 `layerFills` / `mutationSeq` / 格式核验、礼貌反问配色纠偏、零命中真停滞检测、只读 `closing`、`stream_options.include_usage`、`silentUsage` 汇总）与 P0-3（静态 `systemPrompt` + 工具 schema 瘦身、移除废弃 `apply_publication_layout` 默认暴露、`Canvas Diff`、追加式 `modelHistory` 保前缀缓存）。

### 离线对照（v5 `eval-1797767795303` → v6 `eval-1797769160889`）

- 单元测试与构建：`npm run test:studio` **67/67**、`npm test` **120/120**、`npm run build` 通过；标准模式四案 23 次模拟请求与 `STUDIO_PROBE=1` 连续修改 13 次故障注入（`.verification/eval-1797769212871`）全部通过。
- 单次静态前缀（`schema + system`）：`15,428 B`（9,524 + 5,904）→ **`7,018 B`**（5,576 + 1,442），**`-54.5%`**。
- 单轮工具历史：`beijing` `13,863 B` → `7,294 B`（`-47.4%`）；`hainan` `13,924 B` → `7,318 B`（`-47.4%`）。
- 合计请求内容字节：四案 `450,858 B` → **`296,382 B`**（`-34.3%` vs v5，`-43.8%` vs v3）；`edit` 四轮 `207,285 B` → **`164,900 B`**（`-20.4%` vs v5，`-41.1%` vs v3），且连续四轮相邻前缀 **100% 字节稳定**。

### Round 2 真实付费验证（独立账本 `.verification/studio-round2.sqlite`，20/24）

使用 `node tests/studio-eval-round2.mjs <case> --paid`（独立账本硬上限每案 12 次、总计 24 次；原 `.verification/studio-first-four.sqlite` 42/60 未动）。模型为 OpenCode Go `deepseek/deepseek-v4.1-flash-1214`，纯文本、不外发预览。

| 案例 | 请求 | 输入 | 缓存命中 | 未命中 | 命中率 | 输出 | 总秒数 | 结论与实测证据 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `holdout_poyang`（陌生流域留出） | 8 | 32,884 | 25,984 | 6,900 | 79.0% | 1,484 | 36.62 | **通过（delivered）**：32.20 s 交付 1753×1240 PNG，覆盖率 4.45%，重心偏差 dx=0.0005 / dy=0.0053，outside/review/overMap 均为 0，0 错误，0 重复 |
| `edit`（连续修改） | 12 | 54,311 | 42,752 | 11,559 | 78.7% | 1,882 | 36.82 | Turn 0（5 次出版）、Turn 1（首请求即调用 `highlight_features` 完成改色）、Turn 2（标注开启）均成功；因每案 12 次紧上限在 Turn 3 导出前额度耗尽 |

- **对比 Round 1**：
  - 首请求输入 Token 由 `4,859–4,911` 降至 **`2,719–2,743`**（**`-44.1%`**）。
  - `holdout_poyang`（8 请求，32,884 输入 / 6,900 未命中）较 Round 1 `beijing`（15 请求失败，99,772 输入 / 54,755 未命中）总输入 **`-67.0%`**、未命中 **`-87.4%`**；较 `hainan`（11 请求，81,908 输入 / 19,444 未命中）总输入 **`-59.9%`**、未命中 **`-64.5%`**。
  - `edit` 总输入由 Round 1 的 `108,662` 降至 **`54,311`**（**`-50.0%`**），且 Turn 1 不再漏改色；前 11 次缓存命中率 81.1%–95.8%。
- **新发现（实测暴露）**：`edit` 第 12 次请求因 `closing` 移除 `tools: []`，触发服务端前缀缓存断崖（命中从 `5,632/5,935 = 94.9%` 跌至 `256/4,395 = 5.8%`，单次多耗 4,139 未命中 Token）。后续收尾应改为**保留 `tools` schema 并传 `tool_choice: 'none'`**，避免最后一步自毁前缀缓存。

## 2026-12-20 v5 额度提示与离线回归

[评审入口](STUDIO_REVIEW_HANDOFF.md) · [原阶段目标](STUDIO_NEXT_PHASE.md)

v5 是本地评测的提示与执行策略版本。开发环境下，评测入口在首个请求前和每次响应返回前，从 SQLite 读取单案与全批剩余次数的较小值。StudioPage 通过可选的 remainingRequests 传给 AgentCore。执行器取该值与本轮剩余步数的较小值，接近上限时提示收尾，执行轮最后一次不提供工具，零额度时停止请求。页面提示只能收紧决策预算，发送前的数据库登记仍是硬限制。普通生产工作台没有首批评测额度。

| 项目 | 实测 | 证据 |
| --- | --- | --- |
| Studio 测试与构建 | 63 项通过，构建成功 | .verification/v5-unit.log、v5-build.log |
| 标准模式四案 | 北京 5、海南 5、连续修改 11、缺字段 2，合计 23 次模拟请求 | .verification/eval-1797767795303 |
| 连续修改故障注入 | 改色和导出各故意漏执行一次，合计 13 次模拟请求，最终断言通过 | .verification/eval-1797767846799 |
| 额度用尽 | 三次可用额度跨轮消耗，最后一次无工具，随后不发请求 | tests/studio-policy.test.mjs 中的 host allowance 测试 |

普通四案与故障注入的记录均为 paid=false，工具错误计数为零。未在浏览器强行耗完全部额度。120 项默认测试与七轮回放最近一次验证在 v4，未作为 v5 重测结果。首批真实账本仍为 42 次。后文时间顺序由新到旧，旧环境变量说明、历史剩余额度及待执行计划不得当作新授权。

## 2026-12-20 真实失败复盘与 v4 离线对照

### 北京为何耗完 15 次

原始记录为 .verification/eval-1797765942808/beijing/result.json。下面按模型往返计数，一次可以发出多个工具调用。

| 请求 | 观测到的决策 | 输入 Token |
| --- | --- | ---: |
| 1–4 | 查字段 5 次、查工程 1 次 | 20,834 |
| 5–7 | 查目录 3 次、原生命令 1 次 | 17,374 |
| 8–10 | 原生命令 3 次、再查工程 1 次 | 20,524 |
| 11–15 | 原生命令 4 次、最后一次仍在查工程 | 41,040 |

前七次有六次只读取，消耗全案输入的 38.3%，没有调用 highlight_features 或 publish_map。最后没有 PNG，账本在第 16 次实际发送前拦截。旧记录只知八个原生命令入口，不知道命令名、参数、回执或当时是否有中间版面。不能将其全部判为重复，不能据此认定引擎失败或根本没尝试导出。

代码能解释失控路径。首案运行时样本保护隐藏没有行政代码佐证的名称，包含匹配不能证明精确命中。旧提示又预设了具体字段名，批处理示例鼓励手工搭版。失败计数器只管工具报错，成功但无新增证据的查询会继续，原始 24 步执行器也不知道评测器在 15 次拦截。v2 已区分精确匹配与包含匹配。v4 进一步按实际字段和证据引导，避免将探索自动视为进展。历史日志不能证明模型的主观选择原因。

### 连续修改为何未换色

原始记录为 .verification/eval-1797766271063/edit/result.json。四轮分别为 6、1、4、3 次请求。第 7 次输入 8,118 Token，其中 7,680 命中缓存，输出 237 Token，零工具调用。初稿和最终目标填充相同。未发生改色写入，不能归因为引擎拒绝改色。原文没有落盘，无法判断模型是在询问、解释还是宣称完成。

当时执行循环在无工具时直接结束。未执行就没有工具错误可拦截。改色轮仍携带前轮 8,700 字节工具结果。连续编辑输入由 4,911 增至 10,293，最后一请求工具历史 13,141 字节。高缓存率降低了未缓存输入，但旧工程、旧目标和当前请求仍出现在同一上下文。历史长度是可优化的风险，不能单独证明漏执行的原因。

### v4 行为和边界

- Studio 发送视图保留当前轮完整工具链、最新工程以及已结束轮的原始用户要求、答复和已核实的分类或版面信息。原始对话不删，附件与暂停恢复保留上下文。历史工具返回不逐轮累加。课程 Agent 不套用这些规则。
- 相同状态、参数和返回内容下的重复读取缩短为引用，连续读操作后提示改用已有证据，连续三轮无新增证据暂停。新查询条件或手动改图不直接按重复处理。原生命令是否产生有效进展仍受引擎可观测性限制。
- 明确的填充换色和地图导出要求先核对写入与快照或导出回执。内部预览不能代替交付。缺证据时在原有步数内最多补一次决策，无自动重放失败写入，缺字段和明确歧义可停下。仍缺证据时本地说明未确认。执行上限前留一步只读收尾。命令成功不等同于文件可读，下载解码仍由浏览器测试独立核验。
- 工作台计入无可见文字的决策用量。新评测在内存解析原生命令类别、匹配前文相同参数，持久化类别和次数，不写参数、参数哈希或正文。相同调用可能是必要复核，不能仅按次数判错。首批旧记录不能回填这些列。

### 对照验收

旧版 .verification/eval-1797766445365 和新版 .verification/eval-1797767573993，固定脚本、相同数据、标准模式。按每次请求中 schema、system、user、assistant 和 tool 的 JSON 字节合计，未计 HTTP 封装。

| 指标 | 旧版 | 新版 |
| --- | ---: | ---: |
| 四案模拟请求 | 23 | 23 |
| 连续修改模拟请求 | 11 | 11 |
| 连续修改累计工具历史字节 | 56,035 | 11,174 |
| 连续修改累计请求内容字节 | 280,151 | 207,285 |
| 四案累计请求内容字节 | 527,527 | 450,858 |

运行 `node tests/studio-eval.mjs` 做常规回放。临时设置 STUDIO_PROBE=1 可注入提前收尾，仅限离线。结果 .verification/eval-1797767443716，四次模拟漏执行均得到一次纠正，27 次模拟请求通过四案。固定脚本不能证明真实模型会服从纠正。62 项 Studio 单测、120 项默认测试、构建、七轮工作台与普通四案通过。构建仍有原有警告。本轮未增加付费请求，首批 42/60 已结束，未验证真实 Token 节省、任务成功率和视觉效果。

## 2026-12-20 首批四案真实评测

**首批已结束。以下历史段落的未调用记录仅对应早先离线阶段。** 本次普通版 1214 纯文本请求经同源 Studio 界面执行，使用合成多面数据，工作模型自选配色。未请求视觉模型，未上传地图预览。每案一次，账本和结果文件合计 42 次，未使用 18 次，不能挪给其他案例或重跑。

| 案例 | 请求 | 输入 | 输出 | 缓存命中 | 总秒数 | 结论 |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 北京 | 15 | 99772 | 2382 | 45017 | 42.86 | 达上限，未下载 PNG，第 16 次在发出前被拦截 |
| 海南 | 11 | 81908 | 3145 | 62464 | 50.66 | 48.84 秒生成可读 PNG，图例断言提前中止 |
| 连续修改 | 14 | 108662 | 2604 | 96512 | 52.43 | 未换色，已启用标注并交付 PNG，投影、图层数、版面数保持 |
| 缺人口 | 2 | 10164 | 626 | 4791 | 9.77 | 请求补数据，工程不变，无导出，自动判据通过 |

总输入 300506，其中缓存 208784，未命中 91722。输出 8757。缓存命中不等于免费，未统计货币费用。模型往返包含服务商和网络时间。未保存原始消息或响应。北京用 v1，另三案用 v2，在保护样本字段上补充精确匹配计数和说明，并在同案使用稳定会话标识。不同任务、不同提示版本不能用于推断因果。

海南原始检查要求图例文字等于目标名。本机 Windows 离线 OCR 识别到“海南省（重点突出）”，已给新判据加入有限描述后缀。旧记录不改判，后续范围和像素检查未跑完。连续修改第二轮没有工具调用，最终分类填充不变。无法仅凭脱敏记录判断模型当时是否在等待用户选色。两案均不能按完全通过计。北京早期反复查字段，具体动机未验证。

### 监测与复现

运行 `node tests/studio-token-report.mjs` 汇总本地付费记录到 .verification/studio-token-report.json，检查首尾输入、缓存和工具历史峰值。运行 `node tests/studio-dashboard.mjs .verification/eval-1797765942808 .verification/eval-1797766087624 .verification/eval-1797766271063 .verification/eval-1797766351382` 生成 .verification/studio-paid.html，展开查看逐请求输入、输出、缓存、推理、工具和毫秒。账本为预算依据，报告只读已有结果。不要重启付费评测。临时凭据采用隐藏终端输入，启动浏览器前清理进程环境变量。

后续 v3 将版面框以列名和数值行发送给模型，坐标保留 0.001 mm，本地原报告不变。提醒已要求换色但未指定色值时由模型自主执行。53 项 Studio 单测、构建及四案离线回放通过。18 框合成测试的 JSON 长度缩减超过 30%，真实 Token 收益、换色成功率、图例完整性、视觉审校和货币成本尚未验证。

## PR 1　基线

2026-12-20 在 feat/studio-agent-optimization 运行 test:studio 原有 42 项、build、studio-real.mjs after 七轮，均通过。旧记录 167 项与当前脚本范围不同。

运行 `node tests/studio-eval.mjs`，可追加 beijing、hainan、edit 或 missing 单案。Node 26 和本机 Edge。版本 1 的固定合成多面数据仅用于验证流程，不代表真实行政界线。模拟响应在 tests/studio-cases.mjs，付费入口不会把参考命令、字段、颜色或输出路径拼入用户提示。

四案已过。北京和海南使用不同属性结构，主框目标色覆盖约 3.97%、3.17%。发现同名图例别名误报、标注开关快照滞后并修正。检查工程、定位框、PNG 解码与目标像素、逐轮变化和缺字段答复。当前自动判据适用于单目标 Unique 分类和原色不透明填充，其他合理实现可能需人工复核。岛屿区域有像素不保证海岸线和文字全部可辨。程序回放不能证明真实自主能力。

## PR 2　预算与记录

四案统一入口模拟共 23 请求。每次新建 .verification/eval-时间戳/案例/，保留本地 PNG 和 result.json。只保存计数、像素统计、相对成果名、模型与计时等白名单字段。turns 为各轮发送到 UI 收尾毫秒，artifacts 为发送到本地文件就绪，模型请求另计。缺少用量时记录 null。

仅显式 `node tests/studio-eval.mjs beijing --paid` 等单案入口可发请求。只认临时环境变量 OPENCODE_GO_KEY，逐案查目录，截止 2026-12-25 12:43 +08:00。固定普通 deepseek-v4.1-flash，canonical_id 为 deepseek/deepseek-v4.1-flash-1214。代理回退被拦截。禁止给旧 live-map 入口用于本批。共享本机 .verification/studio-first-four.sqlite，不删除、不跨副本运行。启动即占用案例，崩溃后拒绝整案重放，需人工核对已有成果与登记。每个请求发送前提交，不退还未知请求。四线程竞争、重启、重试、视觉共用额度与 16/61 拦截通过。当前付费入口仅文本。

首批每案余 15，总余 60。公开目录验证通过，没有凭据，未外发预览。

## PR 3　模式与授权

工作台输入区上方切换快速、标准或精修，默认标准。切换后工程内容不变。审校菜单从已启用的 HTTPS 服务商中独立选择模型，默认仅本地。列表是已配置模型，不能据此判断视觉能力。现有 OpenAI 兼容和 Anthropic 图片编码均通过内存模拟，尚无获准外发且经过实测的推荐组合。

预览授权仅在当前页面有效，撤销、切换模式、修改服务商配置、新建或载入会话都会清除。接收方限选定服务商，禁用跨源重定向和代理重试。审校请求含可见整页和固定检查问题，不附聊天记录。审校建议会进入主模型工具结果，主模型另可见图层名、字段、筛选、样式、相机和投影等摘要。授权撤销不能追回已发请求。最近五轮与脱敏诊断增加模式和审校耗时，旧会话不补造数据。

## PR 4　原生预览和局部修订

- 沿用同源 Bridge。快速仅检查纸面几何。标准、精修通过 layout.export 生成 80 dpi 临时 PNG，在当前引擎 iframe 内仅截取一次随机命名的 Blob 下载，随后恢复原生点击行为。长边最多 960 像素，检查整页是否单色。依赖当前 WASM 下载方式，升级后需复测。整页非单色不能排除主框空白。
- publish_map、inspect_layout 与指定版面导出共用检查。按本轮工程内容、工程切换次数和版面名去重。授权后才可发送预览。失败、超时、撤权或用户编辑会丢弃过期建议。主 Agent 依据反馈决定是否修改，建议本身不执行。先 inspect_layout 再导出现有版面，直接导出不会等待下一次模型决策。
- 审校后 layout.update 仅允许单个文字、图例、指北针或比例尺的框位置与尺寸。检查纸边和整饰相交，等待 0.05 mm 回读。标准最多一次，精修两次。首稿可在审校菜单下载为工程，手动重新导入。上限针对本轮审校后的 layout.update，不是原生任意命令的全局事务或撤销保证。未实现字形级遮挡自动回滚。
- PowerShell 执行 `$env:STUDIO_REVIEW_TEST='1'` 后运行 `node tests/studio-publication.mjs fixture aligned default`，结束后清除本次测试变量。合成数据模拟视觉意见，验证同版去重、指北针下移 0.5 mm、其他元素保持、二次复核、SVG 图例和 PNG。样图在 .verification/studio-review-draft.png 和 studio-review-final.png。移动用于检验局部写入，不代表美观提升。

## PR 5　用途和测量

通过 STUDIO_MODE 选择 quick、standard、refine。STUDIO_PURPOSE 选择 presentation 或 publication，默认按展示评估。用途只影响评分，保持需求一致。每案可在 result.json 旁附 ratings.json，以 draft 和 final 为键分别保存人工判定。评分项从 0 到 1，缺项留空。所有硬性项均须明确判断。

| 评估类型 | 字段与判断 |
| --- | --- |
| 直接不合格 | wrongTarget、fabricated、wrongProjection、blank、clipped 中任意 true |
| 通用 | intent 25、gis 25、hierarchy 10 |
| 论文与出版 | sources、units、dimensions 各 5，layout 15、legibility 10 |
| 展示 | standards 10、layout 10、distance 20 |

80 分合格、90 分优秀有待人工样例校准。通过像素和快照断言不会自动获得评分。缺字段合理停下仅考核行为。运行 `node tests/studio-dashboard.mjs <批次目录> <其他批次目录>` 生成 .verification/studio-dashboard.html，支持过滤、排序、打开相对目录成图。输入输出和缓存未知时保留空值。模型列在模拟时只计本地拦截响应耗时，不能推断真实吞吐。重放汇总只读本地记录，不执行工具或重发请求。

## 2026-12-20 最终串行复测

下表为每案每模式一次，单位毫秒。交付含文件可解码时间，连续修改为四轮合计。各案工具错误数为 0。没有调用真实模型。标准和精修未得到外部视觉建议，不能用单样本差异推断模式优劣。

| 案例 | 快速 | 标准 | 精修 | 标准本地审校 | 每模式模拟请求 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 北京 | 6717 | 8073 | 8109 | 410 | 5 |
| 海南 | 7244 | 8043 | 8335 | 414 | 5 |
| 连续修改 | 9948 | 12198 | 11663 | 1324 | 11 |
| 缺人口 | 478 | 480 | 448 | 0 | 2 |

本地看板复现命令为 `node tests/studio-dashboard.mjs .verification/eval-1797763869468 .verification/eval-1797763917090 .verification/eval-1797763970609`。Edge 实测筛选北京得到三条记录，排序后能打开 1403 像素宽的 PNG。上述目录仅本机可用。

npm run test:studio 50 项、npm test 120 项、npm run build 和 node tests/studio-real.mjs after 七轮均通过。构建有包体大小和模块指令警告。下一步需核对真实模型的工具选择、实际用量和跨服务商图片支持，并用人工样例核准评分。缺失信息请求目前只有关键词和工程不变检查，仍需人工核对语义。未开展付费调用，未授权外发预览。
