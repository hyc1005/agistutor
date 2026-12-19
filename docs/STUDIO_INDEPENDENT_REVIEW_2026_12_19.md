# AGISTutor 独立技术审阅与产品体验评估报告

> **审阅日期**：2026-12-19  
> **审阅基线**：分支 `feat/studio-agent-optimization`（提交 `7b3ce66`）及 `.verification/bj-first/` 真实模型首测记录  
> **审阅边界**：纯静态代码与实测产物审阅；未修改源码、未调用付费模型、未写入任何凭据  
> **适用对象**：供下一阶段研发与跨模型（GPT / Codex）交叉评审与落地执行参考

---

## 1. 总体评价

当前 AGISTutor 工作台（`#/studio`）已经具备较完整的工程骨架：首屏零 WASM 快速加载、SSE 双协议流式对话、OpenCode 风格三页签设置、同源 RustGIS WASM 嵌入与基础撤销/重做闭环均已成形。

但在真实模型（`deepseek-v4.1-flash` via OpenCode Go）配合真实中国省级行政区数据（`china.json`，35 个要素）执行“独立制作北京市专题地图”时，任务在约 45 秒、8 次请求、13 条引擎命令后达到上限暂停，最终画布空白且未突出北京市。

**核心症结不在模型智商，而在工具链与反馈闭环存在三处硬缺口**：
1. **缺少单图层按属性拆分/高亮与字段样本探测工具**：面对单文件 35 省数据，模型无法通过现有工具实现“北京强调色 + 其余浅灰/独立透明度/仅标注北京”。
2. **缺少几何视野与空图自检闭环**：切换 `albers` 投影后相机留在 `(0, 0)`，中国要素全部落在视口外，而工程摘要未提供图层外包框（`extent`）与视口重叠判定，Agent 对空白画布完全无感。
3. **执行链路透明度与缓存效率不足**：每步改写 `messages[0]` 击穿前缀 KV Cache；单轮多步工具调用被 `reasoning` 切碎；硬编码步数预算与虚假剩余步骤提示降低了用户信任感。

> 注：提交 `7b3ce66` 已在首测后补齐 `list_engine_commands`、`select.*` 说明、同命名空间 2 次熔断及 `summarizeProject` 的 `camera` 字段，但上述三类结构性问题尚未根治。

---

## 2. 真实 AI 制图失败根因分析（`bj-first`）

基线证据：`.verification/bj-first/report.json`、`upload.png`、`working-0.png`、`turn-0.png`、`tests/studio-live-map.mjs`。

