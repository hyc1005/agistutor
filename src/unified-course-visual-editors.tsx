import { useEffect, useMemo, useState } from 'react';
import type { FormulaBand, WorkbenchVisual } from './workbench-course';
import {
  addBarItem,
  addFormulaBand,
  addFormulaParam,
  addMatrixColumn,
  addMatrixRow,
  addTimelineStep,
  isEditableVisual,
  MAX_BAR_ITEMS,
  MAX_FORMULA_BANDS,
  MAX_FORMULA_PARAMS,
  MAX_MATRIX_COLUMNS,
  MAX_MATRIX_ROWS,
  MAX_TIMELINE_STEPS,
  MIN_BAR_ITEMS,
  MIN_FORMULA_PARAMS,
  MIN_MATRIX_COLUMNS,
  MIN_MATRIX_ROWS,
  MIN_TIMELINE_STEPS,
  moveArrayItem,
  normalizeFormulaParamRange,
  previewFormulaEvaluation,
  removeBarItem,
  removeFormulaBand,
  removeFormulaParam,
  removeMatrixColumn,
  removeMatrixRow,
  removeTimelineStep,
  summarizeEditableVisual,
  type BarsVisual,
  type CompareMatrixVisual,
  type EditableVisual,
  type FormulaVisual,
  type TimelineVisual,
} from './unified-course-visual-helpers';

/* ============================================================================
 * NumericInput: smooth typing for decimals/negatives without NaN leaks
 * ========================================================================== */

function NumericInput({
  value,
  optional = false,
  ariaLabel,
  placeholder,
  step = 'any',
  onCommit,
  onNormalizeBlur,
}: {
  value: number | undefined;
  optional?: boolean;
  ariaLabel: string;
  placeholder?: string;
  step?: string;
  onCommit: (next: number | undefined) => void;
  onNormalizeBlur?: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => (value === undefined ? '' : String(value)));

  useEffect(() => {
    if (!focused) {
      setDraft(value === undefined ? '' : String(value));
    }
  }, [value, focused]);

  return (
    <input
      type="number"
      inputMode="decimal"
      step={step}
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={draft}
      onFocus={() => setFocused(true)}
      onChange={(e) => {
        const raw = e.currentTarget.value;
        setDraft(raw);
        if (raw.trim() === '') {
          if (optional) onCommit(undefined);
          return;
        }
        const parsed = Number(raw);
        if (Number.isFinite(parsed)) {
          onCommit(parsed);
        }
      }}
      onBlur={() => {
        setFocused(false);
        if (draft.trim() === '') {
          if (optional) {
            onCommit(undefined);
            setDraft('');
          } else {
            setDraft(value === undefined ? '0' : String(value));
          }
        } else {
          const parsed = Number(draft);
          if (Number.isFinite(parsed)) {
            onCommit(parsed);
            setDraft(String(parsed));
          } else {
            setDraft(value === undefined ? '' : String(value));
          }
        }
        onNormalizeBlur?.();
      }}
    />
  );
}

/* ============================================================================
 * 1. Bars Visual Editor (1–8 items)
 * ========================================================================== */

