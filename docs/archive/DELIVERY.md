# 本轮交付说明（AGISTutor 第二轮）

日期：2026-11-11　仓库：`D:\testfileplace\gpttry02\papertry02\agistutor`　基线：当前工作区（未提交）

## 一、完成项

### 1. 数据结构与校验

- 新增 `src/scene-types.ts`：`FeatureRef`、`LessonScene`、`SceneLayer`、`SceneCamera`、`LegendItem` 等类型；`metersPerPixel` 注释写明是 Web Mercator 米/像素（RustGIS `res` 语义），不是地面米/像素。
- 新增 `src/scene-data.ts`：要素 ID 规范化（保留字符串/数字类型、缺失生成确定性 `auto-<n>` 并避开已有 ID）、要素索引、bbox、标注锚点、属性格式化、教学表格模型、Web Mercator 投影、`zoomToRes` / `resToZoom`、图例推导。
- 新增 `src/scene-config.ts`：场景结构、范围、图层与要素引用、`reviewSceneId`、数量上限校验；`checkSceneRefs` 在数据就绪后检查重点对象、标注字段、表格记录。
- `src/custom-course.ts`：课程包支持 `scenes`、`stages[].reviewSceneId`；新增 `courseConfigToJson`（内部 `steps` ↔ JSON `hints` 显式转换）、`resolveCourseData`（预览不分配 UUID）、`courseSceneLayers`、`hasTable` 判定；旧课程无 `scenes` 时照常工作。
- 校验覆盖：场景 ID 唯一、标题/正文非空、未知图层/要素、范围经纬度与西<东/南<北、标注字段无可展示值、表格记录、返回场景、场景上限 30、包大小 2 MiB。

### 2. 共用场景地图

- `src/scene-style.ts`：图层按点线面生成样式，固定调色板 + 内置课配色；重点暖黄填充/棕色轮廓、斜线纹理、选中轮廓；减少动态效果时过渡时长为 0。
- `src/scene-map.tsx`：一个 MapLibre 实例只随数据版本重建；切步骤只应用完整目标状态（显隐 → 清除选中 → 重点/标注/表格 → 视野）。相机 800 ms 缓动、同目标不播放动画、用户拖动/缩放中断动画、快速切换以最后一次为准、`data-camera` / `data-scene` 供验收读取。
- `src/scene-table.tsx`：地图底部浮层「教学属性示意」，最高 180 px、内部滚动、待计算列、点行与点地图双向选中，选中后不移动相机。
- `src/scene-fallback.tsx`：按当前场景范围做 Web Mercator 投影的 SVG 备用地图，保留显隐、重点、标注、纹理、选中与署名。
- 删除被取代的 `src/ConceptMap.tsx`、`src/CampusPreview.tsx`。

### 3. 内置课迁移

- `src/lesson-scenes.ts`：由 campus 数据构建第一课 5 个图层（含 turf 缓冲与裁剪结果）与 4 个场景、第二课 2 个图层与 3 个场景；要素引用按 `name` 解析真实 ID；第二课两栋楼联合包围盒 + 64 px 边距。
- `src/lesson-view.tsx`：共用讲解页（序号导航、地图面板、讲解/问题/观察、进入实操）。
- `src/main.tsx`：首页、两门内置课、路由重构；首页预览改用新地图组件。
- 第二课三场景：① 重点+标注+弱化周围；② 叠加教学表格（镜头不变）；③ 斜线纹理 + `area_km2` 待计算列（镜头不变）。第一课四个场景、图层勾选、进入实操保持。

### 4. 自定义课程学习页

- `src/custom-course-page.tsx` + 路由：`#/course/:id` 自动分流、`/learn`、`/lab`；有 `scenes` 先讲解，旧课程直接实操。
- 概念进度独立键 `agistutor:custom:<id>:scene`（存场景 ID）；实操进度与工程键沿用原规则；从实操返回按 `reviewSceneId` → 上次场景 → 第一场景 → 课程目录。
- 讲解页与实操页由同一组件承载，Lab 挂载后在讲解页隐藏而不卸载，工程状态不丢。

### 5. 可视化课程编辑器

- `src/course-editor.tsx` + `editor-panels.tsx` + `editor-json.tsx` + `editor-types.ts` + `editor-sample.ts`：
  - 四步：数据 → 概念讲解 → 实操关卡 → 检查与保存；左表单 45% / 右预览 55%，窄窗口改上下排列；顶部步骤条可回退已访问步骤，底部「上一步/下一步」并列出本步缺项。
  - 第一步：课程名、来源署名、多文件 GeoJSON 上传、图层名称/类型/要素数/文件名/状态、引用检查后禁用删除、按文件报错、示例课程（已有输入时先确认替换）。
  - 第二步：场景增删排序（删除后选前一场景）、文字表单、图层勾选与初始显隐、「适配本步骤数据范围」「保存当前讲解视野」「恢复已保存视野」、重点选择（地图点选/重叠候选/图层要素列表）、标注字段、实色/纹理、平滑/直接、教学表格（图层/记录/字段/待计算列）、清空讲解直接进实操。
  - 第三步：关卡增删排序、标题/正文/有序提示、图层与初始显隐、「设为本关初始视野」（写 `center` + `metersPerPixel`）、返回讲解场景；右侧「初始地图 / 任务卡」预览。
  - 第四步：摘要（图层/讲解/关卡/来源/总大小）、七类检查（可点击跳转）、从头预览讲解、保存到课程目录；保存失败保留草稿。
  - 高级 JSON：表单↔JSON 双向同步、200 ms 防抖、无效时保留文本并禁用表单与保存、恢复上次有效配置。
  - 草稿仅存内存，界面已明确提示。

