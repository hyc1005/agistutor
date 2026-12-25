<div align="center">

# AGISTutor

**在浏览器里学 GIS，也在浏览器里把 GIS 练习做出来。**

[简体中文](README.md) · [English](README.en.md) · [在线体验 (GitHub Pages)](https://hyc1005.github.io/agistutor/)

![Release](https://img.shields.io/badge/version-v1.1.0-0F766E?style=flat-square)
![Stack](https://img.shields.io/badge/React_19-TypeScript_·_Vite_8-1F2937?style=flat-square)
![Engine](https://img.shields.io/badge/Engine-RustGIS_WASM-0F766E?style=flat-square)
![Deploy](https://img.shields.io/badge/Deploy-GitHub_Pages-2563EB?style=flat-square)

<br />

<img src="docs/screenshots/hero-act1-light.png" alt="AGISTutor 首屏 WebGL 透明水滴地球与顶部弯月面" width="880" />

</div>

---

## 界面预览

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/hero-act2-dark.png" alt="暗色琉璃水滴首屏（Precision Obsidian Dark）" />
      <br /><sub><b>Precision Obsidian · 暗色琉璃水滴首屏与夜间模式同步</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/hero-act2-light.png" alt="玩/做/学首页中段与右侧 AI 助教悬浮水珠" />
      <br /><sub><b>玩 / 做 / 学三层首页 · 右侧磁吸 AI 助教水珠停靠</b></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/curriculum-graph.png" alt="14 门课程先修关系图" />
      <br /><sub><b>14 门课程路线图（4 阶段 + 4 能力维度路径）</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/curriculum-detail.png" alt="地球科学概论正交 3D 流域立体切块与锁高双栏工作台" />
      <br /><sub><b>Editorial Diorama 标杆 · 正交 3D + GLSL 矿物着色器工作台</b></sub>
    </td>
  </tr>
</table>

---

## 核心特性

- **面向 GIS 初学者的三幕液态水滴首页**：原生零依赖 WebGL 着色器驱动首屏清透水膜弯月面与独立透明泪滴点阵地球（含相位滞后牵引、尖顶指向与水平面毛细微澜）；随滚动平滑收拢为右侧磁吸「AI 地理助教」水珠入口；滚至页尾重磅坠落北极俯视湖面并触发 2D 波动方程折射涟漪（静默后自动休眠归零 GPU 占用）。
- **AI 地理助教与 Cartographic Studio 工作台（`#/studio`）**：
  - **教学侧栏助教**：点击教学页右侧半露地球打开，支持划词引用与「解释一下」浮窗、分阶段执行时间线与工具轨迹折叠、流式 Markdown 排版、正式设置中心（阅读与动效偏好），以及空态下的双主题 **AgisGeoBot** 地球伙伴（自由公转月球、视线追踪与语义状态切换）。提问后可展开核对本轮引用的正文、图注或实操反馈，读图前逐次确认授权，详见[使用说明与离线评测](docs/TEACHING_AGENT_EVALUATION.md)。
  - **Agent 制图工作台**：在 `#/studio` 中通过自然语言协同内嵌 RustGIS WASM 引擎完成专题图方案规划、投影切换、分级设色、版面布局（图例/比例尺/指北针）与数据上传分析。
- **14 门系统化课程路线**：按 **基础（3）→ 核心（5）→ 拓展（4）→ 实战（2）** 零折返编排，支持关系图/列表切换、悬停双向高亮（上游先修 + 下游解锁）以及按四大 GIS 能力维度（测绘与基准 / 遥感与制图 / 数据与分析 / 算法与工程）筛选高亮。
- **博物志级动态科学可视化（Editorial Diorama）**：以统一 `<CourseChapterDeck>`（60:40 锁高稳态双栏，切节零跳动 `<= 2px`）、`<ExhibitFrame>` 展品外壳、`<TactileSlider>`（无圆点精密游标滑条）与通用正交 Three.js + GLSL 矿物着色器底座（`src/ui/diorama-studio.ts`，零 `.riv` 专有依赖）为标准，将《地球科学概论》升级为全站标杆（海陆水循环 3D 流域切块、地球内部 P/S 波液态外核对照、52 级细分 3D 岩石标本与分支状态机、安第斯俯冲与喜马拉雅 70 Ma 造山切块），并沉淀 [课程硬约束模板](docs/COURSE_TEMPLATE.md) 指导全站 14 门课统一演进。
- **双轨自定义课程引擎 & Course SDK（`#/courses`）**：兼顾教师零代码建课与开发者扩展，提供**标准交互工作台建课**（内置精密滑条、分段控件、自测与速查，基于安全课程 SDK `AGISTutorCourseSDK`）与 **4 步 GeoJSON/RustGIS 地图实操建课**双轨；自带《地球科学概论》双轨官方示范样板、交互式课程结构解剖图、实时联动预览与 `.json` 课程包导入导出。
- **内嵌 RustGIS WASM 原生工作台**：无需安装 QGIS/ArcGIS，通过同源 `iframe` + `postMessage` 在浏览器直接完成缓冲区分析、裁剪、遥感波段组合与 SQL 属性查询，并按对象身份自动核对结果。
- **学习档案与 24 套 EPSG 双皮肤图谱导出**：内置 16 枚测绘检定印章总库（含 4 枚加密隐藏彩蛋与自定义课程客座印章）、分层落章解锁动效、自选 8 枚代表印章策展，以及基于 24 套 EPSG 双皮肤典藏底图（白昼典藏 / 暗黑铜版 × 桌面 16:9 / 手机 9:16）的中英文高清 PNG 导出。
- **纯前端零后端 & 双主题**：课程、工程快照与学习进度保存在浏览器 `localStorage`，支持 Light Studio 与 Precision Obsidian Dark Mode 一键切换并同步至 RustGIS。

---

## 代表性课程与实操

| 案例 / 实验 | 所属课程 | 形式 | 核心学习内容 |
| --- | --- | --- | --- |
| 地球系统：外部水循环、内部圈层、岩石与板块造山 | 地球科学概论 | 正交 3D/GLSL 立体切块 + 分支状态机 + 双语 | 256×192 流域水循环立体切块、3D 剖切地球与 P/S 波液态外核对照、52 级细分 3D 岩石标本与非线性状态机、3D 全球地震带与安第斯/喜马拉雅 70 Ma 造山剖面、5 卡地质年代表与 1-对-1 自测 |
| 两站水准外业接力与闭合差平差 | 测量学 | 单屏 5 节工作台 + 2.5D 外业仿真 | 高程/高差/楼高、斜距与水平距、望远镜调焦读数、手写手簿、4 站闭合水准环容差检核与按站均分平差 |
| 卫星测距与误差排查 | 卫星导航定位原理与应用 | 交互舞台 + SVG 实验 | 1/2/3 星测距交会、手机钟差 Δt 滑块、卫星分布 DOP 对比与多路径/遮挡排查 |
| 暴雨积水监测预警 | GIS 程序设计基础 | 可拖拽代码块 + 地图联动 | 积木式 Python（变量顺序排错、`for + if` 逐行高亮筛选积水/高程监测点） |
| 校园建筑占地面积 | 地理信息系统原理 | 3 节讲解 + 3 关实操 | 属性查询选出建筑、计算几何面积并对比 |
| 校园 AED 覆盖分析 | GIS 空间分析 | 4 节讲解 + 4 关实操 | 300 米缓冲区与步道裁剪，区分直线覆盖与步行可达 |
| 遥感波段与假彩色 | 遥感原理与图像处理 | 卷帘对比 + RustGIS | Landsat 7 真彩（3-2-1）vs 标准假彩（4-3-2）及缺失条带判读 |
| 网页地图分层与瓦片加载 | WebGIS 设计与开发 | CSS 3D 阶梯拆解 + 双视口缩放 | 真实 OSM 校园数据三层（底图/数据/视图）自由旋转拆解、切块缓存、BBOX 筛选与 GeoJSON 下载 |

---

## 技术栈与目录

- **前端**：`React 19` · `TypeScript` · `Vite 8` · `Base UI` · `Motion` · `Sonner` · 原生 `WebGL` 流体/波动方程着色器 · `d3-geo` · `MapLibre GL` · `Three.js`
- **GIS 工作台引擎**：借用开源项目 [RustGIS](https://github.com/opengeos/RustGIS)（Rust → WebAssembly，Apache-2.0）
- **测试与部署**：`node:test`（含教学助手、地学物理不变量、属性不变量、手册结构、档案图谱与 RustGIS 协议校验）· `Playwright` 端到端（含 `test:earth` 切节零跳动与 WebGL 降级回归 + 12 路由双主题巡检）· GitHub Actions 自动部署至 GitHub Pages

> **关于工作台（RustGIS）**：AGISTutor 不自研底层 GIS 引擎，而是直接**借用并内嵌开源项目 [RustGIS](https://github.com/opengeos/RustGIS)（Apache-2.0）** 作为浏览器端原生 GIS 工作台（`public/rustgis/` 固定发行版，通过同源 `iframe` + `postMessage` 联动，离线可用；也可前往 [web.rustgis.app](https://web.rustgis.app) 体验其独立在线版）。详情见 [provenance.json](public/rustgis/provenance.json) 与 [LICENSE.txt](public/rustgis/LICENSE.txt)。

```text
src/                  React 应用（三幕 WebGL 水滴地球首页、课程路线、单屏交互工作台、RustGIS Lab、双轨建课器）
src/agent/            AI 地理助教核心（分阶段时间线、划词解释、AgisGeoBot、RustGIS 指令协议与多模型适配）
src/studio/           Cartographic Studio 工作台页面（自然语言制图、会话历史与可拖拽分屏面板）
src/course-sdk/       安全自定义课程 SDK（供标准工作台自定义课程复用统一控件与主题）
docs/handbook/        课程结构化手册（当前已完成 01-earth、02-survey 中文初稿，其余待编写；面向阅读、未来 RAG 检索与小模型微调）
public/rustgis/       固定版本 RustGIS WASM 发行包、校验清单与许可证
public/data/          校园矢量、Landsat 影像、巡检合成数据与 96 张 v4 EPSG 典藏底图（WebP）
tests/                node:test 单元测试与 Playwright 浏览器回归脚本
.github/workflows/    GitHub Pages 子路径 (/agistutor/) 自动构建与部署工作流
```

---

## 本地运行与测试

需要 **Node.js 22+** 与支持 WebGL 的 Chromium 内核浏览器：

```bash
git clone https://github.com/hyc1005/agistutor.git
cd agistutor
npm install
npm run dev -- --port 5183 --strictPort
```

访问 `http://127.0.0.1:5183/`。

```bash
npm run build          # TypeScript 类型检查 + Vite 生产构建
npm test               # 运行常规单元测试
npm run test:studio    # 运行 Studio Agent 协议、预算与策略单测
npm run test:teaching  # 运行教学助教端到端回归（14 门课程路由 + 7 个实验页）
npm run test:earth     # 运行 01-earth 日/夜双主题、切节零跳动与 WebGL 降级回归
npm run test:theme     # 运行日/夜间双主题 Playwright 巡检（需先启动 dev server）
npm run test:browser   # 运行完整 Playwright 浏览器回归（需先启动 :5183）
```

---

<details>
<summary><b>数据来源、引擎说明与边界声明（点击展开）</b></summary>

- **校园底图与建筑轮廓**：© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)（ODbL）；AED 点位为教学假设点，非真实急救设施。
- **合成教学数据**：`public/data/author-exercises/riverside-inspection/` 为教学合成数据，不对应真实地点。
- **RustGIS 引擎**：预编译 WASM 包（Apache-2.0，见 [public/rustgis/LICENSE.txt](public/rustgis/LICENSE.txt) 与 [provenance.json](public/rustgis/provenance.json)）。
- **本地存储边界**：课程、工程快照与学习进度均保存在当前浏览器 `localStorage` 中；清除站点数据前建议通过课程目录导出 `.json` 课程包备份。
- **API Key 安全提醒**：AI 助教密钥默认仅保存在当前标签页 `sessionStorage`，仅在手动勾选「在本机浏览器记住 Key」后才会写入 `localStorage`。请勿在公共或机房电脑上勾选。
- **静态托管与跨域（CORS）**：GitHub Pages 静态部署下，浏览器直连外部模型接口受跨域（CORS）限制；请选用支持 CORS 的模型服务、自行配置代理或连接本地模型（如 Ollama）。
- **仓库许可**：本仓库自有代码尚未附带开源许可证文件，复用或分发前请通过 GitHub Issues 联系维护者。

</details>

---

> 💬 **欢迎交流与反馈**：如果对课程路线、交互图解或实操内容有任何建议，欢迎多提 [GitHub Issues](https://github.com/hyc1005/agistutor/issues)，帮助我持续改进课程规划！
