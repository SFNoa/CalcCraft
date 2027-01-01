import { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, Minus, Pause, Play, Plus, Sparkles } from 'lucide-react';
import { TAYLOR_PRESETS } from '../../data/sandboxFunctions';
import { useCanvasSize } from '../../hooks/useCanvasSize';
import type { TaylorTargetId } from '../../types/sandbox';
import type { ThemeMode } from '../../types/storage';
import {
  DEFAULT_PADDING,
  drawCoordinateGrid,
  getCanvasPalette,
  screenToWorld,
  worldToScreen,
  type Viewport,
} from '../../utils/canvasCoords';
import { MathFormula, scrollFormula } from '../common/MathFormula';

interface TaylorCanvasProps {
  theme: ThemeMode;
}

export function TaylorCanvas({ theme }: TaylorCanvasProps) {
  const [targetId, setTargetId] = useState<TaylorTargetId>('sin');
  const [order, setOrder] = useState<number>(3);
  const [showErrorBand, setShowErrorBand] = useState<boolean>(true);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [probeX, setProbeX] = useState<number | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { containerRef, width, height, dpr } = useCanvasSize<HTMLDivElement>();

  const preset = useMemo(
    () =>
      TAYLOR_PRESETS.find((item) => item.id === targetId) ?? TAYLOR_PRESETS[0],
    [targetId],
  );

  // Clamp order when switching targets (sin maxOrder=13, exp maxOrder=9)
  const safeOrder = Math.min(order, preset.maxOrder);

  const viewport = useMemo<Viewport>(
    () => ({
      xMin: preset.xRange[0],
      xMax: preset.xRange[1],
      yMin: preset.yRange[0],
      yMax: preset.yRange[1],
    }),
    [preset],
  );

  const polyTex = useMemo(
    () => preset.buildPolyTex(safeOrder),
    [preset, safeOrder],
  );

  // Step-by-step order animation
  useEffect(() => {
    if (!isPlaying) {
      return;
    }
    const timer = window.setInterval(() => {
      setOrder((prev) => {
        if (prev >= preset.maxOrder) {
          setIsPlaying(false);
          return preset.maxOrder;
        }
        // For sin(x), step odd orders smoothly after 0 -> 1 so every frame visibly hugs further
        if (preset.id === 'sin') {
          if (prev === 0) return 1;
          return Math.min(preset.maxOrder, prev % 2 === 0 ? prev + 1 : prev + 2);
        }
        return Math.min(preset.maxOrder, prev + 1);
      });
    }, 680);
    return () => window.clearInterval(timer);
  }, [isPlaying, preset]);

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

    drawCoordinateGrid(ctx, width, height, viewport, palette, {
      piXAxis: preset.id === 'sin',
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

    const samples = Math.max(240, Math.round(plotW * 0.9));
    const clampY = (y: number) => {
      const span = viewport.yMax - viewport.yMin;
      return Math.max(viewport.yMin - span * 0.5, Math.min(viewport.yMax + span * 0.5, y));
    };

    // 1. Optional error shading band between f(x) and P_N(x)
    if (showErrorBand) {
      ctx.fillStyle = palette.errorBand;
      ctx.beginPath();
      for (let i = 0; i <= samples; i += 1) {
        const wx = viewport.xMin + (i / samples) * (viewport.xMax - viewport.xMin);
        const wy = clampY(preset.evaluateExact(wx));
        const { sx, sy } = worldToScreen(wx, wy, width, height, viewport, padding);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      for (let i = samples; i >= 0; i -= 1) {
        const wx = viewport.xMin + (i / samples) * (viewport.xMax - viewport.xMin);
        const wy = clampY(preset.evaluatePoly(wx, safeOrder));
        const { sx, sy } = worldToScreen(wx, wy, width, height, viewport, padding);
        ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();
    }

    // 2. Target exact function f(x) (dashed reference curve)
    ctx.save();
    ctx.strokeStyle = palette.curveExact;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    let startedExact = false;
    for (let i = 0; i <= samples; i += 1) {
      const wx = viewport.xMin + (i / samples) * (viewport.xMax - viewport.xMin);
      const wy = preset.evaluateExact(wx);
      if (!Number.isFinite(wy)) {
        startedExact = false;
        continue;
      }
      const { sx, sy } = worldToScreen(wx, wy, width, height, viewport, padding);
      if (!startedExact) {
        ctx.moveTo(sx, sy);
        startedExact = true;
      } else {
        ctx.lineTo(sx, sy);
      }
    }
    ctx.stroke();
    ctx.restore();

    // 1.5 Optional finite convergence-radius highlight band & dashed boundary lines (e.g. arctan x, R = 1)
    if (
      typeof preset.convergenceRadius === 'number' &&
      preset.convergenceRadius > 0
    ) {
      const r = preset.convergenceRadius;
      const leftPt = worldToScreen(-r, 0, width, height, viewport, padding);
      const rightPt = worldToScreen(r, 0, width, height, viewport, padding);
      ctx.save();
      ctx.fillStyle =
        theme === 'dark'
          ? 'rgba(16, 185, 129, 0.06)'
          : 'rgba(16, 185, 129, 0.055)';
      ctx.fillRect(
        leftPt.sx,
        plotTop,
        Math.max(0, rightPt.sx - leftPt.sx),
        plotH,
      );

      ctx.strokeStyle =
        theme === 'dark'
          ? 'rgba(245, 158, 11, 0.55)'
          : 'rgba(217, 119, 6, 0.5)';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([5, 4]);
      for (const sx of [leftPt.sx, rightPt.sx]) {
        ctx.beginPath();
        ctx.moveTo(sx, plotTop);
        ctx.lineTo(sx, plotTop + plotH);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle =
        theme === 'dark'
          ? 'rgba(251, 191, 36, 0.9)'
          : 'rgba(180, 83, 9, 0.88)';
      ctx.textAlign = 'center';
      ctx.fillText(`x=-${r}`, leftPt.sx, plotTop + 14);
      ctx.fillText(`x=+${r}`, rightPt.sx, plotTop + 14);
      ctx.restore();
    }

    // 3. Taylor polynomial P_N(x) (vibrant solid curve)
    ctx.strokeStyle = palette.curveApprox;
    ctx.lineWidth = 2.8;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    let startedPoly = false;
    const yBoundPadding = (viewport.yMax - viewport.yMin) * 4;
    for (let i = 0; i <= samples; i += 1) {
      const wx = viewport.xMin + (i / samples) * (viewport.xMax - viewport.xMin);
      const wy = preset.evaluatePoly(wx, safeOrder);
      if (
        !Number.isFinite(wy) ||
        wy < viewport.yMin - yBoundPadding ||
        wy > viewport.yMax + yBoundPadding
      ) {
        startedPoly = false;
        continue;
      }
      const { sx, sy } = worldToScreen(wx, wy, width, height, viewport, padding);
      if (!startedPoly) {
        ctx.moveTo(sx, sy);
        startedPoly = true;
      } else {
        ctx.lineTo(sx, sy);
      }
    }
    ctx.stroke();

    // 4. Expansion center anchor at x_0 = 0
    const anchor = worldToScreen(
      0,
      preset.evaluateExact(0),
      width,
      height,
      viewport,
      padding,
    );
    ctx.beginPath();
    ctx.arc(anchor.sx, anchor.sy, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = palette.anchorDot;
    ctx.fill();
    ctx.strokeStyle = palette.bg;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 5. Interactive vertical probe at probeX
    if (probeX !== null && probeX >= viewport.xMin && probeX <= viewport.xMax) {
      const exactY = preset.evaluateExact(probeX);
      const polyY = preset.evaluatePoly(probeX, safeOrder);
      const pExact = worldToScreen(probeX, exactY, width, height, viewport, padding);
      const pPoly = worldToScreen(probeX, polyY, width, height, viewport, padding);

      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = palette.probeLine;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(pExact.sx, plotTop);
      ctx.lineTo(pExact.sx, plotTop + plotH);
      ctx.stroke();
      ctx.restore();

      for (const [pt, fill] of [
        [pExact, palette.curveExact],
        [pPoly, palette.curveApprox],
      ] as const) {
        if (pt.sy >= plotTop - 8 && pt.sy <= plotTop + plotH + 8) {
          ctx.beginPath();
          ctx.arc(pt.sx, pt.sy, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.strokeStyle = palette.bg;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }, [width, height, dpr, theme, preset, viewport, safeOrder, showErrorBand, probeX]);

  const handlePointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const bounds = canvas.getBoundingClientRect();
    const sx = clientX - bounds.left;
    const sy = clientY - bounds.top;
    const { wx } = screenToWorld(sx, sy, width, height, viewport, DEFAULT_PADDING);
    if (wx < viewport.xMin || wx > viewport.xMax) {
      setProbeX(null);
      return;
    }
    setProbeX(wx);
  };

  // Sample probe metrics (defaults to x = 2 or x = π/2 when not hovering)
  const displayX = probeX ?? (preset.id === 'sin' ? Math.PI : 2);
  const exactVal = preset.evaluateExact(displayX);
  const approxVal = preset.evaluatePoly(displayX, safeOrder);
  const pointError = Math.abs(exactVal - approxVal);
  const isEvenSinOrder = preset.id === 'sin' && safeOrder > 0 && safeOrder % 2 === 0;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Left: Canvas Stage */}
        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm text-slate-900 dark:text-slate-100">
                <MathFormula tex={preset.formulaTex} />
                <span className="text-xs text-slate-400">在</span>
                <MathFormula tex={String.raw`x_0 = 0`} />
                <span className="text-xs text-slate-400">处展开</span>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 border-t-2 border-dashed border-sky-500" />
                  原函数
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 rounded-full bg-indigo-500 dark:bg-violet-400" />
                  泰勒多项式
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  展开中心
                </span>
              </div>
            </div>

            <div
              ref={containerRef}
              className="relative h-72 w-full overflow-hidden rounded-xl border border-[var(--border-subtle)] sm:h-88"
            >
              <canvas
                ref={canvasRef}
                onPointerMove={(e) => handlePointer(e.clientX, e.clientY)}
                onPointerDown={(e) => handlePointer(e.clientX, e.clientY)}
                onPointerLeave={() => setProbeX(null)}
                className="block h-full w-full touch-none cursor-crosshair"
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300">
              <span>
                {probeX !== null ? '探针测点' : '默认测点'}：
                <strong className="ml-1 font-mono">
                  x = {displayX.toFixed(2)}
                </strong>
              </span>
              <span className="font-mono tabular-nums">
                精确 {exactVal.toFixed(4)} · 逼近 {approxVal.toFixed(4)} · 误差{' '}
                <strong
                  className={
                    pointError < 0.01
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }
                >
                  {pointError < 0.0001 ? pointError.toExponential(2) : pointError.toFixed(4)}
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* Right: Controls & Readouts */}
        <div className="space-y-4 lg:col-span-5">
          <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
            {/* Function Target Switch */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                1. 选择目标函数
              </label>
              <div className="grid grid-cols-3 gap-2">
                {TAYLOR_PRESETS.map((item) => {
                  const active = item.id === preset.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onKeyDown={scrollFormula}
                      onClick={() => {
                        setIsPlaying(false);
                        setTargetId(item.id);
                        setOrder((prev) => Math.min(prev, item.maxOrder));
                        setProbeX(null);
                      }}
                      className={`flex items-center justify-center rounded-xl border px-2 py-2 text-xs font-semibold transition sm:px-3 sm:py-2.5 sm:text-sm cursor-pointer ${
                        active
                          ? 'border-indigo-500 bg-indigo-600 text-white shadow-xs'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-700 hover:border-indigo-400 dark:text-slate-200'
                      }`}
                    >
                      <MathFormula tex={item.formulaTex} />
                    </button>
                  );
                })}
              </div>
              {preset.intuitionTip && (
                <p className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
                  {preset.intuitionTip}
                </p>
              )}
            </div>

            {/* Order Slider */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="taylor-order-slider"
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  <span>2. 展开阶数</span>
                  <MathFormula tex={String.raw`N`} />
                </label>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="降低展开阶数"
                    onClick={() => {
                      setIsPlaying(false);
                      setOrder((v) => Math.max(0, v - 1));
                    }}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-600 hover:border-indigo-400 dark:text-slate-300 cursor-pointer"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-12 rounded-lg bg-indigo-50 px-2.5 py-1 text-center font-mono text-sm font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                    {safeOrder} 阶
                  </span>
                  <button
                    type="button"
                    aria-label="提高展开阶数"
                    onClick={() => {
                      setIsPlaying(false);
                      setOrder((v) => Math.min(preset.maxOrder, v + 1));
                    }}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-600 hover:border-indigo-400 dark:text-slate-300 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <input
                id="taylor-order-slider"
                type="range"
                min={0}
                max={preset.maxOrder}
                step={1}
                value={safeOrder}
                onChange={(e) => {
                  setIsPlaying(false);
                  setOrder(Number(e.target.value));
                }}
                className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-indigo-600 dark:bg-slate-700 dark:accent-indigo-400"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowErrorBand((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                    showErrorBand
                      ? 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {showErrorBand ? (
                    <Eye className="h-3.5 w-3.5" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" />
                  )}
                  <span>误差阴影带：{showErrorBand ? '开' : '关'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!isPlaying && safeOrder >= preset.maxOrder) {
                      setOrder(0);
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
                      <span>逐阶贴合</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>

          {/* Intuition Card */}
          <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 text-center">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  测点 <MathFormula tex={String.raw`x`} />
                </div>
                <div className="mt-1 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {displayX.toFixed(2)}
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 text-center">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  精确 <MathFormula tex={String.raw`f(x)`} />
                </div>
                <div className="mt-1 font-mono text-sm font-bold tabular-nums text-sky-600 dark:text-sky-400">
                  {exactVal.toFixed(3)}
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 text-center">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  多项式 <MathFormula tex={String.raw`P_N`} />
                </div>
                <div className="mt-1 font-mono text-sm font-bold tabular-nums text-indigo-600 dark:text-violet-400">
                  {approxVal.toFixed(3)}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-xl border border-indigo-500/20 bg-indigo-500/6 px-3.5 py-2.5 text-xs leading-6 text-slate-700 dark:bg-indigo-500/10 dark:text-slate-300">
              <Sparkles className="mt-1 h-3.5 w-3.5 shrink-0 text-indigo-500" />
              <p>
                {isEvenSinOrder ? (
                  <>
                    注意：<MathFormula tex={String.raw`\sin x`} /> 是奇函数，在{' '}
                    <MathFormula tex={String.raw`x = 0`} /> 处所有偶数阶导数均为{' '}
                    <MathFormula tex={String.raw`0`} />，所以{' '}
                    <MathFormula
                      tex={String.raw`P_{${safeOrder}}(x) \equiv P_{${safeOrder - 1}}(x)`}
                    />
                    ，再升一阶到奇数阶曲线才会继续向外贴合！
                  </>
                ) : preset.id === 'sin' ? (
                  <>
                    拖动阶数观察：多项式从原点切线 <MathFormula tex={String.raw`y = x`} />{' '}
                    起步，每增加一个奇次高阶项，贴合区间就向外“吞下”更多正弦波峰与波谷。
                  </>
                ) : (
                  <>
                    对于 <MathFormula tex={String.raw`e^x`} />，在{' '}
                    <MathFormula tex={String.raw`x < 0`} />{' '}
                    左侧奇数阶会向下翘、偶数阶会向上翘，而随着阶数升高，整条曲线迅速贴紧指数增长曲线。
                  </>
                )}
              </p>
            </div>
          </section>
        </div>
      </div>

      {/* Live Expanded Polynomial Formula Banner */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs sm:p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
            当前正在绘制的 {safeOrder} 阶麦克劳林多项式
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            在画布上移动指针可读取任意点瞬时截断误差
          </span>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 text-slate-900 dark:text-slate-100">
          <MathFormula tex={polyTex} block ariaLabel={`第 ${safeOrder} 阶泰勒多项式`} />
        </div>
      </section>
    </div>
  );
}
