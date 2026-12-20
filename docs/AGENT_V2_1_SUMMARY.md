# AGISTutor Agent v2.1 工作总结报告

> **日期**：2026-12-18  
> **基线**：Agent v2（一核两形态 + 按需挂载路线 B 同源 RustGIS WASM）  
> **状态**：本次所有前端 Agent 体验、制图护栏、可观测性与联调修复均已完成并通过构建、单测与 Playwright E2E 验收；本地预览端口已关闭；知识库与 Decision API 已沉淀独立技术规范文档，暂未启动后端编码。

---

## 1. 本次核心交付总览

### 1.1 流式对话（SSE）与多协议/代理联调
- **双协议 SSE 流式引擎**（`src/agent/types.ts`、`src/agent/core.ts`、`src/agent/transports/direct-llm.ts`）：
  - 支持 OpenAI 兼容协议与 Anthropic Messages 协议的原生 SSE 增量解析（`content`、`reasoning_content` / `thinking_delta`、增量 `tool_calls` 参数拼装），若上游返回普通 JSON 自动无缝回退。
  - 抽象纯函数时间线状态机 `reduceAgentEvent`（`src/agent/ui/chat-stream-reducer.ts`），彻底避免 React StrictMode 下流式消息重复渲染。
- **开发态零缓冲 CORS 代理与自动兜底**（`vite.config.ts`、`src/agent/providers/client.ts`）：
  - 在 Vite dev server 中内置 `/api/llm-proxy`，通过 `res.flushHeaders()` + `reader.read()` 逐块 `res.write()` 实现真正零缓冲 SSE 透传。
  - 前端 `fetchWithCorsFallback` 优先直连，遇浏览器 CORS `Failed to fetch` 时自动回退走 `/api/llm-proxy`，并补齐针对 `401/402/404/429/CORS` 的中文诊断提示。
- **OpenCode Go 会话头适配**：`AgentCore` 为每段对话自动生成唯一 `sessionId`（新建对话自动轮换），请求 OpenCode 端点时自动注入 `x-opencode-session` 请求头满足路由亲和与缓存要求。

### 1.2 RustGIS 画布深度集成与出版级制图护栏
- **画布「关闭」与「释放」双态分离 + 顶部居中悬浮条**（`src/studio/StudioPage.tsx`、`src/studio/studio.css`）：
  - 参考教学实践页 `Lab.tsx` 的 `.lab-actions` 范式，将画布状态灯、`撤销`、`重做`、`关闭`、`释放` 迁至 RustGIS 画布顶部居中悬浮胶囊栏，释放 Agent 顶栏空间。
  - **`关闭`**：隐藏画布面板但保留 `<iframe>` DOM 与当前地图数据，顶栏显示绿点「恢复 RustGIS」可秒回；
  - **`释放`**：彻底卸载 `<iframe>` 并断开桥接，释放全部 WASM 内存与 WebGL 上下文。
- **零遮挡出版级排版工具 + AABB 碰撞护栏**（`src/agent/adapters/cartographic-layout.ts`、`src/agent/adapters/rustgis-studio-adapter.ts`）：
  - 新增 `apply_publication_layout` 工具，内置两套经毫米级精算的 A4 横版（297×210 mm）零遮挡模板：`sidebar-right`（左图右栏 72:22，6mm 绝对净距）与 `wide-bottom`（全幅宽主图 + 底部三栏信息条），自动绑定返回的主图 `frame` ID。
  - 内置 3 套配套视觉主题（`editorial-paper` 典藏纸感风、`atlas-clean` 现代年鉴风、`dark-screen` 暗夜大屏风），出图前自动执行 `map.zoomFull` 杜绝地图裁切。
  - 对手动调用的 `layout.addElement` 施加 **AABB 矩形碰撞拦截**，防止要素覆盖地图框或彼此重叠。

