import { Fragment, useMemo, useState, type ReactNode } from 'react';
import type { MathNode } from './parser';
import { resolveFormulaVariables } from './variables';

const SPACED_OPS = new Set(['=', '+', '−', '×', '÷', '±', '∓', '≤', '≥', '≠', '≈', '≡', '∼', '→', '<', '>', '∈']);

function renderNodes(nodes: MathNode[], keyPrefix: string): ReactNode[] {
  return nodes.map((node, idx) => {
    const key = `${keyPrefix}_${idx}`;
    switch (node.type) {
      case 'ident':
        return (
          <var key={key} className="gis-math-var">
            {node.value}
          </var>
        );
      case 'number':
        return (
          <span key={key} className="gis-math-num">
            {node.value}
          </span>
        );
      case 'func':
        return (
          <span key={key} className="gis-math-func">
            {node.value}
          </span>
        );
      case 'text':
        return (
          <span key={key} className="gis-math-text">
            {node.value}
          </span>
        );
      case 'op':
        return (
          <span key={key} className={SPACED_OPS.has(node.value) ? 'gis-math-op is-bin' : 'gis-math-op'}>
            {node.value}
          </span>
        );
      case 'group':
        return <Fragment key={key}>{renderNodes(node.children, key)}</Fragment>;
      case 'frac':
        return (
          <span key={key} className="gis-math-frac">
            <span className="gis-math-frac-num">{renderNodes(node.num, `${key}_n`)}</span>
            <span className="gis-math-frac-den">{renderNodes(node.den, `${key}_d`)}</span>
          </span>
        );
      case 'sqrt':
        return (
          <span key={key} className="gis-math-sqrt">
            <span className="gis-math-sqrt-rad" aria-hidden="true">
              √
            </span>
            <span className="gis-math-sqrt-body">{renderNodes(node.body, `${key}_r`)}</span>
          </span>
        );
      case 'bigop':
        return (
          <span key={key} className="gis-math-bigop">
            {node.sup && <span className="gis-math-bigop-sup">{renderNodes(node.sup, `${key}_u`)}</span>}
            <span className="gis-math-bigop-sym">{node.symbol}</span>
            {node.sub && <span className="gis-math-bigop-sub">{renderNodes(node.sub, `${key}_l`)}</span>}
          </span>
        );
      case 'script':
        return (
          <span key={key} className="gis-math-script">
            {renderNodes([node.base], `${key}_b`)}
            {node.sub && node.sup ? (
              <span className="gis-math-subsup">
                <sup>{renderNodes(node.sup, `${key}_u`)}</sup>
                <sub>{renderNodes(node.sub, `${key}_l`)}</sub>
              </span>
            ) : (
              <>
                {node.sup && <sup className="gis-math-sup">{renderNodes(node.sup, `${key}_u`)}</sup>}
                {node.sub && <sub className="gis-math-sub">{renderNodes(node.sub, `${key}_l`)}</sub>}
              </>
            )}
          </span>
        );
    }
  });
}

export function FormulaInline({ latex, ast }: { latex: string; ast: MathNode[] }) {
  return (
    <span className="gis-math-inline" title={latex} aria-label={latex}>
      {renderNodes(ast, 'mi')}
    </span>
  );
}

const DEFAULT_VISIBLE_VARS = 5;

export function FormulaBlock({ latex, ast }: { latex: string; ast: MathNode[] }) {
  const [copied, setCopied] = useState(false);
  const [activeVarKey, setActiveVarKey] = useState<string | null>(null);
  const [showAllVars, setShowAllVars] = useState(false);
  const variables = useMemo(() => resolveFormulaVariables(latex, ast), [latex, ast]);
  const hiddenCount = Math.max(0, variables.length - DEFAULT_VISIBLE_VARS);
  const visibleVars = showAllVars ? variables : variables.slice(0, DEFAULT_VISIBLE_VARS);
  const activeVar = variables.find((v) => v.key === activeVarKey) ?? null;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(latex);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Ignore clipboard permission errors.
    }
  }

  return (
    <div className="gis-block-formula" role="region" aria-label="数学公式">
      <button
        type="button"
        className="gis-formula-copy"
        data-gis-block-ui="true"
        onClick={() => void handleCopy()}
      >
        {copied ? '已复制原式' : '复制原式'}
      </button>
      <div className="gis-formula-body agent-scroll" aria-label={latex}>
        <span className="gis-math-display">{renderNodes(ast, 'md')}</span>
      </div>
      {variables.length > 0 && (
        <div className="gis-formula-vars" data-gis-block-ui="true">
          <div className="gis-formula-var-strip" role="list" aria-label="公式参数说明">
            {visibleVars.map((v) => {
              const selected = activeVarKey === v.key;
              return (
                <button
                  key={v.key}
                  type="button"
                  role="listitem"
                  className={`gis-formula-var-btn${selected ? ' is-active' : ''}`}
                  aria-expanded={selected}
                  title={v.detail}
                  onClick={() => setActiveVarKey(selected ? null : v.key)}
                >
                  <span className="gis-formula-var-sym">
                    <var>{v.symBase}</var>
                    {v.symSub && <sub className="gis-math-sub">{v.symSub}</sub>}
                    {v.symSuffix && <span className="gis-formula-var-suf">{v.symSuffix}</span>}
                  </span>
                  <span className="gis-formula-var-short">{v.shortLabel}</span>
                </button>
              );
            })}
            {hiddenCount > 0 && (
              <button
                type="button"
                className="gis-formula-var-more"
                aria-expanded={showAllVars}
                onClick={() => setShowAllVars((prev) => !prev)}
              >
                {showAllVars ? '收起' : `其余 ${hiddenCount} 项`}
              </button>
            )}
          </div>
          {activeVar && <div className="gis-formula-var-detail">{activeVar.detail}</div>}
        </div>
      )}
    </div>
  );
}
