const builtins = new Set([
  'api.deepseek.com', 'open.bigmodel.cn', 'dashscope.aliyuncs.com', 'api.stepfun.com',
  'api.openai.com', 'api.anthropic.com', 'generativelanguage.googleapis.com',
  'opencode.ai', 'openrouter.ai',
].map(host => 'https://' + host));

export function allowTarget(endpoint:string, method:string, configured='') {
  if (method !== 'GET' && method !== 'POST') return false;
  try {
    const url = new URL(endpoint);
    if (url.username || url.password || url.hash || !['http:', 'https:'].includes(url.protocol)) return false;
    // Only the developer starting Vite may opt in to an additional exact origin.
    return builtins.has(url.origin) || configured.split(',').some(origin => origin.trim() === url.origin);
  } catch {
    return false;
  }
}

export const allowedHeaders = new Set([
  'authorization','content-type','accept','anthropic-version','anthropic-dangerous-direct-browser-access','x-api-key','x-opencode-session'
]);