| 维度 | 现状与根因（标注已确认 / 推测） |
| :--- | :--- |
| **1. 反复调用不存在的命令** | **【已确认】**首测时提示词仅写 `select.*` 通配符，模型连猜 5 个错误命令（`select.byAttribute` / `select.where` / `select.features` / `select.filter` / `select.byExpression`）并触发被拒的 `ui.listCommands`。<br>**【已确认 · 仍未解决】**更深层原因是能力断层：`select.byAttributes` 只能产生临时选择高亮，不能对单图层中北京与其余 34 省分别设色、调透明度、单独标注（此前本地测试是在 Node.js 外部手工按 `adcode === 110000` 拆分后上传的，见 `docs/STUDIO_EXPERIENCE_AUDIT.md:20`）。同时模型看不到字段唯一值样本，只能盲猜 `'北京'` 还是 `'北京市'`。 |
| **2. 提示词与工具描述** | **【已确认】**提示词分散在 `src/studio/panel-registry.ts:22-71`、`src/agent/adapters/rustgis-studio-adapter.ts:70-91`、`src/agent/studio-policy.ts:32-39` 三处。<br>**【已确认 · 严重性能缺陷】**`src/agent/core.ts:185-187` 在画布变化时直接向 `this.messages[0].content` 追加 `最新画布状态`，破坏系统提示词前缀稳定性，导致 DeepSeek / Anthropic / OpenAI 前缀 KV Cache 失效。<br>**【已确认】**高低层工具（如 `edit_layer_style` vs `run_rustgis_command("layer.color")`）重叠且 `run_rustgis_command.params` 无具体 Schema；`RUSTGIS_COMMAND_CATALOG` 手写且不完整（缺 `layout.*`、`layer.rename/move/zoomTo/remove` 参数及 `gp.*`/`table.*` 等）。 |
| **3. RustGIS 工具发现机制** | **【已确认】**当前 `list_engine_commands` 为前端静态字典，随 WASM 演进必然漂移。短期应将高频制图操作收敛为强类型领域工具；中长期建议在 `hyc1005/RustGIS` 同源放开只读 `engine.describeCommands` 真自省接口。 |
| **4. 自主恢复策略失效** | **【已确认】**`7b3ce66` 新增的 `unknown-ns` 2 次熔断（`src/agent/core.ts:268-279`）仅检查 `call.args.command`，**对 `run_rustgis_batch` 完全无效**；同时 `run_rustgis_batch` 内部 `try/catch` 直接返回错误（`src/agent/adapters/rustgis-studio-adapter.ts:601-611`），绕过了 `callTool` 的 `unknownCommandHint` 注入逻辑。此外熔断只是急刹车，未提供能力替代路径。 |
| **5. 动态预算设计** | **【已确认】**`src/agent/studio-policy.ts:19-41` 依赖中文关键词正则划分 4/8/12 步与 4/16/40 命令，导致“北京专题地图”因未命中 `布局/出版/A4` 被误判为 8 步上限；`question` 正则直接清空 `tools = []`（`src/agent/core.ts:181`），连 `inspect_project` 都禁止调用；`CommandBudget.estimateSeconds`（`src/agent/adapters/command-budget.ts:35-38`）仅统计几十毫秒的引擎耗时，忽略 5–8 秒的模型等待，估算失真。 |
| **6. 空白画布未被发现** | **【已确认】**`report.json` 显示 `projection: {"Custom":"albers"}`，`camera: {center:{x:0,y:0}, res:10010.16}`，`turn-0.png` 呈纯浅红空白。<br>**【推测 · 需本地复现确认】**RustGIS 默认 `albers` 投影中心偏离中国区域且切投影后未自动缩放至图层范围。<br>**【已确认】**即便 `7b3ce66` 补充了 `camera`，摘要仍缺图层 `extent`、视口 `viewportExtent` 及重叠率判定，且无像素非空检测，Agent 无法发现空图。 |

---

## 3. 问题分级清单（P0 / P1 / P2）

### P0（阻塞核心闭环 / 安全与可用性底线）
1. **【已确认】缺少本地属性探测与按属性拆分图层工具**  
   - 位置：`src/agent/adapters/rustgis-studio-adapter.ts:180-303`、`docs/STUDIO_EXPERIENCE_AUDIT.md:20`  
   - 影响：单文件多要素专题突出（如中国数据突出北京）无法由模型自主完成。
2. **【已确认】切投影后空图无保护、无视口/外包框自检**  
   - 位置：`src/agent/adapters/rustgis-studio-adapter.ts:93-135`、`.verification/bj-first/report.json:22-33`  
   - 影响：画布空白但工具返回 `ok: true`，Agent 无法察觉并自愈。
3. **【已确认】每步修改 `messages[0]` 破坏前缀 KV Cache**  
   - 位置：`src/agent/core.ts:175-187`  
   - 影响：多步制图每次画布变更均击穿前缀缓存，推高延迟与推理费用。
4. **【已确认】开发态 `/api/llm-proxy` 存在无限制 SSRF 风险**  
   - 位置：`vite.config.ts:44-82`  
   - 影响：接受任意 `http(s)://` 目标地址并转发自定义 Header，缺少主机白名单与内网/元数据 IP 拦截。
5. **【已确认】RustGIS WASM 86.9 MiB 体积过大 + 离线必弹英文红框报错**  
   - 位置：`HANDOFF.md:7`、`public/rustgis/rustgis-web-5b70f1f73d59e40d_bg.wasm`、`.verification/bj-first/upload.png`  
   - 影响：触发 GitHub `GH001` 警告、加载慢；离线/受限网络时 `countries_chn.geojson` 与 `blocklist.json` 请求失败直接弹出大块英文报错遮挡地图。