### 1.3 模型接入重构与高精度 UI 融合
- **分组厂商预设与一步极速配置**（`src/agent/providers/registry.ts`、`src/agent/ui/ModelManagerModal.tsx`）：
  - 预设按三组整理：**国内官方**（DeepSeek / 智谱 GLM / 通义 Qwen / 阶跃 Step）、**国际官方**（OpenAI GPT / Anthropic Claude / Google Gemini）、**中转与本地**（OpenCode Go / OpenRouter / 本地 Ollama / 自定义中转）。
  - 常规厂商前台仅暴露 **API Key（支持显示/隐藏与可选「在本机浏览器记住 Key」）+「测试连接」+ 模型选择**，将 Base URL / 协议 / 目录地址收进「高级配置 ▸」。
- **彻底替换原生 `<select>` 与对齐全站视觉母语**（`src/agent/ui/ModelPickerPopover.tsx`、`src/agent/ui/CustomSelect.tsx`、`src/agent/ui/agent-ui.css`、`src/studio/studio.css`）：
  - 自定义可搜索分组模型浮层（含连通状态灯、免 Key 标记、单组快捷刷新）与键盘友好自定义下拉框。
  - 全面复用 AGISTutor 原生色板 Token（`--bg`、`--panel`、`--mint`、青绿 `--accent` `#0f766e` / `#14b8a6`、Obsidian 暗黑模式）、衬线标题（`--font-display`）、触感按钮底边与 6px 自定义细滚动条。
  - 重构输入框为**单层悬浮一体化卡片**（去掉双层套盒，无边框通透输入区 + 柔和聚焦环）。

### 1.4 双轨文件上传（防重复）与本地历史会话
- **双轨上传与去重**（`src/agent/attachments.ts`、`src/studio/StudioPage.tsx`）：
  - **空间数据**（`.geojson` / `.kml` / `.gpx` / `.wkt` / GeoJSON `.json` / 含经纬度列 `.csv`）：按需展开 RustGIS 画布并经 `layer.addDataText` 写入图层；RustGIS 实时回传脱敏图层摘要（图层名、字段、几何类型、要素数）供 Agent 读取，原始坐标不出本机。
  - **参考附件**（`.md` / `.txt` / 普通 `.csv` / `.png` / `.jpg` / `.webp`）：归属对话上下文（支持多模态图片输入），不污染 RustGIS 图层树。
  - 同时校验**内容指纹（文件名 + 大小 + FNV-1a 哈希）**与 **RustGIS 实时图层名**（含在 RustGIS 内部手动上传的图层），防止重复导入。
- **本地历史会话**（`src/agent/history-store.ts`、`src/agent/core.ts`）：
  - 自动持久化最近 30 条会话至 `localStorage`，顶栏「历史」浮层支持一键恢复历史上下文至 `AgentCore`、删除会话与新建对话。

### 1.5 可观测性（DeepSeek Harness 风格）与 ChatGPT 风格阅读体验
- **上下文与缓存观测胶囊**（`src/agent/ui/SessionTelemetryPill.tsx`）：
  - 参考 DeepSeek Harness (`dsh`) 监控维度，在输入框底栏展示紧凑进度条胶囊（`已用上下文 / 模型窗口上限` + `缓存命中率`）；点击展开查看上下文窗口占用、累计输入/输出 Token、前缀缓存 Hit / Miss、轮次与工具成功率、平均耗时，并支持一键 **`复制轨迹 JSON`**。
- **结构化报错与阅读流优化**（`src/agent/ui/AgentMarkdown.tsx`、`src/agent/ui/ToolTraceGroup.tsx`）：
  - 零重依赖安全 Markdown 渲染器（标题、列表、表格、引用、行内代码、带语言标签与一键复制按钮的代码块）；
  - 连续多步工具调用自动收束为单行紧凑汇总胶囊（`已完成 N 步操作 · 420 ms ▸`），错误项提供一键 **`复制报错`**（导出含时间戳、Provider、模型与参数的 JSON 诊断信息）；
  - 升级 System Prompt，输出采用「一句话结论 → 加粗要点/表格 → 2–3 条可执行下一步建议」的清晰结构。

### 1.6 知识库与 Decision API 技术规范
- 产出独立技术契约文档 [docs/AGENT_KB_AND_DECISION_API.md](AGENT_KB_AND_DECISION_API.md)（不绑定具体部署环境），完整定义 14 门课程数据源、`rag_chunks.jsonl` / `sft_seed.jsonl` Schema、`/health`、`/api/decision/route`、`/api/proxy/models`、`/api/proxy/chat`（含 SSE 透传）契约及前端对接槽位。

