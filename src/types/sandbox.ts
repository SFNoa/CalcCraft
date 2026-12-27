export type RiemannRule = 'left' | 'right' | 'midpoint';

export interface RiemannFunctionPreset {
  id: string;
  name: string;
  formulaTex: string;
  domain: [number, number];
  yRange: [number, number];
  evaluate: (x: number) => number;
  exactIntegral: (a: number, b: number) => number;
}

export type TaylorTargetId = 'sin' | 'exp' | 'arctan';

export interface TaylorPreset {
  id: TaylorTargetId;
  name: string;
  formulaTex: string;
  xRange: [number, number];
  yRange: [number, number];
  maxOrder: number;
  /** Optional finite convergence radius R to highlight [-R, R] on the canvas */
  convergenceRadius?: number;
  /** Optional short intuition note displayed beneath the controls */
  intuitionTip?: string;
  evaluateExact: (x: number) => number;
  evaluatePoly: (x: number, order: number) => number;
  buildPolyTex: (order: number) => string;
}
