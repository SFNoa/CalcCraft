import { useEffect, useState } from 'react';
import { Play, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  FORMULA_CATEGORIES,
  type FormulaItem,
} from '../../types/math';
import type { FormulaProgress } from '../../types/storage';
import {
  DEFAULT_WEIGHT,
  formatCardScheduleStatus,
  isDueForReview,
  isMasteredFormula,
  isWeakFormula,
} from '../../utils/weightedPicker';
import { MathFormula } from '../common/MathFormula';
import { RichMathText } from '../common/RichMathText';

interface MasteryDrawerProps {
  open: boolean;
  formulas: readonly FormulaItem[];
  itemsProgress: Record<string, FormulaProgress>;
  onClose: () => void;
  onPracticeFormula: (formulaId: string) => void;
  onOpenAddCustom: () => void;
  onDeleteCustomCard: (formulaId: string) => void;
  onResetProgress: () => void;
}

export function MasteryDrawer({
  open,
  formulas,
  itemsProgress,
  onClose,
  onPracticeFormula,
  onOpenAddCustom,
  onDeleteCustomCard,
  onResetProgress,
}: MasteryDrawerProps) {
  const [confirmingReset, setConfirmingReset] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmingReset(false);
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="公式熟练度矩阵"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              公式熟练度矩阵（共 {formulas.length} 题）
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              点击任意公式定向练习，或随时添加你自己的自定义公式卡片
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenAddCustom}
              className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-indigo-500 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>新增自定义卡片</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭矩阵面板"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {FORMULA_CATEGORIES.map((category) => {
            const group = formulas.filter((f) => f.category === category.id);
            const masteredCount = group.filter((f) =>
              isMasteredFormula(itemsProgress[f.id]),
            ).length;

            return (
              <section key={category.id} className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    {category.label}
                  </h3>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    已掌握 {masteredCount} / {group.length}
                  </span>
                </div>

                <div className="space-y-2">
                  {group.map((formula) => {
                    const stat = itemsProgress[formula.id];
                    const mastery = stat?.mastery ?? 0;
                    const weight = stat?.weight ?? DEFAULT_WEIGHT;
                    const attempts = stat?.attempts ?? 0;
                    const correct = stat?.correct ?? 0;
                    const mastered = isMasteredFormula(stat);
                    const weak = isWeakFormula(stat);

                    return (
                      <div
                        key={formula.id}
                        className="flex flex-col gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                mastered
                                  ? 'bg-emerald-500'
                                  : weak
                                    ? 'bg-amber-500'
                                    : 'bg-slate-300 dark:bg-slate-600'
                              }`}
                            />
                            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                              {formula.title}
                            </span>
                            {formula.isCustom && (
                              <span className="rounded bg-violet-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                                自定义
                              </span>
                            )}
                            <span className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              权重 ×{weight.toFixed(2)}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                isDueForReview(stat)
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                              }`}
                            >
                              {formatCardScheduleStatus(stat)}
                            </span>
                            {weak && (
                              <span className="rounded bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                错题待强化
                              </span>
                            )}
                            {attempts > 0 && (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                正确 {correct}/{attempts}
                              </span>
                            )}
                          </div>

                          <div className="math-scroll-x flex flex-wrap items-center gap-1.5 py-1 text-xs leading-6 text-slate-700 dark:text-slate-300">
                            {formula.promptTex ? (
                              <MathFormula tex={formula.promptTex} />
                            ) : formula.promptLead ? (
                              <RichMathText segments={formula.promptLead} />
                            ) : null}
                            <span className="text-slate-400">→</span>
                            {formula.answerSegments ? (
                              <RichMathText segments={formula.answerSegments} />
                            ) : (
                              <MathFormula tex={formula.answerTex} />
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                              <div
                                className={`h-full rounded-full ${
                                  mastered
                                    ? 'bg-emerald-500'
                                    : weak
                                      ? 'bg-amber-500'
                                      : 'bg-indigo-500'
                                }`}
                                style={{ width: `${mastery}%` }}
                              />
                            </div>
                            <span className="w-8 text-right font-mono text-xs text-slate-600 dark:text-slate-300">
                              {mastery}%
                            </span>
                          </div>

                          {formula.isCustom && (
                            <button
                              type="button"
                              aria-label={`删除自定义卡片 ${formula.title}`}
                              title="删除此自定义卡片"
                              onClick={() => onDeleteCustomCard(formula.id)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-rose-500/25 bg-rose-500/8 text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              onPracticeFormula(formula.id);
                              onClose();
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-500/20 dark:text-indigo-300 cursor-pointer"
                          >
                            <Play className="h-3 w-3" />
                            <span>练习</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        {/* Footer Reset Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-5 py-3.5">
          {!confirmingReset ? (
            <button
              type="button"
              onClick={() => setConfirmingReset(true)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-400 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>重置道场熟练度与连击（保留自定义卡片）</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-rose-600 dark:text-rose-400">
                确认清空全部公式熟练度？
              </span>
              <button
                type="button"
                onClick={() => {
                  onResetProgress();
                  setConfirmingReset(false);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>确认重置</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmingReset(false)}
                className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                取消
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white cursor-pointer"
          >
            返回练习
          </button>
        </div>
      </div>
    </div>
  );
}
