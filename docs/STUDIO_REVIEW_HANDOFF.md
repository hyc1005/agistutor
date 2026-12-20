# AGISTutor Studio v5 评审与续作说明

2026-12-20 · 分支 `feat/studio-agent-optimization` · 当前提交 `4190af3`

目标是让用户上传数据后，只描述需求，Agent 就能自主制图、按要求修改并交付可打开的文件。缺少关键数据时应说明缺口并停下。请优先评审这一闭环，尤其是程序是否有足够证据认定任务完成。

## 接手检查

1. 本地若有 HANDOFF.md，先读顶部最新记录。该文件受 Git 忽略，缺失时按本文继续。
2. 阅读 [真实评测、失败复盘和离线对照](STUDIO_EVALUATION.md)、[阶段目标与原验收条件](STUDIO_NEXT_PHASE.md)、[现有 RustGIS 能力与排版决策](STUDIO_EQUAL_EARTH_PLAN.md) 开头的最新章节。历史设想不代表当前实现。
3. 执行 `git status -sb`、`git log -1 --oneline`、`git diff --stat`、`git ls-files --others --exclude-standard`。工作区有大量未提交和未跟踪文件。尤其核对下表中的新模块。只有远端提交的副本无法评审本轮实现。
4. 按 AGENTS.md，存在 .codegraph/ 时先用 CodeGraph 探索符号或文件路径，例如 `codegraph explore "AgentCore.runTurn StudioProgress modelHistory"`。没有索引时跳过，不自行初始化。保持工作区和用户历史完整。

## 证据摘要

首批四案各一次，仅使用合成数据、真实文字模型和同源浏览器引擎。没有调用视觉模型。四案均保留原始判定。

| 案例 | 付费请求 | 已确认 | 证据缺口 |
| --- | ---: | --- | --- |
| 北京 | 15 | 前 7 次中 6 次只读，未收到 PNG | 旧记录没有原生命令名与参数，不能断言每次查询相同或没有创建过版面 |
| 海南 | 11 | PNG 可解码，离线 OCR 读到带描述后缀的正确目标名 | 旧图例断言提前退出，其余检查未完成 |
| 连续修改 | 14 | 第 7 次请求对应改色，零工具调用，最终目标填充未变。标注与导出有证据 | 未保存私密对话，无法判定当时是在询问还是宣称成功 |
| 缺人口字段 | 2 | 请求补数据、工程不变、未导出 | 关键词通过仍需语义复核 |

合计输入 300,506 Token，缓存 208,784，输出 8,757。首案为 v1，后三案为 v2。v3–v5 只做了离线验证。v4 相对 v3 的连续修改模拟中，11 次请求的累计 JSON 内容字节减少 26.0%，不能外推真实费用或命中率。最新 v5 的 23 次常规模拟和 13 次连续修改故障注入分属两次运行。

## 代码入口和需要独立验证的问题

以下为评审假设。请先寻找反例，区分已确认缺陷、风险与不成立的猜测。

| 路径 | 关键问题 |
| --- | --- |
| `src/agent/core.ts`、`studio-progress.ts`、`studio-policy.ts` | 从用户意图到工具结果再到最终答复，何时算完成？只改错图层、改了非目标类别、导出后又修改、只生成预览、文件格式不符时是否会误判？ |
| `src/agent/adapters/rustgis-layer-data.ts`、`rustgis-studio-adapter.ts`、`command-budget.ts` | 受保护样本、同名字段、零命中和多命中能否合理停止？成功读取、无变化写入、重复原生命令与真实进展能否区分？ |
| `src/agent/core.ts` 的 `modelHistory` 调用、`src/agent/studio-progress.ts`、`src/studio/panel-registry.ts` | 压缩后是否保留用户明确约束、分类目标、当前版面和必要的失败信息？人工编辑、恢复旧会话、切换工程后是否使用过期信息？ |
| `src/studio/StudioPage.tsx`、`tests/studio-eval.mjs`、`tests/studio-budget.mjs` | 额度提示与真实登记能否独立工作？重试、取消、并发、最后一步及整案多轮下，能否保证不重复发送或虚报成功？ |
| `src/agent/studio-review.ts`、`src/agent/adapters/rustgis-bridge.ts`、`publication.ts`、`sheet-grid.ts` | 授权撤销、接收方变化、过期预览、修订退化、指北针与图例遮挡如何处理？评审缩略图截取对原生下载行为的影响。 |
| `tests/studio-evidence.mjs`、`studio-usage.mjs`、`studio-score.mjs`、`src/agent/diagnostics.ts` | 图例合法别名、透明填充、其他分类方式和非固定布局是否会误报？缺失用量是否被当成零？检查日志是否泄露正文、坐标或凭据。 |

