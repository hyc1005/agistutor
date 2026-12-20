# AGISTutor 课程容器（`CourseChapterDeck`）视觉重构简报

> **用途**：供 Claude 快速评估当前课程交互容器的视觉问题并给出重构方案/直接改写代码。本文已浓缩全部必要上下文，**无需扫描整个仓库**。

---

## 1. 目标与审美方向

- **核心目标**：将当前“像后台表单弹窗 / 老式 PPT 播放器”的多节课程容器，重塑为**生动、好看、优雅、简洁、可视化程度高（Canvas-first）**的现代科学/制图交互工作台。
- **气质定位**：清爽冷中性科研与制图工作室风格（参考 *Brilliant*、*Stripe Docs*、*Observable*、*Bartosz Ciechanowski*、*Exercism*），强调**视觉画布主导、材质与留白层级、克制微动效**，彻底去除廉价硬分割线与厚重三明治边框感。

---

## 2. 当前实现快照（仅涉及 2 个核心文件）

- **组件**：`src/ui/CourseChapterDeck.tsx`
- **样式**：`src/styles/ui-primitives.css`（L421–L729）
- **使用处**：`src/earth-workbench.tsx`（6 节）、`src/survey-workbench.tsx`（5 节），后续将作为全站 14 门课的统一模板。

### 页面上下文
- 页面背景：亮色 `#F4F6F8` / 暗色 `#0C1116`；主容器宽度 `min(1060px, calc(100% - 112px))`。
- 容器上方：「← 课程路线」+ 课程标题 + 右侧「进入 RustGIS 实操」按钮。
- 容器下方：「延伸图解」卡片区。

### 当前 DOM 与 CSS 结构（痛点来源）
```text
.chapter-deck  (纯白 #fff, 1px solid #E2E8F0, radius 14px, 桌面写死 height: 540px)
├── .chapter-toc          (浅灰条 #F8FAFC + border-bottom; 横排 01~06 胶囊按钮, 激活态白底小框)
├── .chapter-stage-viewport (flex: 1, padding: 18px 24px, overflow-y: auto)
│   └── .chapter-split    (Grid 1.1fr : 1fr, gap 28px)
│       ├── .chapter-canvas  (左栏居中, 无底托直接浮在纯白背景上)
│       └── .chapter-readout (右栏顶对齐, 左侧 1px 硬竖线分割, 下方大片留白)
└── .chapter-footer       (浅灰条 #F8FAFC + border-top; 左侧多为空白, 右侧 上一节/下一节 按钮)
```

### 核心视觉痛点
1. **三明治弹窗感太重**：上下两条 `#F8FAFC` 灰条夹纯白区 + 四周细框，像 B 端向导弹窗（Wizard Modal）。
2. **画布孤立无舞台感**：3D 地球 / SVG 图解直接裸浮在纯白死白区，缺少画布底托/光影/空间锚点。
3. **写死 `540px` 导致重心失衡**：左空、右下空、底栏左空，整体松散缺乏呼吸节奏。
4. **`1px` 硬线过度切割**：外框、顶栏底线、底栏顶线、中间竖线全靠 `#E2E8F0` 硬切，而非靠面色差与留白建立层级。
5. **顶栏 Tab 与正文割裂**：6 个按钮被压在窄灰条里，激活态像浮在灰条上的补丁，视觉不连贯。

---

## 3. 同类优秀产品的参考模式

| 参考对象 | 核心做法 | 可借鉴点 |
| :--- | :--- | :--- |
| **Exercism** | 导航与内容区解耦，卡片靠柔和底色差与层次区分，不把目录/正文/翻页硬塞进定高三明治框 | 轻量化章节导航，释放内容区呼吸感 |
| **Brilliant.org** | 无外框沉浸焦点流；顶部极简分段进度条；画布占绝对视觉中心 | 弱化容器边框，提升画布占比与沉浸感 |
| **Bartosz Ciechanowski / Josh Comeau** | 画布拥有独立材质底托（浅灰/微网格/柔和内影），视觉主体突出 | 给左栏交互画布赋予专属“科学舞台底托” |
| **Stripe Docs / Linear / Observable** | 章节切换外置（纯下划线或胶囊分段器）或左侧窄轨；左右靠面色差分隔；翻页收束至右栏底部，去掉厚重底栏 | 去掉顶底灰条，用“面色差”替代 `1px` 硬线 |
| **Scrimba / Codecademy** | Canvas-first（画布占 60–70%），讲解作为紧凑侧栏依附 | 拉大可视化画布权重，压缩冗余留白 |

---

## 4. 不可违背的工程与设计约束

1. **主题色系**：保留冷中性工作室色阶，同时兼容日/夜间 CSS 变量（`--bg`、`--panel`、`--surface`、`--line`、`--ink`、`--muted`、`--accent: #0F766E` / 暗色 `#14B8A6`），严禁写死 `#fff` 或黑色字。
2. **组件复用**：内部滑条继续使用 `<TactileSlider>`，自测题继续使用 `<ExercismQuiz>`，不破坏 `CourseChapter` 的 `canvas / readout / render / mission` props 接口（或只做向后兼容扩展）。
3. **中文优先**：只改中文版与样式，暂不修改英文翻译。
4. **可读性与性能**：最小字号 `>= 13px`；动效仅用 `transform` / `opacity`；不引入新第三方依赖。
5. **响应式与未来兼容**：保留 `@container deck` 或等效窄宽自适应，兼容移动端及未来右侧分栏。
