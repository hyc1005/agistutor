#!/usr/bin/env node
/**
 * Level 1 RustGIS WASM asset synchronizer & SHA-256 verifier.
 *
 * Keeps large build artifacts (`rustgis-web-*.js`, `*_bg.wasm`, `snippets/`) out of Git
 * while guaranteeing byte-for-byte integrity via `public/rustgis/provenance.json`.
 *
 * Usage:
 *   node scripts/sync-rustgis.mjs                     # Verify local files, download missing/mismatched assets
 *   node scripts/sync-rustgis.mjs --check             # Verify only (no network, exits non-zero on mismatch)
 *   node scripts/sync-rustgis.mjs --from-release TAG  # Update provenance.json + index.html from a GitHub Release tag and sync
 */
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readdir, rename, rm, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RUSTGIS_DIR = path.join(ROOT_DIR, 'public', 'rustgis');
const PROVENANCE_PATH = path.join(RUSTGIS_DIR, 'provenance.json');
const INDEX_HTML_PATH = path.join(RUSTGIS_DIR, 'index.html');
const DEFAULT_REPO = 'hyc1005/RustGIS';

function parseArgs(argv) {
  const args = { check: false, fromRelease: null, repo: DEFAULT_REPO };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--check') {
      args.check = true;
    } else if (a === '--from-release') {
      const tag = argv[++i];
      if (!tag) throw new Error('--from-release requires a release tag (e.g. wasm-phase2-20261226)');
      args.fromRelease = tag;
    } else if (a === '--repo') {
      const repo = argv[++i];
      if (!repo || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
        throw new Error('--repo requires owner/name format');
      }
      args.repo = repo;
    } else {
      throw new Error(`Unknown argument: ${a}`);
    }
  }
  return args;
}

function resolveInside(baseDir, relPath) {
  if (typeof relPath !== 'string' || !relPath || path.isAbsolute(relPath)) {
    throw new Error(`Invalid relative asset path: ${String(relPath)}`);
  }
  const normalized = path.posix.normalize(relPath.replaceAll('\\', '/'));
  if (normalized.startsWith('..') || normalized.includes('/../')) {
    throw new Error(`Asset path escapes target directory: ${relPath}`);
  }
  const full = path.resolve(baseDir, normalized);
  if (full !== baseDir && !full.startsWith(baseDir + path.sep)) {
    throw new Error(`Asset path escapes target directory: ${relPath}`);
  }
  return { full, normalized };
}

async function fileDigest(filePath) {
  try {
    const st = await stat(filePath);
    if (!st.isFile()) return null;
    const hash = createHash('sha256');
    await new Promise((resolve, reject) => {
      const rs = createReadStream(filePath);
      rs.on('data', (chunk) => hash.update(chunk));
      rs.on('error', reject);
      rs.on('end', resolve);
    });
    return { bytes: st.size, sha256: hash.digest('hex') };
  } catch (err) {
    if (err && err.code === 'ENOENT') return null;
    throw err;
  }
}

function isDirectDownloadUrl(raw) {
  if (typeof raw !== 'string') return false;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return false;
    // Workflow HTML URLs in legacy provenance entries are not directly downloadable files.
    if (u.hostname === 'github.com' && u.pathname.includes('/actions/workflows/')) return false;
    return true;
  } catch {
    return false;
  }
}

function makeHeaders() {
  const headers = { 'user-agent': 'agistutor-sync-rustgis/1.0' };
  const token = process.env.RUSTGIS_DOWNLOAD_TOKEN?.trim();
  if (token) headers.authorization = `Bearer ${token}`;
  return headers;
}

