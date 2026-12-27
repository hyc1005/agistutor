import type { GisInlineMatch } from '../types.ts';

export type MathNode =
  | { type: 'ident'; value: string }
  | { type: 'number'; value: string }
  | { type: 'op'; value: string }
  | { type: 'func'; value: string }
  | { type: 'text'; value: string }
  | { type: 'group'; children: MathNode[] }
  | { type: 'frac'; num: MathNode[]; den: MathNode[] }
  | { type: 'sqrt'; body: MathNode[] }
  | { type: 'script'; base: MathNode; sub?: MathNode[]; sup?: MathNode[] }
  | { type: 'bigop'; symbol: string; sub?: MathNode[]; sup?: MathNode[] };

const SYMBOLS: Readonly<Record<string, string>> = {
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  Delta: 'Δ',
  epsilon: 'ϵ',
  varepsilon: 'ε',
  theta: 'θ',
  lambda: 'λ',
  mu: 'μ',
  pi: 'π',
  rho: 'ρ',
  sigma: 'σ',
  Sigma: 'Σ',
  tau: 'τ',
  phi: 'φ',
  varphi: 'φ',
  omega: 'ω',
  Omega: 'Ω',
  times: '×',
  cdot: '·',
  div: '÷',
  pm: '±',
  mp: '∓',
  le: '≤',
  leq: '≤',
  ge: '≥',
  geq: '≥',
  ne: '≠',
  neq: '≠',
  approx: '≈',
  equiv: '≡',
  sim: '∼',
  to: '→',
  rightarrow: '→',
  infty: '∞',
  circ: '°',
  degree: '°',
  partial: '∂',
  nabla: '∇',
  in: '∈',
};

const FUNCTIONS = new Set([
  'sin',
  'cos',
  'tan',
  'sec',
  'csc',
  'cot',
  'arcsin',
  'arccos',
  'arctan',
  'sinh',
  'cosh',
  'tanh',
  'ln',
  'log',
  'exp',
  'min',
  'max',
  'lim',
  'det',
  'mod',
]);

const BIG_OPS: Readonly<Record<string, string>> = {
  sum: '∑',
  prod: '∏',
  int: '∫',
};

interface Cursor {
  src: string;
  pos: number;
}

function skipWs(c: Cursor) {
  while (c.pos < c.src.length && /\s/.test(c.src[c.pos])) {
    c.pos += 1;
  }
}

function parseGroupOrAtom(c: Cursor): MathNode[] | null {
  skipWs(c);
  if (c.pos >= c.src.length) return null;
  if (c.src[c.pos] === '{') {
    c.pos += 1;
    const nodes = parseSequence(c, '}');
    if (!nodes || c.src[c.pos] !== '}') return null;
    c.pos += 1;
    return nodes;
  }
  const atom = parseAtom(c);
  return atom ? [atom] : null;
}

function parseRawBraceText(c: Cursor): string | null {
  skipWs(c);
  if (c.src[c.pos] !== '{') return null;
  c.pos += 1;
  const start = c.pos;
  let depth = 1;
  while (c.pos < c.src.length && depth > 0) {
    const ch = c.src[c.pos];
    if (ch === '{') depth += 1;
    else if (ch === '}') depth -= 1;
    c.pos += 1;
  }
  if (depth !== 0) return null;
  return c.src.slice(start, c.pos - 1);
}

function parseAtom(c: Cursor): MathNode | null {
  skipWs(c);
  if (c.pos >= c.src.length) return null;
  const ch = c.src[c.pos];

  if (ch === '{') {
    c.pos += 1;
    const inner = parseSequence(c, '}');
    if (!inner || c.src[c.pos] !== '}') return null;
    c.pos += 1;
    return { type: 'group', children: inner };
  }

  if (ch === '\\') {
    c.pos += 1;
    if (c.pos >= c.src.length) return null;
    const next = c.src[c.pos];
    // Escaped punctuation / thin spaces
    if (next === ',' || next === ';' || next === ' ' || next === '!') {
      c.pos += 1;
      return { type: 'text', value: next === '!' ? '' : '\u2009' };
    }
    if (next === '%' || next === '{' || next === '}' || next === '|') {
      c.pos += 1;
      return { type: 'op', value: next };
    }

    const start = c.pos;
    while (c.pos < c.src.length && /[A-Za-z]/.test(c.src[c.pos])) {
      c.pos += 1;
    }
    const cmd = c.src.slice(start, c.pos);
    if (!cmd) return null;

    if (cmd === 'left' || cmd === 'right') {
      skipWs(c);
      const delim = c.src[c.pos];
      if (!delim) return null;
      c.pos += 1;
      return { type: 'op', value: delim === '.' ? '' : delim };
    }

    if (cmd === 'frac') {
      const num = parseGroupOrAtom(c);
      const den = parseGroupOrAtom(c);
      if (!num || !den) return null;
      return { type: 'frac', num, den };
    }

    if (cmd === 'sqrt') {
      const body = parseGroupOrAtom(c);
      if (!body) return null;
      return { type: 'sqrt', body };
    }

    if (cmd === 'quad' || cmd === 'qquad') {
      return { type: 'text', value: cmd === 'qquad' ? '\u2003\u2003' : '\u2003' };
    }

    if (cmd === 'hat' || cmd === 'bar' || cmd === 'tilde' || cmd === 'vec') {
      const inner = parseGroupOrAtom(c);
      if (!inner || inner.length !== 1 || inner[0].type !== 'ident') return null;
      const combining = cmd === 'hat' ? '\u0302' : cmd === 'bar' ? '\u0304' : cmd === 'tilde' ? '\u0303' : '\u20d7';
      return { type: 'ident', value: `${inner[0].value}${combining}` };
    }

    if (cmd === 'text' || cmd === 'mathrm' || cmd === 'operatorname') {
      const text = parseRawBraceText(c);
      if (text === null) return null;
      return { type: 'text', value: text };
    }

    if (BIG_OPS[cmd]) {
      return { type: 'bigop', symbol: BIG_OPS[cmd] };
    }

    if (FUNCTIONS.has(cmd)) {
      return { type: 'func', value: cmd };
    }

    if (SYMBOLS[cmd]) {
      return { type: 'op', value: SYMBOLS[cmd] };
    }

    // Unknown LaTeX macro -> strict fallback to raw text
    return null;
  }

  // Numbers (including decimal)
  if (/[0-9]/.test(ch)) {
    const start = c.pos;
    while (c.pos < c.src.length && /[0-9.]/.test(c.src[c.pos])) {
      c.pos += 1;
    }
    return { type: 'number', value: c.src.slice(start, c.pos) };
  }

  // Single Latin letter identifier
  if (/[A-Za-z]/.test(ch)) {
    c.pos += 1;
    return { type: 'ident', value: ch };
  }

  // Standard operators & delimiters
  if ('+-=<>()[]|,.:;/!*′°'.includes(ch)) {
    c.pos += 1;
    const mapped = ch === '-' ? '−' : ch === '*' ? '·' : ch;
    return { type: 'op', value: mapped };
  }

  return null;
}