### P1（显著影响可靠性、交互体验与国际化）
1. **【已确认】RustGIS 悬浮控制条遮挡引擎原生顶栏**：`src/studio/studio.css:713-729`（`position: absolute; top: 8px` 与 RustGIS 图标及 `Ctrl+K` 搜索框重叠，见 `turn-0.png`）。
2. **【已确认】`run_rustgis_batch` 绕过 `unknownCommandHint` 与命名空间熔断**：`src/agent/adapters/rustgis-studio-adapter.ts:601-611`、`src/agent/core.ts:268-279`。
3. **【已确认】单轮工具调用被 `reasoning` 切碎**：`src/studio/StudioPage.tsx:86-105` 仅合并相邻 `kind === 'tool'` 项，导致 8 步 13 命令碎裂显示为多个“执行了 1 步操作”。
4. **【已确认】切换语言会重绑 `RustGisBridge` 并清空工程快照**：`src/studio/StudioPage.tsx:265-297` 的 `useEffect` 依赖数组包含 `locale`，切换语言会执行 `detach()` 拒绝挂起调用并清空 `latestProject`。
5. **【已确认】中英文适配割裂**：设置弹窗已双语，但 `StudioPage.tsx`、`AgentStatus.tsx`、`ToolTraceGroup.tsx`、`SessionTelemetryPill.tsx`、`studio-policy.ts`、`history-store.ts` 及 `connections.css:70` 仍为硬编码中文。
6. **【已确认】修改 URL 时每次按键静默清空 API Key**：`src/agent/ui/ModelManagerModal.tsx:205-208` 在 `baseUrl`/`modelsUrl` 变更时直接置空 `apiKey` 和 `rememberApiKey`。
7. **【已确认】明文 API Key 存 `localStorage` 无共享域名风险提示**：`src/agent/providers/registry.ts:356-364`。
8. **【已确认】`RustGisBridge` 命令回执与工程快照异步竞态**：`src/agent/adapters/rustgis-bridge.ts:197-217`、`src/agent/adapters/command-budget.ts:64-70`，下一步 `getContext()` 可能读到上一帧快照。
9. **【已确认】连接测试时同步等待外部 `models.dev/api.json`**：`src/agent/providers/discovery.ts:13-37`，离线或国内校园网最多阻塞 4 秒。
10. **【已确认】`connections.css:118-122` 全局覆写 `--font-display`**：覆盖了 `studio.css` 的衬线标题设定。

### P2（体验打磨、技术债与未收尾项）
1. **【已确认】`ToolTraceBundle` 运行中返回 `null`**（`src/agent/ui/ToolTraceGroup.tsx:210`），造成执行期隐藏与完成后布局跳动。
2. **【已确认】`safeParseArgs` 静默吞掉非法 JSON 参数**（`src/agent/transports/direct-llm.ts:20-37`），畸形参数变成 `{}` 误导模型。
3. **【已确认】每轮发送重复调用 `getContext()`**：`StudioPage.tsx:505` 与 `core.ts:140`。
4. **【已确认】`placedRects` 仅内存维护**：`rustgis-studio-adapter.ts:142`，导入工程或手动拖动布局元素后 AABB 校验失真。
5. **【已确认】细节债务**：部分字号 `11px–12px` 低于全站 `13px` 底线；`ModelVisibility.tsx:43` 冗余三元分支；`preferences.ts` 无跨标签页同步；`ProviderPresetId` 含未注册死枚举 `opencode-models`/`local-decision`；`tests/curriculum-browser.mjs` 仍失败（`docs/STUDIO_EXPERIENCE_AUDIT.md:62`）。
6. **【推测】纯静态生产站点（GitHub Pages）直连 OpenCode Go 等无 CORS 服务会失败**：缺少清晰的环境提示。

---

## 4. Todo 工具独立评估与设计规范

### 4.1 方向判断
**合理，但必须克制。** 适合用于 ≥ 3 个独立阶段的复杂制图任务，用于提供实时旁观进度、替换 `PauseReport` 的硬编码剩余步骤、支撑暂停/调整/继续闭环；**绝不能**用于简单问答或单步改色，也不能引入额外的“纯写计划”模型往返延迟。

### 4.2 核心设计原则（综合 Claude Code / OpenCode / Codex 实践）
1. **触发机制**：采用“模型自主按需调用 + 程序兜底”，替代脆弱正则。仅当任务包含 ≥ 3 个阶段时调用 `update_plan`；纯问答/单步编辑禁止调用；只读态不暴露该工具。
2. **混合所有权（模型写意图，程序验事实）**：
   - 模型维护 3–6 条面向用户的短目标（≤ 18 字），同一时刻最多 1 项 `in_progress`；
   - 程序在工具失败、触发熔断或出现 `EMPTY_VIEWPORT` 告警时，自动将当前进行项标为 `blocked` 并附真实错误原因，防止模型“幻觉打勾”。
