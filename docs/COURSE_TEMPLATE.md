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
3. **延伸图解（2 张同源 `<EditorialPlate>` 双主题交互 SVG 卡片）**：
   - 存放于 `src/visual-cards.tsx`，统一使用 `<EditorialPlate>`（`src/ui/EditorialPlate.tsx`，锁定 `16:9` 齐平双主题交互 SVG 视窗 + 底部单排 `.button.compact` 分步/筛选按钮 + 单句精炼结论 `<= 45` 字）；
   - SVG 信息图统一使用 `viewBox="0 0 480 270"` 且 `fontSize >= 13.5`，确保屏幕实测字号 `>= 13px`，严禁出现「一卡交互矢量 + 一卡静态图片」的割裂感。
4. **概念速查（折叠式手风琴）**：
   - 存放于 `src/curriculum-detail.tsx`，逐条展开核心术语与量化指标，与配套手册 `docs/handbook/NN-<id>.md` 口径一致。

---

## 2. 单节 5 槽位代码骨架（可直接复制）

所有交互节必须同时通过 `<ExhibitFrame>`（左栏展品外壳）与 `<ChapterReadout>`（右栏 5 槽位排版原语）组装，消除图题栏缺失、左右控件重复与视窗跳动：

```tsx
import { ChapterReadout, CourseChapterDeck, type CourseChapter } from './ui/CourseChapterDeck';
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
      <ChapterReadout
        question="1 句启发式核心问题？"
        title="结论标题"
        tag="精炼标签"
        conclusion="1–2 句冷静准确的科学结论，去 AI 废话。"
        steadyConclusion
        metrics={[
          { label: '核心指标', value: '4,225 m' },
          { label: '实时读数', value: '660 km' },
        ]}
        controls={
          <>
            <div className="chapter-readout-buttons">
              {/* 一级直达分段按钮（禁止双层嵌套切换与左右重复控件） */}
            </div>
            {/* 参数滑条统一用 <TactileSlider>，禁止裸用原生 <input type="range"> */}
          </>
        }
      />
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
| **窗口稳态与信息密度** | 左栏用 `<ExhibitFrame>`、右栏用 `<ChapterReadout>`（上限：1 问 + 1 结论 + ≤ 3 读数 + 1–2 组核心控件）；一级场景直达；右栏在 `540px` 内 `scrollHeight <= clientHeight + 2` | 禁止左右栏重复放置同类控件（如底部缩略图+右侧滑条）；禁止右栏塞入可展开撑破高度的折叠表；禁止切节高度波动 `> 2px` |
| **日/夜双主题** | 全部颜色走 CSS 变量或 GLSL `night` uniform，亮色呈暖宣纸博物图鉴，暗色呈深曜石展柜 | 禁止写死 `#ffffff` 背景、刺眼高饱和荧光色或暗底黑字 |
| **字号与延伸图解** | 全站 HTML 与缩放后 SVG `<text>` 实测渲染字号 `>= 13px`；延伸图解统一用 `<EditorialPlate>`（双卡 `16:9` 视窗高度差 `<= 2px`、单句总结）；先中文、经审阅后再补英文 | 禁止 SVG 缩比后出现 `8–12px` 蚂蚁字；禁止未经确认私自写英文版 |
| **标本与实拍预览** | 右栏内需要展示岩石标本、野外露头、仪器特写或遥感样片时，统一使用 `<SpecimenPreview>`（`src/ui/SpecimenPreview.tsx`）；手标本图片统一为 **4:3 纯净浅灰博物展台实拍风格**（无编号贴纸与黄色标尺框）；灯箱自动上报 `agent-context` 并预留 `--agent-pane-w` 右侧分栏让位与「问助教」入口 | 禁止混用画幅/背景割裂的标本图；禁止把高清标本图塞在不可点击放大的矮条 `<figure>` 里；禁止灯箱遮挡 Stage 2 右侧助教分栏 |

---

### 教学助教接入检查

- 新增教材正文优先使用语义化标题和段落。自定义文字块可在教学内容区用 `data-teaching-text` 标记。将答案、输入框及隐藏资料与正文分开。Canvas 内需要助教解释的读数，应提供可见文字或显式登记活动摘要。
- 在新章节选中一句正文，点击右侧半露地球，检查引用原文是否正确且未自动发送。切页后不应出现上节资料。标本图注与实操反馈只提供必要教学信息，禁止提交原始工程或答案字段。
- 修改课程布局后，检查地球是否避让控件，确保页底可回滚、链接可点击。复测方式见[教学助手离线评测](TEACHING_AGENT_EVALUATION.md)。

## 4. 每课封板必跑 4 项自动化验收

1. **构建与单测**：`npm.cmd run build; if ($?) { npm.cmd test }`
2. **切节零跳动 + 右栏零溢出 + 实测字号 `>= 13px` + 延伸图解齐平 + 移动端 + WebGL 降级回归**（参照 `tests/earth-browser.mjs` 为新课编写 `tests/<id>-browser.mjs`）：
   - 桌面 `1440×900` 校验所有双栏章节 `.studio-canvas` 与 `.studio-side` 高度波动 `<= 2px`，且 `.studio-side` / `.chapter-readout` 零溢出（`scrollHeight <= clientHeight + 2`）；
   - 校验主工作台与 `.visual-cards-section` 中所有可见 HTML 文本与按 `getScreenCTM()` 折算的 SVG `<text>` 实际渲染字号 `>= 12.5px`（目标 `>= 13px`），以及双张 `.editorial-plate-media` 高度差 `<= 2px`；
   - `390×844` 移动端校验零横向滚动溢出（`scrollWidth - innerWidth <= 2`）；
   - 屏蔽 `webgl2` 上下文校验静态降级图可见。
3. **全站双主题巡检**：`npm.cmd run test:theme`（12 路由 × 日/夜双主题 0 报错）。
4. **同步文档**：落盘 `docs/handbook/NN-<id>.md` 并更新本地 `course-review.html` 与 `HANDOFF.md`。
