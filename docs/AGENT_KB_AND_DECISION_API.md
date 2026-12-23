# AGISTutor 知识库与 Decision API 技术规范

> 本文档定义 AGISTutor 智能助手后端（知识库语料、意图路由 Decision API 与统一模型代理层）的架构职责、数据契约与 HTTP/SSE 接口协议，不绑定具体部署环境或硬件形态，便于独立设计、实现与演进。

---

## 1. 总体定位与三段式职责

**教学侧栏现状**。前端将选区、可见教学文字、图注或实操摘要固定为本轮快照。默认路由直达所选模型，未验证本地知识库命中或远程 Decision API。教学读图经单次确认后仅直连已选服务，禁止自动代理回退或重发附件。覆盖范围见[教学助手离线评测](TEACHING_AGENT_EVALUATION.md)。

AGISTutor 前端（`#/studio` 与教学页地球助教侧栏）已内置完整的客户端 Agent Core（`src/agent/core.ts`）、SSE 流式传输层（`src/agent/transports/direct-llm.ts`）与 `DecisionRouter` 契约（`src/agent/decision-router.ts`）。服务端仅承担前端无法或不宜在浏览器内完成的三项核心职责：

1. **逐问意图路由（Decision）**：在每次提问到达主 Agent 之前，快速判断问题是否落在全站 14 门课程知识库能力范围内且无需操作制图画布。
2. **课程知识库检索与忠实快答（Local KB RAG）**：对知识库内概念问答直接检索课程证据块并生成带来源引用的简洁回答，降低主模型调用延迟与成本。
3. **统一模型代理转发（CORS Proxy）**：代前端请求第三方模型目录（`/models`）与流式推理接口（`/chat/completions`、`/v1/messages`），彻底消除浏览器直接访问 OpenCode Go、Anthropic 或其他无 CORS 头接口时的 `Failed to fetch` 拦截。

```mermaid
flowchart LR
  FE["前端 Agent (Studio / 水滴地球)"]
  DEC["POST /api/decision/route"]
  KB["14 门课程知识库检索 (BM25 / 向量)"]
  CLS["轻量 Decision 路由模型"]
  PRX["POST /api/proxy/chat & /models"]
  UP["上游模型 (OpenCode Go / OpenAI / Anthropic / 自部署)"]

  FE -- "1. 每次提问先经路由" --> DEC
  DEC --> KB
  KB --> CLS
  CLS -- "local_kb: 原地快答 + 引用" --> FE
  CLS -- "escalate_main_agent + 补充上下文" --> FE
  FE -- "2. 主 Agent 流式对话 / 拉取模型" --> PRX
  PRX -- "服务端直连，SSE 原样透传" --> UP
```

---

## 2. 全站 14 门课程知识库语料规范

### 2.1 仓库数据源清单
构建离线语料提炼脚本时，建议统一扫描以下四类数据源，确保与教学主站内容同源：

| 来源类别 | 仓库路径 | 提炼内容 |
| --- | --- | --- |
| 课程总表与能力域 | `src/curriculum.ts`、`src/course-plan.ts` | 14 门课程 ID、名称、阶段、能力域、先修依赖、学习目标与案例元数据 |
| 概念引导与交互步骤 | `src/concept-lessons.ts`、`src/lesson-scenes.ts` | 核心引导问题、分步观察结论、量化对比指标 |
| 深度交互模块与题库 | `src/earth-content.ts`、`src/earth-quiz.ts`、`src/earth-specimens.ts`、`src/earth-geologic-time.ts`、`src/*-modules.tsx`、`src/*-workbench.tsx`、`src/stage-*.tsx` | 知识点讲解正文、参数含义、交互操作要点、自测题干与解析 |
| 专业手册与术语表 | `docs/handbook/*.md`（含 `01-earth.md`、`02-survey.md`、`GLOSSARY.md`） | 系统化参考手册、公式定义、标准术语与常见误区 |

### 2.2 RAG 检索分块格式（`rag_chunks.jsonl`）
每行一条 JSON，单块控制在 **200–500 汉字**（按自然段落/小节切分，保留 40–60 字滑窗重叠）：

```json
{
  "chunk_id": "01-earth:sec-02:003",
  "course_id": "earth",
  "course_name": "地球科学概论",
  "stage": "基础",
  "chapter": "地球内部圈层与地震波",
  "source_type": "handbook",
  "source_file": "docs/handbook/01-earth.md",
  "citation": "地球科学概论 · 地球内部圈层与地震波",
  "keywords": ["P波", "S波", "液态外核", "古登堡面", "PREM"],
  "text": "S 波为横波，只能在固体介质中传播；当地震波到达地下约 2900 km 的古登堡面时，S 波完全消失，P 波波速骤降，由此证实地球外核处于液态。"
}
```

