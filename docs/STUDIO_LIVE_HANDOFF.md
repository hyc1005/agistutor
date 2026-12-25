# AGISTutor 独立审阅与 Agent 优化交接 · 2026-12-19

已完成独立技术审阅与首批 P0/P1 修复，构建与 31 项 Agent/Studio 单测全绿。未调用付费模型，未在仓库写入任何密钥。工作区仍保留未提交改动，下轮继续前请以本机实际文件为准。

## 本轮已完成（2026-12-19 · 审阅后 P0/P1 修复）

1. **命令自省与 `select.*` 文档补齐**（`src/agent/adapters/rustgis-studio-adapter.ts`、`src/agent/studio-policy.ts`）：
   - 新增只读工具 `list_engine_commands`（支持按 `select` / `layer` / `map` / `labels` / `layout` / `share` / `edit` 命名空间查询），替代被嵌入沙箱拒绝的 `ui.listCommands`。
   - 系统提示词补齐 `select.byAttributes`、`select.clear`、`select.all`、`select.invert` 与 `map.zoomToExtent` / `map.basemap` `color` 说明。
   - 遇到 `error.unknown-command` 时，在错误返回中自动附带对应命名空间的真实可用命令列表。
2. **未知命令命名空间快速熔断**（`src/agent/core.ts`）：
   - 除单命令 3 次熔断外，新增同命名空间连续 2 次 `unknown-command` 立即暂停，避免模型换名盲猜烧光步数与时间。
3. **工程摘要补齐视野与定义查询**（`src/agent/adapters/rustgis-studio-adapter.ts`）：
   - `summarizeProject()` 新增 `camera` 与图层 `definitionQuery`，提示词要求加载数据或切换投影后必须核对视野并按需执行 `map.zoomFull` / `map.zoomToExtent`。
4. **实测脚本日志修复**（`tests/studio-live-map.mjs`）：
   - 在同源 iframe 内监听 `message` 将实际收到的 `rustgis: 'run'` 命令写入 `window.top.ops`；`reply` 改为只抓取 `.studio-msg-assistant .agent-md` 正文。
5. **分栏窄屏空态卡片防遮挡**（`src/studio/studio.css`）：
   - `.studio-shell.has-panel` 下收紧 `.studio-empty` 布局，避免 `02` / `03` 示范卡片被输入框遮挡。
6. **验证**：`npm.cmd run build` 通过；`node --test tests/agent-core.test.mjs tests/studio-policy.test.mjs tests/provider-registry.test.mjs tests/model-discovery.test.mjs` 31/31 通过。

## 历史事实与基线证据（首测记录）

- 前期工作台改造与 `tests/curriculum-browser.mjs` 现状见 [体验审查](STUDIO_EXPERIENCE_AUDIT.md)。
- 真实模型首测证据保留在 `.verification/bj-first/`（`upload.png`、`working-0.png`、`turn-0.png`、`report.json`）：OpenCode Go / `deepseek-v4.1-flash`，首轮 8 次请求、44.7 秒、达到 8 步上限暂停；当时因缺失 `select.*` 说明连猜 5 个无效命令且切换 `albers` 后画布出现空白（35 要素仍在，相机 `center: (0,0)`）。旧版 `Beijing.png` 和 `audit.rgis.json` 属本地脚本分组测试，不能与真实模型自主制图混为一谈。

## 下轮聚焦：Agent 优化待办

1. **查明 Albers 空白原因 + 最小空图校验**：不调付费模型，先本地复现 `china.json` 切 `albers` 后执行 `map.zoomFull` 的结果，再决定是否补视野/像素非空检查与语义高亮工具（如按属性突出要素）。
2. **混合式 Todo 进度清单**：仅复杂任务触发（3–6 项短目标），模型负责拆解、程序依据工程快照核验勾选，替换 `PauseReport` 硬编码的 `['核对当前成果与剩余要求']`；并修正 `ToolTraceGroup` 被纯 reasoning 切碎的问题。
3. **左侧 Agent 平滑收缩为「水滴地球」按钮**：打开 RustGIS 时可一键将左栏以纯 CSS GPU 动效收进角落水滴地球（零额外 WebGL 上下文，复用 `home-droplet-earth.tsx` 配色母语与 `AgentStatus.tsx` 五态玫瑰动画），后台运行不断流，再次点击平滑恢复原分栏状态。
4. **真实模型复测与工作区整理**：通过环境变量临时传入 Key 重跑 `tests/studio-live-map.mjs` 验证修复效果，随后整理并提交工作区改动。

## 下次新会话可直接复制的提示词