3. **零额外往返与零缓存破坏**：
   - 允许模型在同一轮 `tool_calls` 中**并行调用 `update_plan` 与首个业务工具**；
   - `update_plan` 不计入 `CommandBudget` 与 `maxSteps`；
   - 计划状态只作为紧凑摘要随工具返回或运行态注入，**严禁改写 `messages[0]`**。
4. **失败、暂停与连续修改**：
   - `PauseCard` 直接消费同一份 `PlanState`（展示已完成 / 阻塞原因 / 待办）；
   - 用户可在展开清单中跳过待办项，或在输入框输入新指令（恢复时提示模型先更新剩余计划）；
   - 任务完成后计划归档到本轮记录；下一轮若是单步微调（如“把北京改成深红”），直接执行不重建 Todo。
5. **界面与现有组件融合**：
   - **停靠在输入框正上方的单行可折叠胶囊**（折叠态：`[玫瑰线动画] 2/5 · 突出显示北京市区域 ▾` + `暂停`），不在聊天流中反复刷屏；
   - 与 `AgentStatus` 五态玫瑰线合一（有 Todo 时不再双份展示状态栏）；
   - 与 `ToolTraceGroup` 分层：Todo 面向普通用户展示目标进度，修复后的 `ToolTraceBundle` 面向进阶用户折叠展示底层命令；
   - 与预算结合：从固定 4/8/12 步数升级为**进展感知预算**（只要持续推进 Todo 且无连续同类错误，放宽至 16 步；连续 3 步无进展或同类报错 2 次即柔和暂停）。

```ts
export type PlanStepStatus = 'pending' | 'in_progress' | 'completed' | 'blocked' | 'skipped';

export interface PlanStep {
  id: string;
  title: string;           // 面向用户的短目标，3..6 项
  status: PlanStepStatus;
  note?: string;           // 阻塞原因或关键验证结果
}

export interface TurnPlan {
  goal: string;
  steps: PlanStep[];
  updatedAt: number;
}
```

---

## 5. 分阶段优化路线与验收标准

### 阶段一：打通真实模型自主制图闭环（P0）
- **改动**：
  1. 新增 `inspect_layer_data`（本地脱敏：唯一值样本、数值统计、外包框）与 `extract_layer_by_attribute`（浏览器本地按属性拆分/派生图层并同步至 RustGIS）。
  2. `summarizeProject` 补齐图层 `extent` 与视口重叠校验；`map.projection` 后默认自动 `map.zoomFull`（除非 `preserveView: true`）；空视口返回 `EMPTY_VIEWPORT` 告警；解决 `RustGisBridge` 命令后等待最新工程快照的同步问题。
  3. 修复 `core.ts` 篡改 `messages[0]` 的 KV Cache 问题；修复 `run_rustgis_batch` 绕过 `unknownCommandHint` 与命名空间熔断的问题。
  4. 收紧 `vite.config.ts` `/api/llm-proxy` 的目标地址校验（拦截内网/回环/元数据 IP，限制合法协议与主机）。
- **验收标准**：
  - 不调付费模型先本地复现 `china.json` 切 `albers` + `map.zoomFull` 非空且居中；
  - 用真实模型（临时环境变量传 Key）重跑 `tests/studio-live-map.mjs` 前 4 轮，0 无效命令循环、0 空白画布、成功突出北京市并支持后续改色/独立标注/调其余省份透明度。

### 阶段二：混合式 Todo 与工作台核心体验修复（P1）
- **改动**：
  1. 落地 `update_plan` 工具、输入框上方可折叠 Todo 胶囊、`PauseCard` 统一数据源与进展感知预算。
  2. 修复 `groupTimelineItems` 被纯 `reasoning` 切碎的问题及 `ToolTraceBundle` 运行期闪烁。
  3. RustGIS 悬浮条改为画布顶部独立非遮挡顶栏；修复切换 `locale` 重绑 `RustGisBridge` 的 Bug；修复编辑 URL 误清 API Key；补齐工作台双语（遵循先中文验收、再补英文原则）。