function parseSequence(c: Cursor, stopChar?: string): MathNode[] | null {
  const nodes: MathNode[] = [];
  while (c.pos < c.src.length) {
    skipWs(c);
    if (c.pos >= c.src.length) break;
    if (stopChar && c.src[c.pos] === stopChar) break;
    if (c.src[c.pos] === '}' && stopChar !== '}') return null; // unbalanced closing brace

    let atom = parseAtom(c);
    if (!atom) return null;

    // Attach optional subscript / superscript in any order
    let sub: MathNode[] | undefined;
    let sup: MathNode[] | undefined;
    while (c.pos < c.src.length) {
      skipWs(c);
      const next = c.src[c.pos];
      if (next === '_' && !sub) {
        c.pos += 1;
        const parsed = parseGroupOrAtom(c);
        if (!parsed) return null;
        sub = parsed;
      } else if (next === '^' && !sup) {
        c.pos += 1;
        const parsed = parseGroupOrAtom(c);
        if (!parsed) return null;
        sup = parsed;
      } else {
        break;
      }
    }

    if (sub || sup) {
      if (atom.type === 'bigop') {
        atom = { ...atom, sub, sup };
      } else {
        atom = { type: 'script', base: atom, sub, sup };
      }
    }

    nodes.push(atom);
  }
  return nodes;
}

/**
 * Parses a safe subset of GIS/math LaTeX into a structured AST.
 * Returns `null` on syntax errors or unsupported commands so callers strictly fall back to raw text.
 */
export function parseMathAst(latex: string): MathNode[] | null {
  const trimmed = latex.trim();
  if (!trimmed || trimmed.length > 600) return null;
  const cursor: Cursor = { src: trimmed, pos: 0 };
  const ast = parseSequence(cursor);
  if (!ast || ast.length === 0 || cursor.pos !== cursor.src.length) {
    return null;
  }
  return ast;
}

export interface FormulaMatchData {
  latex: string;
  ast: MathNode[];
}

/**
 * Matches inline `$...$` formulas in plain prose while avoiding currency like `$100` or `$12.50`.
 */
const INLINE_MATH_PATTERN = /(?<![\\$])\$(?!\$)([^$\n]+?)(?<!\\)\$(?!\$)/g;

function looksLikeCurrencyOnly(expr: string): boolean {
  return /^\s*[\d,.]+(\s*[kKmMbB万亿]?)?\s*$/.test(expr);
}

export function matchFormulaInProse(plainText: string): GisInlineMatch<FormulaMatchData>[] {
  if (!plainText || !plainText.includes('$')) return [];
  const matches: GisInlineMatch<FormulaMatchData>[] = [];
  INLINE_MATH_PATTERN.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = INLINE_MATH_PATTERN.exec(plainText)) !== null) {
    const inner = m[1];
    // Pandoc/KaTeX rule: inline math must not start or end with space, and must not be pure currency
    if (!inner || /^\s/.test(inner) || /\s$/.test(inner) || looksLikeCurrencyOnly(inner)) {
      continue;
    }
    // Must contain at least one letter or math operator/backslash
    if (!/[A-Za-z\\^_=+\-*/<>]/.test(inner)) {
      continue;
    }
    const ast = parseMathAst(inner);
    if (!ast) {
      // Strictly fall back to raw text when unsupported or malformed
      continue;
    }
    matches.push({
      blockId: 'formula',
      key: inner,
      start: m.index,
      end: m.index + m[0].length,
      rawText: m[0],
      data: { latex: inner, ast },
    });
  }
  return matches;
}