---

## 2. 联调中定位并修复的关键缺陷

| # | 现象 | 根因 | 修复方式 |
| :--- | :--- | :--- | :--- |
| 1 | React 下 SSE 流式回复出现两条重复消息 | 在 `setState(prev => ...)` 内修改外部 `ref` 违反 StrictMode 纯度 | 改为纯函数 `reduceAgentEvent` 统一管理 `{ items, liveStatus, activeAssistantId }` |
| 2 | OpenCode Go 等中转站 `POST /chat/completions` 报 `Failed to fetch` | 浏览器 CORS 拦截 + 请求头多带非必要 `accept` | 移除多余 `accept` 头 + 新增 `/api/llm-proxy` 与 `fetchWithCorsFallback` 自动兜底 |
| 3 | OpenCode Go 返回 HTTP 400 `MissingSessionID` | 服务端强制要求每会话唯一 `x-opencode-session` 请求头 | `AgentCore` 自动维护会话 ID 并在 OpenCode 请求中注入该头 |
| 4 | 流式输出攒到最后一次性吐出 | 代理层使用 `Readable.fromWeb().pipe(res)` 且未 `flushHeaders` 触发 16KB 缓冲 | 改为 `res.flushHeaders()` + `reader.read()` 逐块 `res.write()` 零缓冲透传 |
| 5 | Agent 调用 `open_workspace_panel` 后仍报「无 RustGIS 工具」 | `AgentCore` 循环前快照了 `tools` + React `setMountedPanel` 异步导致 `ref` 未及时更新且未等 WASM 就绪 | 每步动态刷新 `tools`/`systemPrompt` + 同步更新 `mountedPanelRef` + `onPanelOpened` 等待 `bridge.status === 'ready'` |
| 6 | `load_sample_or_geojson` 连续报错缺 `fileName` / 示例名 | RustGIS `layer.addDataText` 要求 `fileName`（非 `name`），`layer.addSample` 内置示例名为 `countries` | 修正参数映射并自动补齐 `.geojson` 后缀；默认示例名设为 `countries` |

---

## 3. 验证与测试结果

- **类型检查与生产构建**：`tsc --noEmit && vite build` 通过（0 报错）。
- **Agent / 布局 / 附件 / 历史 / Provider 单测**：`13/13` 全绿（`tests/agent-core.test.mjs`、`tests/provider-registry.test.mjs`），涵盖多步工具调用、3 次失败熔断、OpenAI/Anthropic SSE 流式解析、空间/文档双轨去重、历史聚合、A4 出版模板零重叠几何断言。
- **全站既有单测**：`120/120` 全绿（`npm test`）。
- **Playwright E2E 实机验收**（`tests/studio-e2e.mjs`）：通过零原生 `<select>`、自定义模型搜索、SSE 流式 + Markdown + 思考折叠、RustGIS `打开 → 关闭（保留 iframe）→ 恢复 → 释放（卸载 iframe）` 全闭环及日/夜间双主题实机截图检查。

---

## 4. 已知边界与待议后续方向（供评审参考）

1. **纯静态部署（GitHub Pages）下的 CORS 边界**：当前 `/api/llm-proxy` 仅在本地 `vite dev` 生效；生产静态站点直连不开放浏览器 CORS 的中转站（如 OpenCode Go）时，仍需后续部署独立网关/Decision API（契约已就绪，见 `docs/AGENT_KB_AND_DECISION_API.md`）。
2. **历史会话存储容量**：当前使用 `localStorage`（上限约 5MB，保留最近 30 条不含原始大图）；若未来需要持久化大量图片附件或超长轨迹，建议平滑升级至 `IndexedDB`。
3. **14 门课程知识库提炼与 Decision 路由**：暂按约定搁置，待确定后端部署方案后可按 `docs/AGENT_KB_AND_DECISION_API.md` 直接启动。
4. **制图能力进阶**：当前出版模板覆盖 A4 横版左右分栏与宽幅底栏；后续可按需扩展分级设色向导、自动导出预览图并在对话内直接渲染成图缩略图。
