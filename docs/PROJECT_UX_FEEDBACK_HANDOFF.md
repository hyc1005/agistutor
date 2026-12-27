# AGISTutor 总项目体验与交互纠错交接清单（2026-12-25）

> **来源**：`feat/gis-components` 预览实测反馈（已剥离 GenUI L1.5 原语专属问题；GenUI 部分另见 [GENUI_TASK2_HANDOFF.md](GENUI_TASK2_HANDOFF.md) §四）。  
> **状态**：仅完成问题定位、根因分析与方案整理，**暂未修改代码**，交由 AGISTutor 总项目 / Teaching Shell / Studio 外壳线排期处理。

---

## 一、课程页右侧 AI 地理助教抽屉（`GlobalCompactAgent`）

### 1. [P1 样式断裂] 回复底部「复制」「更多 ▾」按钮丢失统一视觉样式且纵向堆叠
- **现象**：在课程页右侧抽屉中，回答底部的「复制」「更多 ▾」退化为浏览器原生灰底直角按钮，并分两行垂直排列，与 `#/studio` 及全站按钮风格不统一。
- **定位与根因**：[ReplyActionBar.tsx](../src/agent/ui/ReplyActionBar.tsx) 使用 `.studio-copy-btn`、`.studio-msg-actions` 等类名，但对应 CSS 定义在 `src/studio/studio.css` 中，课程页仅加载 `GlobalCompactAgent` 时未引入该样式表。
- **建议修复**：将 `.reply-action-bar`、`.studio-copy-btn`、`.reply-more-menu` 的固化样式抽离至共享样式文件 [agent-ui.css](../src/agent/ui/agent-ui.css)，统一全站水平排列、圆角与日/夜主题态。

### 2. [P1 空间占用/产品定位] 抽屉顶部常驻「默认仅用图注和教材。[使用这张图识别]」条冗余
- **现象**：查看任何带标本图的课程时，抽屉顶部被该横条常驻占据一行，在 366px 窄屏抽屉里挤压了珍贵的对话可视高度。
- **定位**：[TeachingImage.tsx](../src/agent/ui/TeachingImage.tsx)（第 33 行）。
- **建议修复**：站内标本与教材图板已自带结构化 `activeMedia.visualCues` / `facts` / `caption`，默认文本问答已足够准确；建议移除顶部常驻横条，将“带当前标本图发送给视觉模型”收进输入框附件/辅助菜单中按需触发（或仅在用户显式点击识图时激活）。

### 3. [P1 教学可读性] 回答中裸露内部段落编号（如「本节 2.10」「回应 2.8」），学生不知所指
- **现象**：模型回复出现“对应本节 2.10‘浅海中的碳酸盐沉积物可形成石灰岩’”“顺带回应 2.8”，但左侧教材页面并未向用户展示 `2.8` / `2.10` 等内部编号，造成阅读断层。
- **定位**：[course-page-adapter.ts](../src/agent/adapters/course-page-adapter.ts) 系统提示词第 3 条（“引用段落时标出编号”）与 `src/agent/teaching-reading.ts`。
- **建议修复（二选一，推荐方案 A）**：
  - **方案 A（轻量优先）**：调整 `COURSE_SYSTEM_PROMPT`，要求模型在可见正文中**禁用裸内部编号**，改用自然语言引述（如“本节正文提到的‘浅海中的碳酸盐沉积物可形成石灰岩’”），内部编号仅保留在用户展开的参考来源列表内。
  - **方案 B（深度交互）**：在 `AgentMarkdown` 中解析段落引用为可点击定位芯片，点击直接高亮并平滑滚动左侧教材对应段落。

### 4. [P2 品牌与顶栏收敛] 抽屉左上角接入小地球 Bot 形象；将「调试 / 动效调试」收进「设置」
- **现象**：
  - 课程抽屉左上角「AI 地理助教」目前为纯文字，未挂载已定制的小地球 Bot 视觉形象（参考 [TeachingGlobe.tsx](../src/agent/ui/TeachingGlobe.tsx)）；
  - 「调试」（课程抽屉）与「动效调试」（`#/studio` 顶栏）仍直接暴露在顶栏外部。
- **定位**：[GlobalCompactAgent.tsx](../src/agent/ui/GlobalCompactAgent.tsx)、[ReplyLab.tsx](../src/agent/ui/ReplyLab.tsx)（第 109–110 行）、[StudioPage.tsx](../src/studio/StudioPage.tsx)。
- **建议修复**：
  - 顶栏标题左侧挂载轻量静态/低开销小地球 Bot 标识；
  - 将 `ReplyLabButton` 从课程抽屉与 Studio 顶栏移入「设置」弹窗的开发者/调试分区。

---

## 二、课程页面与标本放大灯箱联动

### 5. [P1 遮挡布局] 右侧助教抽屉展开时，点击岩石标本放大灯箱仍相对全视口居中，右侧被抽屉裁切
- **现象**：打开右侧 AI 助教抽屉后主页面已左移让位，但点击岩石标本卡片弹出的高清预览灯箱依然全屏居中，其右上角「放大 / 关闭」按钮被右侧助教抽屉遮住一半。
- **定位**：[SpecimenPreview.tsx](../src/ui/SpecimenPreview.tsx) 与 [ui-primitives.css](../src/styles/ui-primitives.css) 中灯箱遮罩层的 `position: fixed; inset: 0`。
- **建议修复**：在全局助教抽屉展开时向 `:root` 同步当前抽屉宽度 CSS 变量（如 `--teaching-agent-offset: 366px`），让标本灯箱遮罩层应用 `right: var(--teaching-agent-offset, 0px)`，使其在左侧剩余可用区域内自适应居中与缩放，永不被抽屉遮挡。

---

## 三、Studio 独立工作台（`#/studio`）

### 6. [P2 空态简洁与品牌一致] 首页 3 个推荐提示卡支持关闭/收起；补齐定制 GeoBot 视觉形象
- **现象**：`#/studio` 空态下方的 `01 / 02 / 03` 三张推荐任务卡常驻展示且不可关闭；此前定制的 GeoBot 形象未出现在 Studio 空态或助手标识中。
- **定位**：[StudioPage.tsx](../src/studio/StudioPage.tsx)（`.studio-prompts` 区域，约第 988–1002 行）。
- **建议修复**：
  - 为推荐提示卡提供可记忆的收起/关闭开关（存入 `localStorage`），满足老用户极简无干扰界面偏好；
  - 在 Studio 空态或左侧收起浮球处统一接入 GeoBot / 水滴地球视觉语言（可与 [STUDIO_LIVE_HANDOFF.md](STUDIO_LIVE_HANDOFF.md) 待办第 3 项协同）。

### 7. [P1 内部术语外泄] RustGIS 画布顶部状态栏仍显示「路线 B 同源引擎已就绪」
- **现象**：打开 RustGIS 画布后，顶部悬浮条显示内部开发架构代号「路线 B 同源引擎已就绪」。
- **定位**：[StudioPage.tsx](../src/studio/StudioPage.tsx) 第 840 行。
- **建议修复**：替换为面向终端用户的清晰表述，例如「RustGIS 制图引擎已就绪」或「制图引擎已就绪」。
