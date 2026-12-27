export const MAX_DIAGRAM_HTML_BYTES = 24_576;

export type SanitizeDiagramResult =
  | { ok: true; html: string; warnings: string[] }
  | { ok: false; error: string; message: string };

const FORBIDDEN_PATTERNS: ReadonlyArray<{ code: string; pattern: RegExp; reason: string }> = [
  {
    code: 'external_script',
    pattern: /<script\b[^>]*\bsrc\s*=/i,
    reason: '禁止加载外部脚本（<script src>），请使用纯内联原生 JS',
  },
  {
    code: 'nested_frame',
    pattern: /<\s*(?:iframe|object|embed|applet|base)\b/i,
    reason: '禁止嵌套 iframe/object/embed/base 标签',
  },
  {
    code: 'external_link_tag',
    pattern: /<\s*link\b/i,
    reason: '禁止外部 <link> 资源引用，请使用内联 <style> 与宿主 CSS 变量',
  },
  {
    code: 'meta_refresh',
    pattern: /<\s*meta\b[^>]*http-equiv\s*=\s*["']?refresh/i,
    reason: '禁止 meta refresh 重定向',
  },
  {
    code: 'javascript_uri',
    pattern: /\b(?:href|src|xlink:href)\s*=\s*["']?\s*javascript:/i,
    reason: '禁止 javascript: 协议链接',
  },
  {
    code: 'dynamic_code_eval',
    pattern: /\b(?:eval\s*\(|new\s+Function\b)/,
    reason: '禁止 eval() 或 new Function() 动态执行代码',
  },
  {
    code: 'host_storage_access',
    pattern: /\b(?:document\.cookie|localStorage|sessionStorage)\b/,
    reason: '禁止访问 cookie 或 Web Storage',
  },
];

function stripOuterDocumentShell(input: string): string {
  let text = input.trim();
  text = text.replace(/<!doctype[^>]*>/gi, '').trim();

  // If the model wrapped the fragment in <html>/<head>/<body>, preserve inline <style> from <head> and <body> innerHTML.
  const hasHtmlOrBody = /<\s*(?:html|body)\b/i.test(text);
  if (!hasHtmlOrBody) return text;

  const headStyles: string[] = [];
  const headMatch = text.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
  if (headMatch) {
    const styleMatches = headMatch[1].match(/<style\b[^>]*>[\s\S]*?<\/style>/gi);
    if (styleMatches) headStyles.push(...styleMatches);
  }

  const bodyMatch = text.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  if (bodyMatch) {
    return [...headStyles, bodyMatch[1].trim()].filter(Boolean).join('\n');
  }

  // Fallback: strip open/close html/head/body tags directly
  return text
    .replace(/<\/?(?:html|head|body)\b[^>]*>/gi, '')
    .trim();
}

function hasBalancedScriptTags(html: string): boolean {
  const opens = html.match(/<script\b[^>]*>/gi) ?? [];
  const closes = html.match(/<\/script\s*>/gi) ?? [];
  if (opens.length !== closes.length) return false;

  // Verify nesting order: no </script> before <script> and no nested <script>
  const tokens = html.match(/<script\b[^>]*>|<\/script\s*>/gi) ?? [];
  let depth = 0;
  for (const tok of tokens) {
    if (tok.startsWith('</')) {
      depth -= 1;
      if (depth < 0) return false;
    } else {
      depth += 1;
      if (depth > 1) return false;
    }
  }
  return depth === 0;
}

export function sanitizeDiagramHtml(raw: string): SanitizeDiagramResult {
  if (typeof raw !== 'string' || !raw.trim()) {
    return {
      ok: false,
      error: 'empty_html',
      message: '参数 html 不能为空。',
    };
  }

  const byteLen = new TextEncoder().encode(raw).length;
  if (byteLen > MAX_DIAGRAM_HTML_BYTES) {
    return {
      ok: false,
      error: 'diagram_too_large',
      message: `图示 HTML 体积（${byteLen} 字节）超出上限（${MAX_DIAGRAM_HTML_BYTES} 字节），请精简后重试。`,
    };
  }

  const stripped = stripOuterDocumentShell(raw);
  if (!stripped) {
    return {
      ok: false,
      error: 'empty_html',
      message: '去除外层文档外壳后无有效内容。',
    };
  }

  for (const rule of FORBIDDEN_PATTERNS) {
    if (rule.pattern.test(stripped)) {
      return {
        ok: false,
        error: rule.code,
        message: rule.reason,
      };
    }
  }

  if (!hasBalancedScriptTags(stripped)) {
    return {
      ok: false,
      error: 'unbalanced_script',
      message: '检测到未闭合或嵌套的 <script> 标签，已拒绝渲染。',
    };
  }

  const warnings: string[] = [];
  let normalized = stripped;
  if (/position\s*:\s*fixed\b/i.test(normalized)) {
    normalized = normalized.replace(/position\s*:\s*fixed\b/gi, 'position: absolute');
    warnings.push('已将 position: fixed 自动替换为 position: absolute 以保护自适应高度');
  }

  return { ok: true, html: normalized, warnings };
}
