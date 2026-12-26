import { useState } from 'react';
import { BarChart2, TrendingUp } from 'lucide-react';
import type { ThemeMode } from '../../types/storage';
import { RiemannCanvas } from './RiemannCanvas';
import { TaylorCanvas } from './TaylorCanvas';

type SandboxTab = 'riemann' | 'taylor';

interface SandboxViewProps {
  theme: ThemeMode;
}

export function SandboxView({ theme }: SandboxViewProps) {
  const [activeLab, setActiveLab] = useState<SandboxTab>('riemann');

  return (
    <div className="space-y-5">
      {/* Lab Switch Header */}
      <section className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1">
          <button
            type="button"
            onClick={() => setActiveLab('riemann')}
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition sm:flex-initial cursor-pointer ${
              activeLab === 'riemann'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <BarChart2 className="h-3.5 w-3.5" />
            <span>(A) 定积分黎曼和</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveLab('taylor')}
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition sm:flex-initial cursor-pointer ${
              activeLab === 'taylor'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5" />
            <span>(B) 泰勒多项式逼近</span>
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          {activeLab === 'riemann'
            ? '拖动分割数 n 与端点规则，直观感受“化曲为直、以直代曲”的极限收敛'
            : '拖动展开阶数 N，直观感受局部高阶导数信息如何让多项式贴合原函数'}
        </p>
      </section>

      {activeLab === 'riemann' ? (
        <RiemannCanvas theme={theme} />
      ) : (
        <TaylorCanvas theme={theme} />
      )}
    </div>
  );
}
