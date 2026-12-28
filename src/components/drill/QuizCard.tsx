import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Flame,
  Lightbulb,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  CONCEPT_CATEGORIES,
  FORMULA_CATEGORIES,
  type FormulaItem,
  type RichTextSegment,
} from '../../types/math';
import type { FormulaProgress } from '../../types/storage';
import {
  DEFAULT_WEIGHT,
  formatCardScheduleStatus,
  isDueForReview,
  isWeakFormula,
  shuffleArray,
} from '../../utils/weightedPicker';
import { MathFormula } from '../common/MathFormula';
import { RichMathText } from '../common/RichMathText';

interface QuizOption {
  id: string;
  tex?: string;
  segments?: readonly RichTextSegment[];
  isCorrect: boolean;
}

interface QuizCardProps {
  item: FormulaItem;
  fallbackPool: readonly FormulaItem[];
  progress: FormulaProgress | undefined;
  keyboardEnabled: boolean;
  autoAdvanceOnCorrect: boolean;
  onAnswer: (formulaId: string, outcome: 'mastered' | 'wrong') => void;
  onNext: () => void;
}

function optionSignature(opt: QuizOption): string {
  if (opt.segments) {
    return opt.segments
      .map((s) => (typeof s === 'string' ? s : `$${s.tex}$`))
      .join('');
  }
  return opt.tex ?? '';
}

function buildQuizOptions(
  item: FormulaItem,
  fallbackPool: readonly FormulaItem[],
): QuizOption[] {
  const correctOpt: QuizOption = item.answerSegments
    ? { id: 'correct', segments: item.answerSegments, isCorrect: true }
    : { id: 'correct', tex: item.answerTex, isCorrect: true };

  const distractors: QuizOption[] = [];
  const seen = new Set<string>([optionSignature(correctOpt)]);

  if (item.distractorsSegments) {
    item.distractorsSegments.forEach((segs, idx) => {
      const opt: QuizOption = { id: `ds-${idx}`, segments: segs, isCorrect: false };
      const sig = optionSignature(opt);
      if (sig && !seen.has(sig)) {
        seen.add(sig);
        distractors.push(opt);
      }
    });
  } else {
    item.distractorsTex.forEach((tex, idx) => {
      if (!tex.trim()) return;
      const opt: QuizOption = { id: `dt-${idx}`, tex, isCorrect: false };
      const sig = optionSignature(opt);
      if (sig && !seen.has(sig)) {
        seen.add(sig);
        distractors.push(opt);
      }
    });
  }

  // Automatic fallback for custom cards that left distractors blank
  if (distractors.length < 3) {
    const sameCategory = shuffleArray(
      fallbackPool.filter((f) => f.id !== item.id && f.category === item.category),
    );
    const otherCategory = shuffleArray(
      fallbackPool.filter((f) => f.id !== item.id && f.category !== item.category),
    );
    for (const candidate of [...sameCategory, ...otherCategory]) {
      if (distractors.length >= 3) break;
      const opt: QuizOption = candidate.answerSegments
        ? {
            id: `fb-${candidate.id}`,
            segments: candidate.answerSegments,
            isCorrect: false,
          }
        : {
            id: `fb-${candidate.id}`,
            tex: candidate.answerTex,
            isCorrect: false,
          };
      const sig = optionSignature(opt);
      if (sig && !seen.has(sig)) {
        seen.add(sig);
        distractors.push(opt);
      }
    }
  }

  return shuffleArray([correctOpt, ...distractors.slice(0, 3)]);
}

/**
 * Note: Parent MUST pass a unique `key` per question round (e.g. `quiz-${item.id}-${questionKey}`)
 * so each round mounts cleanly with fresh shuffled options and `selectedIndex === null`.
 */
