import { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Pause, Play, Plus, Sparkles } from 'lucide-react';
import { RIEMANN_PRESETS } from '../../data/sandboxFunctions';
import { useCanvasSize } from '../../hooks/useCanvasSize';
import type { RiemannRule } from '../../types/sandbox';
import type { ThemeMode } from '../../types/storage';
import {
  DEFAULT_PADDING,
  drawCoordinateGrid,
  getCanvasPalette,
  screenToWorld,
  worldToScreen,
  type Viewport,
} from '../../utils/canvasCoords';
import { computeRiemannSum } from '../../utils/mathEval';
import { MathFormula } from '../common/MathFormula';

interface RiemannCanvasProps {
  theme: ThemeMode;
}

const RULE_OPTIONS: readonly { id: RiemannRule; label: string; hint: string }[] = [
  { id: 'left', label: '左端点', hint: '取每段左端函数值' },
  { id: 'midpoint', label: '中点法', hint: '取每段中点，误差收敛最快' },
  { id: 'right', label: '右端点', hint: '取每段右端函数值' },
];

const QUICK_N_PRESETS = [4, 10, 25, 60, 100] as const;

export function RiemannCanvas({ theme }: RiemannCanvasProps) {
  const [presetId, setPresetId] = useState<string>(RIEMANN_PRESETS[0].id);
  const [n, setN] = useState<number>(8);
  const [rule, setRule] = useState<RiemannRule>('midpoint');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { containerRef, width, height, dpr } = useCanvasSize<HTMLDivElement>();

  const preset = useMemo(
    () =>
      RIEMANN_PRESETS.find((item) => item.id === presetId) ?? RIEMANN_PRESETS[0],
    [presetId],
  );

  const result = useMemo(
    () => computeRiemannSum(preset, n, rule),
    [preset, n, rule],
  );

  const viewport = useMemo<Viewport>(() => {
    const [a, b] = preset.domain;
    const marginX = (b - a) * 0.1;
    return {
      xMin: a - marginX,
      xMax: b + marginX,
      yMin: preset.yRange[0],
      yMax: preset.yRange[1],
    };
  }, [preset]);

  // Convergence animation loop
  useEffect(() => {
    if (!isPlaying) {
      return;
    }
    const timer = window.setInterval(() => {
      setN((prev) => {
        if (prev >= 100) {
          setIsPlaying(false);
          return 100;
        }
        const step = prev < 12 ? 1 : prev < 30 ? 2 : prev < 60 ? 4 : 6;
        return Math.min(100, prev + step);
      });
    }, 180);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  // Clear hovered index if n shrinks below it
  useEffect(() => {
    if (hoveredIndex !== null && hoveredIndex >= result.rects.length) {
      setHoveredIndex(null);
    }
  }, [hoveredIndex, result.rects.length]);

  // Canvas 2D rendering pipeline
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const palette = getCanvasPalette(theme);
    const padding = DEFAULT_PADDING;
    const isPiDomain = preset.id === 'sin-arch';

    drawCoordinateGrid(ctx, width, height, viewport, palette, {
      piXAxis: isPiDomain,
      padding,
    });

    const plotLeft = padding.left;
    const plotTop = padding.top;
    const plotW = width - padding.left - padding.right;
    const plotH = height - padding.top - padding.bottom;

    ctx.save();
    ctx.beginPath();
    ctx.rect(plotLeft, plotTop, plotW, plotH);
    ctx.clip();

    const zeroY = worldToScreen(0, 0, width, height, viewport, padding).sy;

    // 1. Draw Riemann rectangles
    for (const rect of result.rects) {
      const p0 = worldToScreen(rect.x0, rect.height, width, height, viewport, padding);
      const p1 = worldToScreen(rect.x1, 0, width, height, viewport, padding);
      const rx = p0.sx;
      const rw = Math.max(0.75, p1.sx - p0.sx);
      const ry = Math.min(p0.sy, zeroY);
      const rh = Math.abs(zeroY - p0.sy);

      const isHovered = hoveredIndex === rect.index;
      const isPositive = rect.height >= 0;

      ctx.fillStyle = isHovered
        ? palette.rectHoverFill
        : isPositive
          ? palette.rectPosFill
          : palette.rectNegFill;
      ctx.fillRect(rx, ry, rw, rh);

      if (n <= 40 || isHovered) {
        ctx.strokeStyle = isPositive
          ? palette.rectPosStroke
          : palette.rectNegStroke;
        ctx.lineWidth = isHovered ? 1.8 : n <= 20 ? 1.2 : 0.7;
        ctx.strokeRect(rx, ry, rw, rh);
      }
    }

    // 2. Draw smooth continuous target function curve y = f(x)
    ctx.strokeStyle = palette.curveExact;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();

    const samples = Math.max(180, Math.round(plotW * 0.8));
    let started = false;
    for (let i = 0; i <= samples; i += 1) {
      const wx = viewport.xMin + (i / samples) * (viewport.xMax - viewport.xMin);
      const wy = preset.evaluate(wx);
      if (!Number.isFinite(wy)) {
        started = false;
        continue;
      }
      const { sx, sy } = worldToScreen(wx, wy, width, height, viewport, padding);
      if (!started) {
        ctx.moveTo(sx, sy);
        started = true;
      } else {
        ctx.lineTo(sx, sy);
      }
    }
    ctx.stroke();

    // 3. Highlight interval boundary lines [a, b]
    const [a, b] = preset.domain;
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = palette.probeLine;
    ctx.lineWidth = 1;
    for (const bound of [a, b]) {
      const { sx } = worldToScreen(bound, 0, width, height, viewport, padding);
      ctx.beginPath();
      ctx.moveTo(sx, plotTop);
      ctx.lineTo(sx, plotTop + plotH);
      ctx.stroke();
    }
    ctx.restore();

    // 4. Draw sample dots on top of curve when n <= 30 (or hovered bar)
    for (const rect of result.rects) {
      const isHovered = hoveredIndex === rect.index;
      if (n > 30 && !isHovered) {
        continue;
      }
      const pt = worldToScreen(
        rect.sampleX,
        rect.height,
        width,
        height,
        viewport,
        padding,
      );
      ctx.beginPath();
      ctx.arc(pt.sx, pt.sy, isHovered ? 4.5 : n <= 15 ? 3.4 : 2.3, 0, Math.PI * 2);
      ctx.fillStyle = palette.sampleDot;
      ctx.fill();
      ctx.strokeStyle = palette.bg;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    ctx.restore();
  }, [width, height, dpr, theme, preset, viewport, result, n, hoveredIndex]);

  const handlePointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const bounds = canvas.getBoundingClientRect();
    const sx = clientX - bounds.left;
    const sy = clientY - bounds.top;
    const { wx } = screenToWorld(sx, sy, width, height, viewport, DEFAULT_PADDING);
    const [a, b] = preset.domain;
    if (wx < a || wx > b) {
      setHoveredIndex(null);
      return;
    }
    const idx = Math.min(
      result.rects.length - 1,
      Math.max(0, Math.floor((wx - a) / result.deltaX)),
    );
    setHoveredIndex(idx);
  };

  const hoveredRect =
    hoveredIndex !== null ? result.rects[hoveredIndex] ?? null : null;

  const accuracyRatio =
    result.relErrorPercent !== null
      ? Math.max(0, Math.min(100, 100 - result.relErrorPercent))
      : 100;

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      {/* Left: Canvas Stage */}
      <div className="space-y-3 lg:col-span-7">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
          {/* Header Legend */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="math-scroll-x py-0.5 text-sm text-slate-900 dark:text-slate-100">
              <MathFormula tex={preset.formulaTex} />
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-indigo-500/50 ring-1 ring-indigo-500" />
                正面积
              </span>
              {preset.id === 'signed-quad' && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-rose-500/45 ring-1 ring-rose-500" />
                  负面积
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 rounded-full bg-sky-500" />
                原函数曲线
              </span>
            </div>
          </div>

          {/* Responsive HiDPI Canvas Container */}
          <div
            ref={containerRef}
            className="relative h-72 w-full overflow-hidden rounded-xl border border-[var(--border-subtle)] sm:h-88"
          >
            <canvas
              ref={canvasRef}
              onPointerMove={(e) => handlePointer(e.clientX, e.clientY)}
              onPointerDown={(e) => handlePointer(e.clientX, e.clientY)}
              onPointerLeave={() => setHoveredIndex(null)}
              className="block h-full w-full touch-none cursor-crosshair"
            />
          </div>

          {/* Interactive Bar Inspector Strip */}
          <div className="mt-3 flex min-h-8 flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300">
            {hoveredRect ? (
              <>
                <span className="font-medium">
                  第 <strong className="font-mono">{hoveredRect.index + 1}</strong> 矩形：
                  <span className="font-mono">
                    [{hoveredRect.x0.toFixed(2)}, {hoveredRect.x1.toFixed(2)}]
                  </span>
                </span>
                <span className="font-mono">
                  f({hoveredRect.sampleX.toFixed(2)}) = {hoveredRect.height.toFixed(3)} · 面积{' '}
                  {hoveredRect.area >= 0 ? '+' : ''}
                  {hoveredRect.area.toFixed(4)}
                </span>
              </>
            ) : (
              <span className="text-slate-400 dark:text-slate-500">
                在画布上移动指针或拖动手指，可查看任意单个矩形的采样点与面积贡献
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Right: Controls & Real-time Readout */}
      <div className="space-y-4 lg:col-span-5">
        {/* Controls Card */}
        <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
          {/* Function Selector */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              1. 选择被积函数
            </label>
            <div className="grid grid-cols-3 gap-2">
              {RIEMANN_PRESETS.map((item) => {
                const active = item.id === preset.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setPresetId(item.id);
                      setHoveredIndex(null);
                    }}
                    className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'border-indigo-500 bg-indigo-600 text-white shadow-xs'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-700 hover:border-indigo-400 dark:text-slate-200'
                    }`}
                  >
                    {item.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sampling Rule */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              2. 切换采样端点规则
            </label>
            <div className="grid grid-cols-3 gap-2">
              {RULE_OPTIONS.map((opt) => {
                const active = rule === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRule(opt.id)}
                    className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'border-indigo-500 bg-indigo-500/12 text-indigo-700 ring-1 ring-indigo-500/30 dark:text-indigo-300'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Partition Slider n */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="riemann-n-slider"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                <span>3. 分割矩形数</span>
                <MathFormula tex={String.raw`n`} />
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="减少分割数"
                  onClick={() => {
                    setIsPlaying(false);
                    setN((v) => Math.max(1, v - 1));
                  }}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-600 hover:border-indigo-400 dark:text-slate-300 cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-12 rounded-lg bg-indigo-50 px-2.5 py-1 text-center font-mono text-sm font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                  {n}
                </span>
                <button
                  type="button"
                  aria-label="增加分割数"
                  onClick={() => {
                    setIsPlaying(false);
                    setN((v) => Math.min(100, v + 1));
                  }}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-600 hover:border-indigo-400 dark:text-slate-300 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <input
              id="riemann-n-slider"
              type="range"
              min={1}
              max={100}
              step={1}
              value={n}
              onChange={(e) => {
                setIsPlaying(false);
                setN(Number(e.target.value));
              }}
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-indigo-600 dark:bg-slate-700 dark:accent-indigo-400"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {QUICK_N_PRESETS.map((presetN) => (
                  <button
                    key={presetN}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setN(presetN);
                    }}
                    className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-medium transition cursor-pointer ${
                      n === presetN
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'bg-[var(--bg-canvas)] text-slate-500 hover:text-slate-900 dark:text-slate-400'
                    }`}
                  >
                    n={presetN}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!isPlaying && n >= 100) {
                    setN(1);
                  }
                  setIsPlaying((p) => !p);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 cursor-pointer"
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    <span>暂停演示</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    <span>演示收敛</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Real-time Numerical Readout Card */}
        <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
              <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <span>近似面积</span>
                <MathFormula tex={String.raw`S_n`} />
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                {result.approxArea.toFixed(5)}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
              <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <span>精确积分</span>
                <MathFormula tex={String.raw`I`} />
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {result.exactArea.toFixed(5)}
              </div>
            </div>
          </div>

          {/* Error Meter */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
                <span>绝对误差</span>
                <MathFormula tex={String.raw`|S_n - I|`} />
              </span>
              <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {result.absError.toFixed(5)}
                {result.relErrorPercent !== null && (
                  <span className="ml-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    ({result.relErrorPercent.toFixed(2)}%)
                  </span>
                )}
              </span>
            </div>

            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-150"
                style={{ width: `${accuracyRatio}%` }}
              />
            </div>

            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1">
                <span>步长</span>
                <MathFormula tex={String.raw`\Delta x = ${result.deltaX.toFixed(4)}`} />
              </span>
              <span>贴合度 {accuracyRatio.toFixed(2)}%</span>
            </div>
          </div>

          {/* Intuition Takeaway */}
          <div className="flex items-start gap-2 rounded-xl border border-indigo-500/20 bg-indigo-500/6 px-3.5 py-2.5 text-xs leading-6 text-slate-700 dark:bg-indigo-500/10 dark:text-slate-300">
            <Sparkles className="mt-1 h-3.5 w-3.5 shrink-0 text-indigo-500" />
            <p>
              {rule === 'midpoint' ? (
                <>
                  中点法让每个矩形顶部的多出与少算部分近似抵消，误差阶达到{' '}
                  <MathFormula tex={String.raw`O(1/n^2)`} />
                  ，收敛速度远超左右端点法！
                </>
              ) : (
                <>
                  当 <MathFormula tex={String.raw`n \to \infty`} /> 且{' '}
                  <MathFormula tex={String.raw`\Delta x \to 0`} />{' '}
                  时，无论左端点还是右端点，黎曼和都以{' '}
                  <MathFormula tex={String.raw`O(1/n)`} />{' '}
                  收敛到同一个精确积分值（可切到「中点法」对比误差跳水）。
                </>
              )}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
