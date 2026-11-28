/**
 * Resolve a public asset path against Vite's configured base URL (e.g. `/` or `/agistutor/`).
 * Falls back to `/` when executed in Node.js unit tests where `import.meta.env` is absent.
 */
export function assetUrl(path: string): string {
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${path.replace(/^\/+/, '')}`;
}