### 2.3 微调训练种子格式（`sft_seed.jsonl`）
面向轻量 Decision 路由模型或课程专属助教（0.5B–3B LoRA），采用标准 ChatML / ShareGPT 对话样本，建议按三类任务均衡构建：

1. **知识库内忠实快答（约 50%）**：输入包含检索到的证据块与用户问题，要求输出严格基于证据的回答并标注 `[课程 · 章节]`，禁止编造证据外数字。
2. **升级主 Agent（约 35%）**：涉及打开 RustGIS 画布、修改图层/投影/布局、编写自定义 SQL/代码或跨课程开放方案设计，输出结构化 `escalate_main_agent` 判定与原因。
3. **超纲与证据不足拒答（约 15%）**：与地理/GIS 教学无关或证据未覆盖的问题，明确说明超出当前课程手册范围，不强行编造。

```json
{
  "id": "sft_earth_001",
  "category": "local_kb",
  "course_id": "earth",
  "messages": [
    { "role": "system", "content": "你是 AGISTutor 课程助教，仅依据给定证据块回答，并在结尾标注来源。" },
    { "role": "user", "content": "【证据】地球科学概论 · 地球内部圈层：S 波为横波，在 2900 km 古登堡面消失...\n【问题】为什么 S 波无法穿过地球外核？" },
    { "role": "assistant", "content": "因为 S 波属于横波，只能在固体介质中传播；地球外核在约 2900 km 的古登堡面以下呈液态，无法传递剪切应力，因此 S 波在此完全消失。\n\n来源：地球科学概论 · 地球内部圈层" }
  ]
}
```

### 2.4 检索策略建议
- **召回阶段**：采用 **中文分词 BM25 + 向量相似度（RRF 倒数排名融合）**；在轻量化起步阶段，纯 BM25 + 字段加权（`keywords` × 2.0、`chapter` × 1.5、`text` × 1.0）即可满足 14 门课程几百至数千个块的毫秒级召回。
- **上下文加权**：前端请求会携带 `hostContext.state.courseId`（例如用户正在浏览 `01-earth`），检索时对同课程命中块给予适度加权（如 × 1.25），但不屏蔽跨课程高相关证据。
- **阈值门控**：当最高相关性分数低于设定阈值时，直接短路返回 `escalate_main_agent`，避免低质量证据误导路由模型。

---

## 3. Decision API 与代理层 HTTP / SSE 契约

所有接口均应由服务端统一返回规范 CORS 响应头（`Access-Control-Allow-Origin`、`Access-Control-Allow-Headers`、`Access-Control-Allow-Methods`）并正确处理 `OPTIONS` 预检请求。

### 3.1 健康检查：`GET /health`
供前端「模型管理」一键检测网关连通性、知识库加载状态与当前路由模型。

**响应（200 OK）**：
```json
{
  "ok": true,
  "version": "1.0.0",
  "kb": {
    "loaded": true,
    "chunkCount": 642,
    "courseCount": 14,
    "updatedAt": "2026-12-18T00:00:00Z"
  },
  "decisionModel": {
    "ready": true,
    "name": "qwen2.5:1.5b"
  }
}
```

### 3.2 逐问路由分类与本地快答：`POST /api/decision/route`
精确对齐前端 `src/agent/decision-router.ts` 中的 `DecisionRouter.route(input, context)` 契约。

**请求体**：
```json
{
  "query": "格陵兰和非洲真实面积差多少？",
  "hostContext": {
    "hostId": "curriculum-page",
    "summary": "当前位于 01-earth 地球科学概论",
    "state": {
      "courseId": "earth",
      "chapterId": "projection",
      "activePanel": null
    },
    "fingerprint": "earth:projection"
  },
  "topK": 4
}
```

**响应体（分支 A · 知识库能力内原地快答）**：
```json
{
  "decision": "local_kb",
  "confidence": 0.92,
  "answer": "非洲真实面积约 3,037 万 km²，格陵兰约 216 万 km²，非洲约为格陵兰的 14 倍。墨卡托投影在高纬度产生剧烈面积拉伸，比较面积时应使用 Equal Earth 等面积投影。",
  "citations": [
    "地球科学概论 · 投影与面积变形"
  ],
  "latencyMs": 320
}
```

