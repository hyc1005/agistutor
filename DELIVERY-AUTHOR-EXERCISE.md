# 作者练习交付说明：滨河公园巡检

日期：2026-11-11　仓库：`D:\testfileplace\gpttry02\papertry02\agistutor`　基线：当前工作区（未提交）

## 一、交付内容

### 1. 三份原始数据

目录：`public/data/author-exercises/riverside-inspection/`

| 文件 | 图层建议名 | 几何 | 要素 | 大小 |
|---|---|---|---|---|
| `management-zones.geojson` | 管理片区 | Polygon | 2（`zone-west` / `zone-east`） | 736 B |
| `inspection-routes.geojson` | 巡检路线 | Polyline | 2（`route-1` / `route-2`） | 768 B |
| `inspection-sites.geojson` | 巡检点 | Point | 3（`site-1` / `site-2` / `site-3`） | 711 B |

合计 2,215 B，远低于 2 MiB 包限制；文件为静态 JSON，构建时原样复制到 `dist/data/author-exercises/riverside-inspection/`（已核对）。字段、ID、坐标、`priority` 数值与方案 §2 完全一致；固定来源文案为「教学用合成公园巡检数据，非真实公园、设施或巡检记录。」。

### 2. 第一步的下载区

- 位置：`DataPanel` 的「使用示例课程 / 读取课程配置」下方，原生 `<details>`，默认收起，标题「用另一组数据练习创建课程」。
- 内容：主题与合成说明、三个编号下载链接（① 管理片区 → ② 巡检路线 → ③ 巡检点）、逐个上传说明、目标「完成后，你将得到 3 个讲解步骤和 2 个实操关卡」。
- 链接是普通 `<a download>`，不写草稿、不写进度、不改变路由；测试用真实下载事件校验了文件名、字节与 JSON 内容。

### 3. 四步制作指南

- 位置：编辑器顶部（`editor-top` 与步骤条之间），原生 `<details>`，默认收起；标题随步骤显示「当前：第 N 步 · 数据/概念讲解/实操关卡/检查与保存」。
- 内容：逐字取自方案 §4–§7；按钮名与「逐个上传」说明按实际 UI 做了最小对齐；每个场景/关卡分「填写内容 / 地图设置 / 预期画面」，第 4 步附 8 条人工检查清单与反馈建议。
- 行为：纯展示。展开、切换步骤、四步往返均不修改草稿；测试用高级 JSON 文本前后比对验证。下载与指南都不创建课程或学习进度。

### 4. 代码与测试

| 文件 | 作用 |
|---|---|
| `src/author-exercise.ts` | 练习元数据 + 四步指南文案（无业务依赖，Node 可直读） |
| `src/author-guide.tsx` | `ExerciseDownloads`、`AuthorGuide` 两个只读组件 |
| `src/editor-panels.tsx` | 第一步挂载下载区 |
| `src/course-editor.tsx` | 顶部挂载指南 |
| `src/style.css` | 下载区、指南、字段表、清单的最小样式 |
| `tests/exercise-data.test.mjs` | 数据、指南元数据、工程快照共 9 项断言 |
| `tests/view-math.test.mjs` | 新增 1 项：面图层默认轮廓色深于填充色 |
| `tests/author-exercise-browser.mjs` | 下载、指南、完整作者流程、学生端、工程快照、续学与重置 |
| `package.json` | `test` 追加数据单测；新增 `test:exercise`；`test:browser` 追加该脚本 |

## 二、对原编辑器的两处必要修复（方案 §8 允许）

1. **相邻面边界不可见**：自定义面图层原本用与填充完全相同的颜色描边，两个相邻管理片区看起来是一整块，场景 1/3 的「左右两个片区」「对照片区边界」和 RustGIS 里的「属于西侧还是东侧」都无法完成。
   - 处理：`src/scene-data.ts` 的 `layerColor` 对没有显式配色的面图层生成深一档的轮廓色；概念地图与备用地图共用，内置课显式配色不受影响。
2. **RustGIS 图层叠放与概念地图相反**：原生检查发现 RustGIS 图层列表第一项绘制在最上层，而课程配置（MapLibre）第一项在最下层。结果第一关打开点、线后，面仍盖住它们，与方案预期不符；同时相邻片区的边界在原生里也不可见。
   - 处理：`src/custom-course.ts` 的 `customProject` 反转图层顺序，并给面图层使用深一档的描边。反转后配置里最后上传的点线位于 RustGIS 上层，与概念地图、内置课的 `seedProject` 约定一致。该改动影响所有自定义课程在 RustGIS 里的图层列表顺序（点线在上、面在下），属于修正而非新增功能。

