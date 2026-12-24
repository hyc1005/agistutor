# AGISTutor LLM CORS Proxy (Cloudflare Worker)

GitHub Pages 为纯静态托管，浏览器直接请求无原生 CORS 头的第三方模型网关（如 OpenCode Go `https://opencode.ai/inference/go/v1`）会被浏览器拦截。

本目录提供一个零依赖、支持原生 SSE 流式透传的 Cloudflare Worker（免费版每日 10 万次请求），严格锁定来源域名（`ALLOWED_ORIGINS`）与目标白名单（仅允许 `opencode.ai` 等内置官方/中转域名），且不落盘任何 API Key。

## 60 秒部署步骤

### 方式 A：Cloudflare 控制台网页粘贴（免装 CLI）
1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create Worker**（命名为 `agistutor-llm-proxy`）。
2. 将本目录的 `worker.js` 全文粘贴覆盖并点击 **Deploy**。
3. 进入 Worker 的 **Settings → Variables and Secrets**，新增纯文本变量：
   - `ALLOWED_ORIGINS` = `https://<你的GitHub用户名>.github.io`（不含末尾斜杠，支持逗号分隔多个域名）。
4. 复制 Worker 地址（例如 `https://agistutor-llm-proxy.<你的子域>.workers.dev`）。

### 方式 B：命令行一键部署
```bash
cd workers/llm-proxy
# 先修改 wrangler.toml 中的 ALLOWED_ORIGINS 为你的 GitHub Pages 域名
npx wrangler deploy
```

## 接入 AGISTutor（两种方式任选其一）

1. **全站自动生效（推荐）**：在 GitHub 仓库进入 **Settings → Secrets and variables → Actions → Variables**，新增变量：
   - Name: `VITE_LLM_PROXY_URL`
   - Value: `https://agistutor-llm-proxy.<你的子域>.workers.dev`
   
   下次 GitHub Actions 部署 Pages 时会自动注入，所有访问者选择 OpenCode Go 即可开箱直连，无需手工配置。

2. **单机临时配置**：在 AGISTutor 页面打开 **设置 → 模型管理 → OpenCode Go → 高级设置 → CORS 代理地址**，填入你的 Worker 地址并点击「测试连接」。
