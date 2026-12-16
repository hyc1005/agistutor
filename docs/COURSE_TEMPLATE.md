# AGISTutor 标准课程模板与硬约束规范（`COURSE_TEMPLATE.md`）

> 本规范提取自已封板标杆课程 **01 · 《地球科学概论》（`01-earth`）**，作为后续 13 门课（`02-survey` … `14-3s`）的强制结构与视觉约束。新建或精修任何课程前，必须先对照本模板搭骨架再填内容。

---

## 1. 整页 4 段式结构契约

每门交互课程（`#/curriculum/<courseId>`）严格按以下 4 段自上而下组织，不得随意增删外框套盒：

1. **页头（Course Header）**：返回路线链接 + 衬线中文课程大标题。
2. **主交互工作台（`<CourseChapterDeck>`）**：
   - 顶部横向胶囊目录（`01` … `0N` + 右侧进度计数 `01 / 0N`）；
   - 桌面端（`>= 960px`）**60:40 锁高稳态双栏**（左右卡片统一锁定 `height: var(--stage-h)`，切换任意章节与点击任意状态按钮，**外框高度波动 `<= 2px`**）；
   - 移动端（`< 960px`）自动切为单栏垂直流，390px 视口零横向溢出。
3. **延伸图解（2 张同源出版级卡片）**：
   - 存放于 `src/visual-cards.tsx`，优先使用**出版级双主题矢量信息图（SVG）**或**无字博物志插画板 + 底部极简步骤条**，严禁在粗糙图片上硬贴不透明白框盖字。
4. **概念速查（折叠式手风琴）**：
   - 存放于 `src/curriculum-detail.tsx`，逐条展开核心术语与量化指标，与配套手册 `docs/handbook/NN-<id>.md` 口径一致。

---

## 2. 单节 5 槽位代码骨架（可直接复制）

所有交互节必须通过 `<ExhibitFrame>` 统一左栏展品外壳，消除图题栏缺失与视窗跳动：

```tsx
import { CourseChapterDeck, type CourseChapter } from './ui/CourseChapterDeck';
import { ExhibitFrame } from './ui/ExhibitFrame';
import { ExercismQuiz } from './ui/ExercismQuiz';
import { TactileSlider } from './ui/TactileSlider';

const chapters: readonly CourseChapter[] = [
  {
    id: 'demo-stage',
    code: '01',
    title: '章节短标题（<= 8 字）',
    mission: {
      prompt: '探索目标：一句话说明直接操纵任务',
      done: explored,
      doneLabel: '已完成：一句话收束核心结论',
    },
    canvas: () => (
      <ExhibitFrame
        code="01"
        title="展品名称"
        meta="形态 · 模拟/交互"
        variant="diorama" // 'diorama' | 'globe' | 'split' | 'gallery'
        meter={/* 可选：左上角极简衬线数字仪表 */}
        footer={/* 可选：底部固定高度图例/缩略条/单行轨迹 */}
      >
        {/* 唯一视觉舞台：useStudio(diorama-studio.ts) / Three.js / SVG / MapLibre */}
      </ExhibitFrame>
    ),
    readout: () => (
      <>
        <p className="earth-question">1 句启发式核心问题？</p>
        <div className="earth-prose-head">
          <h3>结论标题</h3>
          <span className="earth-prose-tag">精炼标签</span>
        </div>
        <p className="earth-conclusion">1–2 句冷静准确的科学结论，去 AI 废话。</p>
        <div className="earth-facts-inline">{/* 2–3 个等宽实时量化读数 */}</div>
        <div className="earth-side-controls">
          {/* 分段芯片 / <TactileSlider>（禁止裸用原生 <input type="range">） */}
        </div>
      </>
    ),
  },
  // 最后一节统一使用 <ExercismQuiz> 单题专注流，每题 1-对-1 绑定回跳对应章节
];
```

---

## 3. 视觉渲染与交互硬红线

| 维度 | 强制要求 | 禁止项 |
| :--- | :--- | :--- |
| **3D 立体切块与标本** | 统一复用 `src/ui/diorama-studio.ts`（`OrthographicCamera` + `pigment()` GLSL 矿物着色器 + `night` uniform + `StaticPlate` 降级） | 禁止用简陋 Canvas 2D 三角形/梯形拼贴地貌；禁止引入 `.riv` 专有依赖 |
| **窗口稳态与防跳动** | 左栏用 `<ExhibitFrame>` + 固定高度 footer；右栏动态按钮区预留 `min-height`，标本图锁定高度；轨迹文本单行截断 | 禁止切换章节或点击按钮导致左右外框或底部翻页条上下跳动（`> 2px`） |
| **日/夜双主题** | 全部颜色走 CSS 变量或 GLSL `night` uniform，亮色呈暖宣纸博物图鉴，暗色呈深曜石展柜 | 禁止写死 `#ffffff` 背景、刺眼高饱和荧光色或暗底黑字 |
| **字号与双语铁律** | 全站可读文字 `>= 13px`；先交付完整中文版，经审阅批准后再在 Stage 1 补英文 | 禁止 `10–12px` 蚂蚁字；禁止未经确认私自写英文版 |

---

## 4. 每课封板必跑 4 项自动化验收

1. **构建与单测**：`npm.cmd run build; if ($?) { npm.cmd test }`
2. **切节零跳动 + 交互 + 移动端 + WebGL 降级回归**（参照 `tests/earth-browser.mjs` 为新课编写 `tests/<id>-browser.mjs`）：
   - 桌面 `1440×900` 校验所有双栏章节 `.studio-canvas` 与 `.studio-side` 高度波动 `<= 2px`；
   - `390×844` 移动端校验零横向滚动溢出（`scrollWidth - innerWidth <= 2`）；
   - 屏蔽 `webgl2` 上下文校验静态降级图可见。
3. **全站双主题巡检**：`npm.cmd run test:theme`（12 路由 × 日/夜双主题 0 报错）。
4. **同步文档**：落盘 `docs/handbook/NN-<id>.md` 并更新本地 `course-review.html` 与 `HANDOFF.md`。