export function QuizCard({
  item,
  fallbackPool,
  progress,
  keyboardEnabled,
  autoAdvanceOnCorrect,
  onAnswer,
  onNext,
}: QuizCardProps) {
  const [options] = useState<QuizOption[]>(() =>
    buildQuizOptions(item, fallbackPool),
  );
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const answeredRef = useRef(false);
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
  const isAnswered = selectedIndex !== null;
  const isCorrect =
    selectedIndex !== null ? Boolean(options[selectedIndex]?.isCorrect) : false;
  const hasRichOptions = options.some((opt) => Boolean(opt.segments));

  const handleSelect = useCallback(
    (index: number) => {
      if (answeredRef.current) {
        return;
      }
      const chosen = options[index];
      if (!chosen) {
        return;
      }

      answeredRef.current = true;
      setSelectedIndex(index);
      onAnswer(item.id, chosen.isCorrect ? 'mastered' : 'wrong');
    },
    [item.id, onAnswer, options],
  );

  // Auto-advance via effect so onNextRef always calls the freshest post-answer callback
  useEffect(() => {
    if (!isAnswered || !isCorrect || !autoAdvanceOnCorrect) {
      return;
    }
    const timerId = window.setTimeout(() => {
      onNextRef.current();
    }, 650);
    return () => window.clearTimeout(timerId);
  }, [isAnswered, isCorrect, autoAdvanceOnCorrect]);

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
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (!isAnswered) {
        if (event.key >= '1' && event.key <= String(options.length)) {
          event.preventDefault();
          handleSelect(Number(event.key) - 1);
        }
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onNextRef.current();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [keyboardEnabled, isAnswered, options.length, handleSelect]);

  return (
    <div className="cc-card rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs sm:p-6">
      {/* Card Top Meta Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
            {categoryLabel}
          </span>
          <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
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

      {/* Prompt Formula Stage */}
      <div className="cc-prompt-stage mt-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-6 text-center sm:px-6 sm:py-7">
        {item.conditionTex && (
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs text-slate-600 dark:text-slate-300">
            <span className="text-slate-400">条件</span>
            <MathFormula tex={item.conditionTex} />
          </div>
        )}
        {item.promptLead && item.promptLead.length > 0 && (
          <p
            className={`cc-prose mx-auto max-w-2xl leading-7 text-slate-700 dark:text-slate-200 ${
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
      </div>

      {/* 4 Options Grid */}
      <div className="cc-options-grid mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {options.map((opt, idx) => {
          const isSelected = selectedIndex === idx;
          let styleClasses =
            'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-indigo-400 hover:bg-indigo-50/40 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-500/10';
          let badgeClasses =
            'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';

          if (isAnswered) {
            if (opt.isCorrect) {
              styleClasses =
                'border-emerald-500/70 bg-emerald-500/10 ring-1 ring-emerald-500/30 dark:border-emerald-400/70 dark:bg-emerald-500/15';
              badgeClasses = 'bg-emerald-600 text-white dark:bg-emerald-500';
            } else if (isSelected && !opt.isCorrect) {
              styleClasses =
                'border-rose-500/70 bg-rose-500/10 ring-1 ring-rose-500/30 dark:border-rose-400/70 dark:bg-rose-500/15';
              badgeClasses = 'bg-rose-600 text-white dark:bg-rose-500';
            } else {
              styleClasses =
                'border-[var(--border-subtle)] bg-[var(--bg-canvas)] opacity-55';
            }
          }

          return (
            <button
              key={`${idx}-${opt.id}`}
              type="button"
              disabled={isAnswered}
              onClick={() => handleSelect(idx)}
              className={`cc-option-btn group relative flex min-h-[4.75rem] w-full gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors ${
                hasRichOptions ? 'items-start' : 'items-center'
              } ${isAnswered ? 'cursor-default' : 'cursor-pointer'} ${styleClasses}`}
            >
              <span
                className={`cc-option-badge flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold transition-colors ${
                  hasRichOptions ? 'mt-0.5' : ''
                } ${badgeClasses}`}
              >
                {idx + 1}
              </span>
              {opt.segments ? (
                <div className="cc-prose min-w-0 flex-1 text-sm leading-7 text-slate-800 dark:text-slate-100">
                  <RichMathText segments={opt.segments} />
                </div>
              ) : (
                <div className="min-w-0 flex-1 py-1 text-slate-900 dark:text-slate-100">
                  <MathFormula tex={opt.tex ?? ''} fit />
                </div>
              )}
              {isAnswered && opt.isCorrect && (
                <CheckCircle2
                  className={`h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400 ${
                    hasRichOptions ? 'mt-0.5' : ''
                  }`}
                />
              )}
              {isAnswered && isSelected && !opt.isCorrect && (
                <XCircle
                  className={`h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400 ${
                    hasRichOptions ? 'mt-0.5' : ''
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Feedback & Mnemonic Area */}
      {!isAnswered ? (
        <div className="mt-4 flex items-center justify-between text-xs text-slate-400 dark:text-slate-500">
          <span className="desktop-only-hint">
            支持键盘数字键 1 ~ {options.length} 极速作答
          </span>
          <span>答错将自动提高该题复现权重</span>
        </div>
      ) : isCorrect ? (
        <div className="cc-mnemonic-box mt-5 space-y-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              <Flame className="h-4 w-4 shrink-0" />
              <span>
                条件反射命中！熟练度 {mastery}% · {scheduleStatusText}
                {autoAdvanceOnCorrect ? '（自动进入下一题…）' : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNextRef.current()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 cursor-pointer"
            >
              <span>
                下一题
                <span className="desktop-only-hint"> (Enter)</span>
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {item.pitfall && item.pitfall.length > 0 && (
            <div className="rounded-xl border border-rose-500/25 bg-rose-500/[0.06] px-3 py-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                <span>顺手排雷 · 易错禁区</span>
              </div>
              <p className="cc-prose mt-1 text-xs leading-6 text-rose-900/90 dark:text-rose-100/90">
                <RichMathText segments={item.pitfall} />
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="cc-mnemonic-box mt-5 space-y-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 sm:p-5">
          {item.pitfall && item.pitfall.length > 0 && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-300">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>易错禁区 · 红牌警示</span>
              </div>
              <p className="cc-prose mt-1 text-xs leading-6 text-rose-900 dark:text-rose-100 sm:text-sm">
                <RichMathText segments={item.pitfall} />
              </p>
            </div>
          )}
          <div className="min-w-0 space-y-2.5">
            <div className="flex items-center gap-2">
              <Lightbulb className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span className="text-xs font-bold text-amber-800 dark:text-amber-300">
                记忆口诀（SM-2 已重置，稍后高频回访）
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
                记住了，下一题
                <span className="desktop-only-hint"> (Enter)</span>
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
