import { createElement } from 'react';
import type { GisInlinePlugin } from '../types';
import { matchFormulaInProse, parseMathAst, type FormulaMatchData, type MathNode } from './parser';
import { FormulaInline, FormulaBlock } from './FormulaView';

export { matchFormulaInProse, parseMathAst, type FormulaMatchData, type MathNode } from './parser';
export { FormulaInline, FormulaBlock } from './FormulaView';

export const formulaInlinePlugin: GisInlinePlugin<FormulaMatchData> = {
  id: 'formula',
  label: '数学公式排版',
  enabledByDefault: true,
  match: matchFormulaInProse,
  render: ({ match, instanceId }) =>
    createElement(FormulaInline, {
      key: instanceId,
      latex: match.data.latex,
      ast: match.data.ast,
    }),
};