未改动：上传管线、配置校验、`Lab`、路由、两门内置课、`public/data/source.json`。

## 三、验证结果（实际运行）

| 检查 | 结果 |
|---|---|
| `npm run build` | 通过（`tsc --noEmit && vite build`） |
| `npm test` | 36 项通过，0 失败（原 26 + 新增 10） |
| `npm run test:browser` | 通过：场景、编辑器、自定义学习页、内置课、review 回归、本练习共 6 组 |
| `git diff --check` | 通过（exit 0；仅 git 的 LF/CRLF 提示） |
| 三文件大小 | 2,215 B < 15 KiB |
| 构建产物 | `dist/data/author-exercises/riverside-inspection/` 三文件存在 |

`tests/author-exercise-browser.mjs` 覆盖：真实下载事件与文件内容、指南默认收起/不污染草稿、逐个上传与改名、类型数量 `Point · 3 / Polyline · 2 / Polygon · 2`、图层绘制顺序（面 < 线 < 点）、三个讲解场景（表格三条记录、纹理、隐藏路线、场景 3 视野与场景 2 不同）、两个关卡（第一关仅片区初始显示、第二关全显示、返回场景）、保存、学生端（表格/纹理/路线隐藏）、进入第一关、工程快照显隐、返回讲解、刷新续学、单独重置不影响两门内置课。

### 原生 RustGIS 人工验收（与工程快照分开报告）

- `native-exercise-stage1-initial.png`：进入第一关时原生图层面板只有「管理片区」勾选；巡检点、巡检路线未勾选。地图只画面，两个片区的边界线可见。
- `native-exercise-stage1-layers-on.png`：在原生图层列表手动勾选巡检点与巡检路线后，三个点与两条线出现在片区之上；同时回传的工程快照显示三个图层均为 `visible: true`。
- `native-exercise-attributes.png`：`Ctrl+T` 打开属性表，看到 `西入口 / 积水`、`观景平台 / 护栏松动`、`东侧休息区 / 无异常`；选中东侧片区时弹窗显示 `name=东侧管理片区`、`team=乙组`。
- 返回讲解：顶栏控制条「← 课程目录」返回到 `#/course/<id>/learn`，命中 `reviewSceneId` 的「看整体」。

## 四、截图

`.verification/`（git 忽略）：

- 下载与指南：`exercise-downloads.png`、`exercise-guide-step1.png`、`exercise-1024-guide.png`、`exercise-1024-downloads.png`
- 数据与场景：`exercise-data-preview.png`、`exercise-scene2.png`、`exercise-scene3.png`、`exercise-stage1-preview.png`、`exercise-stage2-preview.png`
- 保存与学生端：`exercise-review-preview.png`、`exercise-saved.png`、`exercise-student-scene1.png`、`exercise-student-scene2.png`、`exercise-student-scene3.png`、`exercise-lab-stage1.png`
- 原生验收：`native-exercise-stage1-initial.png`、`native-exercise-stage1-layers-on.png`、`native-exercise-attributes.png`

## 五、仍存在的问题与未覆盖项

1. **上传顺序**：按方案不新增图层排序 UI。一次多选三个文件时浏览器可能按文件名排序，面会盖住点线；指南要求逐个上传（①→②→③），验收也按此顺序。若用户多选，需要先解除引用再删除、按顺序重传。
2. **纹理覆盖普通点**：第三场景的斜线纹理覆盖其下的普通巡检点（西入口），观景平台作为重点对象仍高亮显示。方案对该场景只要求「观景平台仍可见」，因此未改动图层叠放；若需要所有点始终可见，需要另行调整渲染顺序。
3. **原生操作自动化范围**：第一关的原生图层开关与 `Ctrl+T` 属性表是用坐标点击完成的定点验收，其他原生操作（按属性选择、符号设置等）未自动化；工程快照验证与原生验证已分开报告。
4. **指南与 UI 文案漂移**：指南按当前按钮/字段文案编写，单测锁定关键文案；后续若改 UI 需同步。
5. **草稿与保存规则**沿用现状：草稿只在内存，保存为创建新课程。
6. 未提交、未推送、未部署。

## 六、本地试用

开发服务已在本机运行：`http://127.0.0.1:5183/`

1. 打开「自定义课程」→「创建课程」。
2. 展开顶部「滨河公园课程制作指南」，按第 1 步打开「用另一组数据练习创建课程」下载三个文件。
3. 按 ①→②→③ 逐个上传，跟随指南完成三步讲解、两个关卡与保存。
4. 保存后点「打开课程」从学生视角体验；需要原生体验时进入实操关卡。

重新启动：`npm run dev -- --port 5183 --strictPort`。
