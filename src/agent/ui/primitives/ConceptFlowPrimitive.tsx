import type { ConceptFlowCardProps } from '../../gis-primitives/types';

interface Props {
  value: ConceptFlowCardProps;
  onChange: (next: ConceptFlowCardProps) => void;
  onAskTutor?: (prompt: string) => void;
}

export function ConceptFlowPrimitive({ value, onChange, onAskTutor }: Props) {
  const activeStep = value.steps[Math.min(value.activeStep, Math.max(0, value.steps.length - 1))];

  return (
    <div className="gis-prim-body" data-primitive="concept_flow_card">
      <div className="gis-prim-toolbar">
        <strong>{value.topic}</strong>
        <div className="gis-prim-pills" role="tablist" aria-label="概念图板视图模式">
          <button
            type="button"
            role="tab"
            aria-selected={value.mode === 'compare'}
            className={`gis-prim-pill${value.mode === 'compare' ? ' is-active' : ''}`}
            onClick={() => onChange({ ...value, mode: 'compare' })}
          >
            易混概念对照
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={value.mode === 'pipeline'}
            className={`gis-prim-pill${value.mode === 'pipeline' ? ' is-active' : ''}`}
            onClick={() => onChange({ ...value, mode: 'pipeline' })}
          >
            处理流水线
          </button>
        </div>
      </div>

      {value.mode === 'compare' ? (
        <div className="gis-prim-compare-grid">
          {value.items.map((item, idx) => (
            <article key={`${item.name}_${idx}`} className="gis-prim-compare-col">
              <div className="gis-prim-compare-head">
                <h5 className="gis-prim-compare-title">{item.name}</h5>
                {item.badge && <span className="gis-prim-tag">{item.badge}</span>}
              </div>
              <dl className="gis-prim-dl">
                <div>
                  <dt>核心本质</dt>
                  <dd>{item.essence}</dd>
                </div>
                <div>
                  <dt>典型适用</dt>
                  <dd>{item.useCase}</dd>
                </div>
                <div>
                  <dt>边界与易错</dt>
                  <dd>{item.limitation}</dd>
                </div>
              </dl>
              {onAskTutor && (
                <div>
                  <button
                    type="button"
                    className="gis-prim-pill"
                    onClick={() =>
                      onAskTutor(`请进一步举例说明「${item.name}」的适用场景与常见误区。`)
                    }
                  >
                    深入追问此概念
                  </button>
                </div>
              )}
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
                  <span className="gis-prim-note">算子：{step.operator}</span>
                </button>
              );
            })}
          </div>

          {activeStep && (
            <div className="gis-prim-stage">
              <div className="gis-prim-metrics">
                <div className="gis-prim-metric">
                  <span className="gis-prim-metric-label">输入</span>
                  <span className="gis-prim-metric-value">{activeStep.input}</span>
                </div>
                <div className="gis-prim-metric">
                  <span className="gis-prim-metric-label">核心算子</span>
                  <span className="gis-prim-metric-value">{activeStep.operator}</span>
                </div>
                <div className="gis-prim-metric">
                  <span className="gis-prim-metric-label">输出结果</span>
                  <span className="gis-prim-metric-value">{activeStep.output}</span>
                </div>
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
                          `请详细解释流水线步骤「${activeStep.title}」中「${activeStep.operator}」的原理与注意事项。`,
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
