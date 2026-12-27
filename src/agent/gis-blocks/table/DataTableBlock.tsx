import { useMemo, useState, type ReactNode } from 'react';
import { analyzeTableColumns, isMissingCell, sortTableRows, tableToTsv } from './model';

type SortState = { col: number; dir: 'asc' | 'desc' } | null;

function verdictTone(raw: string): 'ok' | 'caution' | 'no' | null {
  const t = raw.trim();
  if (/^(推荐|可直接|适用|通过)/.test(t)) return 'ok';
  if (/^(可用|分带内|谨慎|近似)/.test(t)) return 'caution';
  if (/^(严禁|不可用|不可直接|禁用|禁止)/.test(t)) return 'no';
  return null;
}

export function DataTableBlock({
  headers,
  rows,
  keyPrefix,
  renderCell,
}: {
  headers: string[];
  rows: string[][];
  keyPrefix: string;
  renderCell: (text: string, cellKey: string) => ReactNode;
}) {
  const [sort, setSort] = useState<SortState>(null);
  const [copied, setCopied] = useState(false);

  const columns = useMemo(() => analyzeTableColumns(headers, rows), [headers, rows]);

  const displayRows = useMemo(() => {
    if (!sort) return rows;
    const colMeta = columns[sort.col];
    if (!colMeta) return rows;
    return sortTableRows(rows, sort.col, sort.dir, colMeta.isNumeric);
  }, [rows, sort, columns]);

  function handleSort(colIndex: number) {
    const colMeta = columns[colIndex];
    if (!colMeta?.sortable || !colMeta.isNumeric) return;
    setSort((prev) => {
      if (!prev || prev.col !== colIndex) return { col: colIndex, dir: 'desc' };
      if (prev.dir === 'desc') return { col: colIndex, dir: 'asc' };
      return null;
    });
  }

  async function handleCopyTsv() {
    try {
      await navigator.clipboard.writeText(tableToTsv(headers, displayRows));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Ignore clipboard permission errors.
    }
  }

  return (
    <div className="gis-block-table">
      <div className="gis-table-bar" data-gis-block-ui="true">
        <span className="gis-table-meta">
          {sort && (
            <span className="gis-table-sort-tag">
              已按「{headers[sort.col]}」{sort.dir === 'asc' ? '升序' : '降序'}
            </span>
          )}
        </span>
        <button type="button" className="gis-table-copy-btn" onClick={() => void handleCopyTsv()}>
          {copied ? '已复制' : '复制表格'}
        </button>
      </div>
      <div className="agent-md-table-wrap agent-scroll">
        <table className="agent-md-table gis-data-table">
          <thead>
            <tr>
              {columns.map((col) => {
                const numericSortable = col.isNumeric && col.sortable;
                const activeDir = sort?.col === col.index ? sort.dir : null;
                return (
                  <th
                    key={`${keyPrefix}_th_${col.index}`}
                    className={col.isNumeric ? 'is-num' : undefined}
                    aria-sort={
                      activeDir === 'asc'
                        ? 'ascending'
                        : activeDir === 'desc'
                          ? 'descending'
                          : numericSortable
                            ? 'none'
                            : undefined
                    }
                  >
                    {numericSortable ? (
                      <button
                        type="button"
                        className={`gis-table-sort-btn${activeDir ? ' is-active' : ''}`}
                        data-gis-block-ui="true"
                        onClick={() => handleSort(col.index)}
                        title="点击按此数值列排序（缺失值固定排在末尾）"
                      >
                        <span>{renderCell(col.header, `${keyPrefix}_thc_${col.index}`)}</span>
                        <span className="gis-table-sort-arrow" aria-hidden="true">
                          {activeDir === 'asc' ? '↑' : activeDir === 'desc' ? '↓' : '⇅'}
                        </span>
                      </button>
                    ) : (
                      renderCell(col.header, `${keyPrefix}_thc_${col.index}`)
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {displayRows.map((row, ri) => (
              <tr key={`${keyPrefix}_tr_${ri}`}>
                {headers.map((_, ci) => {
                  const raw = row[ci] ?? '';
                  const missing = isMissingCell(raw);
                  const isNum = columns[ci]?.isNumeric;
                  const tone = !isNum && !missing ? verdictTone(raw) : null;
                  const cls = [isNum ? 'is-num' : '', missing ? 'is-missing' : ''].filter(Boolean).join(' ') || undefined;
                  return (
                    <td key={`${keyPrefix}_td_${ri}_${ci}`} className={cls} title={missing ? '原始数据缺失，未作推断填补' : undefined}>
                      {missing ? (
                        raw.trim() || '—'
                      ) : tone ? (
                        <span className="gis-table-verdict">
                          <span className={`gis-verdict-dot is-${tone}`} aria-hidden="true" />
                          <span>{renderCell(raw, `${keyPrefix}_tdc_${ri}_${ci}`)}</span>
                        </span>
                      ) : (
                        renderCell(raw, `${keyPrefix}_tdc_${ri}_${ci}`)
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
