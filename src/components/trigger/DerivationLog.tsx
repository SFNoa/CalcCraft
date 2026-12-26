import { CheckCircle2, Clock, Lock, Sparkles } from 'lucide-react';
import type { RichTextSegment } from '../../types/math';
import type { TriggerProblem } from '../../types/trigger';
import { MathFormula } from '../common/MathFormula';
import { RichMathText } from '../common/RichMathText';

export interface UnlockedDerivation {
  stepId: string;
  stepTitle: string;
  resultTex: string;
  explanation: readonly RichTextSegment[];
}

interface DerivationLogProps {
  problem: TriggerProblem;
  unlockedSteps: readonly UnlockedDerivation[];
  activeStepIndex: number;
  isCompleted: boolean;
}

export function DerivationLog({
  problem,
  unlockedSteps,
  activeStepIndex,
  isCompleted,
}: DerivationLogProps) {
  const unlockedById = new Map(
    unlockedSteps.map((entry) => [entry.stepId, entry]),
  );

  return (
    <aside className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3.5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-indigo-500" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            推导步骤时间线
          </h3>
        </div>
        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
          {unlockedSteps.length} / {problem.steps.length}
        </span>
      </div>

      <ol className="mt-4 space-y-4">
        {problem.steps.map((step, idx) => {
          const unlocked = unlockedById.get(step.id);
          const isCurrent = !isCompleted && idx === activeStepIndex;

          return (
            <li key={step.id} className="relative flex gap-3">
              {/* Vertical connector line */}
              {idx < problem.steps.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`absolute top-7 left-3 -bottom-4 w-px ${
                    unlocked
                      ? 'bg-emerald-400/60 dark:bg-emerald-500/40'
                      : 'bg-[var(--border-subtle)]'
                  }`}
                />
              )}

              {/* Step status indicator */}
              <div className="relative z-10 mt-0.5 shrink-0">
                {unlocked ? (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white shadow-2xs dark:bg-emerald-500">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </span>
                ) : isCurrent ? (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300">
                    <Clock className="h-3 w-3" />
                  </span>
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-slate-400">
                    <Lock className="h-3 w-3" />
                  </span>
                )}
              </div>

              {/* Step body */}
              <div className="min-w-0 flex-1 pb-1">
                <p
                  className={`text-xs font-semibold ${
                    unlocked
                      ? 'text-slate-900 dark:text-slate-100'
                      : isCurrent
                        ? 'text-indigo-700 dark:text-indigo-300'
                        : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {step.stepTitle}
                </p>

                {unlocked ? (
                  <div className="mt-2 space-y-2">
                    <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-3 py-2 text-slate-900 dark:bg-emerald-500/12 dark:text-slate-100">
                      <MathFormula
                        tex={unlocked.resultTex}
                        block
                        ariaLabel={step.stepTitle}
                      />
                    </div>
                    {unlocked.explanation.length > 0 && (
                      <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">
                        <RichMathText segments={unlocked.explanation} />
                      </p>
                    )}
                  </div>
                ) : isCurrent ? (
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    请在左侧选择正确的下一步操作以解锁本步推导…
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                    完成前序决策后自动解锁
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {isCompleted && (
        <div className="mt-4 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          全链路推导已完整解锁，考场遇到同类信号词可直接复现此路径。
        </div>
      )}
    </aside>
  );
}
