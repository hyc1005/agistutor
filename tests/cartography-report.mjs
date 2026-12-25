import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { countRepeatedCommandQueries } from './cartography-trace.mjs';

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function loadJsonl(filePath) {
  if (!fs.existsSync(filePath)) return [];
  return fs
    .readFileSync(filePath, 'utf8')
    .split(/\r?\n/)
    .filter(line => line.trim())
    .map(line => JSON.parse(line));
}

export function aggregateRuns(runs, reviewsBySession = {}) {
  const groups = new Map();
  for (const run of runs) {
    const key = `${run.model ?? 'unknown'}|${run.caseId ?? '?'}|${run.variant ?? '?'}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(run);
  }

  const rows = [];
  for (const [, items] of groups) {
    const { model = 'unknown', caseId = '?', variant = '?' } = items[0];
    const passCount = items.filter(r => r.pass).length;
    const failureCounts = {};
    for (const r of items) {
      if (r.pass) continue;
      const kind = r.failureKind || 'unknown';
      failureCounts[kind] = (failureCounts[kind] ?? 0) + 1;
    }
    const reqs = items.map(r => Number(r.requests)).filter(Number.isFinite);
    const repeatCmds = items.map(r => countRepeatedCommandQueries(r.toolCalls));
    const visualScores = items
      .map(r => reviewsBySession[r.sessionId]?.visualScore)
      .filter(Number.isFinite);
    rows.push({
      model,
      caseId,
      variant,
      total: items.length,
      passCount,
      passRate: `${passCount}/${items.length}`,
      failureSummary: Object.entries(failureCounts)
        .map(([k, v]) => `${k}:${v}`)
        .join(', ') || '—',
      visualMedian: median(visualScores),
      visualRange: visualScores.length
        ? `${Math.min(...visualScores)}–${Math.max(...visualScores)}`
        : '—',
      requestsMedian: median(reqs),
      repeatedCmdQueriesAvg: repeatCmds.length
        ? Math.round((repeatCmds.reduce((a, b) => a + b, 0) / repeatCmds.length) * 10) / 10
        : 0,
    });
  }

  return rows.sort((a, b) =>
    `${a.caseId}|${a.model}|${a.variant}`.localeCompare(`${b.caseId}|${b.model}|${b.variant}`)
  );
}

export function formatMarkdownReport(rows) {
  const header = [
    '| 组别 | 模型 | 版本 | 任务通过率 | 失败分布 | 视觉中位数 | 分数极差 | 请求数中位数 | 重复查命令均值 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ];
  const body = rows.map(r =>
    `| ${r.caseId} | ${r.model} | ${r.variant} | ${r.passRate} | ${r.failureSummary} | ${r.visualMedian ?? '—'} | ${r.visualRange} | ${r.requestsMedian ?? '—'} | ${r.repeatedCmdQueriesAvg} |`
  );
  return [...header, ...body].join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const tracePath = process.argv[2];
  const reviewPath = process.argv[3];
  if (!tracePath) {
    console.error('Usage: node tests/cartography-report.mjs <trace.jsonl> [reviews.json]');
    process.exit(1);
  }
  const runs = loadJsonl(tracePath);
  const reviews = reviewPath && fs.existsSync(reviewPath)
    ? JSON.parse(fs.readFileSync(reviewPath, 'utf8'))
    : {};
  const rows = aggregateRuns(runs, reviews);
  console.log(formatMarkdownReport(rows));
}