- **验收标准**：
  - 简单问答与单步修改 0 次触发 Todo；复杂制图自动生成 3–6 项并实时与画布状态一致；
  - 1440px / 768px 顶栏零遮挡，切语言不丢图层，构建 + 单测 + `studio-real.mjs` 全绿。

### 阶段三：WASM 瘦身、离线静音与生产收尾（P1/P2）
- **改动**：
  1. 在 `hyc1005/RustGIS` CI 增加 `wasm-opt -Oz` + LTO 压缩 86.9 MiB WASM，并在嵌入态静默离线 `countries_chn.geojson` / `blocklist.json` 报错弹窗。
  2. `models.dev` 改为后台非阻塞刷新；`localStorage` 记住 Key 增加共享域名风险提示；修复 `tests/curriculum-browser.mjs`。
- **验收标准**：
  - WASM 体积显著瘦身（目标 `< 40 MB`）；离线打开工作台 0 英文红框弹窗；全站回归全绿。

---

## 6. 下一阶段最值得优先做的三件事

1. **补齐“本地属性探测 + 按属性拆分图层 + 空视口自检”三件套**（让真实模型首次具备完整自主制图与防空图能力）。
2. **修复 `core.ts` 破坏 KV Cache 的系统提示词改写 + `run_rustgis_batch` 熔断/提示漏洞**（小改动换取显著延迟、成本与稳定性收益）。
3. **落地克制的“混合式 Todo 旁观条”并修复工具轨迹碎裂与画布顶栏遮挡**（一次性拉齐过程透明度与空间视觉体验）。

---

## 7. 供 GPT / Codex 交叉评审与继续改进的参考提示词

> 可直接复制下方提示词发给 GPT / Codex。

```text
请作为独立的资深软件架构师、AI Agent 工程师和 GIS 制图专家，交叉评审文档 `docs/STUDIO_INDEPENDENT_REVIEW_2026_12_19.md`，并对照当前工作区实际代码给出你的独立判断与落地改造方案。

评审前请先核对以下关键文件（以当前工作区为准，不要依赖历史文档假设）：
- docs/STUDIO_INDEPENDENT_REVIEW_2026_12_19.md
- src/agent/core.ts
- src/agent/studio-policy.ts
- src/agent/adapters/command-budget.ts
- src/agent/adapters/rustgis-bridge.ts
- src/agent/adapters/rustgis-studio-adapter.ts
- src/studio/StudioPage.tsx
- src/studio/studio.css
- src/agent/ui/AgentStatus.tsx
- src/agent/ui/ToolTraceGroup.tsx
- vite.config.ts
- .verification/bj-first/report.json

请按以下要求输出你的评审意见：
1. 【逐条校验与纠偏】指出这份审阅报告中哪些结论准确、哪些有遗漏、哪些存在过度设计或误判，并给出代码行级证据。
2. 【重点评审三个架构决策】
   - 决策 A：在前端适配器层增加 `inspect_layer_data` + `extract_layer_by_attribute`（基于 `RustGisBridge` 本地工程快照拆分，不外传原始坐标）+ 切投影自动居中/空视口自检，是否是解决“单文件省级数据突出北京市”的最优解？与 RustGIS 原生 `definition_query` / `layer.symbology(unique)` 相比各有什么利弊？
   - 决策 B：将 `core.ts` 中动态画布状态从改写 `messages[0]` 改为随 tool result 注入，如何兼顾前缀 KV Cache 命中率与“最新画布优先于历史”的约束？
   - 决策 C：混合式 Todo 工具（`update_plan` 并行调用、模型拆解 + 程序核验 + 输入框上方单行折叠胶囊）是否会增加不必要的复杂度？如果落地，最小可行版本（MVP）应保留哪些能力、砍掉哪些能力？
3. 【给出可执行实施计划】按 PR 粒度拆分阶段一与阶段二的具体改动文件、接口签名、边界情况测试（不调用付费模型的本地复现与单测）和验收标准。

约束：
- 本轮先只做独立评审和方案定稿，暂不修改代码，不要调用任何付费模型，也不要在仓库写入任何 API Key。
- 请保持独立判断，直接质疑不合理之处，不需要迎合原报告。
```
