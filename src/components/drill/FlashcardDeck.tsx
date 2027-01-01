import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  Eye,
  HelpCircle,
  Lightbulb,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CONCEPT_CATEGORIES,
  FORMULA_CATEGORIES,
  type FormulaItem,
} from '../../types/math';
import type { FormulaProgress } from '../../types/storage';
import {
  computeNextSm2Schedule,
  DEFAULT_WEIGHT,
  formatCardScheduleStatus,
  formatReviewInterval,
  isDueForReview,
  isWeakFormula,
  type ReviewOutcome,
} from '../../utils/weightedPicker';
import { MathFormula } from '../common/MathFormula';
import { RichMathText } from '../common/RichMathText';

type FlashcardPhase = 'front' | 'revealed' | 'review_mnemonic';

interface FlashcardDeckProps {
  item: FormulaItem;
  progress: FormulaProgress | undefined;
  keyboardEnabled: boolean;
  onRate: (formulaId: string, outcome: ReviewOutcome) => void;
  onNext: () => void;
  nextLabel?: string;
}

/**
 * Note: Parent MUST pass a unique `key` per question round so every new card
 * mounts cleanly in `phase === 'front'` without flashing the previous answer.
 */
export function FlashcardDeck({
  item,
  progress,
  keyboardEnabled,
  onRate,
  onNext,
  nextLabel = '记住了，下一张',
}: FlashcardDeckProps) {
  const [phase, setPhase] = useState<FlashcardPhase>('front');
  const [lastOutcome, setLastOutcome] = useState<'wrong' | 'fuzzy' | null>(null);
  const ratedRef = useRef(false);
  const onNextRef = useRef(onNext);
  onNextRef.current = onNext;

  const categoryLabel =
    item.trickTopic ??
    FORMULA_CATEGORIES.find((cat) => cat.id === item.category)?.shortLabel ??
    CONCEPT_CATEGORIES.find((cat) => cat.id === item.category)?.shortLabel ??
    (item.category === 'exam_tricks' ? '秒杀技巧' : item.category);
  const mastery = progress?.mastery ?? 0;
  const weight = progress?.weight ?? DEFAULT_WEIGHT;
  const weak = isWeakFormula(progress);
  const dueNow = isDueForReview(progress);
  const scheduleStatusText = formatCardScheduleStatus(progress);

  const wrongIntervalLabel = formatReviewInterval(
    computeNextSm2Schedule(progress, 'wrong').intervalHours,
  );
  const fuzzyIntervalLabel = formatReviewInterval(
    computeNextSm2Schedule(progress, 'fuzzy').intervalHours,
  );
  const masteredIntervalLabel = formatReviewInterval(
    computeNextSm2Schedule(progress, 'mastered').intervalHours,
  );

  const handleRate = useCallback(
    (outcome: ReviewOutcome) => {
      if (phase !== 'revealed' || ratedRef.current) {
        return;
      }
      ratedRef.current = true;
      onRate(item.id, outcome);
      if (outcome === 'mastered') {
        onNextRef.current();
      } else {
        setLastOutcome(outcome);
        setPhase('review_mnemonic');
      }
    },
    [item.id, onRate, phase],
  );

  useEffect(() => {
    if (!keyboardEnabled) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.closest('summary, a, select') ||
          (target.closest('button') && (event.key === ' ' || event.key === 'Enter')) ||
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (phase === 'front') {
        if (event.key === ' ' || event.key === 'Enter') {
          event.preventDefault();
          setPhase('revealed');
        }
      } else if (phase === 'revealed') {
        if (event.key === '1') {
          event.preventDefault();
          handleRate('wrong');
        } else if (event.key === '2') {
          event.preventDefault();
          handleRate('fuzzy');
        } else if (event.key === '3') {
          event.preventDefault();
          handleRate('mastered');
        }
      } else if (phase === 'review_mnemonic') {
        if (event.key === ' ' || event.key === 'Enter') {
          event.preventDefault();
          onNextRef.current();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [keyboardEnabled, phase, handleRate]);

  return (
    <div className="cc-card cc-study rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs sm:p-6">
      {/* Header Meta */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
            {categoryLabel}
          </span>
          <span className="cc-question-title">
            {item.title}
          </span>
          {item.cardKind === 'spot_error' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/12 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
              <ShieldAlert className="h-3 w-3" />
              考场找茬
            </span>
          )}
          {item.cardKind === 'reflex' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/12 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
              <Sparkles className="h-3 w-3" />
              条件反射
            </span>
          )}
          {item.cardKind === 'concept' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-teal-500/12 px-2 py-0.5 text-[11px] font-semibold text-teal-700 dark:text-teal-300">
              <Lightbulb className="h-3 w-3" />
              基础定义
            </span>
          )}
          {item.isCustom && (
            <span className="rounded-full bg-violet-500/12 px-2 py-0.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
              自定义
            </span>
          )}
          {dueNow && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <Clock className="h-3 w-3" />
              SM-2 到期
            </span>
          )}
          {weak && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/12 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              <RotateCcw className="h-3 w-3" />
              强化 ×{weight.toFixed(1)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="hidden rounded-md bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[11px] sm:inline">
            {scheduleStatusText}
          </span>
          <span>熟练度</span>
          <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-indigo-500 transition-all duration-300"
              style={{ width: `${mastery}%` }}
            />
          </div>
          <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
            {mastery}%
          </span>
        </div>
      </div>

      {/* Flashcard Surface */}
      <div
        onClick={() => {
          if (phase === 'front') {
            setPhase('revealed');
          }
        }}
        className={`cc-prompt-stage mt-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-7 text-center transition sm:px-6 sm:py-9 ${
          phase === 'front'
            ? 'cursor-pointer hover:border-indigo-400/70 dark:hover:border-indigo-500/50'
            : ''
        }`}
      >
        {item.conditionTex && (
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs text-slate-600 dark:text-slate-300">
            <span className="text-slate-400">条件</span>
            <MathFormula tex={item.conditionTex} />
          </div>
        )}

        {item.promptLead && item.promptLead.length > 0 && (
          <p
            className={`mx-auto max-w-2xl leading-7 text-slate-700 dark:text-slate-200 ${
              item.promptTex
                ? 'mb-3 text-sm font-medium'
                : 'text-base font-semibold sm:text-lg'
            }`}
          >
            <RichMathText segments={item.promptLead} />
          </p>
        )}

        {item.promptTex && (
          <div className="text-lg text-slate-900 dark:text-slate-100 sm:text-xl">
            <MathFormula tex={item.promptTex} block ariaLabel={item.title} />
          </div>
        )}

        {phase === 'front' ? (
          <div className="mt-6 flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                e.currentTarget.blur();
                setPhase('revealed');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>
                揭晓答案
                <span className="desktop-only-hint"> (Space)</span>
              </span>
            </button>
            <span className="text-xs text-slate-400 dark:text-slate-500">
              先在脑中默背核心结论或动作，再点击对照
            </span>
          </div>
        ) : (
          <div className="cc-reveal mt-6 border-t border-dashed border-[var(--border-strong)] pt-5">
            <span className="mb-2 inline-block rounded-md bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              标准答案
            </span>
            {item.answerSegments ? (
              <p className="mx-auto max-w-2xl text-base font-semibold leading-8 text-emerald-700 dark:text-emerald-300 sm:text-lg">
                <RichMathText segments={item.answerSegments} />
              </p>
            ) : (
              <div className="text-lg text-emerald-700 dark:text-emerald-300 sm:text-xl">
                <MathFormula tex={item.answerTex} block ariaLabel="标准答案" />
              </div>
            )}

            {item.pitfall && item.pitfall.length > 0 && (
              <div className="mx-auto mt-4 max-w-2xl rounded-xl border border-rose-500/30 bg-rose-500/[0.07] px-3.5 py-2.5 text-left">
                <div className="flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-300">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>易错禁区 · 红牌警示</span>
                </div>
                <p className="cc-prose mt-1 text-xs leading-6 text-rose-900/90 dark:text-rose-100/90 sm:text-sm">
                  <RichMathText segments={item.pitfall} />
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Rating Buttons or Mnemonic Review */}
      {phase === 'revealed' && (
        <div className="mt-5 space-y-2.5">
          <p className="text-center text-xs text-slate-500 dark:text-slate-400">
            按遗忘曲线自评条件反射速度（SM-2 自动排期下次回访）
            <span className="desktop-only-hint"> · 快捷键 1 / 2 / 3</span>
          </p>
          <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => handleRate('wrong')}
              className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-2 py-2.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-500/20 dark:text-rose-300 sm:flex-row sm:gap-2 sm:px-4 sm:py-3 sm:text-sm cursor-pointer"
            >
              <X className="h-4 w-4" />
              <span>
                <span className="desktop-only-hint">1 · </span>忘光
              </span>
              <span className="rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-medium sm:text-[11px]">
                {wrongIntervalLabel}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleRate('fuzzy')}
              className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-2 py-2.5 text-xs font-semibold text-amber-700 transition hover:bg-amber-500/20 dark:text-amber-300 sm:flex-row sm:gap-2 sm:px-4 sm:py-3 sm:text-sm cursor-pointer"
            >
              <HelpCircle className="h-4 w-4" />
              <span>
                <span className="desktop-only-hint">2 · </span>犹豫
              </span>
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-medium sm:text-[11px]">
                {fuzzyIntervalLabel}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleRate('mastered')}
              className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-emerald-500/35 bg-emerald-600 px-2 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-500 sm:flex-row sm:gap-2 sm:px-4 sm:py-3 sm:text-sm cursor-pointer"
            >
              <Check className="h-4 w-4" />
              <span>
                <span className="desktop-only-hint">3 · </span>秒杀
              </span>
              <span className="rounded bg-white/20 px-1.5 py-0.5 font-mono text-[10px] font-medium sm:text-[11px]">
                {masteredIntervalLabel}
              </span>
            </button>
          </div>
        </div>
      )}

      {phase === 'review_mnemonic' && (
        <div className="cc-mnemonic-box mt-5 space-y-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 sm:p-5">
          <div className="min-w-0 space-y-2.5">
            <div className="flex items-center gap-2">
              <Lightbulb className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span className="text-xs font-bold text-amber-800 dark:text-amber-300">
                {lastOutcome === 'wrong'
                  ? '记忆口诀（已加入错题强化，隔数题后安排回访）'
                  : '记忆口诀（已轻微提高复现权重，帮助固化记忆）'}
              </span>
            </div>
            {item.mnemonicFormulaTex && (
              <div className="cc-mnemonic-formula rounded-xl border border-amber-500/20 bg-white/85 px-3 py-2 text-slate-900 dark:bg-slate-900/60 dark:text-slate-100">
                <MathFormula
                  tex={item.mnemonicFormulaTex}
                  block
                  ariaLabel="推导提示公式"
                />
              </div>
            )}
            <p className="cc-prose text-sm leading-7 text-slate-800 dark:text-slate-200">
              <RichMathText segments={item.mnemonic} />
            </p>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => onNextRef.current()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 cursor-pointer"
            >
              <span>
                {nextLabel}
                <span className="desktop-only-hint"> (Space)</span>
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
