import {allowTarget, allowedHeaders} from './dev-proxy-policy.ts';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size=0;
    req.on('data', (chunk: Buffer) => {
      size+=chunk.length;
      if(size>16*1024*1024) {
        reject(new RangeError('Request too large'));
        return;
      }
      chunks.push(chunk);
    });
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
function attachLlmProxy(
  middlewares: { use: (route: string, fn: (req: IncomingMessage, res: ServerResponse) => void) => void },
  proxyTag: 'vite-dev' | 'vite-preview',
) {
  middlewares.use('/api/llm-proxy', async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader('x-agis-proxy', proxyTag);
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

        if (!req.headers['content-type']?.toLowerCase().startsWith('application/json') ||
            (req.headers.origin && !['http://'+req.headers.host,'https://'+req.headers.host].includes(req.headers.origin))) {
          res.statusCode=403;
          res.end();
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

          if (!allowTarget(endpoint,method,process.env.AGIS_LLM_PROXY_ORIGINS)) {
            res.statusCode = 400;
            res.setHeader('content-type', 'application/json');
            res.end(JSON.stringify({ error: 'Invalid target endpoint URL' }));
            return;
          }

          const forwardHeaders: Record<string, string> = {};
          for (const [k, v] of Object.entries(rawHeaders)) {
            if (typeof v !== 'string') continue;
            const lower = k.toLowerCase();
            if (!allowedHeaders.has(lower)) {
              continue;
            }
            forwardHeaders[k] = v;
          }

          const controller = new AbortController();
          res.on('close', () => controller.abort());

          const upstream = await fetch(endpoint, {
            method,
            headers: forwardHeaders,
            body:
              method === 'GET' || method === 'HEAD' || body === undefined
                ? undefined
                : typeof body === 'string'
                  ? body
                  : JSON.stringify(body),
            redirect:'error',
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(180000)]),
          });

          res.statusCode = upstream.status;
          const contentType = upstream.headers.get('content-type');
          if (contentType) res.setHeader('content-type', contentType);
          res.setHeader('cache-control', 'no-cache, no-transform');
          res.setHeader('connection', 'keep-alive');
          res.setHeader('x-accel-buffering', 'no');
          res.setHeader('x-agis-proxy', proxyTag);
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
          const cause = err && typeof err === 'object' && 'cause' in err ? (err as { cause?: { code?: string; message?: string } }).cause : undefined;
          const detail = [err instanceof Error ? err.message : String(err), cause?.code || cause?.message].filter(Boolean).join(' · ');
          console.warn('[llm-proxy] upstream failed:', detail);
          if (!res.headersSent) {
            res.statusCode = err instanceof RangeError ? 413 : err instanceof SyntaxError ? 400 : 502;
            res.setHeader('content-type', 'application/json');
            res.end(
              JSON.stringify({
                error: detail,
              }),
            );
          } else if (!res.writableEnded) {
            res.end();
          }
        }
      });
}

function devLlmProxyPlugin(): Plugin {
  return {
    name: 'agistutor-dev-llm-proxy',
    configureServer(server) {
      attachLlmProxy(server.middlewares, 'vite-dev');
    },
    configurePreviewServer(server) {
      attachLlmProxy(server.middlewares, 'vite-preview');
    },
  };
}

const LOCAL_KB_FILES = new Set(['glossary.v1.json', 'citations.v1.json', 'relations.v1.json']);

/**
 * Development-only read endpoint for the private local knowledge base.
 * Files stay outside the repository and are served only from the directory in
 * AGIS_LOCAL_KB_DIR during `vite dev`; production builds never expose them.
 */
function devLocalKbPlugin(): Plugin {
  return {
    name: 'agistutor-dev-local-kb',
    configureServer(server) {
      server.middlewares.use('/api/local-kb', (req: IncomingMessage, res: ServerResponse) => {
        if (req.method !== 'GET') {
          res.statusCode = 405;
          res.setHeader('allow', 'GET');
          res.end('Method not allowed');
          return;
        }
        let name: string;
        try {
          name = decodeURIComponent((req.url ?? '').split('?')[0]).replace(/^\/+/, '');
          if (name.startsWith('api/local-kb/')) name = name.slice('api/local-kb/'.length);
        } catch {
          res.statusCode = 400;
          res.end('Bad request');
          return;
        }
        if (!LOCAL_KB_FILES.has(name)) {
          res.statusCode = 404;
          res.end('Not found');
          return;
        }
        const kbDir = process.env.AGIS_LOCAL_KB_DIR?.trim();
        if (!kbDir) {
          res.statusCode = 404;
          res.end('AGIS_LOCAL_KB_DIR is not set');
          return;
        }
        void readFile(resolve(kbDir, name)).then((data) => {
          res.statusCode = 200;
          res.setHeader('content-type', 'application/json; charset=utf-8');
          res.setHeader('cache-control', 'no-store');
          res.setHeader('x-content-type-options', 'nosniff');
          res.end(data);
        }).catch(() => {
          res.statusCode = 404;
          res.end('Not found');
        });
      });
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE ?? (process.env.GITHUB_ACTIONS ? '/agistutor/' : '/'),
  plugins: [devLlmProxyPlugin(), devLocalKbPlugin()],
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
