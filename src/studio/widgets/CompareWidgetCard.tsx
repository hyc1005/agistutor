import { useMemo } from 'react';
import { CustomSelect } from '../../agent/ui/CustomSelect';
import { Keyline } from '../../agent/ui/Keyline';
import type { FeatureCompareModel, FeatureProfile } from '../../agent/adapters/rustgis-layer-data';

export function CompareWidgetCard({
  profiles,
  leftKey,
  rightKey,
  onLeftChange,
  onRightChange,
  onSwap,
  compareModel,
  canDualTint,
  dualTinted,
  busy,
  onFocusPair,
  onToggleDualTint,
  onAskTutor,
}: {
  profiles: FeatureProfile[];
  leftKey: string | null;
  rightKey: string | null;
  onLeftChange: (key: string) => void;
  onRightChange: (key: string) => void;
  onSwap: () => void;
  compareModel: FeatureCompareModel | null;
  canDualTint: boolean;
  dualTinted: boolean;
  busy: boolean;
  onFocusPair: () => void;
  onToggleDualTint: () => void;
  onAskTutor: () => void;
}) {
  const options = useMemo(() => {
    const base = profiles.slice(0, 120);
    const seen = new Set(base.map((p) => p.keyValue));
    for (const key of [leftKey, rightKey]) {
      if (key && !seen.has(key)) {
        const hit = profiles.find((p) => p.keyValue === key);
        if (hit) {
          base.push(hit);
          seen.add(hit.keyValue);
        }
      }
    }
    return base.map((p) => ({
      value: p.keyValue,
      label: p.keyValue,
      meta: p.primaryMetric ? `${p.primaryMetric.label} ${p.primaryMetric.formatted}` : p.subtitle,
    }));
  }, [profiles, leftKey, rightKey]);

  const sameFeature = Boolean(leftKey && rightKey && leftKey === rightKey);

  if (profiles.length < 2) {
    return (
      <div className="sw-empty">
        <p className="sw-empty-title">需要至少 2 个要素</p>
        <p className="sw-empty-desc">加载包含多个要素的图层后，可在此并排对比两项空间指标。</p>
      </div>
    );
  }

  return (
    <div className="sw-card-body">
      <div className="sw-compare-pickers">
        <div className="sw-compare-slot">
          <span className="sw-slot-badge is-a">对象 A</span>
          <CustomSelect
            ariaLabel="选择对比对象 A"
            value={leftKey ?? ''}
            options={options}
            onChange={onLeftChange}
          />
        </div>
        <button
          type="button"
          className="sw-swap-btn"
          aria-label="互换对比对象"
          title="互换 A / B"
          onClick={onSwap}
        >
          <Keyline name="refresh-cw" size={14} />
        </button>
        <div className="sw-compare-slot">
          <span className="sw-slot-badge is-b">对象 B</span>
          <CustomSelect
            ariaLabel="选择对比对象 B"
            value={rightKey ?? ''}
            options={options}
            onChange={onRightChange}
          />
        </div>
      </div>

      {sameFeature ? (
        <div className="sw-empty">
          <p className="sw-empty-title">对象 A 与对象 B 相同</p>
          <p className="sw-empty-desc">请在上方下拉框中选择两个不同的要素进行并排对比。</p>
        </div>
      ) : compareModel && compareModel.rows.length > 0 ? (
        <div className="sw-compare-rows agent-scroll">
          {compareModel.rows.map((row) => {
            const leftRatio = Math.max(0.04, Math.min(1, Math.abs(row.leftValue) / row.maxAbs));
            const rightRatio = Math.max(0.04, Math.min(1, Math.abs(row.rightValue) / row.maxAbs));
            const pctText = row.diffPct !== null && Number.isFinite(row.diffPct)
              ? `${row.diffPct > 0 ? '+' : ''}${row.diffPct.toFixed(1)}%`
              : '';
            return (
              <div key={row.field} className="sw-compare-metric">
                <div className="sw-compare-metric-head">
                  <span className="sw-compare-metric-label">{row.label}</span>
                  <span className={`sw-delta-chip${row.diff > 0 ? ' is-pos' : row.diff < 0 ? ' is-neg' : ''}`}>
                    B−A {row.diffFormatted}{pctText ? ` (${pctText})` : ''}
                  </span>
                </div>
                <div className="sw-dual-bar-row">
                  <span className="sw-dual-tag is-a">A</span>
                  <span className="sw-bar-track" aria-hidden="true">
                    <span className="sw-bar-fill is-a" style={{ transform: `scaleX(${leftRatio})` }} />
                  </span>
                  <span className="sw-dual-val">{row.leftFormatted}</span>
                </div>
                <div className="sw-dual-bar-row">
                  <span className="sw-dual-tag is-b">B</span>
                  <span className="sw-bar-track" aria-hidden="true">
                    <span className="sw-bar-fill is-b" style={{ transform: `scaleX(${rightRatio})` }} />
                  </span>
                  <span className="sw-dual-val">{row.rightFormatted}</span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="sw-empty">
          <p className="sw-empty-desc">所选要素暂无共有数值指标可对比。</p>
        </div>
      )}

      <div className="sw-card-footer sw-footer-stack">
        <div className="sw-footer-row">
          <button
            type="button"
            className="sw-secondary-btn"
            disabled={!compareModel || sameFeature}
            onClick={onFocusPair}
          >
            <Keyline name="map" size={14} /> 定位两者全览
          </button>
          {canDualTint && (
            <button
              type="button"
              className={`sw-secondary-btn${dualTinted ? ' is-active' : ''}`}
              disabled={!compareModel || sameFeature}
              onClick={onToggleDualTint}
              title="在单色图层上临时双色突出 A/B，可再次点击撤销"
            >
              {dualTinted ? '撤销双色染色' : '地图双色染色'}
            </button>
          )}
        </div>
        <button
          type="button"
          className="sw-ask-btn"
          disabled={busy || !compareModel || sameFeature}
          onClick={onAskTutor}
        >
          <Keyline name="send" size={14} /> 问助教：对比地理差异
        </button>
      </div>
    </div>
  );
}
