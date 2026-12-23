export interface TableColumnMeta {
  index: number;
  header: string;
  isNumeric: boolean;
  sortable: boolean;
}

const MISSING_PATTERN = /^(?:|-|–|—|--|n\/a|na|null|none|缺失|无)$/i;
const NUMERIC_PATTERN = /^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:\s*%)?$/;

function stripSimpleMarkdown(raw: string): string {
  return raw
    .trim()
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

export function isMissingCell(raw: string): boolean {
  return MISSING_PATTERN.test(stripSimpleMarkdown(raw));
}

export function parseNumericCell(raw: string): number | null {
  const cleaned = stripSimpleMarkdown(raw);
  if (!cleaned || !NUMERIC_PATTERN.test(cleaned)) return null;
  const normalized = cleaned.replace(/,/g, '').replace(/\s*%$/, '');
  const val = Number(normalized);
  return Number.isFinite(val) ? val : null;
}

export function analyzeTableColumns(headers: string[], rows: string[][]): TableColumnMeta[] {
  return headers.map((header, index) => {
    let nonMissingCount = 0;
    let numericCount = 0;
    const distinct = new Set<string>();

    for (const row of rows) {
      const cell = row[index] ?? '';
      if (isMissingCell(cell)) continue;
      nonMissingCount += 1;
      distinct.add(stripSimpleMarkdown(cell));
      if (parseNumericCell(cell) !== null) {
        numericCount += 1;
      }
    }

    return {
      index,
      header,
      isNumeric: nonMissingCount > 0 && numericCount === nonMissingCount,
      sortable: rows.length >= 2 && distinct.size >= 2,
    };
  });
}

export function sortTableRows(
  rows: string[][],
  colIndex: number,
  direction: 'asc' | 'desc',
  isNumeric: boolean,
): string[][] {
  const factor = direction === 'asc' ? 1 : -1;
  return rows
    .map((row, originalIdx) => ({ row, originalIdx }))
    .sort((a, b) => {
      const cellA = a.row[colIndex] ?? '';
      const cellB = b.row[colIndex] ?? '';
      const missA = isMissingCell(cellA);
      const missB = isMissingCell(cellB);
      if (missA && missB) return a.originalIdx - b.originalIdx;
      if (missA) return 1; // Missing values always stay at the bottom
      if (missB) return -1;

      if (isNumeric) {
        const numA = parseNumericCell(cellA) ?? 0;
        const numB = parseNumericCell(cellB) ?? 0;
        if (numA !== numB) return (numA - numB) * factor;
      } else {
        const textA = stripSimpleMarkdown(cellA);
        const textB = stripSimpleMarkdown(cellB);
        const cmp = textA.localeCompare(textB, 'zh-Hans-CN', { numeric: true });
        if (cmp !== 0) return cmp * factor;
      }
      return a.originalIdx - b.originalIdx;
    })
    .map((entry) => entry.row);
}

export function tableToTsv(headers: string[], rows: string[][]): string {
  const cleanRow = (cells: string[]) =>
    cells.map((c) => stripSimpleMarkdown(c).replace(/\t/g, ' ').replace(/\r?\n/g, ' ')).join('\t');
  return [cleanRow(headers), ...rows.map(cleanRow)].join('\n');
}
