# `hyc1005/RustGIS` 路线 B 自编译补丁指南

本指南用于在你的 Fork 仓库 [`hyc1005/RustGIS`](https://github.com/hyc1005/RustGIS) 中放开**同源嵌入页**的 `postMessage` 引擎命令白名单，并可选本地化 `geolibre-wasm` 资源。

---

## 1. 同源嵌入白名单放行（`apps/rustgis-web/src/embed.rs` & `web.rs`）

### 1.1 修改 `apps/rustgis-web/src/embed.rs`

在 `UI_EMBED` 下方新增同源判定与引擎命令白名单函数 `runnable_for(command: &str, same_origin: bool) -> bool`：

```rust
/// 同源嵌入页可额外执行的引擎命令前缀（仅保留内存态工程操作、GP、制图、导出与原生 Undo/Redo）。
const SAME_ORIGIN_PREFIXES: &[&str] = &[
    "map.",
    "layer.",
    "labels.",
    "layout.",
    "select.",
    "edit.",
    "gp.",
    "share.",
    "project.",
    "table.",
    "bookmark.",
];

/// 同源嵌入页仍显式禁止的桌面端本地路径或高危命令。
const SAME_ORIGIN_DENY: &[&str] = &[
    "project.open",
    "project.save",
    "project.saveAs",
    "project.saveTemplate",
    "project.package",
    "layer.addDatabase",
    "layer.addSql",
    "plugins.install",
];

pub fn runnable_for(command: &str, same_origin: bool) -> bool {
    if UI_EMBED.contains(&command) {
        return true;
    }
    if !same_origin {
        return false;
    }
    if SAME_ORIGIN_DENY.contains(&command) {
        return false;
    }
    SAME_ORIGIN_PREFIXES.iter().any(|prefix| command.starts_with(prefix))
}
```

### 1.2 修改 `apps/rustgis-web/src/web.rs`

在 `Embed` 结构体中记录 `same_origin: bool`（通过 `window.location().origin()` 与首次合法消息的 `sender` 比对）：

```rust
// 在 Embed::listen 中获取当前 iframe 自身 origin
let self_origin = window.location().origin().unwrap_or_default();
```

在 `Embed::exchange` 处理 `Msg::Run` 时：

```rust
Some(Msg::Run { id, command, params }) => {
    let same_origin = self
        .origin
        .borrow()
        .as_deref()
        .is_some_and(|o| !self.self_origin.is_empty() && o == self.self_origin);
    let outcome = if crate::embed::runnable_for(&command, same_origin) {
        app.run(&command, params)
    } else {
        Err(format!("{command}: only the app's own commands (ui.*) run from the embedding page"))
    };
    self.answer(&crate::embed::result(id, outcome));
}
```

---

## 2. `geolibre-wasm` 本地化（`apps/rustgis-web/src/geolibre.rs`）

将第 19 行从第三方 CDN 改为同源相对路径：

```rust
// 原代码：
// const BASE = "https://cdn.jsdelivr.net/npm/geolibre-wasm@1.10.1";
// 改为同源相对路径（将 geolibre-wasm 包中的 tools.mjs 与 geolibre-cli.wasm 放到 public/rustgis/geolibre/）：
const BASE = "./geolibre";
```

注意同步移除 `tools.mjs/+esm` 中的 `/+esm` 后缀（本地直接托管 ESM 文件 `tools.mjs`）。

---

## 3. 编译与同步到 AGISTutor

```bash
# 在 hyc1005/RustGIS 根目录执行
cd apps/rustgis-web
trunk build --release
```

将生成的 `dist/web/` 中的以下文件同步到 AGISTutor 的 `public/rustgis/`：
- `rustgis-web-<hash>.js`
- `rustgis-web-<hash>_bg.wasm`
- `snippets/rustgis-web-<hash>/inline0.js`
- 更新 `public/rustgis/index.html` 中的模块导入文件名与 `public/rustgis/provenance.json`。
