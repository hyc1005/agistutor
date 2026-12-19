# RustGIS WASM 命令总线与 `postMessage` 协议实测规格（Phase 1）

> 实测目标：`public/rustgis/rustgis-web-dc77ab7f40f8125_bg.wasm`（上游来源：`opengeos/RustGIS` / `https://web.rustgis.app`）
> 实测日期：2026-12-17

---

## 1. 关键实测结论（核心发现）

通过 Playwright 对内置 `rustgis-web` WASM 执行真实 `postMessage` 探测，明确了以下硬性边界：

### 1.1 `postMessage` 请求与回执协议
- **父页面发送命令**：
  ```ts
  iframe.contentWindow.postMessage(
    { rustgis: 'run', id: 'req-1', command: 'ui.gp.open', params: { ... } },
    location.origin,
  );
  ```
- **RustGIS 返回标准回执**：
  ```json
  // 成功
  { "rustgis": "result", "id": "req-1", "ok": true, "value": null }

  // 失败 / 被拒绝
  { "rustgis": "result", "id": "req-1", "ok": false, "error": "gp.run: only the app's own commands (ui.*) run from the embedding page" }
  ```

### 1.2 核心安全沙箱限制：`postMessage` 仅允许 `ui.*` 命令
实测证实，官方编译的 `web.rustgis.app` WASM 二进制在嵌入态（embedding page）对 `postMessage` 做了显式白名单限制：
- **允许通过 `postMessage` 直接执行**：`ui.*` 命名空间命令（返回 `ok: true`）。
- **禁止通过 `postMessage` 直接执行**：引擎核心命令（`gp.run`、`gp.tools`、`layer.*`、`map.*`、`select.*`、`edit.undo`、`edit.redo`、`project.*`、`raster.*`），均返回：
  > `only the app's own commands (ui.*) run from the embedding page`

### 1.3 双向工程同步通道（`{ rustgis: 'project', text }`）完全开放
与 `ui.*` 并行，RustGIS 与父页面之间存在完整的**双向工程 JSON 同步通道**：
- **RustGIS → 父页面**：每次工程状态变化（图层增删、可见性、选中要素、投影、空间分析结果）都会主动发送 `{ rustgis: 'project', text: string }`（完整 `.rgis` JSON）。
- **父页面 → RustGIS**：父页面随时可以发送 `{ rustgis: 'project', text: JSON.stringify(updatedProject) }` 将修改后的工程状态即时热加载进 RustGIS 画布。

---

## 2. 实测可用命令清单（无需修改 WASM 即可使用）

### 2.1 通过 `postMessage({ rustgis: 'run' })` 可直接调用的 `ui.*` 命令

| 命令 ID | 参数示例 | 实测结果 | 用途 |
| :--- | :--- | :--- | :--- |
| `ui.gp.open` | `{ tool: 'buffer' \| 'clip' \| 'selectByAttributes' \| 'calculateGeometry', values: { input, distance, units, output, ... } }` | `ok: true` | 打开空间分析工具并自动预填全部参数 |
| `ui.pane.geoprocessing` | `{ open: true }` / `{ close: true }` | `ok: true` | 开关地理处理工具箱面板 |
| `ui.pane.contents` / `symbology` / `history` / `catalog` / `details` / `design` / `sql` / `labeling` / `editing` / `bookmarks` / `assistant` | `{ open: true }` / `{ close: true }` | `ui.*` 白名单内 | 开关 RustGIS 内部各功能面板（含其内置 `assistant` 面板） |
| `ui.theme` | `{ dark: boolean }` | `ok: true` | 切换日/夜间主题 |
| `ui.language` | `{ code: 'zh' \| 'en' }` | `ok: true` | 切换界面语言 |

### 2.2 通过「工程 JSON 变更 + `{ rustgis: 'project', text }` 同步」可直接实现的无感全操控能力
即使不重新编译 RustGIS WASM，外部 Agent 的 `Command Bus` 也可通过读取最新 `RustProject` JSON、在前端执行空间计算（`@turf/*` / `geolibre-wasm`）或修改图层/投影/选择集、并推送 `{ rustgis: 'project', text }` 回写到 RustGIS，同时在 `Command Bus` 中维护完整 **Undo/Redo 快照栈**：
- **图层管理**：开关图层可见性、重命名、调整顺序、删除图层、新增 GeoJSON 图层；
- **属性筛选与选择**：按条件筛选要素并写入图层选中集合（`selected` row indices）；
- **空间分析落图**：缓冲区（`@turf/buffer` 等）、裁剪、质心、面积/长度字段计算，生成新图层直接写入工程并显示在 RustGIS 中；
- **地图与投影控制**：切换 `map.projection`（如 WebMercator / Equal Earth / 等积投影）、调整视图范围与图例样式；
- **一键撤销/重做**：`Command Bus` 维护每一步变更前的 `RustProject` 快照，随时回退。

---

## 3. Phase 2 独立工作台（`#/studio`）的三种技术路线对比

基于上述实测事实，构建独立 AI GIS 工作台有三条清晰路线：

| 路线 | 实现方式 | 优点 | 局限 |
| :--- | :--- | :--- | :--- |
| **路线 A（推荐现阶段落地）：双通道 Command Bus** | **`ui.*` 命令（`postMessage`） + `RustProject` JSON 直接操控（含 `@turf/*` 计算与 Undo 栈）** | 零修改 RustGIS WASM，直接基于当前仓库运行；Agent 既能操控图层/投影/筛选/缓冲区/裁剪直接落图并一键撤销，又能调 `ui.gp.open` 与各面板 | 复杂高级工具（如栅格重采样/地统计）需通过 `ui.gp.open` 唤起面板或后续接入 `geolibre-wasm` |
| **路线 B（长期最强）：自编译放开 `postMessage` 白名单的 RustGIS WASM** | Fork `opengeos/RustGIS`，在 `rustgis-web` 的 `postMessage` 入口放开同源父页面对 `gp.run` / `layer.*` / `map.*` / `select.*` / `edit.undo` 的调用并重新编译 WASM | 可直接原生调用 RustGIS 全部 300+ 引擎命令，与 RustGIS 原生 Undo 栈完全统一 | 需要维护一份自编译的 Rust/WASM 构建产物（~41 MB） |
| **路线 C：直接复用 RustGIS 内置 `ui.pane.assistant`** | 在 `#/studio` 中通过 `ui.pane.assistant` 唤起 RustGIS 自带助教面板 | 零前端开发量 | 无法接入你未来自建的服务端 Decision API、无法与 AGISTutor 统一路由与主题样式对齐 |

> **架构建议**：先按 **路线 A** 定义标准 `CommandSpec` 接口（例如 `layer.set_visibility`、`map.set_projection`、`select.by_attribute`、`gp.buffer`、`gp.clip`、`ui.open_tool`、`history.undo`）。底层执行器先走「`ui.*` + `RustProject` JSON 双通道」；未来若你决定自编译放开白名单的 RustGIS WASM（路线 B），只需替换底层 Transport 适配器，**上层 Agent Prompt、Tool Schema、Split-Pane UI 与服务端 Decision API 协议一行不用改**。