function BarsVisualEditor({
  visual,
  scopeKey,
  onChange,
}: {
  visual: BarsVisual;
  scopeKey: string;
  onChange: (updater: (prev: BarsVisual) => BarsVisual, coalesceKey?: string) => void;
}) {
  return (
    <div className="ucw-vis-stack">
      <div className="ucw-vis-head-grid">
        <label className="ucw-vis-field">
          <span>数值单位（可选）</span>
          <input
            type="text"
            maxLength={20}
            placeholder="如 % / km / ℃"
            value={visual.unit}
            onChange={(e) => {
              const val = e.currentTarget.value;
              onChange((prev) => ({ ...prev, unit: val }), `vis:bars:unit:${scopeKey}`);
            }}
          />
        </label>
        <div className="ucw-vis-head-action">
          <button
            type="button"
            className="button compact"
            disabled={visual.items.length >= MAX_BAR_ITEMS}
            onClick={() => onChange((prev) => addBarItem(prev))}
          >
            + 添加柱项
          </button>
        </div>
      </div>

      <div className="ucw-vis-list">
        {visual.items.map((item, idx) => (
          <div key={idx} className="ucw-vis-item-card">
            <div className="ucw-vis-bar-head">
              <input
                type="text"
                aria-label={`柱项 ${idx + 1} 名称`}
                placeholder="项目名称"
                maxLength={32}
                value={item.label}
                onChange={(e) => {
                  const val = e.currentTarget.value;
                  onChange(
                    (prev) => ({
                      ...prev,
                      items: prev.items.map((it, i) => (i === idx ? { ...it, label: val } : it)),
                    }),
                    `vis:bars:label:${scopeKey}:${idx}`,
                  );
                }}
              />
              <div className="ucw-vis-row-actions">
                <button
                  type="button"
                  className="ucw-icon-btn"
                  title="上移"
                  aria-label={`上移柱项 ${idx + 1}`}
                  disabled={idx === 0}
                  onClick={() => onChange((prev) => ({ ...prev, items: moveArrayItem(prev.items, idx, idx - 1) }))}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="ucw-icon-btn"
                  title="下移"
                  aria-label={`下移柱项 ${idx + 1}`}
                  disabled={idx === visual.items.length - 1}
                  onClick={() => onChange((prev) => ({ ...prev, items: moveArrayItem(prev.items, idx, idx + 1) }))}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="ucw-icon-btn is-danger"
                  title="删除柱项"
                  aria-label={`删除柱项 ${idx + 1}`}
                  disabled={visual.items.length <= MIN_BAR_ITEMS}
                  onClick={() => onChange((prev) => removeBarItem(prev, idx))}
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="ucw-vis-bar-valrow">
              <label className="ucw-vis-mini-field">
                <span>数值{visual.unit ? ` (${visual.unit})` : ''}</span>
                <NumericInput
                  ariaLabel={`柱项 ${idx + 1} 数值`}
                  placeholder="数值"
                  value={item.value}
                  onCommit={(num) => {
                    if (num === undefined) return;
                    onChange(
                      (prev) => ({
                        ...prev,
                        items: prev.items.map((it, i) => (i === idx ? { ...it, value: num } : it)),
                      }),
                      `vis:bars:val:${scopeKey}:${idx}`,
                    );
                  }}
                />
              </label>
              <label className="ucw-check-row ucw-vis-inline-check">
                <input
                  type="checkbox"
                  checked={Boolean(item.accent)}
                  onChange={(e) => {
                    const checked = e.currentTarget.checked;
                    onChange((prev) => ({
                      ...prev,
                      items: prev.items.map((it, i) => {
                        if (i !== idx) return it;
                        if (!checked) {
                          const copy = { ...it };
                          delete copy.accent;
                          return copy;
                        }
                        return { ...it, accent: true };
                      }),
                    }));
                  }}
                />
                <span>重点高亮</span>
              </label>
            </div>

            <input
              type="text"
              aria-label={`柱项 ${idx + 1} 补充说明`}
              placeholder="补充说明（可选，≤40字）"
              maxLength={40}
              value={item.note ?? ''}
              onChange={(e) => {
                const val = e.currentTarget.value;
                onChange(
                  (prev) => ({
                    ...prev,
                    items: prev.items.map((it, i) => {
                      if (i !== idx) return it;
                      if (!val) {
                        const copy = { ...it };
                        delete copy.note;
                        return copy;
                      }
                      return { ...it, note: val };
                    }),
                  }),
                  `vis:bars:note:${scopeKey}:${idx}`,
                );
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. Formula Visual Editor (expression + 1–3 params + 0–6 bands + live check)
 * ========================================================================== */

function FormulaVisualEditor({
  visual,
  scopeKey,
  onChange,
}: {
  visual: FormulaVisual;
  scopeKey: string;
  onChange: (updater: (prev: FormulaVisual) => FormulaVisual, coalesceKey?: string) => void;
}) {
  const evalCheck = useMemo(() => previewFormulaEvaluation(visual), [visual]);
  const bands = visual.bands ?? [];

  return (
    <div className="ucw-vis-stack">
      <div className="ucw-vis-subblock">
        <label className="ucw-vis-field">
          <span>数学表达式（支持 + - * / ^ 与 sqrt / abs / log / min / max）</span>
          <input
            type="text"
            className="ucw-mono-input"
            maxLength={160}
            placeholder="例如 (nir - red) / (nir + red)"
            value={visual.expression}
            onChange={(e) => {
              const val = e.currentTarget.value;
              onChange((prev) => ({ ...prev, expression: val }), `vis:fm:expr:${scopeKey}`);
            }}
          />
        </label>

        <div className={`ucw-vis-formula-check${evalCheck.ok ? (evalCheck.warning ? ' is-warn' : ' is-ok') : ' is-warn'}`}>
          {evalCheck.ok ? (
            <>
              <span>
                默认试算：
                <strong>
                  {evalCheck.formatted}
                  {visual.resultUnit ? ` ${visual.resultUnit}` : ''}
                </strong>
                {evalCheck.band ? ` · ${evalCheck.band.label}` : ''}
              </span>
              {evalCheck.warning && <span className="ucw-vis-check-note">{evalCheck.warning}</span>}
            </>
          ) : (
            <span>{evalCheck.message}</span>
          )}
        </div>

        <div className="ucw-vis-two-col">
          <label className="ucw-vis-field">
            <span>结果名称</span>
            <input
              type="text"
              maxLength={40}
              value={visual.resultLabel}
              onChange={(e) => {
                const val = e.currentTarget.value;
                onChange((prev) => ({ ...prev, resultLabel: val }), `vis:fm:rlabel:${scopeKey}`);
              }}
            />
          </label>
          <label className="ucw-vis-field">
            <span>结果单位（可选）</span>
            <input
              type="text"
              maxLength={16}
              placeholder="如 m / %"
              value={visual.resultUnit ?? ''}
              onChange={(e) => {
                const val = e.currentTarget.value;
                onChange((prev) => {
                  if (!val) {
                    const copy = { ...prev };
                    delete copy.resultUnit;
                    return copy;
                  }
                  return { ...prev, resultUnit: val };
                }, `vis:fm:runit:${scopeKey}`);
              }}
            />
          </label>
        </div>

        <div className="ucw-vis-two-col">
          <label className="ucw-vis-field">
            <span>进度条下限（可选）</span>
            <NumericInput
              optional
              ariaLabel="结果进度条下限"
              placeholder="默认 0"
              value={visual.minResult}
              onCommit={(num) => {
                onChange((prev) => {
                  if (num === undefined) {
                    const copy = { ...prev };
                    delete copy.minResult;
                    return copy;
                  }
                  return { ...prev, minResult: num };
                }, `vis:fm:minr:${scopeKey}`);
              }}
            />
          </label>
          <label className="ucw-vis-field">
            <span>进度条上限（可选）</span>
            <NumericInput
              optional
              ariaLabel="结果进度条上限"
              placeholder="默认 100"
              value={visual.maxResult}
              onCommit={(num) => {
                onChange((prev) => {
                  if (num === undefined) {
                    const copy = { ...prev };
                    delete copy.maxResult;
                    return copy;
                  }
                  return { ...prev, maxResult: num };
                }, `vis:fm:maxr:${scopeKey}`);
              }}
            />
          </label>
        </div>
      </div>

      <div className="ucw-vis-subblock">
        <div className="ucw-inspector-head">
          <span className="ucw-field-kicker">可调滑条参数（{visual.params.length} / {MAX_FORMULA_PARAMS}）</span>
          <button
            type="button"
            className="text-button"
            disabled={visual.params.length >= MAX_FORMULA_PARAMS}
            onClick={() => onChange((prev) => addFormulaParam(prev))}
          >
            + 添加参数
          </button>
        </div>

        <div className="ucw-vis-list">
          {visual.params.map((param, idx) => (
            <div key={param.id || idx} className="ucw-vis-item-card">
              <div className="ucw-vis-param-top">
                <input
                  type="text"
                  aria-label={`参数 ${idx + 1} 显示名称`}
                  placeholder="显示名称"
                  maxLength={32}
                  value={param.label}
                  onChange={(e) => {
                    const val = e.currentTarget.value;
                    onChange(
                      (prev) => ({
                        ...prev,
                        params: prev.params.map((p, i) => (i === idx ? { ...p, label: val } : p)),
                      }),
                      `vis:fm:plabel:${scopeKey}:${idx}`,
                    );
                  }}
                />
                <button
                  type="button"
                  className="ucw-icon-btn is-danger"
                  title="删除参数"
                  aria-label={`删除参数 ${idx + 1}`}
                  disabled={visual.params.length <= MIN_FORMULA_PARAMS}
                  onClick={() => onChange((prev) => removeFormulaParam(prev, idx))}
                >
                  ✕
                </button>
              </div>

              <div className="ucw-vis-two-col">
                <label className="ucw-vis-mini-field">
                  <span>变量名</span>
                  <input
                    type="text"
                    className="ucw-mono-input"
                    aria-label={`参数 ${idx + 1} 变量名`}
                    placeholder="如 nir"
                    maxLength={24}
                    value={param.name}
                    onChange={(e) => {
                      const val = e.currentTarget.value;
                      onChange(
                        (prev) => ({
                          ...prev,
                          params: prev.params.map((p, i) => (i === idx ? { ...p, name: val } : p)),
                        }),
                        `vis:fm:pname:${scopeKey}:${idx}`,
                      );
                    }}
                  />
                </label>
                <label className="ucw-vis-mini-field">
                  <span>单位（可选）</span>
                  <input
                    type="text"
                    aria-label={`参数 ${idx + 1} 单位`}
                    placeholder="如 m / %"
                    maxLength={16}
                    value={param.unit ?? ''}
                    onChange={(e) => {
                      const val = e.currentTarget.value;
                      onChange(
                        (prev) => ({
                          ...prev,
                          params: prev.params.map((p, i) => {
                            if (i !== idx) return p;
                            if (!val) {
                              const copy = { ...p };
                              delete copy.unit;
                              return copy;
                            }
                            return { ...p, unit: val };
                          }),
                        }),
                        `vis:fm:punit:${scopeKey}:${idx}`,
                      );
                    }}
                  />
                </label>
              </div>

              <div className="ucw-vis-four-col">
                <label className="ucw-vis-mini-field">
                  <span>最小</span>
                  <NumericInput
                    ariaLabel={`参数 ${idx + 1} 最小值`}
                    value={param.min}
                    onCommit={(num) => {
                      if (num === undefined) return;
                      onChange(
                        (prev) => ({
                          ...prev,
                          params: prev.params.map((p, i) => (i === idx ? { ...p, min: num } : p)),
                        }),
                        `vis:fm:pmin:${scopeKey}:${idx}`,
                      );
                    }}
                    onNormalizeBlur={() => {
                      onChange((prev) => ({
                        ...prev,
                        params: prev.params.map((p, i) => (i === idx ? normalizeFormulaParamRange(p) : p)),
                      }));
                    }}
                  />
                </label>
                <label className="ucw-vis-mini-field">
                  <span>最大</span>
                  <NumericInput
                    ariaLabel={`参数 ${idx + 1} 最大值`}
                    value={param.max}
                    onCommit={(num) => {
                      if (num === undefined) return;
                      onChange(
                        (prev) => ({
                          ...prev,
                          params: prev.params.map((p, i) => (i === idx ? { ...p, max: num } : p)),
                        }),
                        `vis:fm:pmax:${scopeKey}:${idx}`,
                      );
                    }}
                    onNormalizeBlur={() => {
                      onChange((prev) => ({
                        ...prev,
                        params: prev.params.map((p, i) => (i === idx ? normalizeFormulaParamRange(p) : p)),
                      }));
                    }}
                  />
                </label>
                <label className="ucw-vis-mini-field">
                  <span>步长</span>
                  <NumericInput
                    ariaLabel={`参数 ${idx + 1} 步长`}
                    value={param.step}
                    onCommit={(num) => {
                      if (num === undefined) return;
                      onChange(
                        (prev) => ({
                          ...prev,
                          params: prev.params.map((p, i) => (i === idx ? { ...p, step: num } : p)),
                        }),
                        `vis:fm:pstep:${scopeKey}:${idx}`,
                      );
                    }}
                    onNormalizeBlur={() => {
                      onChange((prev) => ({
                        ...prev,
                        params: prev.params.map((p, i) => (i === idx ? normalizeFormulaParamRange(p) : p)),
                      }));
                    }}
                  />
                </label>
                <label className="ucw-vis-mini-field">
                  <span>默认</span>
                  <NumericInput
                    ariaLabel={`参数 ${idx + 1} 默认值`}
                    value={param.defaultValue}
                    onCommit={(num) => {
                      if (num === undefined) return;
                      onChange(
                        (prev) => ({
                          ...prev,
                          params: prev.params.map((p, i) => (i === idx ? { ...p, defaultValue: num } : p)),
                        }),
                        `vis:fm:pdef:${scopeKey}:${idx}`,
                      );
                    }}
                    onNormalizeBlur={() => {
                      onChange((prev) => ({
                        ...prev,
                        params: prev.params.map((p, i) => (i === idx ? normalizeFormulaParamRange(p) : p)),
                      }));
                    }}
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="ucw-vis-subblock">
        <div className="ucw-inspector-head">
          <span className="ucw-field-kicker">结果阈值分级（{bands.length} / {MAX_FORMULA_BANDS}，可选）</span>
          <button
            type="button"
            className="text-button"
            disabled={bands.length >= MAX_FORMULA_BANDS}
            onClick={() => onChange((prev) => addFormulaBand(prev))}
          >
            + 添加分级
          </button>
        </div>

        {bands.length > 0 && (
          <div className="ucw-vis-list">
            {bands.map((band, idx) => (
              <div key={idx} className="ucw-vis-item-card ucw-vis-band-card">
                <div className="ucw-vis-param-top">
                  <input
                    type="text"
                    aria-label={`分级 ${idx + 1} 标签`}
                    placeholder="分级标签，如 健康植被"
                    maxLength={32}
                    value={band.label}
                    onChange={(e) => {
                      const val = e.currentTarget.value;
                      onChange(
                        (prev) => ({
                          ...prev,
                          bands: (prev.bands ?? []).map((b, i) => (i === idx ? { ...b, label: val } : b)),
                        }),
                        `vis:fm:blabel:${scopeKey}:${idx}`,
                      );
                    }}
                  />
                  <button
                    type="button"
                    className="ucw-icon-btn is-danger"
                    title="删除分级"
                    aria-label={`删除分级 ${idx + 1}`}
                    onClick={() => onChange((prev) => removeFormulaBand(prev, idx))}
                  >
                    ✕
                  </button>
                </div>
                <div className="ucw-vis-two-col">
                  <label className="ucw-vis-mini-field">
                    <span>上限（≤）</span>
                    <NumericInput
                      ariaLabel={`分级 ${idx + 1} 上限`}
                      placeholder="上限值"
                      value={band.max}
                      onCommit={(num) => {
                        if (num === undefined) return;
                        onChange(
                          (prev) => ({
                            ...prev,
                            bands: (prev.bands ?? []).map((b, i) => (i === idx ? { ...b, max: num } : b)),
                          }),
                          `vis:fm:bmax:${scopeKey}:${idx}`,
                        );
                      }}
                    />
                  </label>
                  <label className="ucw-vis-mini-field">
                    <span>色阶</span>
                    <select
                      aria-label={`分级 ${idx + 1} 色阶`}
                      value={band.tone ?? 'neutral'}
                      onChange={(e) => {
                        const tone = e.currentTarget.value as NonNullable<FormulaBand['tone']>;
                        onChange((prev) => ({
                          ...prev,
                          bands: (prev.bands ?? []).map((b, i) => (i === idx ? { ...b, tone } : b)),
                        }));
                      }}
                    >
                      <option value="good">良好</option>
                      <option value="warn">警示</option>
                      <option value="neutral">中性</option>
                    </select>
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. Timeline Visual Editor (1–8 steps, accordion cards)
 * ========================================================================== */

function TimelineVisualEditor({
  visual,
  scopeKey,
  onChange,
}: {
  visual: TimelineVisual;
  scopeKey: string;
  onChange: (updater: (prev: TimelineVisual) => TimelineVisual, coalesceKey?: string) => void;
}) {
  const [openStepId, setOpenStepId] = useState<string | null>(() => visual.steps[0]?.id ?? null);

  useEffect(() => {
    if (openStepId && !visual.steps.some((s) => s.id === openStepId)) {
      setOpenStepId(visual.steps[0]?.id ?? null);
    }
  }, [visual.steps, openStepId]);

  return (
    <div className="ucw-vis-stack">
      <div className="ucw-inspector-head">
        <span className="ucw-field-kicker">演化节点（{visual.steps.length} / {MAX_TIMELINE_STEPS}）</span>
        <button
          type="button"
          className="button compact"
          disabled={visual.steps.length >= MAX_TIMELINE_STEPS}
          onClick={() => {
            const added = addTimelineStep(visual);
            if (!added) return;
            onChange(() => added.next);
            setOpenStepId(added.addedId);
          }}
        >
          + 添加节点
        </button>
      </div>

      <div className="ucw-vis-list">
        {visual.steps.map((step, idx) => {
          const isOpen = openStepId === step.id;
          return (
            <div key={step.id} className="ucw-vis-item-card">
              <div className="ucw-vis-accordion-head">
                <button
                  type="button"
                  className="ucw-fold-toggle ucw-vis-accordion-trigger"
                  aria-expanded={isOpen}
                  onClick={() => setOpenStepId(isOpen ? null : step.id)}
                >
                  <span className="ucw-step-num">{isOpen ? '▾' : '▸'} {String(idx + 1).padStart(2, '0')}</span>
                  <span className="ucw-vis-accordion-title">{step.tag || '阶段'} · {step.title || '未命名节点'}</span>
                </button>
                <div className="ucw-vis-row-actions">
                  <button
                    type="button"
                    className="ucw-icon-btn"
                    title="上移"
                    aria-label={`上移节点 ${idx + 1}`}
                    disabled={idx === 0}
                    onClick={() => onChange((prev) => ({ ...prev, steps: moveArrayItem(prev.steps, idx, idx - 1) }))}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="ucw-icon-btn"
                    title="下移"
                    aria-label={`下移节点 ${idx + 1}`}
                    disabled={idx === visual.steps.length - 1}
                    onClick={() => onChange((prev) => ({ ...prev, steps: moveArrayItem(prev.steps, idx, idx + 1) }))}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="ucw-icon-btn is-danger"
                    title="删除节点"
                    aria-label={`删除节点 ${idx + 1}`}
                    disabled={visual.steps.length <= MIN_TIMELINE_STEPS}
                    onClick={() => onChange((prev) => removeTimelineStep(prev, idx))}
                  >
                    ✕
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="ucw-vis-accordion-body">
                  <div className="ucw-vis-two-col">
                    <label className="ucw-vis-field">
                      <span>轨道短标签（≤24字）</span>
                      <input
                        type="text"
                        maxLength={24}
                        value={step.tag}
                        onChange={(e) => {
                          const val = e.currentTarget.value;
                          onChange(
                            (prev) => ({
                              ...prev,
                              steps: prev.steps.map((s, i) => (i === idx ? { ...s, tag: val } : s)),
                            }),
                            `vis:tl:tag:${scopeKey}:${step.id}`,
                          );
                        }}
                      />
                    </label>
                    <label className="ucw-vis-field">
                      <span>角标指标（可选）</span>
                      <input
                        type="text"
                        maxLength={40}
                        placeholder="如 数据准备"
                        value={step.metric ?? ''}
                        onChange={(e) => {
                          const val = e.currentTarget.value;
                          onChange(
                            (prev) => ({
                              ...prev,
                              steps: prev.steps.map((s, i) => {
                                if (i !== idx) return s;
                                if (!val) {
                                  const copy = { ...s };
                                  delete copy.metric;
                                  return copy;
                                }
                                return { ...s, metric: val };
                              }),
                            }),
                            `vis:tl:metric:${scopeKey}:${step.id}`,
                          );
                        }}
                      />
                    </label>
                  </div>

                  <label className="ucw-vis-field">
                    <span>节点标题（≤60字）</span>
                    <input
                      type="text"
                      maxLength={60}
                      value={step.title}
                      onChange={(e) => {
                        const val = e.currentTarget.value;
                        onChange(
                          (prev) => ({
                            ...prev,
                            steps: prev.steps.map((s, i) => (i === idx ? { ...s, title: val } : s)),
                          }),
                          `vis:tl:title:${scopeKey}:${step.id}`,
                        );
                      }}
                    />
                  </label>

                  <label className="ucw-vis-field">
                    <span>阶段说明（≤260字）</span>
                    <textarea
                      rows={3}
                      maxLength={260}
                      value={step.detail}
                      onChange={(e) => {
                        const val = e.currentTarget.value;
                        onChange(
                          (prev) => ({
                            ...prev,
                            steps: prev.steps.map((s, i) => (i === idx ? { ...s, detail: val } : s)),
                          }),
                          `vis:tl:detail:${scopeKey}:${step.id}`,
                        );
                      }}
                    />
                  </label>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
 * 4. Compare-Matrix Visual Editor (2–6 columns × 1–8 rows + footnote)
 * ========================================================================== */

function CompareMatrixVisualEditor({
  visual,
  scopeKey,
  onChange,
}: {
  visual: CompareMatrixVisual;
  scopeKey: string;
  onChange: (updater: (prev: CompareMatrixVisual) => CompareMatrixVisual, coalesceKey?: string) => void;
}) {
  const [openRowId, setOpenRowId] = useState<string | null>(() => visual.rows[0]?.id ?? null);

  useEffect(() => {
    if (openRowId && !visual.rows.some((r) => r.id === openRowId)) {
      setOpenRowId(visual.rows[0]?.id ?? null);
    }
  }, [visual.rows, openRowId]);

  return (
    <div className="ucw-vis-stack">
      <div className="ucw-vis-subblock">
        <div className="ucw-inspector-head">
          <span className="ucw-field-kicker">对比维度列（{visual.columns.length} / {MAX_MATRIX_COLUMNS}）</span>
          <button
            type="button"
            className="text-button"
            disabled={visual.columns.length >= MAX_MATRIX_COLUMNS}
            onClick={() => onChange((prev) => addMatrixColumn(prev))}
          >
            + 添加列
          </button>
        </div>

        <div className="ucw-vis-col-list">
          {visual.columns.map((col, ci) => (
            <div key={col.id} className="ucw-vis-col-row">
              <span className="ucw-step-num">C{ci + 1}</span>
              <input
                type="text"
                aria-label={`第 ${ci + 1} 列标题`}
                maxLength={40}
                value={col.label}
                onChange={(e) => {
                  const val = e.currentTarget.value;
                  onChange(
                    (prev) => ({
                      ...prev,
                      columns: prev.columns.map((c, idx) => (idx === ci ? { ...c, label: val } : c)),
                    }),
                    `vis:mx:col:${scopeKey}:${col.id}`,
                  );
                }}
              />
              <button
                type="button"
                className="ucw-icon-btn is-danger"
                title="删除列"
                aria-label={`删除第 ${ci + 1} 列`}
                disabled={visual.columns.length <= MIN_MATRIX_COLUMNS}
                onClick={() => onChange((prev) => removeMatrixColumn(prev, ci))}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="ucw-vis-subblock">
        <div className="ucw-inspector-head">
          <span className="ucw-field-kicker">对比行（{visual.rows.length} / {MAX_MATRIX_ROWS}）</span>
          <button
            type="button"
            className="button compact"
            disabled={visual.rows.length >= MAX_MATRIX_ROWS}
            onClick={() => {
              const added = addMatrixRow(visual);
              if (!added) return;
              onChange(() => added.next);
              setOpenRowId(added.addedId);
            }}
          >
            + 添加行
          </button>
        </div>

        <div className="ucw-vis-list">
          {visual.rows.map((row, ri) => {
            const isOpen = openRowId === row.id;
            return (
              <div key={row.id} className="ucw-vis-item-card">
                <div className="ucw-vis-accordion-head">
                  <button
                    type="button"
                    className="ucw-fold-toggle ucw-vis-accordion-trigger"
                    aria-expanded={isOpen}
                    onClick={() => setOpenRowId(isOpen ? null : row.id)}
                  >
                    <span className="ucw-step-num">{isOpen ? '▾' : '▸'} {String(ri + 1).padStart(2, '0')}</span>
                    <span className="ucw-vis-accordion-title">
                      {row.label || '未命名行'}
                      {row.highlight ? ' ★' : ''}
                    </span>
                  </button>
                  <div className="ucw-vis-row-actions">
                    <button
                      type="button"
                      className="ucw-icon-btn"
                      title="上移"
                      aria-label={`上移第 ${ri + 1} 行`}
                      disabled={ri === 0}
                      onClick={() => onChange((prev) => ({ ...prev, rows: moveArrayItem(prev.rows, ri, ri - 1) }))}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="ucw-icon-btn"
                      title="下移"
                      aria-label={`下移第 ${ri + 1} 行`}
                      disabled={ri === visual.rows.length - 1}
                      onClick={() => onChange((prev) => ({ ...prev, rows: moveArrayItem(prev.rows, ri, ri + 1) }))}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="ucw-icon-btn is-danger"
                      title="删除行"
                      aria-label={`删除第 ${ri + 1} 行`}
                      disabled={visual.rows.length <= MIN_MATRIX_ROWS}
                      onClick={() => onChange((prev) => removeMatrixRow(prev, ri))}
                    >
                      ✕
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="ucw-vis-accordion-body">
                    <div className="ucw-vis-two-col">
                      <label className="ucw-vis-field">
                        <span>行名称（≤48字）</span>
                        <input
                          type="text"
                          maxLength={48}
                          value={row.label}
                          onChange={(e) => {
                            const val = e.currentTarget.value;
                            onChange(
                              (prev) => ({
                                ...prev,
                                rows: prev.rows.map((r, i) => (i === ri ? { ...r, label: val } : r)),
                              }),
                              `vis:mx:rlabel:${scopeKey}:${row.id}`,
                            );
                          }}
                        />
                      </label>
                      <label className="ucw-vis-field">
                        <span>行角标（可选）</span>
                        <input
                          type="text"
                          maxLength={28}
                          placeholder="如 专题推荐"
                          value={row.badge ?? ''}
                          onChange={(e) => {
                            const val = e.currentTarget.value;
                            onChange(
                              (prev) => ({
                                ...prev,
                                rows: prev.rows.map((r, i) => {
                                  if (i !== ri) return r;
                                  if (!val) {
                                    const copy = { ...r };
                                    delete copy.badge;
                                    return copy;
                                  }
                                  return { ...r, badge: val };
                                }),
                              }),
                              `vis:mx:rbadge:${scopeKey}:${row.id}`,
                            );
                          }}
                        />
                      </label>
                    </div>

                    <label className="ucw-check-row">
                      <input
                        type="checkbox"
                        checked={Boolean(row.highlight)}
                        onChange={(e) => {
                          const checked = e.currentTarget.checked;
                          onChange((prev) => ({
                            ...prev,
                            rows: prev.rows.map((r, i) => {
                              if (i !== ri) return r;
                              if (!checked) {
                                const copy = { ...r };
                                delete copy.highlight;
                                return copy;
                              }
                              return { ...r, highlight: true };
                            }),
                          }));
                        }}
                      />
                      <span>默认高亮推荐行</span>
                    </label>

                    <div className="ucw-vis-cells-box">
                      {visual.columns.map((col) => (
                        <label key={col.id} className="ucw-vis-field">
                          <span>{col.label || col.id}</span>
                          <input
                            type="text"
                            maxLength={120}
                            value={row.values[col.id] ?? ''}
                            onChange={(e) => {
                              const val = e.currentTarget.value;
                              onChange(
                                (prev) => ({
                                  ...prev,
                                  rows: prev.rows.map((r, i) =>
                                    i === ri ? { ...r, values: { ...r.values, [col.id]: val } } : r,
                                  ),
                                }),
                                `vis:mx:cell:${scopeKey}:${row.id}:${col.id}`,
                              );
                            }}
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <label className="ucw-vis-field">
        <span>表格注脚（可选，≤160字）</span>
        <input
          type="text"
          maxLength={160}
          placeholder="如：没有一种投影能同时保持全部几何性质不变形。"
          value={visual.footnote ?? ''}
          onChange={(e) => {
            const val = e.currentTarget.value;
            onChange((prev) => {
              if (!val) {
                const copy = { ...prev };
                delete copy.footnote;
                return copy;
              }
              return { ...prev, footnote: val };
            }, `vis:mx:foot:${scopeKey}`);
          }}
        />
      </label>
    </div>
  );
}

/* ============================================================================
 * Public Collapsible Wrapper for ModuleStageView
 * ========================================================================== */

export function VisualPrimitiveEditor({
  moduleId,
  stateIndex,
  visual,
  onChangeVisual,
}: {
  moduleId: string;
  stateIndex: number;
  visual: WorkbenchVisual;
  onChangeVisual: (updater: (prev: EditableVisual) => EditableVisual, coalesceKey?: string) => void;
}) {
  if (!isEditableVisual(visual)) return null;

  const meta = summarizeEditableVisual(visual);
  const scopeKey = `${moduleId}:${stateIndex}`;

  return (
    <details className="ucw-visual-fold" data-visual-kind={visual.kind}>
      <summary className="ucw-visual-fold-summary">
        <span className="ucw-visual-fold-title">
          <span className="ucw-visual-fold-chevron" aria-hidden="true">▸</span>
          <span>{meta.title}</span>
        </span>
        <span className="ucw-visual-fold-badge">{meta.summary}</span>
      </summary>

      <div className="ucw-visual-fold-body">
        {visual.kind === 'bars' && (
          <BarsVisualEditor
            visual={visual}
            scopeKey={scopeKey}
            onChange={(updater, key) =>
              onChangeVisual((prev) => (prev.kind === 'bars' ? updater(prev) : prev), key)
            }
          />
        )}
        {visual.kind === 'formula' && (
          <FormulaVisualEditor
            visual={visual}
            scopeKey={scopeKey}
            onChange={(updater, key) =>
              onChangeVisual((prev) => (prev.kind === 'formula' ? updater(prev) : prev), key)
            }
          />
        )}
        {visual.kind === 'timeline' && (
          <TimelineVisualEditor
            visual={visual}
            scopeKey={scopeKey}
            onChange={(updater, key) =>
              onChangeVisual((prev) => (prev.kind === 'timeline' ? updater(prev) : prev), key)
            }
          />
        )}
        {visual.kind === 'compare-matrix' && (
          <CompareMatrixVisualEditor
            visual={visual}
            scopeKey={scopeKey}
            onChange={(updater, key) =>
              onChangeVisual((prev) => (prev.kind === 'compare-matrix' ? updater(prev) : prev), key)
            }
          />
        )}
      </div>
    </details>
  );
}
