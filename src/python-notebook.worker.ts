/// <reference lib="webworker" />
const PYODIDE_CDN = 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/';
type InitMsg = { type: 'init'; indexURL: string; runner: string };
type RunMsg = { type: 'run'; id: number; code: string; setup: string };
type CheckMsg = { type: 'check'; id: number; expr: string };
type PreviewMsg = { type: 'preview'; id: number; payload: string };
type LoadPackagesMsg = { type: 'load-packages'; id: number; packages: string[]; micropip: string[] };

let runner: { run(code: string, setup: string): string; check(expr: string): boolean } | null = null;
let previewer: { preview(payload: string): string } | null = null;

const post = (msg: unknown) => (self as unknown as { postMessage(m: unknown): void }).postMessage(msg);

type PyodideLike = {
  loadPackage(names: string[]): Promise<unknown>;
  loadedPackages: Record<string, string>;
  pyimport(name: string): { install(req: string, opts?: { deps: boolean }): Promise<unknown> };
  runPython(code: string): unknown;
};
let py: PyodideLike | null = null;
let indexURL = '';
let localPackages: { pyodide: string[]; pypi: string[]; manifest: { pypi?: Record<string, { wheels: string[]; loadBefore: string[] }> } | null } | null = null;

/** 库加载失败时抛出，message 是给学习者看的中文说明 */
class PackageError extends Error {}

async function readLocalPackages(base: string) {
  try {
    const res = await fetch(base + 'packages-local.json', { method: 'GET' });
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || type.includes('text/html')) return null;
    return await res.json();
  } catch {
    return null;
  }
}


/** Pyodide 的 loadPackage 在下载失败时不会抛错，只在控制台提示，所以加载后检查是否真的装上了 */
async function loadChecked(names: string[]) {
  if (!names.length) return;
  await py!.loadPackage(names);
  const loaded = py!.loadedPackages ?? {};
  const norm = (n: string) => n.toLowerCase().replace(/[-_.]+/g, '-');
  const have = new Set(Object.keys(loaded).map(norm));
  const missing = names.filter(n => !have.has(norm(n)));
  if (missing.length) throw new Error('未加载：' + missing.join(', '));
}

function loadFailureText(name?: string) {
  return '没能加载' + (name ? ' ' + name + ' ' : '这个库') + '的库文件。' + (localPackages
    ? '本站自带的库文件读取失败，请刷新页面后重试。'
    : '本站没有附带这个库的文件，需要从网上下载，但下载失败了（可能是网络或代理无法访问下载地址）。');
}

self.onmessage = async (event: MessageEvent<InitMsg | RunMsg | CheckMsg | PreviewMsg | LoadPackagesMsg>) => {
  const msg = event.data;
  if (msg.type === 'init') {
    try {
      const mod = await import(/* @vite-ignore */ msg.indexURL + 'pyodide.mjs');
      indexURL = msg.indexURL;
      localPackages = await readLocalPackages(indexURL);
      // 本站带有库安装包时从本站同源加载；否则退回 Pyodide CDN
      const pyodide = await mod.loadPyodide({ indexURL, packageBaseUrl: localPackages ? indexURL : PYODIDE_CDN });
      pyodide.runPython(msg.runner);
      py = pyodide;
      runner = pyodide.globals.get('_nb');
      previewer = pyodide.globals.get('_pv');
      post({ type: 'ready' });
    } catch (err) {
      post({ type: 'load-error', message: err instanceof Error ? err.message : String(err) });
    }
    return;
  }
  if (msg.type === 'load-packages') {
    if (!py) {
      post({ type: 'run-error', id: msg.id, message: 'Python 内核尚未就绪' });
      return;
    }
    try {
      if (msg.packages.length) {
        try {
          await loadChecked(msg.packages);
        } catch {
          throw new PackageError(loadFailureText());
        }
      }
      for (const name of msg.micropip) {
        const spec = localPackages?.manifest?.pypi?.[name];
        const haveLocal = Boolean(spec) && spec!.wheels.every(w => localPackages!.pypi.includes(w));
        if (haveLocal) {
          try {
            await loadChecked(spec!.loadBefore);
            const mp = py.pyimport('micropip');
            for (const w of spec!.wheels) await mp.install(indexURL + 'pypi/' + w, { deps: false });
          } catch (err) {
            throw new PackageError('没能加载 ' + name + ' 的库文件。本站自带的库文件读取或安装失败，请刷新页面后重试。');
          }
        } else {
          // 本站没有附带时，退回从网上下载（Pyodide CDN + PyPI）
          try {
            await loadChecked(['micropip']);
            const mp = py.pyimport('micropip');
            await mp.install(name, { deps: true });
          } catch (err) {
            throw new PackageError('没能加载 ' + name + '。本站没有附带这个库的文件，需要从网上下载，但下载或安装失败了（可能是网络或代理无法访问下载地址）。');
          }
        }
      }
      post({ type: 'result', id: msg.id, payload: { loaded: true } });
    } catch (err) {
      const text = err instanceof PackageError ? err.message : '没能加载这个库：' + (err instanceof Error ? err.message : String(err));
      post({ type: 'run-error', id: msg.id, message: text });
    }
    return;
  }
  if (msg.type === 'preview') {
    if (!previewer) {
      post({ type: 'run-error', id: msg.id, message: 'Python 内核尚未就绪' });
      return;
    }
    try {
      post({ type: 'result', id: msg.id, payload: JSON.parse(previewer.preview(msg.payload)) });
    } catch (err) {
      post({ type: 'run-error', id: msg.id, message: err instanceof Error ? err.message : String(err) });
    }
    return;
  }
  if (!runner) {
    post({ type: 'run-error', id: msg.id, message: 'Python 内核尚未就绪' });
    return;
  }
  try {
    if (msg.type === 'run') {
      post({ type: 'result', id: msg.id, payload: JSON.parse(runner.run(msg.code, msg.setup || '')) });
    } else if (msg.type === 'check') {
      post({ type: 'result', id: msg.id, payload: { value: runner.check(msg.expr) } });
    }
  } catch (err) {
    post({ type: 'run-error', id: msg.id, message: err instanceof Error ? err.message : String(err) });
  }
};
