# AGISTutor 课程设计贡献指南（Course Design Contributing Guide）

欢迎参与 **AGISTutor** 的 14 门 GIS 与地球科学交互课程共建！  
本项目当前的核心主线是**以《地球科学概论》（`01-earth`）为唯一标杆模板，逐门打磨高质量、可交互、艺术品级的课程舞台与配套手册**。

动手设计前，请先花 3 分钟通读以下两份约束文档：
- **课程硬模板与代码骨架**：[docs/COURSE_TEMPLATE.md](docs/COURSE_TEMPLATE.md)
- **全站视觉母语与双主题规范**：[DESIGN.md](DESIGN.md)（重点看第 6–8 节）

> [!IMPORTANT]
> **边界速览**：AGISTutor 自有代码尚未最终选定开源许可证，大范围 PR 请先在 [GitHub Issues](https://github.com/hyc1005/agistutor/issues) 认领课程并确认方向；严禁上传涉密或未授权的高精度地理坐标数据，也请勿修改 `public/rustgis/` 预编译包。

---

## 1. 课程设计核心规范与 `01-earth` 标杆模板

所有新建或精修课程都必须直接对齐 **01 · 《地球科学概论》（`#/curriculum/earth`）** 的结构与审美标准，做到整站 14 门课视觉同源、交互顺手、零跳动：

### 1.1 整页 4 段式结构（严格统一）
1. **课程页头**：返回路线链接 + 衬线中文大标题。
2. **主交互工作台（`<CourseChapterDeck>`）**：顶部胶囊目录 + 桌面端 **60:40 锁高稳态双栏**（左右卡片固定 `height: var(--stage-h)`，**切换任意章节或点击状态按钮时，高度波动必须 `<= 2px`**）。
3. **延伸图解（2 张同源出版级图解）**：优先采用双主题矢量信息图（SVG）或无字博物志插画板 + 底部极简步骤条（参考 `src/earth-visual-plates.tsx`），严禁在粗糙图片上硬贴不透明白框盖字。
4. **概念速查（折叠手风琴）**：逐条展开核心术语与量化指标，与配套手册保持完全一致。

### 1.2 必用组件与视觉母语（零 `.riv` 专有依赖）
| 模块 | 唯一标准组件 / 底座 | 核心要求 |
| :--- | :--- | :--- |
| **左栏展品外壳** | `<ExhibitFrame>`（`src/ui/ExhibitFrame.tsx`） | 每节统一单行图题栏（`0X 名称 \| 形态`）、固定圆角视窗与可选角落数字仪表/底栏 |
| **3D 切块与标本** | `useStudio` + `pigment()`（`src/ui/diorama-studio.ts`） | 正交锁镜 Three.js + GLSL `fbm`/`grain` 矿物着色器 + `night` 双主题平滑切光 + `StaticPlate` WebGL 降级；**禁止用简陋 Canvas 2D 三角形/梯形拼贴地貌** |
| **参数滑条** | `<TactileSlider>`（`src/ui/TactileSlider.tsx`） | 禁用原生 `<input type="range">`，渲染层配合指数阻尼过渡 |
| **章节自测** | `<ExercismQuiz>`（`src/ui/ExercismQuiz.tsx`） | 放在最后一节，每道题与前序章节 1-对-1 绑定并支持一键回看 |
| **文案与排版** | 冷静准确的科学编辑体 | 1 句核心问题 + 1–2 句结论 + 紧凑量化读数；全站可读文字 `>= 13px`；去 AI 废话，不写“点击这里/拖拽此处”的提示小字 |

---

## 2. 14 门课程当前状态与可认领清单

AGISTutor 主干课程固定为 **14 门（4 阶段 × 4 能力域）**，不在主干拆第 15 门节点。请在 [GitHub Issues](https://github.com/hyc1005/agistutor/issues) 留言认领目标课程后再开启分支：

| 序号 | 课程 ID | 课程名称 | 阶段 | 当前状态 | 建议优先贡献方向 |
| :---: | :--- | :--- | :---: | :--- | :--- |
| 01 | `earth` | 地球科学概论 | 基础 | ✅ **全站标杆（中英双语封板）** | 仅维护与勘误，作为其余 13 门课唯一参考样板 |
| 02 | `survey` | 测量学 | 基础 | 🔜 **下一课首选（已有 5 节初版）** | 接入 `<ExhibitFrame>` 锁高、`diorama-studio.ts` 等高线 3D 切割沙盘与闭合水准平差精修 |
| 03 | `programming` | GIS 程序设计基础 | 基础 | ⏳ 初版待按标杆重构 | 统一 `<ExhibitFrame>` 稳态高度、打磨代码块与地图联动视觉 |
| 04 | `gnss` | 卫星导航定位原理与应用 | 核心 | ⏳ 初版待按标杆重构 | 升级 3D 星座交会/DOP 几何舞台与钟差交互、补齐延伸图解 |
| 05 | `structures` | 空间数据结构与算法 | 核心 | ⏳ 初版待按标杆重构 | 统一四叉树 / R 树 / 拓扑结构视觉母语与稳态布局 |
| 06 | `cartography` | 地图学 | 核心 | ⏳ 初版待按标杆重构 | 承接投影变形实验室、视觉变量与分级设色交互精修 |
| 07 | `gis` | 地理信息系统原理 | 核心 | 📝 待深度课程设计 | 设计图层叠加、矢量/栅格数据模型与空间查询完整 6 节工作台 |
| 08 | `remote` | 遥感原理与图像处理 | 核心 | 📝 待深度课程设计 | 设计电磁波谱、多光谱波段组合与传感器成像几何交互舞台 |
| 09 | `database` | 空间数据库原理与应用 | 拓展 | ⏳ 初版待按标杆重构 | 打磨 PostGIS 空间索引、空间谓词与 SQL 联动演示 |
| 10 | `analysis` | GIS 空间分析 | 拓展 | ⏳ 初版待按标杆重构 | 统一缓冲/叠置/网络分析与地统计（IDW/Kriging）标杆体验 |
| 11 | `development` | WebGIS 设计与开发 | 拓展 | ⏳ 初版待按标杆重构 | 精修瓦片金字塔、3D 图层拆解与 BBOX 请求流交互 |
| 12 | `web3d` | 三维地理信息系统与 Web3D | 拓展 | 📝 待深度课程设计 | 基于 `diorama-studio.ts` 设计 DEM、视域/通视与三维地形水文（D8）舞台 |
| 13 | `software` | GIS 软件工程与系统设计 | 实战 | 📝 待深度课程设计 | 设计系统架构、数据管线与性能权衡交互式推演 |
| 14 | `3s` | 3S 综合应用与前沿专题 | 实战 | ⏳ 初版待按标杆重构 | 串通 RS + GNSS + GIS 综合灾情/城市实战场景 |

> 也欢迎**不写代码**的纯教学贡献：提交概念/公式勘误、补充高质量真实教学案例、或按 `docs/handbook/SCHEMA.md` 编写/校对课程手册。

---

## 3. 每门课完整交付与验收清单

每完成一门课程的精修或设计，须按以下顺序完成交付并通过自动化验收：

### 第 1 步：中文优先交付（Chinese-First）
- **先只做完整中文版**，不要提前私自编写未经审阅的英文版（待中文版 PR 审阅定稿后再补齐英文并接入 `src/i18n.ts` / `src/i18n-curriculum.ts`）。
- 完整交付件包含：
  1. 课程交互工作台组件（`src/<id>-workbench.tsx` + `src/styles/stage-<id>.css`，在 `src/curriculum-detail.tsx` 懒加载）；
  2. 2 张与主舞台视觉同源的延伸图解（`src/visual-cards.tsx`，静态资源路径统一经 `assetUrl()`）；
  3. 概念速查条目（`src/curriculum-detail.tsx`）；
  4. 结构化课程手册（`docs/handbook/NN-<id>.md`，严格遵循 [docs/handbook/SCHEMA.md](docs/handbook/SCHEMA.md) 8 段骨架与 ≥ 6 组问答种子，新术语登记至 [docs/handbook/GLOSSARY.md](docs/handbook/GLOSSARY.md)）。

### 第 2 步：本地自动化与视觉验收（PR 提交前必跑）
本地需 **Node.js 22+**，安装依赖后运行：

```bash
npm ci
npm run build                                 # TypeScript 类型检查 + Vite 生产构建
npm test                                      # 全量单元测试（含课程 DAG、手册 Schema、物理不变量）
VITE_BASE=/agistutor/ npm run build           # 验证 GitHub Pages 子路径资源无 404
```

涉及课程舞台与样式改动时，启动预览后务必跑通浏览器回归（参考 [tests/earth-browser.mjs](tests/earth-browser.mjs) 为新课补充 `tests/<id>-browser.mjs`）：

```bash
npm run dev -- --port 5183 --strictPort       # 终端 1
npm run test:theme                            # 终端 2：12 路由 × 日/夜双主题 0 报错
npm run test:earth                            # 示例：01-earth 切节高度波动 <= 2px、390px 移动端与 WebGL 降级
```

### 第 3 步：发起 PR 与中文验收后补齐英文
- 从最新 `main` 切出单课分支（如 `feat/survey-diorama`），提交 PR 时附 **1440px 日/夜双主题实机截图**，通过 CI（`Type-check, build & unit tests`）后由维护者审阅合入；
- 中文版定稿后，按 [docs/handbook/GLOSSARY.md](docs/handbook/GLOSSARY.md) 术语标准补齐英文版，确保英文长词不撑破按钮与卡片布局。
