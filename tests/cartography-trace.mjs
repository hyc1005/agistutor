import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { failureKind } from '../src/agent/diagnostics.ts';

const SECRET_PATTERN = /(oc_sk_[A-Za-z0-9_-]+|sk-[A-Za-z0-9_-]{8,}|Bearer\s+[A-Za-z0-9._-]+)/gi;
const ABS_PATH_PATTERN = /(?:[A-Za-z]:\\|\/(?:Users|home|tmp|var|etc)\/)[^\s"'`]+/g;

export function redactText(input) {
  if (typeof input !== 'string') return input;
  return input
    .replace(SECRET_PATTERN, '[REDACTED]')
    .replace(ABS_PATH_PATTERN, '[LOCAL_PATH]');
}

export function sanitizeToolArgs(value, depth = 0) {
  if (depth > 5) return '[MAX_DEPTH]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    const clean = redactText(value);
    return clean.length > 400 ? `${clean.slice(0, 200)}…[len=${clean.length}]` : clean;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    if (value.length > 24) {
      return {
        _truncatedArray: true,
        length: value.length,
        sample: value.slice(0, 3).map(v => sanitizeToolArgs(v, depth + 1)),
      };
    }
    return value.map(v => sanitizeToolArgs(v, depth + 1));
  }
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (/^(api[_-]?key|authorization|token|secret|password|cookie)$/i.test(k)) {
        out[k] = '[REDACTED]';
        continue;
      }
      if (k === 'features' && Array.isArray(v) && v.length > 10) {
        out[k] = { _geojsonFeatures: v.length };
        continue;
      }
      if (k === 'coordinates' && Array.isArray(v) && v.length > 6) {
        out[k] = { _coordsLength: v.length };
        continue;
      }
      out[k] = sanitizeToolArgs(v, depth + 1);
    }
    return out;
  }
  return String(value);
}

export function summarizePngBytes(buffer) {
  if (!buffer || buffer.length < 24) return null;
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const isPng = buffer.subarray(0, 8).equals(sig);
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  if (!isPng) return { bytes: buffer.length, sha256, validPng: false, width: null, height: null };
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  return { bytes: buffer.length, sha256, validPng: true, width, height };
}

export function classifyRunFailure(trace) {
  if (trace.pass && trace.png?.validPng) return 'ok';
  const errors = (trace.errors ?? []).map(e => String(e ?? '')).join('\n');
  const toolErrors = (trace.toolCalls ?? [])
    .filter(c => c.status === 'error' || c.ok === false)
    .map(c => String(c.error ?? c.resultSummary ?? ''))
    .join('\n');
  const combined = `${errors}\n${toolErrors}`.trim();
  const diag = combined ? failureKind(combined) : 'unknown';

  if (diag === 'rate_limit') return 'rate_limit';
  if (diag === 'budget') return 'budget_exhausted';
  if (diag === 'timeout') return 'engine_timeout';
  if (trace.hardFailures?.some(f => f.category === 'layout')) return 'layout_error';
  if (trace.hardFailures?.some(f => f.category === 'content')) return 'content_error';
  if (diag === 'arguments' || diag === 'projection' || diag === 'unsupported') return 'tool_param_error';
  if (!trace.png?.validPng) return 'no_export';
  return trace.hardFailures?.length ? 'content_error' : 'unknown';
}

export function appendTraceJsonl(filePath, record) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const safe = sanitizeToolArgs(record);
  fs.appendFileSync(filePath, `${JSON.stringify(safe)}\n`, 'utf8');
}

export function countRepeatedCommandQueries(toolCalls = []) {
  let count = 0;
  for (const call of toolCalls) {
    if (call?.name === 'list_engine_commands') count++;
  }
  return count > 1 ? count - 1 : 0;
}
