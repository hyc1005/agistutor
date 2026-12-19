import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

/**
 * Local dev-only LLM CORS proxy (`/api/llm-proxy`).
 * Transparently forwards browser requests (including SSE streams) to third-party
 * model APIs (OpenCode Go, DeepSeek, Anthropic, custom relays, etc.) during `vite dev`.
 */
function devLlmProxyPlugin(): Plugin {
  return {
    name: 'agistutor-dev-llm-proxy',
    configureServer(server) {
      server.middlewares.use('/api/llm-proxy', async (req: IncomingMessage, res: ServerResponse) => {
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }

        try {
          const payload = await readJsonBody(req);
          const endpoint = typeof payload.endpoint === 'string' ? payload.endpoint.trim() : '';
          const method = typeof payload.method === 'string' ? payload.method.toUpperCase() : 'POST';
          const rawHeaders =
            typeof payload.headers === 'object' && payload.headers !== null
              ? (payload.headers as Record<string, unknown>)
              : {};
          const body = payload.body;

          if (!endpoint || !/^https?:\/\//i.test(endpoint)) {
            res.statusCode = 400;
            res.setHeader('content-type', 'application/json');
            res.end(JSON.stringify({ error: 'Invalid target endpoint URL' }));
            return;
          }

          const forwardHeaders: Record<string, string> = {};
          for (const [k, v] of Object.entries(rawHeaders)) {
            if (typeof v !== 'string') continue;
            const lower = k.toLowerCase();
            if (lower === 'host' || lower === 'origin' || lower === 'referer' || lower === 'content-length') {
              continue;
            }
            forwardHeaders[k] = v;
          }

          const controller = new AbortController();
          req.on('close', () => controller.abort());

          const upstream = await fetch(endpoint, {
            method,
            headers: forwardHeaders,
            body:
              method === 'GET' || method === 'HEAD' || body === undefined
                ? undefined
                : typeof body === 'string'
                  ? body
                  : JSON.stringify(body),
            signal: controller.signal,
          });

          res.statusCode = upstream.status;
          const contentType = upstream.headers.get('content-type');
          if (contentType) res.setHeader('content-type', contentType);
          res.setHeader('cache-control', 'no-cache, no-transform');
          res.setHeader('connection', 'keep-alive');
          res.setHeader('x-accel-buffering', 'no');
          res.setHeader('x-agis-proxy', 'vite-dev');
          res.flushHeaders();

          if (upstream.body) {
            const reader = upstream.body.getReader();
            try {
              while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                if (value && value.byteLength > 0 && !res.writableEnded) {
                  res.write(Buffer.from(value));
                }
              }
            } finally {
              reader.releaseLock();
              if (!res.writableEnded) res.end();
            }
          } else {
            res.end();
          }
        } catch (err) {
          if (!res.headersSent) {
            res.statusCode = 502;
            res.setHeader('content-type', 'application/json');
            res.end(
              JSON.stringify({
                error: err instanceof Error ? err.message : String(err),
              }),
            );
          } else if (!res.writableEnded) {
            res.end();
          }
        }
      });
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE ?? (process.env.GITHUB_ACTIONS ? '/agistutor/' : '/'),
  plugins: [devLlmProxyPlugin()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-three', test: /node_modules[\\/]three/ },
            { name: 'vendor-maplibre', test: /node_modules[\\/]maplibre-gl/ },
            { name: 'vendor-geo', test: /node_modules[\\/](d3-geo|d3-geo-projection|topojson-client|@turf)/ },
            { name: 'vendor-ui', test: /node_modules[\\/](@base-ui|motion|framer-motion|sonner|@radix-ui)/ },
          ],
        },
      },
    },
  },
});
