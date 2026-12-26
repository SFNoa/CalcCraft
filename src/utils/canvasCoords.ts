import type { ThemeMode } from '../types/storage';

export interface Viewport {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface CanvasPadding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ScreenPoint {
  sx: number;
  sy: number;
}

export interface WorldPoint {
  wx: number;
  wy: number;
}

export interface CanvasPalette {
  bg: string;
  grid: string;
  axis: string;
  tickText: string;
  curveExact: string;
  curveApprox: string;
  rectPosFill: string;
  rectPosStroke: string;
  rectNegFill: string;
  rectNegStroke: string;
  rectHoverFill: string;
  sampleDot: string;
  errorBand: string;
  probeLine: string;
  anchorDot: string;
}

export const DEFAULT_PADDING: CanvasPadding = {
  top: 22,
  right: 22,
  bottom: 34,
  left: 44,
};

export function getCanvasPalette(theme: ThemeMode): CanvasPalette {
  if (theme === 'dark') {
    return {
      bg: '#0d1526',
      grid: 'rgba(148, 163, 184, 0.12)',
      axis: 'rgba(203, 213, 225, 0.55)',
      tickText: '#94a3b8',
      curveExact: '#38bdf8',
      curveApprox: '#a78bfa',
      rectPosFill: 'rgba(99, 102, 241, 0.30)',
      rectPosStroke: 'rgba(129, 140, 248, 0.78)',
      rectNegFill: 'rgba(251, 113, 133, 0.28)',
      rectNegStroke: 'rgba(251, 113, 133, 0.78)',
      rectHoverFill: 'rgba(250, 204, 21, 0.34)',
      sampleDot: '#fbbf24',
      errorBand: 'rgba(244, 63, 94, 0.16)',
      probeLine: 'rgba(226, 232, 240, 0.45)',
      anchorDot: '#34d399',
    };
  }

  return {
    bg: '#ffffff',
    grid: 'rgba(148, 163, 184, 0.22)',
    axis: 'rgba(51, 65, 85, 0.65)',
    tickText: '#64748b',
    curveExact: '#0284c7',
    curveApprox: '#4f46e5',
    rectPosFill: 'rgba(79, 70, 229, 0.20)',
    rectPosStroke: 'rgba(79, 70, 229, 0.72)',
    rectNegFill: 'rgba(225, 29, 72, 0.18)',
    rectNegStroke: 'rgba(225, 29, 72, 0.68)',
    rectHoverFill: 'rgba(245, 158, 11, 0.30)',
    sampleDot: '#d97706',
    errorBand: 'rgba(225, 29, 72, 0.11)',
    probeLine: 'rgba(71, 85, 105, 0.45)',
    anchorDot: '#059669',
  };
}

export function worldToScreen(
  wx: number,
  wy: number,
  width: number,
  height: number,
  viewport: Viewport,
  padding: CanvasPadding = DEFAULT_PADDING,
): ScreenPoint {
  const plotW = Math.max(1, width - padding.left - padding.right);
  const plotH = Math.max(1, height - padding.top - padding.bottom);

  const sx =
    padding.left + ((wx - viewport.xMin) / (viewport.xMax - viewport.xMin)) * plotW;
  const sy =
    padding.top + ((viewport.yMax - wy) / (viewport.yMax - viewport.yMin)) * plotH;

  return { sx, sy };
}

export function screenToWorld(
  sx: number,
  sy: number,
  width: number,
  height: number,
  viewport: Viewport,
  padding: CanvasPadding = DEFAULT_PADDING,
): WorldPoint {
  const plotW = Math.max(1, width - padding.left - padding.right);
  const plotH = Math.max(1, height - padding.top - padding.bottom);

  const wx =
    viewport.xMin + ((sx - padding.left) / plotW) * (viewport.xMax - viewport.xMin);
  const wy =
    viewport.yMax - ((sy - padding.top) / plotH) * (viewport.yMax - viewport.yMin);

  return { wx, wy };
}

function niceStep(range: number, targetTicks: number): number {
  const rough = range / Math.max(2, targetTicks);
  const mag = 10 ** Math.floor(Math.log10(rough));
  const norm = rough / mag;
  if (norm < 1.5) return 1 * mag;
  if (norm < 3) return 2 * mag;
  if (norm < 7) return 5 * mag;
  return 10 * mag;
}

function formatNumberTick(value: number): string {
  if (Math.abs(value) < 1e-9) return '0';
  if (Math.abs(value - Math.round(value)) < 1e-6) return String(Math.round(value));
  return Number(value.toFixed(2)).toString();
}

function formatPiTick(multipleOfHalfPi: number): string {
  if (multipleOfHalfPi === 0) return '0';
  const sign = multipleOfHalfPi < 0 ? '-' : '';
  const abs = Math.abs(multipleOfHalfPi);
  if (abs === 1) return `${sign}π/2`;
  if (abs === 2) return `${sign}π`;
  if (abs % 2 === 0) return `${sign}${abs / 2}π`;
  return `${sign}${abs}π/2`;
}

export interface GridDrawOptions {
  piXAxis?: boolean;
  padding?: CanvasPadding;
}

/**
 * Draws background fill, coordinate gridlines, main x/y axes, and readable tick labels.
 */
export function drawCoordinateGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  viewport: Viewport,
  palette: CanvasPalette,
  options: GridDrawOptions = {},
): void {
  const padding = options.padding ?? DEFAULT_PADDING;
  const plotLeft = padding.left;
  const plotRight = width - padding.right;
  const plotTop = padding.top;
  const plotBottom = height - padding.bottom;

  // Clear background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

  // Vertical gridlines + X ticks
  const xTicks: Array<{ value: number; label: string }> = [];
  if (options.piXAxis) {
    const halfPi = Math.PI / 2;
    const minK = Math.ceil(viewport.xMin / halfPi);
    const maxK = Math.floor(viewport.xMax / halfPi);
    const stepK = maxK - minK > 9 ? 2 : 1;
    for (let k = minK; k <= maxK; k += 1) {
      if (k % stepK !== 0) continue;
      xTicks.push({ value: k * halfPi, label: formatPiTick(k) });
    }
  } else {
    const stepX = niceStep(viewport.xMax - viewport.xMin, width < 420 ? 5 : 8);
    const startX = Math.ceil(viewport.xMin / stepX) * stepX;
    for (let x = startX; x <= viewport.xMax + stepX * 0.001; x += stepX) {
      xTicks.push({ value: x, label: formatNumberTick(x) });
    }
  }

  ctx.strokeStyle = palette.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const tick of xTicks) {
    const { sx } = worldToScreen(tick.value, 0, width, height, viewport, padding);
    if (sx < plotLeft - 0.5 || sx > plotRight + 0.5) continue;
    ctx.moveTo(sx, plotTop);
    ctx.lineTo(sx, plotBottom);
  }

  // Horizontal gridlines + Y ticks
  const stepY = niceStep(viewport.yMax - viewport.yMin, height < 280 ? 4 : 6);
  const startY = Math.ceil(viewport.yMin / stepY) * stepY;
  const yTicks: Array<{ value: number; label: string }> = [];
  for (let y = startY; y <= viewport.yMax + stepY * 0.001; y += stepY) {
    yTicks.push({ value: y, label: formatNumberTick(y) });
  }

  for (const tick of yTicks) {
    const { sy } = worldToScreen(0, tick.value, width, height, viewport, padding);
    if (sy < plotTop - 0.5 || sy > plotBottom + 0.5) continue;
    ctx.moveTo(plotLeft, sy);
    ctx.lineTo(plotRight, sy);
  }
  ctx.stroke();

  // Main axes (x = 0 and y = 0 if inside viewport)
  const origin = worldToScreen(0, 0, width, height, viewport, padding);
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  if (origin.sy >= plotTop && origin.sy <= plotBottom) {
    ctx.moveTo(plotLeft, origin.sy);
    ctx.lineTo(plotRight, origin.sy);
  }
  if (origin.sx >= plotLeft && origin.sx <= plotRight) {
    ctx.moveTo(origin.sx, plotTop);
    ctx.lineTo(origin.sx, plotBottom);
  }
  ctx.stroke();

  // Subtle plot border
  ctx.strokeStyle = palette.grid;
  ctx.lineWidth = 1;
  ctx.strokeRect(plotLeft, plotTop, plotRight - plotLeft, plotBottom - plotTop);

  // Axis tick labels
  ctx.fillStyle = palette.tickText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const tick of xTicks) {
    const { sx } = worldToScreen(tick.value, 0, width, height, viewport, padding);
    if (sx < plotLeft + 6 || sx > plotRight - 6) continue;
    ctx.fillText(tick.label, sx, plotBottom + 8);
  }

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const tick of yTicks) {
    const { sy } = worldToScreen(0, tick.value, width, height, viewport, padding);
    if (sy < plotTop + 4 || sy > plotBottom - 4) continue;
    ctx.fillText(tick.label, plotLeft - 8, sy);
  }

  ctx.restore();
}
