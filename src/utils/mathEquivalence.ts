import type { FillEvalSpec } from '../types/practice';

export interface FillCheckResult {
  matched: boolean;
  reason: 'exact' | 'equivalent' | 'missing_constant' | 'mismatch' | 'unparseable';
  hint?: string;
}

const DEFAULT_SAMPLE_POINTS = [0.27, 0.63, 1.19, 1.73, 2.31];

/**
 * Normalizes a LaTeX / Unicode / ASCII math string for canonical comparison.
 */
export function normalizeMathText(raw: string): string {
  return raw
    .trim()
    .replace(/^\$+|\$+$/g, '')
    .replace(/^\\\(|\\\)$/g, '')
    .replace(/^\\\[|\\\]$/g, '')
    .replace(/\\(?:left|right|big|Big|bigg|Bigg)\b/g, '')
    .replace(/\\(?:dfrac|tfrac)\b/g, '\\frac')
    .replace(/\\(?:,|;|!|:|quad|qquad|\s)/g, '')
    .replace(/\\mathrm\{([^}]*)\}/g, '$1')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/【/g, '[')
    .replace(/】/g, ']')
    .replace(/，/g, ',')
    .replace(/；/g, ';')
    .replace(/−|–|—/g, '-')
    .replace(/×|·|\\cdot|\\times/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, '\\pi')
    .replace(/∞/g, '\\infty')
    .replace(/≤|\\leq\b/g, '\\le')
    .replace(/≥|\\geq\b/g, '\\ge')
    .replace(/≠|\\ne\b/g, '\\neq')
    .replace(/√\(([^)]+)\)/g, '\\sqrt{$1}')
    .replace(/√([0-9a-zA-Z]+)/g, '\\sqrt{$1}')
    .replace(/\s+/g, '');
}

/**
 * Strips a trailing `+ C` or `+ c` (or leading `C +`) from an antiderivative string.
 */
function detectAndStripArbitraryConstant(expr: string): {
  core: string;
  hasConstant: boolean;
} {
  const cleaned = expr.trim();
  const trailing = cleaned.match(/^(.*?)([+-]\s*[Cc])$/);
  if (trailing && trailing[1].trim().length > 0) {
    return { core: trailing[1].trim(), hasConstant: true };
  }
  const leading = cleaned.match(/^([Cc]\s*\+)(.*)$/);
  if (leading && leading[2].trim().length > 0) {
    return { core: leading[2].trim(), hasConstant: true };
  }
  return { core: cleaned, hasConstant: false };
}

/**
 * Converts LaTeX constructs like \frac{a}{b}, \sqrt[n]{x}, \sqrt{x}, \sin^2 x
 * into a clean algebraic expression string accepted by the safe recursive-descent parser.
 */
function readBraceGroup(src: string, start: number): { content: string; end: number } | null {
  if (src[start] !== '{') return null;
  let depth = 0;
  for (let i = start; i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        return { content: src.slice(start + 1, i), end: i + 1 };
      }
    }
  }
  return null;
}

function readBracketGroup(src: string, start: number): { content: string; end: number } | null {
  if (src[start] !== '[') return null;
  let depth = 0;
  for (let i = start; i < src.length; i += 1) {
    if (src[i] === '[') depth += 1;
    else if (src[i] === ']') {
      depth -= 1;
      if (depth === 0) {
        return { content: src.slice(start + 1, i), end: i + 1 };
      }
    }
  }
  return null;
}