```text
请继续推进 AGISTutor 工作台（#/studio）的 Agent 体验与可靠性优化。

先阅读 HANDOFF.md、docs/STUDIO_LIVE_HANDOFF.md，以及 src/agent/core.ts、src/agent/studio-policy.ts、src/agent/adapters/rustgis-studio-adapter.ts、src/agent/ui/AgentStatus.tsx、src/agent/ui/ToolTraceGroup.tsx、src/studio/StudioPage.tsx、src/studio/studio.css 和 src/home-droplet-earth.tsx（仅取其调色板与视觉母语）。以本机实际工作区为准，不要把任何 API Key 写入代码或文档。

本轮按以下顺序推进，每步完成后跑构建与单测验证：
1. 【定位空图根因与补强检查】先不调用付费模型，写最小本地复现检查 china.json 切换 albers 后画布空白是相机未居中还是投影渲染问题；视结果补强最小视野/空图保护（以及必要的要素突出/筛选封装）。
2. 【落地混合式 Todo 进度条】复杂多步制图自动生成 3–6 项用户可读目标（简单单步改色/问答不生成），由程序结合工程快照核验进度，失败项标明原因并暂停，暂停卡片复用同一份 Todo 状态，不再写死“剩余 1 项”；同时优化 ToolTraceGroup，避免单轮多次工具调用被纯思考块切碎显示成“1 步操作”。
3. 【左侧 Agent 收起为水滴地球动效】当 RustGIS 画布打开时，在左栏顶栏/边缘增加收起按钮：用低性能消耗的纯 CSS GPU 缓动（零新增 WebGL，遵守 prefers-reduced-motion）将左栏平滑收成教学页风格的水滴地球浮球；Agent 后台任务不中断，球体融合现有 AgentStatus 五态玫瑰动画与悬停简短状态气泡，再次点击平滑恢复展开状态。
4. 【验证与收尾】运行 npm run build、npm test 与工作室相关 Playwright 回归测试；如需跑 tests/studio-live-map.mjs 实测，请先停下来让我通过临时环境变量提供 Key，不要自行发起付费请求。
```

---

## 2026-12-26 新增交接：RustGIS 栅格（DEM）与空间处理能力打通（Track 2）

> **来源**：用户在 `#/studio` 上传中国某地区 DEM（`output_be`）连续测试 4 轮（高程分级、裁剪 DEM、不裁剪直接分级、生成等高线）均阻塞；已由 GenUI 线完成二进制排查并移交至本 Studio / RustGIS 制图主线推进。

### 1. 实测根因（已通过 `public/rustgis/rustgis-web-5b70f1f73d59e40d_bg.wasm` 二进制实证）
- **引擎内部并非没有栅格/空间处理能力**：`hyc1005/RustGIS@c914726` WASM 中原生存在以下命名空间与模块：
  - `raster.*`：`raster.info`、`raster.symbology`、`raster.stretch`、`raster.bands`、`raster.reliefPreset`、`raster.function`、`raster.functionChain`、`raster.mask`、`raster.mosaic`、`raster.process`、`raster.project`、`raster.rasterize`、`raster.enhance`、`share.exportRaster`；
  - `gp.*`：`gp.tools`、`gp.run`、`gp.batch`、`gp.zonalStats`、`gp.spatialJoin`、`gp.bufferPoint`、`gp.openRaster`、`gp.openViewshed`；
  - `analysis.*`：`analysis.viewshed`、`analysis.lineOfSight`、`analysis.interpolateLine`、`analysis.suitability`、`analysis.routeNetwork`；
  - 二进制命中关键能力词：`hillshade`、`contour`、`clip`、`slope`、`aspect`、`colormap`、`stretch`、`geotiff`、`RasterRenderer`。
- **实际阻塞在于我们的适配层存在两处盲区**：
  1. `src/agent/adapters/rustgis-command-registry.ts` 的 `CommandNamespace` 仅注册了 8 个矢量向命名空间（`select / layer / map / labels / layout / share / edit / table`），导致 Agent 检索 `raster / hillshade / clip / contour` 全返回无匹配；
  2. `src/agent/adapters/rustgis-studio-adapter.ts` 的 `inspect_project`（`summarizeProject`）只读取矢量 `dataset.features / fields`，未识别栅格图层元数据（波段、高程范围、分辨率、当前栅格渲染器），将上传的 DEM 误报为 `geometryType=None, features=0, fields=[]`。

### 2. 分阶段改造建议（待结合用户提供的 QGIS 参考仓库启动）
1. **Phase 2A — 离线 Playwright 实测探测**：向同源 RustGIS iframe 实际发送 `raster.info`、`raster.symbology`、`raster.reliefPreset`、`gp.tools`、`gp.run`、`analysis.*`，确认当前 WASM 通过 `postMessage` 实际开放的命令清单与精确参数 schema（零猜测）。
2. **Phase 2B — 扩展注册表与项目摘要**：
   - 在 `src/agent/adapters/rustgis-command-registry.ts` 新增 `raster` / `gp` / `analysis` 命名空间及参数预检规则；
   - 在 `src/agent/adapters/rustgis-studio-adapter.ts` 的 `inspect_project` 中识别 `layerKind: 'raster'`，输出波段数、min/max 统计与当前色带/山体阴影/拉伸配置。
3. **Phase 2C — 参考 QGIS Processing / Raster Renderer 抽象做语义封装**：
   - 借鉴社区 QGIS Agent / Processing 抽象封装高层工具（如 `style_raster_layer`、`run_geoprocessing_tool`），支持 DEM 伪彩色分级、山体阴影晕渲、裁剪与等高线流程；对 WASM 确未开放的算子保留清晰的 GDAL / QGIS 预处理指令兜底。
4. **约束红线**：保持纯前端同源 RustGIS Bridge、不引入 MCP、不触碰 Studio PR 4 隔离边界、严守全站 WebGL 上下文释放约束。
