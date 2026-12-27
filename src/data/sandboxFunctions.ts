import type {
  RiemannFunctionPreset,
  TaylorPreset,
} from '../types/sandbox';
import {
  buildArctanTaylorTex,
  buildExpTaylorTex,
  buildSinTaylorTex,
  evalArctanTaylor,
  evalExpTaylor,
  evalSinTaylor,
} from '../utils/mathEval';

export const RIEMANN_PRESETS: readonly RiemannFunctionPreset[] = [
  {
    id: 'quad',
    name: '抛物线 x²',
    formulaTex: String.raw`\int_{0}^{2} x^2\,dx = \frac{8}{3}`,
    domain: [0, 2],
    yRange: [-0.35, 4.4],
    evaluate: (x) => x * x,
    exactIntegral: (a, b) => (b ** 3 - a ** 3) / 3,
  },
  {
    id: 'sin-arch',
    name: '正弦拱 sin x',
    formulaTex: String.raw`\int_{0}^{\pi} \sin x\,dx = 2`,
    domain: [0, Math.PI],
    yRange: [-0.25, 1.3],
    evaluate: (x) => Math.sin(x),
    exactIntegral: (a, b) => -Math.cos(b) + Math.cos(a),
  },
  {
    id: 'signed-quad',
    name: '带符号面积',
    formulaTex: String.raw`\int_{0}^{3} \left(x^2 - 2x + \frac{1}{2}\right)dx = \frac{3}{2}`,
    domain: [0, 3],
    yRange: [-0.9, 3.9],
    evaluate: (x) => x * x - 2 * x + 0.5,
    exactIntegral: (a, b) => {
      const F = (x: number) => (x ** 3) / 3 - x * x + 0.5 * x;
      return F(b) - F(a);
    },
  },
];

export const TAYLOR_PRESETS: readonly TaylorPreset[] = [
  {
    id: 'sin',
    name: '正弦函数 sin x',
    formulaTex: String.raw`f(x) = \sin x`,
    xRange: [-2 * Math.PI, 2 * Math.PI],
    yRange: [-2.6, 2.6],
    maxOrder: 13,
    evaluateExact: (x) => Math.sin(x),
    evaluatePoly: evalSinTaylor,
    buildPolyTex: buildSinTaylorTex,
  },
  {
    id: 'exp',
    name: '指数函数 e^x',
    formulaTex: String.raw`f(x) = e^x`,
    xRange: [-3.5, 3.5],
    yRange: [-2, 16],
    maxOrder: 9,
    evaluateExact: (x) => Math.exp(x),
    evaluatePoly: evalExpTaylor,
    buildPolyTex: buildExpTaylorTex,
  },
  {
    id: 'arctan',
    name: '反正切 arctan x',
    formulaTex: String.raw`f(x) = \arctan x`,
    xRange: [-2.4, 2.4],
    yRange: [-2.2, 2.2],
    maxOrder: 13,
    convergenceRadius: 1,
    intuitionTip:
      '注意两条虚线边界 x = ±1（收敛半径 R = 1）：在 [-1, 1] 内阶数越高贴合越紧，一旦跨过 |x| > 1 高阶多项式会剧烈发散！',
    evaluateExact: (x) => Math.atan(x),
    evaluatePoly: evalArctanTaylor,
    buildPolyTex: buildArctanTaylorTex,
  },
];
