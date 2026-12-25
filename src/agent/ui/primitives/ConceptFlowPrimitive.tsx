import type {
  ConceptCompareItem,
  ConceptCompareRow,
  ConceptFlowCardProps,
  ConceptPipelineStep,
} from '../../gis-primitives/types';

interface Props {
  value: ConceptFlowCardProps;
  onChange: (next: ConceptFlowCardProps) => void;
  onAskTutor?: (prompt: string) => void;
}

function resolveCompareRows(item: ConceptCompareItem): ConceptCompareRow[] {
  if (Array.isArray(item.rows) && item.rows.length > 0) return item.rows;
  const fallback: ConceptCompareRow[] = [];
  if (item.essence) fallback.push({ label: '核心本质', value: item.essence });
  if (item.useCase) fallback.push({ label: '典型适用', value: item.useCase });
  if (item.limitation) fallback.push({ label: '边界与易错', value: item.limitation });
  return fallback;
}

function resolveStepRows(step: ConceptPipelineStep): ConceptCompareRow[] {
  if (Array.isArray(step.rows) && step.rows.length > 0) return step.rows;
  const fallback: ConceptCompareRow[] = [];
  if (step.input) fallback.push({ label: '前置条件', value: step.input });
  if (step.operator) fallback.push({ label: '关键过程', value: step.operator });
  if (step.output) fallback.push({ label: '阶段结果', value: step.output });
  return fallback;
}

export function ConceptFlowPrimitive({ value, onChange, onAskTutor }: Props) {
  const canCompare = value.items.length >= 2;
  const canPipeline = value.steps.length >= 2;
  const showModeTabs = canCompare && canPipeline;
  const effectiveMode =
    value.mode === 'pipeline' && canPipeline
      ? 'pipeline'
      : canCompare
        ? 'compare'
        : 'pipeline';
  const activeStep = value.steps[Math.min(value.activeStep, Math.max(0, value.steps.length - 1))];
  const showToolbar = Boolean(value.topic.trim()) || showModeTabs;

  return (
    <div className="gis-prim-body" data-primitive="concept_flow_card">
      {showToolbar && (
        <div className="gis-prim-toolbar">
          {value.topic.trim() && <strong>{value.topic}</strong>}
          {showModeTabs && (
            <div className="gis-prim-pills" role="tablist" aria-label="概念图板视图模式">
              <button
                type="button"
                role="tab"
                aria-selected={effectiveMode === 'compare'}
                className={`gis-prim-pill${effectiveMode === 'compare' ? ' is-active' : ''}`}
                onClick={() => onChange({ ...value, mode: 'compare' })}
              >
                易混概念对照
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={effectiveMode === 'pipeline'}
                className={`gis-prim-pill${effectiveMode === 'pipeline' ? ' is-active' : ''}`}
                onClick={() => onChange({ ...value, mode: 'pipeline' })}
              >
                阶段与流程
              </button>
            </div>
          )}
        </div>
      )}

      {effectiveMode === 'compare' ? (
        <div className="gis-prim-compare-grid">
          {value.items.map((item, idx) => (
            <article key={`${item.name}_${idx}`} className="gis-prim-compare-col">
              <div className="gis-prim-compare-head">
                <h5 className="gis-prim-compare-title">{item.name}</h5>
                {item.badge && <span className="gis-prim-tag">{item.badge}</span>}
              </div>
              <dl className="gis-prim-dl">
                {resolveCompareRows(item).map((row, rowIdx) => (
                  <div key={`${row.label}_${rowIdx}`}>
                    <dt>{row.label}</dt>
                    <dd>{row.value}</dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </div>
      ) : (
        <>
          <div className="gis-prim-flow-steps">
            {value.steps.map((step, idx) => {
              const isActive = idx === value.activeStep;
              return (
                <button
                  key={`${step.title}_${idx}`}
                  type="button"
                  className={`gis-prim-flow-node${isActive ? ' is-active' : ''}`}
                  onClick={() => onChange({ ...value, activeStep: idx })}
                >
                  <strong>{step.title}</strong>
                  {step.summary && <span className="gis-prim-flow-summary">{step.summary}</span>}
                </button>
              );
            })}
          </div>

          {activeStep && (
            <div className="gis-prim-stage">
              <div className="gis-prim-metrics">
                {resolveStepRows(activeStep).map((row, rowIdx) => (
                  <div key={`${row.label}_${rowIdx}`} className="gis-prim-metric">
                    <span className="gis-prim-metric-label">{row.label}</span>
                    <span className="gis-prim-metric-value">{row.value}</span>
                  </div>
                ))}
              </div>
              <div className="gis-prim-toolbar" style={{ marginTop: 10 }}>
                <div className="gis-prim-pills">
                  <button
                    type="button"
                    className="gis-prim-pill"
                    disabled={value.activeStep <= 0}
                    onClick={() => onChange({ ...value, activeStep: Math.max(0, value.activeStep - 1) })}
                  >
                    上一步
                  </button>
                  <button
                    type="button"
                    className="gis-prim-pill"
                    disabled={value.activeStep >= value.steps.length - 1}
                    onClick={() =>
                      onChange({
                        ...value,
                        activeStep: Math.min(value.steps.length - 1, value.activeStep + 1),
                      })
                    }
                  >
                    下一步
                  </button>
                </div>
                {onAskTutor && (
                  <button
                    type="button"
                    className="gis-prim-pill"
                    onClick={() =>
                      onAskTutor(
                        activeStep.askPrompt ??
                          `请结合当前主题，详细解释「${activeStep.title}」的关键机制与常见误区。`,
                      )
                    }
                  >
                    追问当前步骤
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
