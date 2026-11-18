# AGISTutor

> 在浏览器里学 GIS，也在浏览器里把 GIS 练习做出来。
>
> Learn GIS in the browser — and build the exercises there too.

[中文](#zh) · [English](#en)

<a id="zh"></a>

## 中文

AGISTutor 是一个纯前端的 GIS 教学台。学习首页把 14 门课程组织成从基础到综合实践的专业路线，包含网页自练、原生实操和课程介绍；教师也能用四步编辑器创建自己的课程。「课程范例」收录外部 GIS 应用，作为课程之外的参考。讲解里的场景地图由 MapLibre 渲染，实操中的 GIS 操作在嵌入的 RustGIS 里完成。课程、工程与学习进度保存在本机浏览器，不需要后端，也不需要账号。

当前状态：本地原型，尚未部署。课程路线已就位。11 门提供代表性任务，程序设计、数据结构和 3S 综合实习提供介绍。

内容分成四层：**14 门专业课程**（路线与介绍）、**3 个课程内案例**（可学习、可互动）、**自定义课程**（教师用编辑器创建）和**外部 GIS 应用范例**（仅供参观的参考项目）。

手机可以阅读并完成网页自练。RustGIS 操作台面向桌面端，课程入口标注哪些操作需要电脑。

### 这个项目服务谁

- **学 GIS 的学生与自学者。** 不需要安装 QGIS/ArcGIS，打开网页就能按路线学；在已开放的案例里，每一步都有任务卡、提示和可以回看的讲解。适合课堂配合，也适合自己补基础。
- **需要出练习的一线教师和助教。** 不用写代码，用表单上传 GeoJSON、编排讲解、设置实操关卡；可以让系统检查“按属性查询”是否选中了预期对象，而不是只让学生自己点“我完成了”。
- **做教研、培训或离线演示的人。** RustGIS 以固定版本的本地 WASM 分发，样式、字体和底图也在本地；启动时只会尝试读取一次 `plugins.rustgis.app` 的插件黑名单，离线时该请求失败但不影响引擎。演示和回归都可以复现。

它不适合这些用途：替代桌面 GIS 做生产制图；多人在线课堂与成绩管理；处理大数据量图层；完整的 SQL 教学环境。这里只覆盖入门教学需要的范围。

### 课程路线：14 门课

学习首页按 **基础（5）→ 核心（4）→ 拓展（3）→ 实战（2）** 组织课程。桌面默认显示先修关系图，也可以切换成列表；手机默认列表，同样能切换。关系只作建议，不限制阅读介绍或进入已开放案例。

点击课程进入详情（形如 `#/curriculum/gis`）：学习目标、建议先修、建设状态和关联案例。页面根据任务显示“可自练”“可试用”或案例入口。首页列出两门校园案例，投影比较由首屏入口进入。

| 案例 | 所属课程 | 讲解 | 实操 | 学生实际做什么 |
| --- | --- | --- | --- | --- |
| 地图为什么会变形？ | 地球科学概论 | 3 节 | 互动比较 | 对比墨卡托和等面积投影 |
| 校园建筑占地面积 | 地理信息系统原理 | 3 | 3 | 用属性条件选出两栋建筑、计算几何面积、在属性表里比较占地 |
| 校园 AED 覆盖分析 | GIS 空间分析 | 4 | 4 | 打开图层、做 300 米缓冲区、裁剪步道、复盘“覆盖范围”和“步行可达”的区别 |

地图学、空间数据库和 GIS 软件实习也提供桌面工作台练习。测量、定位、遥感判读及其他网页练习从课程详情进入。软件实习的两个 .rgis 对照工程来自同一次 300 米缓冲与步道裁剪。待复核版本模拟裁剪输出图层丢失。

完成一个案例只代表这个案例完成，不代表修完整门课程。校园底图与建筑轮廓来自 OpenStreetMap；AED 是教学假设点，不代表真实急救设施位置。

### 课程范例

导航最右侧的 `#/examples` 收录外部 GIS 应用。目前只有 **山海寻踪 / MythMap**：一个把《山海经》文本与地图展示结合起来的 WebGIS 项目（[仓库](https://github.com/hyc1005/mythmap)）。它是外部项目，不由 AGISTutor 制作，也不能直接导入成 AGISTutor 课程；页面只提供仓库链接，方便看完课程后去看看别人怎样组织一个真实应用。

### 自己建一门课

编辑器分四步：**数据 → 讲解 → 实操 → 检查与保存**。

- **数据**：上传 WGS84 GeoJSON，点、线、面分别作为独立图层（同一图层不要混几何类型）；改名、删除、用 ↑↓ 调整叠放顺序。列表第一项在最底层，末项在最上层；调整时各讲解和关卡的已有图层引用会同步换序，不改变显隐。
- **讲解**：每个场景可以设置可见图层、初始视野、重点对象、标注、教学属性表和重点面纹理，也可以写学习问题与观察提示。
- **实操**：每个关卡有任务正文、操作提示、初始图层显隐、初始视野和返回讲解的场景。完成方式有两种：学生手动确认，或配置“检查属性查询结果”——选择查询图层、填写 WHERE 条件、勾选预期对象，学生运行原生查询后由系统按对象身份核对选中结果。
- **检查与保存**：汇总结构、引用、包大小等问题，逐项跳转修改；保存到本机课程目录。

单门课程的配置与数据合计不超过 2 MiB。已保存课程可以从目录“复制并编辑”成新课程，原课程、工程和进度不受影响。示例数据见 [巡检练习数据](public/data/author-exercises/riverside-inspection/)。

### 浏览器里存了什么

- **课程配置**：课程标题、图层索引、讲解与关卡设置，保存课程时写入 `localStorage`；没有保存过的草稿不在其中。
- **课程数据**：随课程保存的 GeoJSON 要素，和配置一起受 2 MiB 上限约束。
- **关卡工程**：每个学生、每个关卡一份 RustGIS 工程快照，与课程分开保存。
- **学习进度**：两个校园案例分别保存步骤位置；投影互动暂不保存进度。
- **编辑草稿**：只存在当前页面内存，刷新即丢失。

课程目录的“导出课程包”会将课程配置、GeoJSON 和署名打包为一个 v1 JSON。另一台电脑可用“导入课程包”创建独立副本。课程包只携带课程内容。RustGIS 工程可从工作台另行导出，学习进度保存在原浏览器。“高级 JSON”用来查看和编辑课程配置。

### RustGIS 是怎么接进来的

AGISTutor 不自研 GIS 引擎，也不把操作做成视频或假截图。需要真实工具时，页面里嵌入 RustGIS——一个用 Rust 编写、编译成 WebAssembly 的 GIS 工作台。

```
浏览器
└── AGISTutor（React）
    └── <iframe src="/rustgis/index.html">
        └── RustGIS（Rust → WASM，本地文件）
```

几个关键点：

- **不是运行时外链，也不是在本仓库编译 Rust。** `public/rustgis/` 里放的是 RustGIS 官方预编译发行包（bundle `dc77ab7f40f8125`），仓库不包含 Rust 工具链，构建时原样复制到 `dist/rustgis/`。
- **同源 iframe 加载。** [src/Lab.tsx](src/Lab.tsx) 用 `/rustgis/index.html?embed&lang=zh&webgl` 打开；WASM 通过本地相对路径初始化，运行时不访问 `web.rustgis.app`。字体地址也在 `fetch` 层被重定向到本地文件。
- **宿主与引擎之间只走 `postMessage`。** 宿主发送载入工程、打开工具（`ui.gp.open`）、切换主题/语言等允许的命令；不直接执行引擎查询，也不伪造结果。学生的选择结果由 RustGIS 回传工程快照，宿主只做身份比对。
- **固定版本，近乎离线。** WASM 约 41 MB，样式、字体和底图也随站点分发；换来的是可复现，并减少对第三方站点可用性的依赖。启动时会请求一次 `plugins.rustgis.app` 的插件黑名单，断网时该请求失败但不阻塞引擎。已在拦截全部外部请求的情况下验证加载与按属性查询；其他工具和后续资源请求没有逐一做离线验证。代价是首次加载较重，升级要手动替换文件并更新校验值。

相关链接：

- RustGIS 源码（纯 Rust 编写的开源 GIS）：[github.com/opengeos/RustGIS](https://github.com/opengeos/RustGIS)
- RustGIS 在线版：[web.rustgis.app](https://web.rustgis.app)。可以直接体验，但版本可能比本项目固定的发行包新。
- 本项目固定的版本、字节数与 SHA-256：[public/rustgis/provenance.json](public/rustgis/provenance.json)
- RustGIS 许可证（Apache-2.0）：[public/rustgis/LICENSE.txt](public/rustgis/LICENSE.txt)

升级 RustGIS 时，替换 `public/rustgis/` 下的 JS、WASM 和 snippets，更新 `index.html` 的入口文件名与 `provenance.json` 里的 hash，然后跑一遍 `npm test` 和 `npm run test:browser`。替换前需要核对消息协议、工具接口与工程快照的兼容性；这些地方有变化时，必须同步调整应用代码，不能只换文件。

### 技术栈与目录

React 19 + TypeScript + Vite + MapLibre GL；RustGIS（Rust/WASM）；测试用 `node:test` 与 Playwright。

```
src/                  React 应用：课程路线、课程详情、案例讲解、Lab、编辑器、查询检查
public/rustgis/       固定版本的 RustGIS WASM 发行包、来源记录与许可证
public/data/          校园数据、巡检作者练习数据
tests/                node:test 单测与 Playwright 浏览器回归
```

### 本地运行

需要 Node.js 24（当前开发与测试使用的版本；更早版本未验证）和带 WebGL 的 Chromium 内核浏览器。

```bash
git clone https://github.com/hyc1005/agistutor.git
cd agistutor
npm install
npm run dev -- --port 5183 --strictPort
```

打开 <http://127.0.0.1:5183/>。也可以直接 `npm run dev`，只是浏览器测试默认找 5183 端口。

### 测试

```bash
npm test               # 配置校验、要素 ID、视图数学、查询判定、课程注册与先修关系
npm run test:browser   # 需要先起 5183 服务；默认使用本机 Edge
```

浏览器测试覆盖建课全流程、学生端、原生 RustGIS 的 Buffer/Clip 与按属性选择、查询结果检查、复制课程、图层顺序，以及课程路线、详情、范例页、手机端导航和窄屏桌面提示。`DEMO_URL` 可以覆盖测试地址。

### 数据、许可与边界

- 校园底图与建筑轮廓：© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，ODbL。使用时保留署名。
- `public/data/author-exercises/riverside-inspection/` 是巡检作者练习用的教学合成数据，不对应真实地点。
- RustGIS：Apache-2.0，许可证随文件放在 `public/rustgis/LICENSE.txt`。
- 本仓库代码尚未附带开源许可证文件；在复用或分发前请先通过 GitHub Issues 联系维护者。
- 课程、关卡工程和学习进度只存在当前浏览器，三者分开保存。清理站点数据后可从课程包恢复课程，可从另存的 RustGIS 工程文件恢复工程。学习进度保存在原浏览器。
- “检查选择结果”核对的是选中对象的身份，不是学生输入过哪段 SQL。等价的 WHERE 条件只要选出同一组对象就会通过。
- 完成一个案例不等同于修完整门专业课程；课程详情页和首页都用“案例已完成”这类表述。

<a id="en"></a>

## English

AGISTutor is a browser-only teaching workbench for GIS. Its home page lays out 14 courses as a route from foundations to integrated practice; eleven include representative practice tasks, and three offer course introductions. Instructors can also build their own courses with a four-step editor, and a separate Examples page points to external GIS applications. Scene maps in explanations are rendered with MapLibre; hands-on GIS work runs inside an embedded RustGIS build. Courses, projects and progress stay in the local browser. No backend, no account.

Status: a local prototype, not deployed. The curriculum route, individual practice tasks and portable course packages are available locally.

The content has four layers: **14 professional courses** (route and descriptions), **3 in-course cases** (learnable and interactive), **custom courses** (built by instructors in the editor), and **external GIS application examples** (reference projects only).

Phones can read the curriculum, course pages and lesson explanations. The RustGIS workbench is desktop-oriented: entry points and direct access show a notice, and mobile lab adaptation is not a goal. Projection comparison is available; campus layers and thematic mapping remain under evaluation.

### Who it is for

- **Students and self-learners.** No QGIS or ArcGIS install, no sign-up. In each open case, short explanations pair with guided tasks, hints and a lab you can revisit. It works for a class demo and for catching up on the basics alone.
- **Instructors and teaching assistants.** Build an exercise without writing code: upload GeoJSON, arrange explanation scenes, define practice stages. A stage can check a native attribute query against the expected selection instead of asking students to mark their own work as done.
- **People running workshops or offline demos.** RustGIS ships as a pinned local WASM build with local styles, fonts and basemap. The only outbound call is a startup request for the plugin blocklist at `plugins.rustgis.app`; offline it fails harmlessly, and loading plus native attribute queries have been verified with every external request blocked.

It is not meant to replace desktop GIS for production mapping, manage a multi-user classroom, process large datasets, or teach full SQL. The scope is introductory teaching.

### The curriculum route: 14 courses

The home page groups courses into **Foundations (5) → Core (4) → Extension (3) → Practice (2)**. Desktop shows the prerequisite graph by default and can switch to a list; phones default to the list and can switch to the graph. Prerequisites are advisory: they never block reading a course or opening an open case.

A course page (for example `#/curriculum/gis`) lists learning goals, suggested prerequisites, build status and linked cases. Courses marked “Planned” or “Introduction only” can be read but have no start button; the three cases below open a lesson.

| Case | Course | Scenes | Lab stages | What students actually do |
| --- | --- | --- | --- | --- |
| Why do maps distort? | Earth Science | 3 sections | Interactive comparison | Compare Mercator and equal-area projections |
| Campus building footprints | GIS Fundamentals | 3 | 3 | Select two buildings by attribute, calculate geometry, compare footprint areas in the attribute table |
| Campus AED coverage | Spatial Analysis | 4 | 4 | Inspect layers, build a 300 m buffer, clip paths to it, then discuss the difference between coverage and walkable distance |

Completing a case means that case is finished, not that the whole course is complete. Campus outlines come from OpenStreetMap; the AED is a hypothetical teaching point, not a real emergency facility.

### Examples

The rightmost navigation entry (`#/examples`) collects external GIS applications. The first is **MythMap**: a WebGIS project that combines the *Classic of Mountains and Seas* with a browsable map ([repository](https://github.com/hyc1005/mythmap)). It is an external project — not made by AGISTutor and not importable as an AGISTutor course. The page links to its repository only.

### Building a course

The editor has four steps: **Data → Explanation → Practice → Review and save**.

- **Data.** Upload WGS84 GeoJSON, one geometry type per layer, then rename, remove or reorder layers with ↑↓. The first layer draws at the bottom, the last on top; existing layer references in scenes and stages follow the new order without changing visibility.
- **Explanation.** Each scene can define visible layers, an initial view, focus features, labels, a teaching attribute table and a hatch pattern for focus polygons, plus a guiding question and an observation note.
- **Practice.** Each stage carries a task body, hints, initial layer visibility, an initial view and the scene to return to. Completion is either manual or a configured attribute query: pick the query layer, enter a WHERE condition and select the expected features. Students run the native query; the check compares selected object identities, not row numbers.
- **Review and save.** Structural, reference and package-size problems are listed with jump-to-fix links. Courses save into the local library.

A course (config plus data) is capped at 2 MiB. A saved course can be duplicated with “Copy and edit” into a new course, leaving the original course, projects and progress untouched. Example data lives in [the inspection exercise](public/data/author-exercises/riverside-inspection/).

### What is stored in the browser

- **Course config** — title, layer index, scenes and stages, written to `localStorage` when a course is saved; unsaved drafts are not.
- **Course data** — the GeoJSON features saved with the course, sharing the 2 MiB limit with the config.
- **Stage projects** — one RustGIS project snapshot per student per stage, stored separately from the course.
- **Progress** — the two campus cases save steps independently; projection interaction progress is not saved yet.
- **Editor draft** — memory only; refreshing loses it.

The course library exports a v1 JSON package with configuration, GeoJSON and attribution. Importing it creates a new course in the receiving browser. RustGIS projects can be exported separately from the workbench. Learning progress stays in the original browser.


Use the Advanced JSON panel to view or edit the course configuration.

### How RustGIS is embedded

AGISTutor does not implement its own GIS engine, and it does not fake operations with screenshots. When real tools are needed, the page embeds RustGIS, a GIS workbench written in Rust and compiled to WebAssembly.

```
Browser
└── AGISTutor (React)
    └── <iframe src="/rustgis/index.html">
        └── RustGIS (Rust → WASM, local files)
```

Key points:

- **Not a remote URL, and not compiled here.** `public/rustgis/` contains the official prebuilt RustGIS bundle (`dc77ab7f40f8125`). This repository needs no Rust toolchain; Vite copies the files to `dist/rustgis/` as-is.
- **Same-origin iframe.** [src/Lab.tsx](src/Lab.tsx) opens `/rustgis/index.html?embed&lang=zh&webgl`; the WASM module is initialised from a relative local path, so the app does not contact `web.rustgis.app` at runtime. A font URL is rewritten in a `fetch` wrapper to load from the local copy.
- **Only `postMessage` between host and engine.** The host loads a project, opens allowed tools via `ui.gp.open`, and switches theme or language. It never executes a protected engine query and never invents a result. The selection comes back in a RustGIS project snapshot, and the host only compares feature identity.
- **Pinned and nearly offline.** The WASM is about 41 MB and ships with the site, along with its styles, fonts and basemap. That buys reproducibility and reduces dependence on third-party availability. A single startup request for the plugin blocklist at `plugins.rustgis.app` is the exception; it fails harmlessly offline. Loading and native attribute queries were verified with all external requests blocked; other tools and later asset requests were not individually tested offline. The cost is a heavier first load and a manual upgrade path.

Links:

- RustGIS source (a free, open-source GIS written in Rust): [github.com/opengeos/RustGIS](https://github.com/opengeos/RustGIS)
- RustGIS hosted build: [web.rustgis.app](https://web.rustgis.app). Useful for a quick look, though it may be newer than the pinned build used here.
- Pinned files, sizes and SHA-256 in this repo: [public/rustgis/provenance.json](public/rustgis/provenance.json)
- RustGIS license (Apache-2.0): [public/rustgis/LICENSE.txt](public/rustgis/LICENSE.txt)

To upgrade RustGIS, replace the JS, WASM and snippets under `public/rustgis/`, update the entry filename in `index.html` and the hashes in `provenance.json`, then run `npm test` and `npm run test:browser`. Before replacing, check compatibility of the message protocol, tool interfaces and project snapshots; if any of them changed, update the application code instead of only swapping files.

### Stack and layout

React 19, TypeScript, Vite and MapLibre GL; RustGIS (Rust/WASM); `node:test` and Playwright for tests.

```
src/                  React app: curriculum route, course detail, lesson scenes, lab, editor, query check
public/rustgis/       Pinned RustGIS WASM build, provenance and license
public/data/          Campus data and the riverside inspection exercise
tests/                node:test unit tests and Playwright browser regressions
```

### Running locally

You need Node.js 24 (the version used for development and tests; older versions are untested) and a WebGL-capable Chromium-based browser.

```bash
git clone https://github.com/hyc1005/agistutor.git
cd agistutor
npm install
npm run dev -- --port 5183 --strictPort
```

Open <http://127.0.0.1:5183/>. Plain `npm run dev` works too; the browser tests expect port 5183 by default.

### Tests

```bash
npm test               # config validation, feature IDs, view math, query checks, curriculum registry
npm run test:browser   # start the dev server on 5183 first; uses the system Edge build
```

The browser suite covers the full authoring flow, the student view, native Buffer/Clip and Select By Attributes, query result checks, course duplication, layer-order regressions, and the curriculum route, detail, examples, mobile navigation and narrow-screen desktop notices. `DEMO_URL` overrides the test URL.

### Data, licensing and limits

- Campus base data and building outlines: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Keep the attribution.
- `public/data/author-exercises/riverside-inspection/` holds synthetic teaching data for the inspection exercise; it does not describe a real place.
- RustGIS: Apache-2.0, with the license kept at `public/rustgis/LICENSE.txt`.
- This repository does not yet ship a license file for its own code; please reach the maintainer through GitHub Issues before reusing or distributing it.
- Courses, stage projects and progress live only in the current browser, in separate stores. After clearing site data, courses must be imported again; projects and progress cannot be recovered from the repository or an export.
- The selection check verifies object identity, not the SQL a student typed. Any WHERE expression that selects the same set of features passes.
- Finishing one case does not mean finishing the whole course; the home and detail pages say “case complete”, not “course complete”.