优先修复能稳定复现、影响交付正确性或隐私的问题。用陌生地名、不同字段名、多个同类图层、不同输出格式或非行政区任务检验通用性。避免把某个案例的颜色、范围、命令序列或固定角落写入产品。可复用的原生能力优先于新增抽象。

## 本地验证

本机已用 Node 26、PowerShell、Edge 和 Playwright。先跑针对性测试，再按改动范围扩大回归。浏览器测试会启动本地 Vite 和无头浏览器。

```powershell
npm.cmd run test:studio
npm.cmd test
npm.cmd run build
node tests/studio-eval.mjs
node tests/studio-real.mjs after
```

单独验证漏执行恢复，保留调用者原有环境设置。

```powershell
$previousProbe = $env:STUDIO_PROBE
try {
  $env:STUDIO_PROBE = '1'
  node tests/studio-eval.mjs edit
} finally {
  $env:STUDIO_PROBE = $previousProbe
}
```

脚本名中的 real 指真实浏览器与引擎，以上命令的模型响应均为本地模拟。机器上若存在历史记录，可读取 .verification/studio-token-report.json 和 .verification/studio-paid.html。没有本地记录时使用评测文档中的已记录数字，明确标注无法复核，不为找回记录重新消费。

## 范围与交付

- 首批付费已结束，42/60 次，未用的 18 次不结转、不挪用。不运行任何付费入口，不尝试读取密钥，不清除账本。旧临时偏好不构成新授权。Gemini 在此作为代码评审者，不接入 Studio，也不充当视觉服务。
- 不发送地图、预览、原始数据、会话内容或凭据到外部服务。保持同源 RustGIS Bridge，不引入 MCP，不自动合并、推送或清理历史。重大架构变化先说明影响。
- 评审报告按严重度列出文件和行号、证据、触发条件、影响、最小修复及回归建议。开发时先写可失败的测试，再做最小修复，并报告前后差异、未验证项和本轮新增付费请求数。

## 可直接复制给 Gemini

### 第一轮 · 只评审

请独立评审 AGISTutor Studio v5。先读 docs/STUDIO_REVIEW_HANDOFF.md 并执行接手检查，严格遵循 AGENTS.md，覆盖当前工作区的未跟踪文件。先确认拿到了 v5 源码。只评审和离线验证，不修改产品代码。请从工具调用与状态回读重建两条失败路径，解释北京为何耗尽请求、连续修改为何未换色。区分观测事实、可复现机制和无法确认的模型动机。用不同数据和反例检查 v5 的决策、上下文、收尾、预算和隐私边界。按严重度给出文件行号、复现方法、影响与最小修复，最后选出最值得优先处理的三项。禁止付费调用、外发预览、读取密钥、引入 MCP 或合并分支。

### 第二轮 · 继续开发

基于刚才的评审，先复核最高优先级发现，选出能够离线复现且影响交付正确性或安全的问题，直接开始修复。先写失败测试，再做最小通用改动。优先复用 RustGIS 原生能力和同源 Bridge，保留全部现有工作与用户历史。用留出场景检验，避免对四个基准案例写死。运行适用的离线回归，报告成功和失败样例、请求次数、上下文体积及尚未验证的真实使用效果。更新评测记录和交接文档。本轮不发付费请求、不外发地图、不获取密钥、不引入 MCP、不合并或推送。重大架构调整先沟通。