function convertLatexToAlgebaic(raw: string): string {
  let s = normalizeMathText(raw);

  // Convert |...| to abs(...)
  // Handle simple non-nested absolute values safely
  let prev = '';
  let guard = 0;
  while (s !== prev && guard < 12) {
    prev = s;
    guard += 1;
    s = s.replace(/\|([^|]+)\|/g, 'abs($1)');
  }

  // Expand \frac{A}{B}
  guard = 0;
  while (s.includes('\\frac') && guard < 20) {
    guard += 1;
    const idx = s.indexOf('\\frac');
    const num = readBraceGroup(s, idx + 5);
    if (!num) break;
    const den = readBraceGroup(s, num.end);
    if (!den) break;
    s = `${s.slice(0, idx)}((${num.content})/(${den.content}))${s.slice(den.end)}`;
  }

  // Expand \sqrt[n]{A} and \sqrt{A}
  guard = 0;
  while (s.includes('\\sqrt') && guard < 20) {
    guard += 1;
    const idx = s.indexOf('\\sqrt');
    let cursor = idx + 5;
    let degree = '';
    if (s[cursor] === '[') {
      const br = readBracketGroup(s, cursor);
      if (br) {
        degree = br.content;
        cursor = br.end;
      }
    }
    const arg = readBraceGroup(s, cursor);
    if (!arg) break;
    const replacement = degree
      ? `((${arg.content})^(1/(${degree})))`
      : `sqrt(${arg.content})`;
    s = `${s.slice(0, idx)}${replacement}${s.slice(arg.end)}`;
  }

  // Convert trig/log powers like \sin^{2}x, \cos^2(x), \ln^2 x
  s = s.replace(
    /\\?(arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|cot|sec|csc|ln|log)\^\{([^}]+)\}(\([^)]+\)|[a-zA-Z0-9\\]+)/g,
    '($1($3)^($2))',
  );
  s = s.replace(
    /\\?(arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|cot|sec|csc|ln|log)\^([0-9]+)(\([^)]+\)|[a-zA-Z0-9\\]+)/g,
    '($1($3)^($2))',
  );

  // Strip leading backslash from known functions & constants (longest-first, works even after space removal like `\arctanx`)
  s = s.replace(
    /\\(arcsin|arccos|arctan|sinh|cosh|tanh|infty|sqrt|sin|cos|tan|cot|sec|csc|exp|abs|log|ln|pi)/g,
    '$1',
  );

  // Replace remaining curly braces `{...}` with `(...)`
  s = s.replace(/\{/g, '(').replace(/\}/g, ')');

  return s;
}

type Token =
  | { type: 'num'; value: number }
  | { type: 'ident'; name: string }
  | { type: 'op'; op: '+' | '-' | '*' | '/' | '^' | '!' }
  | { type: 'lparen' }
  | { type: 'rparen' };

const FUNC_NAMES = new Set([
  'sin',
  'cos',
  'tan',
  'cot',
  'sec',
  'csc',
  'arcsin',
  'arccos',
  'arctan',
  'asin',
  'acos',
  'atan',
  'sinh',
  'cosh',
  'tanh',
  'ln',
  'log',
  'exp',
  'sqrt',
  'abs',
]);

const KNOWN_MULTI_IDENTS = [
  'arcsin',
  'arccos',
  'arctan',
  'infty',
  'sinh',
  'cosh',
  'tanh',
  'sqrt',
  'asin',
  'acos',
  'atan',
  'sin',
  'cos',
  'tan',
  'cot',
  'sec',
  'csc',
  'exp',
  'abs',
  'log',
  'ln',
  'pi',
];

