import { useMemo } from 'react';
import { Keyline } from '../../agent/ui/Keyline';
import type { StudioRankingModel } from '../../agent/adapters/rustgis-layer-data';

export function RankingWidgetCard({
  ranking,
  order,
  onOrderChange,
  search,
  onSearchChange,
  focusedKey,
  busy,
  onSelectFeature,
  onAssignCompare,
  onAskTutor,
}: {
  ranking: StudioRankingModel | null;
  order: 'top' | 'bottom';
  onOrderChange: (next: 'top' | 'bottom') => void;
  search: string;
  onSearchChange: (q: string) => void;
  focusedKey: string | null;
  busy: boolean;
  onSelectFeature: (keyValue: string) => void;
  onAssignCompare: (slot: 'left' | 'right', keyValue: string) => void;
  onAskTutor: () => void;
}) {
  const visibleEntries = useMemo(() => {
    if (!ranking) return [];
    const q = search.trim().toLowerCase();
    const base = order === 'top' ? ranking.entries : [...ranking.entries].reverse();
    const filtered = q
      ? base.filter((e) => e.label.toLowerCase().includes(q))
      : base;
    return filtered.slice(0, 12);
  }, [ranking, order, search]);

  if (!ranking) {
    return (
      <div className="sw-empty">
        <p className="sw-empty-title">暂无专题排行数据</p>
        <p className="sw-empty-desc">对数值字段执行分级设色或柱状图专题后，此处将自动生成交互排行。</p>
      </div>
    );
  }

  return (
    <div className="sw-card-body">
      <div className="sw-metric-head">
        <div className="sw-metric-meta">
          <strong className="sw-metric-name">{ranking.metricLabel}</strong>
          <span className="sw-metric-sub">共 {ranking.total} 项 · 点击条目定位高亮</span>
        </div>
        <div className="sw-seg-group" role="group" aria-label="排序方向">
          <button
            type="button"
            className={`sw-seg-btn${order === 'top' ? ' is-active' : ''}`}
            onClick={() => onOrderChange('top')}
          >
            最高
          </button>
          <button
            type="button"
            className={`sw-seg-btn${order === 'bottom' ? ' is-active' : ''}`}
            onClick={() => onOrderChange('bottom')}
          >
            最低
          </button>
        </div>
      </div>

      <label className="sw-search-box">
        <Keyline name="search" size={14} />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="筛选要素名称…"
          aria-label="筛选要素名称"
        />
      </label>

      <ol className="sw-ranking-list agent-scroll">
        {visibleEntries.length === 0 ? (
          <li className="sw-list-empty">未找到匹配「{search}」的要素</li>
        ) : (
          visibleEntries.map((entry) => {
            const isActive = focusedKey === entry.label;
            return (
              <li key={entry.label} className={`sw-ranking-item${isActive ? ' is-active' : ''}`}>
                <button
                  type="button"
                  className="sw-ranking-row-btn"
                  onClick={() => onSelectFeature(entry.label)}
                  title={`定位并高亮 ${entry.label}`}
                >
                  <span className="sw-rank-num">{String(entry.rank).padStart(2, '0')}</span>
                  <span className="sw-rank-content">
                    <span className="sw-rank-top">
                      <span className="sw-rank-label">{entry.label}</span>
                      <span className="sw-rank-val">{entry.formatted}</span>
                    </span>
                    <span className="sw-bar-track" aria-hidden="true">
                      <span
                        className="sw-bar-fill"
                        style={{ transform: `scaleX(${entry.ratio})` }}
                      />
                    </span>
                  </span>
                </button>
                <div className="sw-row-quick" aria-label={`将 ${entry.label} 加入对比`}>
                  <button
                    type="button"
                    className="sw-mini-pill is-a"
                    title="设为对比对象 A"
                    onClick={() => onAssignCompare('left', entry.label)}
                  >
                    A
                  </button>
                  <button
                    type="button"
                    className="sw-mini-pill is-b"
                    title="设为对比对象 B"
                    onClick={() => onAssignCompare('right', entry.label)}
                  >
                    B
                  </button>
                </div>
              </li>
            );
          })
        )}
      </ol>

      <div className="sw-card-footer">
        <button
          type="button"
          className="sw-ask-btn"
          disabled={busy}
          onClick={onAskTutor}
        >
          <Keyline name="send" size={14} /> 问助教：解读空间分布
        </button>
      </div>
    </div>
  );
}