**响应体（分支 B · 能力外或需制图操作，升级主 Agent）**：
```json
{
  "decision": "escalate_main_agent",
  "reason": "requires_canvas_tool",
  "suggestedPanel": "rustgis",
  "knowledgeContext": {
    "retrieved": [
      {
        "chunkId": "01-earth:proj:002",
        "citation": "地球科学概论 · 投影与面积变形",
        "text": "..."
      }
    ]
  },
  "latencyMs": 85
}
```

> **可选流式快答**：如需让 `local_kb` 回答同样具备打字机流式体验，可提供 `POST /api/decision/route/stream`，通过 SSE 依次推送 `event: decision`（判定结果与 `citations`）、`event: delta`（`{"textDelta": "..."}`）、`event: done`。

### 3.3 模型目录代理：`POST /api/proxy/models`
彻底解决浏览器直连 OpenCode Go / 第三方 `/models` 触发 CORS `Failed to fetch` 的问题。

**请求体**：
```json
{
  "endpoint": "https://opencode.ai/inference/go/v1/models",
  "headers": {
    "authorization": "Bearer oc_sk_..."
  }
}
```

**响应**：服务端向上游发起 `GET`，透传状态码与 JSON 响应体（前端沿用 `parseModelsPayload` 解析）。

### 3.4 对话推理代理（支持 SSE 流式透传）：`POST /api/proxy/chat`
支持 OpenAI 兼容（`/chat/completions`）与 Anthropic（`/v1/messages`）双协议。

**请求体**：
```json
{
  "endpoint": "https://opencode.ai/inference/go/v1/chat/completions",
  "headers": {
    "authorization": "Bearer oc_sk_..."
  },
  "body": {
    "model": "gpt-4o-mini",
    "stream": true,
    "messages": [],
    "tools": []
  }
}
```

**响应要求**：
- 当上游返回 `Content-Type: text/event-stream` 时，服务端必须**逐块异步流式透传**（禁用响应缓冲，如设置 `X-Accel-Buffering: no` 与 `Cache-Control: no-cache`），保持与前端 `parseOpenAiSseStream` / `parseAnthropicSseStream` 100% 兼容。
- 当上游返回普通 `application/json` 或非 2xx 错误时，原样透传状态码与错误正文，便于前端准确区分 `401/403` 鉴权失败与网络错误。

---

## 4. 与前端现有代码的对接点

前端已预留全部接入槽位，后续对接时仅需少量胶水代码，无需改动 UI 或 AgentCore 主循环：

1. **路由接入**：在 `src/agent/decision-router.ts` 中新增 `RemoteDecisionRouter` 实现 `DecisionRouter` 接口，调用 `POST {gatewayUrl}/api/decision/route`，启动时通过 `setDecisionRouter(...)` 注入即可；`StudioPage.tsx` 与 `GlobalCompactAgent.tsx` 已消费 `route.decision === 'local_kb'` 及其 `citations`。
2. **上下文增强**：当路由返回 `escalate_main_agent` 且附带 `knowledgeContext` 时，可直接透传给 `AgentTurnRequest.knowledgeContext`（已在 `src/agent/types.ts` 预留）。
3. **代理转发**：在 `src/agent/providers/client.ts`（`fetchProviderModels` / `testProviderConnection`）与 `src/agent/transports/direct-llm.ts`（`completeTurn`）中，当配置了网关地址且目标端点需要代理时，将原本发往 `endpoint` 的请求改为发往 `{gatewayUrl}/api/proxy/models` 或 `{gatewayUrl}/api/proxy/chat`。

---

## 5. 安全、隐私与降级护栏

- **凭证零落盘**：前端通过请求体/请求头透传的用户 API Key，服务端仅在单次上游请求的内存生命周期内使用，严禁写入磁盘、数据库或打印到访问日志。
- **空间数据脱敏**：前端传入的 `hostContext` 仅包含课程章节、图层名、投影 EPSG、字段名与统计摘要，不向外部模型或网关发送用户原始高精度矢量坐标。
- **路由快速降级**：`POST /api/decision/route` 建议设置 **2–3 秒**客户端超时；一旦网关离线、超时或返回 5xx，前端自动回退为 `escalate_main_agent` 直连当前已选主模型，确保主对话流程永不阻塞。
- **代理 SSRF 防护**：若服务端部署在公网环境，应对 `/api/proxy/*` 的 `endpoint` 实施协议与目标主机校验（仅允许 `https://` 常见模型域名或显式白名单内的本地推理端口），防止被滥用为开放内网探测代理。