function tokenizeMath(expr: string): Token[] | null {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let j = i;
      let dotCount = 0;
      while (j < expr.length && /[0-9.]/.test(expr[j])) {
        if (expr[j] === '.') dotCount += 1;
        j += 1;
      }
      if (dotCount > 1) return null;
      const num = Number(expr.slice(i, j));
      if (!Number.isFinite(num)) return null;
      tokens.push({ type: 'num', value: num });
      i = j;
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      const rest = expr.slice(i);
      const matchedKnown = KNOWN_MULTI_IDENTS.find(
        (k) => rest.toLowerCase().startsWith(k),
      );
      if (matchedKnown) {
        tokens.push({ type: 'ident', name: matchedKnown });
        i += matchedKnown.length;
      } else {
        // Single-letter variable or constant (x, t, e, n, a, b, C)
        tokens.push({ type: 'ident', name: ch });
        i += 1;
      }
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^' || ch === '!') {
      tokens.push({ type: 'op', op: ch });
      i += 1;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i += 1;
      continue;
    }
    return null;
  }

  // Insert implicit multiplication: e.g. `2 x`, `x (x+1)`, `) (`, `pi x`, `2 sin x`
  const withMul: Token[] = [];
  for (let idx = 0; idx < tokens.length; idx += 1) {
    const cur = tokens[idx];
    const prev = withMul[withMul.length - 1];
    if (prev) {
      const prevEndsAtom =
        prev.type === 'num' ||
        prev.type === 'rparen' ||
        (prev.type === 'op' && prev.op === '!') ||
        (prev.type === 'ident' && !FUNC_NAMES.has(prev.name));
      const curStartsAtom =
        cur.type === 'num' || cur.type === 'ident' || cur.type === 'lparen';
      if (prevEndsAtom && curStartsAtom) {
        withMul.push({ type: 'op', op: '*' });
      }
    }
    withMul.push(cur);
  }
  return withMul;
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 18) return Number.NaN;
  let r = 1;
  for (let k = 2; k <= n; k += 1) r *= k;
  return r;
}

function applyMathFunc(name: string, arg: number): number {
  switch (name) {
    case 'sin':
      return Math.sin(arg);
    case 'cos':
      return Math.cos(arg);
    case 'tan':
      return Math.tan(arg);
    case 'cot':
      return 1 / Math.tan(arg);
    case 'sec':
      return 1 / Math.cos(arg);
    case 'csc':
      return 1 / Math.sin(arg);
    case 'arcsin':
    case 'asin':
      return Math.asin(arg);
    case 'arccos':
    case 'acos':
      return Math.acos(arg);
    case 'arctan':
    case 'atan':
      return Math.atan(arg);
    case 'sinh':
      return Math.sinh(arg);
    case 'cosh':
      return Math.cosh(arg);
    case 'tanh':
      return Math.tanh(arg);
    case 'ln':
    case 'log':
      return Math.log(arg);
    case 'exp':
      return Math.exp(arg);
    case 'sqrt':
      return Math.sqrt(arg);
    case 'abs':
      return Math.abs(arg);
    default:
      return Number.NaN;
  }
}

