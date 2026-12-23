// 把 Python 运行文件复制到 public/pyodide，随站点一起部署（同源加载）。
// 1. 核心运行文件：来自 node_modules/pyodide。
// 2. GIS 库简介「试一试」用到的库安装包：优先来自仓库内的 vendor/pyodide-packages/；
//    vendor 里没有时，从 Pyodide CDN / PyPI 下载并缓存到 vendor/pyodide-packages/。
//    下载失败（例如网络或代理不可用）只给出提示，不影响 notebook 本身运行。
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const from = join(root, 'node_modules', 'pyodide');
const to = join(root, 'public', 'pyodide');
const vendor = join(root, 'vendor', 'pyodide-packages');
const core = ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'];

const PYODIDE_VERSION = '314.0.8';
const CDN = 'https://cdn.jsdelivr.net/pyodide/v' + PYODIDE_VERSION + '/full/';
// vendor 目录缺失时使用的清单（与 vendor/pyodide-packages/packages.json 一致）
const ROOT_PACKAGES = ['numpy', 'pandas', 'matplotlib', 'shapely', 'geopandas', 'fiona', 'pyproj', 'rasterio', 'xarray', 'micropip',
  'xyzservices', 'jinja2', 'requests', 'beautifulsoup4', 'platformdirs', 'scikit-learn', 'scipy'];
const PYPI_WHEELS = {
  'branca-0.8.2-py3-none-any.whl': 'https://files.pythonhosted.org/packages/py3/b/r/branca/',
  'folium-1.0.0-py2.py3-none-any.whl': '',
  'libpysal-4.15.1-py3-none-any.whl': '',
};

function same(a, b) {
  return existsSync(b) && statSync(a).size === statSync(b).size;
}
function copy(src, dst) {
  if (!existsSync(src)) return false;
  mkdirSync(dirname(dst), { recursive: true });
  if (!same(src, dst)) copyFileSync(src, dst);
  return true;
}

if (!existsSync(from)) {
  console.warn('[copy-pyodide] 未找到 node_modules/pyodide，跳过。notebook 将尝试从 CDN 加载 Python。');
  process.exit(0);
}
mkdirSync(to, { recursive: true });
for (const f of core) copy(join(from, f), join(to, f));

const lock = JSON.parse(readFileSync(join(from, 'pyodide-lock.json'), 'utf8'));
function closure(names) {
  const seen = new Set();
  const walk = n => {
    if (seen.has(n) || !lock.packages[n]) return;
    seen.add(n);
    for (const d of lock.packages[n].depends) walk(d);
  };
  names.forEach(walk);
  return [...seen].map(n => lock.packages[n].file_name).sort();
}

async function download(url, dst) {
  try {
    const res = await fetch(url);
    if (!res.ok) return false;
    mkdirSync(dirname(dst), { recursive: true });
    writeFileSync(dst, Buffer.from(await res.arrayBuffer()));
    return true;
  } catch {
    return false;
  }
}

const manifestPath = join(vendor, 'packages.json');
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null;
const pyodideWheels = manifest?.pyodide?.length ? manifest.pyodide : closure(ROOT_PACKAGES);
const pypiWheels = manifest?.pypi ? Object.values(manifest.pypi).flatMap(p => p.wheels) : Object.keys(PYPI_WHEELS);
const sha = manifest?.sha256 ?? {};

let ok = 0;
const missing = [];
for (const f of pyodideWheels) {
  const src = join(vendor, f);
  if (!existsSync(src)) {
    const cached = join(from, f);
    if (existsSync(cached)) copy(cached, src);
    else await download(CDN + f, src);
  }
  if (sha[f] && existsSync(src) && createHash('sha256').update(readFileSync(src)).digest('hex') !== sha[f]) {
    console.warn('[copy-pyodide] 校验不一致，跳过：' + f);
    missing.push(f);
    continue;
  }
  if (copy(src, join(to, f))) ok++;
  else missing.push(f);
}

// PyPI 纯 Python 包：vendor 里应已带上；缺失时按 PyPI JSON 接口查找下载地址
mkdirSync(join(to, 'pypi'), { recursive: true });
for (const f of pypiWheels) {
  const src = join(vendor, 'pypi', f);
  if (!existsSync(src)) {
    const name = f.split('-')[0];
    try {
      const meta = await (await fetch('https://pypi.org/pypi/' + name + '/json')).json();
      const u = meta.urls.find(x => x.filename === f);
      if (u) await download(u.url, src);
    } catch {
      /* ignore */
    }
  }
  if (copy(src, join(to, 'pypi', f))) ok++;
  else missing.push('pypi/' + f);
}
if (manifest) copy(manifestPath, join(to, 'packages.json'));
// 标记文件：浏览器据此判断本站是否带有本地安装包
writeFileSync(join(to, 'packages-local.json'), JSON.stringify({ pyodide: pyodideWheels.filter(f => existsSync(join(to, f))), pypi: pypiWheels.filter(f => existsSync(join(to, 'pypi', f))), manifest }, null, 0));

console.log('[copy-pyodide] public/pyodide 已就绪；库安装包 ' + ok + ' 个' + (missing.length ? '，缺少：' + missing.join(', ') + '（缺少的库会改为从 CDN 下载）' : ''));
