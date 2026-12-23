# AGISTutor 视觉原型实验室 · 交互改版审阅

开发环境运行 `npm run dev`，进入 Studio 工作台，依次选择「动效调试」「视觉原型实验室」。实验使用本地固定问题和数据。正常对话与生产版不会启用这些原型。

## 先看三处变化

1. **回复末尾**　对照同一条数据分析回复的[原版](../.verification/visual-before-simplify/reply-lab-wide.png)和[新版](../.verification/handoff-a-e/reply-lab-wide.png)。一般建议融入正文，需要单独说明的范围、检查保留短标签。[深色检查提示](../.verification/handoff-a-e/reply-note-dark.png)也不铺整块底色。真正的 Markdown 引用保留原样。
2. **地球与投影**　对照[旧版](../.verification/visual-before-simplify/mercator.png)和[新版墨卡托](../.verification/visual-lab/mercator.png)。A 看同一纬度多个等角半径小圆，B 对照赤道读局部面积倍率。把北纬从 30° 调到 60°，B 从 1.33 倍变成 4 倍，换成 [Equal Earth](../.verification/visual-lab/equal.png) 回到 1 倍。C 只用经纬网定位，不响应纬度调节。[正射视图](../.verification/visual-lab/compare-0.png)可旋转。想比较整块陆地时，单独选[面积对比案例](../.verification/visual-lab/area-case.png)。
3. **操作返回**　[空间插值](../.verification/visual-lab/compare-1.png)选 B，锁定探针，把幂次调至 3，查看权重，按 Esc 返回核对位置和估值。[半变异函数](../.verification/visual-lab/compare-2.png)选 A，距离固定为 25，变程 50 与 80 对应 0.750 和 0.563。B 在主图移到变程处看协方差归零，C 在原点细节把块金值调到零，观察空心点与实心点合并。

[操作往返录屏](../.verification/visual-lab/tour.webm) · [原回复基线](../.verification/visual-lab/baseline.png) · [窄屏触摸检查](../.verification/visual-lab/phone.png)

## 逐图检查

A 为科学出版，B 为现代交互，C 为精细制图。以下链接指向本机测试生成的文件，换工作区后需重跑浏览器脚本。

| 原型 | 内嵌 366 px | 内嵌 760 px | 详情 |
|---|---|---|---|
| A1 · 地球与投影 | [侧栏](../.verification/visual-lab/0-0-narrow.png) | [工作台](../.verification/visual-lab/0-0-wide.png) | [放大原图](../.verification/visual-lab/0-0-detail.png) |
| B1 · 地球与投影 | [侧栏](../.verification/visual-lab/0-1-narrow.png) | [工作台](../.verification/visual-lab/0-1-wide.png) | [放大原图](../.verification/visual-lab/0-1-detail.png) |
| C1 · 地球与投影 | [侧栏](../.verification/visual-lab/0-2-narrow.png) | [工作台](../.verification/visual-lab/0-2-wide.png) | [放大原图](../.verification/visual-lab/0-2-detail.png) |
| A2 · 空间插值 | [侧栏](../.verification/visual-lab/1-0-narrow.png) | [工作台](../.verification/visual-lab/1-0-wide.png) | [查看数据](../.verification/visual-lab/1-0-detail.png) |
| B2 · 空间插值 | [侧栏](../.verification/visual-lab/1-1-narrow.png) | [工作台](../.verification/visual-lab/1-1-wide.png) | [查看权重](../.verification/visual-lab/1-1-detail.png) |
| C2 · 空间插值 | [侧栏](../.verification/visual-lab/1-2-narrow.png) | [工作台](../.verification/visual-lab/1-2-wide.png) | [放大原图](../.verification/visual-lab/1-2-detail.png) |
| A3 · 半变异函数 | [侧栏](../.verification/visual-lab/2-0-narrow.png) | [工作台](../.verification/visual-lab/2-0-wide.png) | [对比曲线](../.verification/visual-lab/2-0-detail.png) |
| B3 · 半变异函数 | [侧栏](../.verification/visual-lab/2-1-narrow.png) | [工作台](../.verification/visual-lab/2-1-wide.png) | [放大原图](../.verification/visual-lab/2-1-detail.png) |
| C3 · 半变异函数 | [侧栏](../.verification/visual-lab/2-2-narrow.png) | [工作台](../.verification/visual-lab/2-2-wide.png) | [查看原点](../.verification/visual-lab/2-2-detail.png) |

## 性能与边界

本轮使用 TactileSlider。本机 i5-12450H，Windows，Edge 159 无头浏览器，1440 × 960，Vite 开发环境。每次从已打开的 ReplyLab 计时至地球出现后的下一帧，5 个独立浏览器上下文，各再打开一次。每个模式连续改变首个滑块 30 次，派发左右方向键事件并核对滑块数值已改变，记录按键至下一动画帧的耗时。该指标不含物理显示延迟，未覆盖长时间拖动地球及低端真机。

| 环境 | 首开 / 再开中位数 | 纬度单图 / 并排 P95 | 幂次单图 / 并排 P95 | 距离单图 / 并排 P95 |
|---|---|---|---|---|
| [默认 Edge](../.verification/visual-lab/performance.json) | 440 / 44 ms | 34 / 30 ms | 39 / 41 ms | 18 / 19 ms |
| [强制 SwiftShader](../.verification/visual-lab/performance-software.json) | 481 / 204 ms | 217 / 734 ms | 109 / 161 ms | 86 / 150 ms |

默认环境达到首开 1 秒、调参 P95 100 毫秒的候选目标。强制软件渲染时调参未达标，三图地球尤其明显。建议低性能环境先用单图，接入正式回复前重新评估。本轮构建、Studio 97 项测试、Markdown 和模型 4 项测试、视觉实验室、动效调试与 GIS 组件浏览器回归均通过。动效调试首次导航超时，重跑通过。未配置私有知识库环境变量，独立的私库浏览器测试未运行。

## 重现

- `node --test tests/visual-model.test.mjs tests/markdown-stream.test.mjs` 检查所有示例的逐字符前缀，并检查 IDW 数值、格网方向、等值线和曲线特征值。
- `node tests/visual-lab-browser.mjs` 检查重试、切换、触摸、专用操作与返回，并在 .verification/visual-lab 下生成截图和录屏。使用项目已有 Playwright Edge 环境与录屏工具。
- `node tests/visual-performance.mjs` 测默认环境，可追加 `--swiftshader` 单独检查软件渲染。
- `npm run build`、`npm run test:studio`、`node tests/reply-lab.mjs` 与 `node tests/gis-blocks-browser.mjs` 检查构建和既有回复行为。