## 二、验证结果（实际运行）

命令在 `agistutor/` 下执行，浏览器服务为 `npm run dev -- --port 5183 --strictPort`。

| 检查 | 结果 |
|---|---|
| `npm run build`（`tsc --noEmit && vite build`） | 通过 |
| `npm test`（Node 原生 + 类型擦除） | 26 项通过，0 失败 |
| `npm run test:e2e`（`tests/scene-browser.mjs`） | 通过：三场景相机完全一致、同一 canvas 节点、表格/待计算列、点表联动、快速切换、拖动中断、减少动态、WebGL 失败备用地图、第一课四场景与图层勾选 |
| `npm run test:editor`（`tests/editor-browser.mjs`） | 通过：纯表单创建课程、重复文件不重复建层、改文字不重建地图/不重置视野、保存并恢复视野、表格配置、关卡视野、JSON 双向与无效保护、保存后学生端一致、进度刷新恢复、存储不足保留草稿 |
| `npm run test:study`（`tests/course-study-browser.mjs`） | 通过：自动进讲解、概念进度键、进入实操、1024 英文暗色、返回上次场景、刷新恢复、Lab 隐藏保活、旧课程直接实操、三门课进度隔离、缺失课程提示 |
| `npm run test:lessons`（`tests/builtin-lessons-browser.mjs`） | 通过：第二课三关检查与完成、重置、第一课入口、进度隔离 |
| `git diff --check` | 干净 |

截图（`agistutor/.verification/`，未纳入 git）：

- 第二课三场景：`lesson2-scene1.png`、`lesson2-scene2.png`、`lesson2-scene3.png`；1024 窄窗 `final-1024-lesson2.png`
- 第一课：`final-lesson1-scene1.png`、`final-lesson1-scene2.png`、`lesson1-scene3.png`、`lesson1-scene4.png`
- 编辑器：`editor-1-data.png`、`editor-2-scene.png`、`editor-3-stage-map.png`、`editor-3-stage-task.png`、`editor-4-review.png`、`editor-4-preview.png`、`final-1024-editor.png`
- 自定义课程：`custom-course-learn.png`、`custom-learn-table.png`、`study-lab-dark-1024.png`、`study-return-scene.png`、`study-legacy-lab.png`
- 降级与动效：`fallback-scene1.png`、`fallback-scene3.png`、`reduced-motion.png`
- 首页：`final-home.png`、`home-progress.png`

## 三、对计划的偏离（1 处，已确认）

计划 §1.3 要求「新增依赖数量为零」。本轮按你的选择在 `agistutor` 内安装了开发依赖 `@playwright/test@1.64.1`（仅测试用，使用系统 Edge，不下载浏览器）。运行时代码仍只使用原有的 React、MapLibre、Radix 与 Turf。

另：为让纯逻辑模块能被 Node 直接测试，`tsconfig.json` 开启 `allowImportingTsExtensions`，`scene-config.ts`、`custom-course.ts` 对纯数据模块使用显式 `.ts` 扩展名；Vite 构建与浏览器运行不受影响。

## 四、已知问题与未覆盖

1. **RustGIS 视野换算按 Mercator 米/像素实现**，与计划公式一致；本轮用数据范围与中心做验收，未逐像素比对真实 RustGIS 初始画面。若实测有系统性偏差，只需在 `view-math`（`zoomToRes`/`resToZoom`）一处加入纬度因子。
2. **第一课四个场景的视野**用 `scaleBounds` 近似原 `easeTo` 的缩放增量，观感接近但不是逐像素复刻；第二课按联合包围盒 + 64 px 边距重算。
3. **教学表格以浮层覆盖地图底部**，为保证「场景 1→2 镜头不动」，整门课统一预留 180 px 底部视野内边距；无表格的场景底部会多露出一点地图。
4. **备用 SVG 地图是简化矢量图**，不绘制真实底图细节；作者模式下保存视野按钮不可用（学生端无此按钮）。
5. **未自动化驱动 RustGIS 原生 UI**：内置第二课的检查/完成通过工程快照回传验证；真实原生操作仍需人工验收。
6. 编辑器草稿只在内存，刷新丢失（计划约定）；已保存课程不能原地修改（计划约定）。
7. 概念进度按场景 ID 保存，场景被删除后回退到第一场景。
8. 未执行 git 提交/推送/部署；Qoder 之前的未提交改动与 `public/brand.svg` 保持原样。

## 五、运行

```powershell
cd D:\testfileplace\gpttry02\papertry02\agistutor
npm run dev -- --port 5183 --strictPort   # 浏览器测试需要
npm run build
npm test
npm run test:e2e
npm run test:editor
npm run test:study
npm run test:lessons
```

浏览器测试默认访问 `http://127.0.0.1:5183`，可用 `DEMO_URL` 覆盖；均使用本机 Edge，无需 `npx playwright install`。