async function fetchWithRetry(url, attempts = 3) {
  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetch(url, { redirect: 'follow', headers: makeHeaders() });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText} for ${url}`);
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (i < attempts) {
        const waitMs = 1500 * i;
        console.warn(`[sync-rustgis] Attempt ${i}/${attempts} failed (${err.message}), retrying in ${waitMs}ms...`);
        await new Promise((r) => setTimeout(r, waitMs));
      }
    }
  }
  throw lastErr;
}

async function downloadAndVerify(asset, destPath) {
  if (!isDirectDownloadUrl(asset.source)) {
    throw new Error(
      `Asset "${asset.path}" has no direct HTTPS download URL (source: ${asset.source}). ` +
        `Update public/rustgis/provenance.json with a GitHub Release download URL.`,
    );
  }
  await mkdir(path.dirname(destPath), { recursive: true });
  const tmpPath = `${destPath}.tmp-${process.pid}-${Date.now()}`;
  try {
    console.log(`[sync-rustgis] Downloading ${asset.path} (${(asset.bytes / 1048576).toFixed(2)} MiB)...`);
    const res = await fetchWithRetry(asset.source);
    if (!res.body) throw new Error(`Empty response body for ${asset.source}`);
    await pipeline(Readable.fromWeb(res.body), createWriteStream(tmpPath));
    const got = await fileDigest(tmpPath);
    if (!got) throw new Error(`Failed to hash downloaded file for ${asset.path}`);
    if (got.bytes !== asset.bytes || got.sha256 !== asset.sha256) {
      throw new Error(
        `Integrity check failed for ${asset.path}: expected ${asset.bytes} bytes / ${asset.sha256}, ` +
          `got ${got.bytes} bytes / ${got.sha256}`,
      );
    }
    await rename(tmpPath, destPath);
    console.log(`[sync-rustgis] Verified ${asset.path}`);
  } catch (err) {
    await rm(tmpPath, { force: true }).catch(() => {});
    throw err;
  }
}

async function cleanStaleBuildArtifacts(expectedPaths) {
  const entries = await readdir(RUSTGIS_DIR, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isFile() && /^rustgis-web-[0-9a-f]+(?:_bg\.wasm|\.js)$/.test(entry.name)) {
      if (!expectedPaths.has(entry.name)) {
        console.log(`[sync-rustgis] Removing stale build artifact: ${entry.name}`);
        await rm(path.join(RUSTGIS_DIR, entry.name), { force: true });
      }
    }
  }
  const expectedSnippetDirs = new Set();
  for (const rel of expectedPaths) {
    if (rel.startsWith('snippets/')) {
      const parts = rel.split('/');
      if (parts[1]) expectedSnippetDirs.add(parts[1]);
    }
  }
  const snippetsRoot = path.join(RUSTGIS_DIR, 'snippets');
  try {
    const snippetEntries = await readdir(snippetsRoot, { withFileTypes: true });
    for (const entry of snippetEntries) {
      if (entry.isDirectory() && !expectedSnippetDirs.has(entry.name)) {
        console.log(`[sync-rustgis] Removing stale snippet directory: snippets/${entry.name}`);
        await rm(path.join(snippetsRoot, entry.name), { recursive: true, force: true });
      }
    }
  } catch (err) {
    if (!err || err.code !== 'ENOENT') throw err;
  }
}

function updateIndexHtmlBundle(html, newBundle) {
  const jsRe = /\.\/rustgis-web-[0-9a-f]+\.js/g;
  const wasmRe = /\.\/rustgis-web-[0-9a-f]+_bg\.wasm/g;
  if (!jsRe.test(html) || !wasmRe.test(html)) {
    throw new Error('Could not locate rustgis-web-<hash>.js / _bg.wasm references in public/rustgis/index.html');
  }
  return html
    .replace(/\.\/rustgis-web-[0-9a-f]+\.js/g, `./rustgis-web-${newBundle}.js`)
    .replace(/\.\/rustgis-web-[0-9a-f]+_bg\.wasm/g, `./rustgis-web-${newBundle}_bg.wasm`);
}

async function applyReleaseUpdate(repo, tag) {
  const baseDownload = `https://github.com/${repo}/releases/download/${encodeURIComponent(tag)}`;
  const manifestUrl = `${baseDownload}/manifest.json`;
  console.log(`[sync-rustgis] Fetching release manifest: ${manifestUrl}`);
  const res = await fetchWithRetry(manifestUrl);
  const manifest = await res.json();
  if (!manifest || !/^[0-9a-f]+$/.test(String(manifest.bundle ?? '')) || !Array.isArray(manifest.assets)) {
    throw new Error(`Invalid manifest.json in release ${repo}@${tag}`);
  }

  const prev = JSON.parse(await readFile(PROVENANCE_PATH, 'utf8'));
  const keptAssets = (Array.isArray(prev.assets) ? prev.assets : []).filter(
    (a) =>
      typeof a?.path === 'string' &&
      !a.path.startsWith('rustgis-web-') &&
      !a.path.startsWith('snippets/'),
  );

  const releaseAssets = manifest.assets.map((a) => {
    const fileName = a.releaseAsset || path.posix.basename(a.path);
    return {
      path: a.path,
      source: `${baseDownload}/${encodeURIComponent(fileName)}`,
      bytes: a.bytes,
      sha256: a.sha256,
    };
  });

  const shortCommit = typeof manifest.commit === 'string' ? manifest.commit.slice(0, 7) : tag;
  const nextProvenance = {
    source: `https://github.com/${repo}`,
    release: tag,
    distribution: `${repo}@${shortCommit} (Route B same-origin fork)`,
    bundle: manifest.bundle,
    wasmBytes: manifest.wasmBytes,
    wasmGzipBytes: manifest.wasmGzipBytes,
    assets: [...releaseAssets, ...keptAssets],
  };

  await writeFile(PROVENANCE_PATH, JSON.stringify(nextProvenance, null, 2) + '\n', 'utf8');
  const html = await readFile(INDEX_HTML_PATH, 'utf8');
  const nextHtml = updateIndexHtmlBundle(html, manifest.bundle);
  await writeFile(INDEX_HTML_PATH, nextHtml, 'utf8');
  console.log(`[sync-rustgis] Updated provenance.json and index.html to bundle ${manifest.bundle} (${tag})`);
  return nextProvenance;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const provenance = args.fromRelease
    ? await applyReleaseUpdate(args.repo, args.fromRelease)
    : JSON.parse(await readFile(PROVENANCE_PATH, 'utf8'));

  if (!Array.isArray(provenance.assets) || provenance.assets.length === 0) {
    throw new Error('public/rustgis/provenance.json contains no assets');
  }

  const expectedPaths = new Set();
  const problems = [];

  for (const asset of provenance.assets) {
    const { full, normalized } = resolveInside(RUSTGIS_DIR, asset.path);
    expectedPaths.add(normalized);
    const got = await fileDigest(full);
    const ok = got && got.bytes === asset.bytes && got.sha256 === asset.sha256;
    if (ok) {
      console.log(`[sync-rustgis] OK ${normalized} (${(asset.bytes / 1048576).toFixed(2)} MiB)`);
      continue;
    }
    const reason = got
      ? `mismatch (got ${got.bytes} B / ${got.sha256.slice(0, 12)}…, expected ${asset.bytes} B / ${asset.sha256.slice(0, 12)}…)`
      : 'missing';
    if (args.check) {
      problems.push(`${normalized}: ${reason}`);
    } else {
      console.log(`[sync-rustgis] ${normalized}: ${reason}`);
      await downloadAndVerify(asset, full);
    }
  }

  if (problems.length > 0) {
    console.error('[sync-rustgis] Verification failed:\n  - ' + problems.join('\n  - '));
    process.exit(1);
  }

  if (!args.check) {
    await cleanStaleBuildArtifacts(expectedPaths);
  }
  console.log(`[sync-rustgis] All ${provenance.assets.length} RustGIS assets verified.`);
}

main().catch((err) => {
  console.error(`[sync-rustgis] ERROR: ${err.message}`);
  process.exit(1);
});