export function evaluateMathExpression(
  raw: string,
  vars: Record<string, number> = {},
): number | null {
  const algebraic = convertLatexToAlgebaic(raw);
  if (!algebraic) return null;
  const tokens = tokenizeMath(algebraic);
  if (!tokens || tokens.length === 0) return null;

  let pos = 0;

  function peek(): Token | undefined {
    return tokens?.[pos];
  }

  function consume(): Token {
    return tokens![pos++];
  }

  function parseAddSub(): number {
    let left = parseMulDiv();
    while (true) {
      const t = peek();
      if (t?.type === 'op' && (t.op === '+' || t.op === '-')) {
        consume();
        const right = parseMulDiv();
        left = t.op === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  function parseMulDiv(): number {
    let left = parseUnary();
    while (true) {
      const t = peek();
      if (t?.type === 'op' && (t.op === '*' || t.op === '/')) {
        consume();
        const right = parseUnary();
        left = t.op === '*' ? left * right : left / right;
      } else {
        break;
      }
    }
    return left;
  }

  function parseUnary(): number {
    const t = peek();
    if (t?.type === 'op' && (t.op === '+' || t.op === '-')) {
      consume();
      const val = parseUnary();
      return t.op === '-' ? -val : val;
    }
    return parsePower();
  }

  function parsePower(): number {
    const base = parsePostfix();
    const t = peek();
    if (t?.type === 'op' && t.op === '^') {
      consume();
      const exp = parseUnary();
      // Support real odd roots of negative numbers when exponent is 1/3 etc.
      if (base < 0 && !Number.isInteger(exp)) {
        const inv = 1 / exp;
        if (Math.abs(inv - Math.round(inv)) < 1e-9 && Math.round(inv) % 2 !== 0) {
          return -Math.pow(-base, exp);
        }
      }
      return Math.pow(base, exp);
    }
    return base;
  }

  function parsePostfix(): number {
    let val = parsePrimary();
    while (true) {
      const t = peek();
      if (t?.type === 'op' && t.op === '!') {
        consume();
        val = factorial(val);
      } else {
        break;
      }
    }
    return val;
  }

  function parsePrimary(): number {
    const t = peek();
    if (!t) return Number.NaN;

    if (t.type === 'num') {
      consume();
      return t.value;
    }

    if (t.type === 'lparen') {
      consume();
      const val = parseAddSub();
      const close = peek();
      if (close?.type !== 'rparen') return Number.NaN;
      consume();
      return val;
    }

    if (t.type === 'ident') {
      consume();
      if (FUNC_NAMES.has(t.name)) {
        // Function call: either `sin(x)` or `sin x` (single unary/power term)
        const next = peek();
        let arg: number;
        if (next?.type === 'lparen') {
          consume();
          arg = parseAddSub();
          if (peek()?.type !== 'rparen') return Number.NaN;
          consume();
        } else {
          arg = parseUnary();
        }
        return applyMathFunc(t.name, arg);
      }
      if (t.name === 'pi') return Math.PI;
      if (t.name === 'e') return Math.E;
      if (t.name === 'infty') return Infinity;
      if (t.name in vars) return vars[t.name];
      const lower = t.name.toLowerCase();
      if (lower in vars) return vars[lower];
      return Number.NaN;
    }

    return Number.NaN;
  }

  const result = parseAddSub();
  if (pos !== tokens.length) return null;
  if (Number.isNaN(result)) return null;
  return result;
}

function normalizeIntervalText(raw: string): string {
  return normalizeMathText(raw)
    .replace(/^[a-zA-Z]\\in/, '')
    .replace(/\+\\infty/g, '\\infty')
    .replace(/\\cup/g, 'U');
}

function numbersClose(a: number, b: number, tol: number): boolean {
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    return a === b;
  }
  return Math.abs(a - b) <= tol * (1 + Math.max(Math.abs(a), Math.abs(b)));
}

/**
 * Checks whether a student's fill-in-the-blank answer is mathematically equivalent
 * to the canonical answer(s) completely offline without requiring an LLM.
 */
export function checkFillAnswer(
  userInput: string,
  acceptedAnswers: readonly string[],
  answerTex: string,
  evalSpec?: FillEvalSpec,
): FillCheckResult {
  const trimmed = userInput.trim();
  if (!trimmed) {
    return { matched: false, reason: 'mismatch' };
  }

  const candidates = Array.from(new Set([answerTex, ...acceptedAnswers].filter(Boolean)));
  const normUser = normalizeMathText(trimmed);

  // 1. Direct normalized canonical match
  for (const target of candidates) {
    if (normUser === normalizeMathText(target)) {
      return { matched: true, reason: 'exact' };
    }
  }

  const kind = evalSpec?.kind ?? 'constant';
  const tol = evalSpec?.tolerance ?? 1e-4;

  // 2. Interval comparison
  if (kind === 'interval') {
    const normUserInterval = normalizeIntervalText(trimmed);
    for (const target of candidates) {
      if (normUserInterval === normalizeIntervalText(target)) {
        return { matched: true, reason: 'equivalent' };
      }
    }
    return { matched: false, reason: 'mismatch' };
  }

  // 3. Pure Chinese/text answer
  if (kind === 'text') {
    const compactUser = normUser.toLowerCase();
    for (const target of candidates) {
      if (compactUser === normalizeMathText(target).toLowerCase()) {
        return { matched: true, reason: 'exact' };
      }
    }
    return { matched: false, reason: 'mismatch' };
  }

  // 4. Constant numerical evaluation
  if (kind === 'constant') {
    const userVal = evaluateMathExpression(trimmed);
    if (userVal === null) {
      return {
        matched: false,
        reason: 'unparseable',
        hint: '未能解析该数学表达式，请检查括号或点击「AI 复核」。',
      };
    }
    for (const target of candidates) {
      const targetVal = evaluateMathExpression(target);
      if (targetVal !== null && numbersClose(userVal, targetVal, tol)) {
        return { matched: true, reason: 'equivalent' };
      }
    }
    return { matched: false, reason: 'mismatch' };
  }

  // 5. Expression or Antiderivative multi-point sampling
  const variable = evalSpec?.variable ?? 'x';
  const points =
    evalSpec?.samplePoints && evalSpec.samplePoints.length > 0
      ? evalSpec.samplePoints
      : DEFAULT_SAMPLE_POINTS;

  if (kind === 'expression') {
    const userSamples: number[] = [];
    for (const pt of points) {
      const v = evaluateMathExpression(trimmed, { [variable]: pt, a: 1.7, b: 2.3, t: pt, n: 3 });
      if (v === null || !Number.isFinite(v)) {
        return {
          matched: false,
          reason: 'unparseable',
          hint: '未能完整解析该表达式，请检查语法或点击「AI 复核」。',
        };
      }
      userSamples.push(v);
    }

    for (const target of candidates) {
      let ok = true;
      let validCount = 0;
      for (let i = 0; i < points.length; i += 1) {
        const pt = points[i];
        const tv = evaluateMathExpression(target, { [variable]: pt, a: 1.7, b: 2.3, t: pt, n: 3 });
        if (tv === null || !Number.isFinite(tv)) {
          ok = false;
          break;
        }
        validCount += 1;
        if (!numbersClose(userSamples[i], tv, tol)) {
          ok = false;
          break;
        }
      }
      if (ok && validCount >= 3) {
        return { matched: true, reason: 'equivalent' };
      }
    }
    return { matched: false, reason: 'mismatch' };
  }

  if (kind === 'antiderivative') {
    const userSplit = detectAndStripArbitraryConstant(normUser);
    const userSamples: number[] = [];
    for (const pt of points) {
      const v = evaluateMathExpression(userSplit.core, {
        [variable]: pt,
        a: 1.7,
        b: 2.3,
        t: pt,
      });
      if (v === null || !Number.isFinite(v)) {
        return {
          matched: false,
          reason: 'unparseable',
          hint: '未能完整解析该原函数，请检查括号或点击「AI 复核」。',
        };
      }
      userSamples.push(v);
    }

    for (const target of candidates) {
      const targetSplit = detectAndStripArbitraryConstant(normalizeMathText(target));
      const diffs: number[] = [];
      let parseOk = true;
      for (let i = 0; i < points.length; i += 1) {
        const pt = points[i];
        const tv = evaluateMathExpression(targetSplit.core, {
          [variable]: pt,
          a: 1.7,
          b: 2.3,
          t: pt,
        });
        if (tv === null || !Number.isFinite(tv)) {
          parseOk = false;
          break;
        }
        diffs.push(userSamples[i] - tv);
      }
      if (!parseOk || diffs.length < 3) continue;

      const baseDiff = diffs[0];
      const allConstantDiff = diffs.every((d) => numbersClose(d, baseDiff, tol));
      if (allConstantDiff) {
        if (targetSplit.hasConstant && !userSplit.hasConstant) {
          return {
            matched: false,
            reason: 'missing_constant',
            hint: '原函数核心部分完全正确！但别忘了不定积分必须加上任意常数 + C。',
          };
        }
        return { matched: true, reason: 'equivalent' };
      }
    }
    return { matched: false, reason: 'mismatch' };
  }

  return { matched: false, reason: 'mismatch' };
}
