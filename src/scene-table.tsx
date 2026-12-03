import { useEffect, useRef } from 'react';
import type { SceneTableModel, SceneTableRow } from './scene-types';
import { pickText, useLocale } from './i18n';

type Props = {
  model: SceneTableModel;
  selectedKey: string;
  onSelect: (row: SceneTableRow) => void;
};

/** Teaching attribute table. Read-only; clicking a row highlights the map feature. */
export function SceneTable({ model, selectedKey, onSelect }: Props) {
  const [locale] = useLocale();
  const body = useRef<HTMLTableSectionElement>(null);
  const rowKeys = model.rows.map((row) => `${row.ref.layerId}:${typeof row.ref.featureId}:${String(row.ref.featureId)}`);

  useEffect(() => {
    if (!selectedKey) return;
    const index = rowKeys.indexOf(selectedKey);
    if (index < 0) return;
    const row = body.current?.children[index] as HTMLElement | undefined;
    row?.scrollIntoView({ block: 'nearest' });
  }, [selectedKey, rowKeys.join('|')]);

  return <div className="scene-table" role="region" aria-label={pickText(locale, '教学属性示意', 'Attribute table preview')}>
    <div className="scene-table-head">
      <b>{pickText(locale, '教学属性示意', 'Attribute Table')}</b>
      <span>{pickText(locale, '点击一行，地图上对应的对象会被框出', 'Click a row to highlight the matching feature on the map')}</span>
    </div>
    <div className="scene-table-scroll">
      <table>
        <thead><tr>{model.columns.map((column) => <th key={column.key} scope="col" className={column.pending ? 'is-pending' : undefined}>{column.label}</th>)}</tr></thead>
        <tbody ref={body}>
          {model.rows.map((row, index) => {
            const key = rowKeys[index];
            return <tr key={key} aria-selected={key === selectedKey}
              onClick={() => onSelect(row)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(row); } }}
              tabIndex={0}>
              {model.columns.map((column) => <td key={column.key} className={column.pending ? 'is-pending' : undefined}>{row.values[column.key] ?? '—'}</td>)}
            </tr>;
          })}
        </tbody>
      </table>
    </div>
  </div>;
}

export function tableRowKey(row: { ref: { layerId: string; featureId: string | number } }) {
  return `${row.ref.layerId}:${typeof row.ref.featureId}:${String(row.ref.featureId)}`;
}
