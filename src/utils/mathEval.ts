import type { RiemannFunctionPreset, RiemannRule } from '../types/sandbox';

export interface RiemannRect {
  index: number;
  x0: number;
  x1: number;
  sampleX: number;
  height: number;
  area: number;
}

export interface RiemannResult {
  rects: RiemannRect[];
  deltaX: number;
  approxArea: number;
  exactArea: number;
  absError: number;
  relErrorPercent: number | null;
}

/**
 * Computes Riemann rectangles, approximate area, exact integral, and error metrics.
 */
export function computeRiemannSum(
  preset: RiemannFunctionPreset,
  n: number,
  rule: RiemannRule,
): RiemannResult {
  const safeN = Math.max(1, Math.min(200, Math.round(n)));
  const [a, b] = preset.domain;
  const deltaX = (b - a) / safeN;
  const rects: RiemannRect[] = [];
  let approxArea = 0;

  for (let i = 0; i < safeN; i += 1) {
    const x0 = a + i * deltaX;
    const x1 = x0 + deltaX;
    const sampleX =
      rule === 'left'
        ? x0
        : rule === 'right'
          ? x1
          : x0 + deltaX * 0.5;
    const height = preset.evaluate(sampleX);
    const area = height * deltaX;
    approxArea += area;
    rects.push({ index: i, x0, x1, sampleX, height, area });
  }

  const exactArea = preset.exactIntegral(a, b);
  const absError = Math.abs(approxArea - exactArea);
  const relErrorPercent =
    Math.abs(exactArea) > 1e-9 ? (absError / Math.abs(exactArea)) * 100 : null;

  return {
    rects,
    deltaX,
    approxArea,
    exactArea,
    absError,
    relErrorPercent,
  };
}

const FACTORIALS: readonly number[] = (() => {
  const table = [1];
  for (let i = 1; i <= 17; i += 1) {
    table.push(table[i - 1] * i);
  }
  return table;
})();

export function factorial(n: number): number {
  if (n < 0) return 1;
  if (n < FACTORIALS.length) return FACTORIALS[n];
  let acc = FACTORIALS[FACTORIALS.length - 1];
  for (let i = FACTORIALS.length; i <= n; i += 1) {
    acc *= i;
  }
  return acc;
}

/**
 * Evaluates the order-N Maclaurin polynomial for sin(x).
 */
export function evalSinTaylor(x: number, order: number): number {
  let sum = 0;
  for (let k = 1; k <= order; k += 2) {
    const sign = ((k - 1) / 2) % 2 === 0 ? 1 : -1;
    sum += (sign * x ** k) / factorial(k);
  }
  return sum;
}

/**
 * Evaluates the order-N Maclaurin polynomial for exp(x).
 */
export function evalExpTaylor(x: number, order: number): number {
  let sum = 0;
  for (let k = 0; k <= order; k += 1) {
    sum += x ** k / factorial(k);
  }
  return sum;
}

/**
 * Generates clean LaTeX for P_N(x) of sin(x) (never includes outer `$`).
 */
export function buildSinTaylorTex(order: number): string {
  const n = Math.max(0, Math.floor(order));
  if (n === 0) {
    return String.raw`P_{0}(x) = 0`;
  }

  const terms: string[] = [];
  for (let k = 1; k <= n; k += 2) {
    const sign = ((k - 1) / 2) % 2 === 0 ? '+' : '-';
    const term = k === 1 ? 'x' : String.raw`\frac{x^{${k}}}{${k}!}`;
    if (terms.length === 0) {
      terms.push(term);
    } else {
      terms.push(`${sign} ${term}`);
    }
  }

  return `P_{${n}}(x) = ${terms.join(' ')}`;
}

/**
 * Evaluates the order-N Maclaurin polynomial for arctan(x):
 * sum_{k=1,3,5,...<=N} (-1)^((k-1)/2) * x^k / k  (converges on [-1, 1]).
 */
export function evalArctanTaylor(x: number, order: number): number {
  let sum = 0;
  for (let k = 1; k <= order; k += 2) {
    const sign = ((k - 1) / 2) % 2 === 0 ? 1 : -1;
    sum += (sign * x ** k) / k;
  }
  return sum;
}

/**
 * Generates clean LaTeX for P_N(x) of e^x (never includes outer `$`).
 */
export function buildExpTaylorTex(order: number): string {
  const n = Math.max(0, Math.floor(order));
  const terms: string[] = ['1'];

  for (let k = 1; k <= n; k += 1) {
    if (k === 1) {
      terms.push('+ x');
    } else {
      terms.push(String.raw`+ \frac{x^{${k}}}{${k}!}`);
    }
  }

  return `P_{${n}}(x) = ${terms.join(' ')}`;
}

/**
 * Generates clean LaTeX for P_N(x) of arctan(x) (never includes outer `$`).
 */
export function buildArctanTaylorTex(order: number): string {
  const n = Math.max(0, Math.floor(order));
  if (n === 0) {
    return String.raw`P_{0}(x) = 0`;
  }

  const terms: string[] = [];
  for (let k = 1; k <= n; k += 2) {
    const sign = ((k - 1) / 2) % 2 === 0 ? '+' : '-';
    const term = k === 1 ? 'x' : String.raw`\frac{x^{${k}}}{${k}}`;
    if (terms.length === 0) {
      terms.push(term);
    } else {
      terms.push(`${sign} ${term}`);
    }
  }

  return `P_{${n}}(x) = ${terms.join(' ')}`;
}
