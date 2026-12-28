import { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Layers,
  Lightbulb,
  ListChecks,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import {
  CONCEPT_CATEGORIES,
  type ConceptCategory,
  type FormulaItem,
} from '../../types/math';
import type { FormulaProgress } from '../../types/storage';
import {
  formatCardScheduleStatus,
  formatReviewInterval,
  getSpacedQueueStats,
  HOUR_MS,
  isMasteredFormula,
  isWeakFormula,
  pickNextFormula,
  type ReviewOutcome,
} from '../../utils/weightedPicker';
import { MathFormula } from '../common/MathFormula';
import { RichMathText } from '../common/RichMathText';
import { FlashcardDeck } from '../drill/FlashcardDeck';
import { QuizCard } from '../drill/QuizCard';

type ConceptViewMode = 'browse' | 'flashcard' | 'quiz';

interface ConceptViewProps {
  concepts: readonly FormulaItem[];
  conceptItemsProgress: Record<string, FormulaProgress>;
  onRecordOutcome: (conceptId: string, outcome: ReviewOutcome) => void;
  onResetProgress: () => void;
}

function getFilteredPool(
  concepts: readonly FormulaItem[],
  category: ConceptCategory | 'all',
  weakOnly: boolean,
  itemsProgress: Record<string, FormulaProgress>,
) {
  const byCategory =
    category === 'all'
      ? concepts
      : concepts.filter((item) => item.category === category);
  return weakOnly
    ? byCategory.filter((item) => isWeakFormula(itemsProgress[item.id]))
    : byCategory;
}

export function ConceptView({
  concepts,
  conceptItemsProgress,
  onRecordOutcome,
  onResetProgress,
}: ConceptViewProps) {
  // Default to flashcard when user has started, or browse if zero progress so beginners can skim first
  const [mode, setMode] = useState<ConceptViewMode>(() =>
    Object.keys(conceptItemsProgress).length > 0 ? 'flashcard' : 'browse',
  );
  const [selectedCategory, setSelectedCategory] = useState<ConceptCategory | 'all'>('all');
  const [weakOnly, setWeakOnly] = useState(false);
  const [sm2ScheduleMode, setSm2ScheduleMode] = useState(true);
  const [autoAdvanceOnCorrect, setAutoAdvanceOnCorrect] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const [currentConceptId, setCurrentConceptId] = useState<string | null>(() => {
    const initial = pickNextFormula(concepts, conceptItemsProgress, [], Math.random, {
      respectSchedule: true,
    });
    return initial?.id ?? concepts[0]?.id ?? null;
  });
  const [questionKey, setQuestionKey] = useState(1);

  const recentIdsRef = useRef<string[]>(currentConceptId ? [currentConceptId] : []);

  const pushRecentId = useCallback((id: string | null) => {
    if (!id) return;
    recentIdsRef.current = [...recentIdsRef.current.filter((x) => x !== id), id].slice(-4);
  }, []);

  const currentItem = useMemo(
    () => concepts.find((c) => c.id === currentConceptId) ?? null,
    [concepts, currentConceptId],
  );

  const pickFreshFrom = useCallback(
    (
      category: ConceptCategory | 'all',
      nextWeakOnly: boolean,
      itemsProgress: Record<string, FormulaProgress>,
      useCooldown: boolean,
      respectSchedule = sm2ScheduleMode && !nextWeakOnly,
    ) => {
      const pool = getFilteredPool(concepts, category, nextWeakOnly, itemsProgress);
      const next = pickNextFormula(
        pool,
        itemsProgress,
        useCooldown ? recentIdsRef.current : [],
        Math.random,
        { respectSchedule },
      );
      setCurrentConceptId(next?.id ?? null);
      pushRecentId(next?.id ?? null);
      setQuestionKey((k) => k + 1);
    },
    [concepts, pushRecentId, sm2ScheduleMode],
  );

  const handleSelectCategory = useCallback(
    (nextCategory: ConceptCategory | 'all') => {
      setSelectedCategory(nextCategory);
      pickFreshFrom(nextCategory, weakOnly, conceptItemsProgress, true);
    },
    [weakOnly, conceptItemsProgress, pickFreshFrom],
  );

  const handleToggleWeakOnly = useCallback(() => {
    const nextWeakOnly = !weakOnly;
    setWeakOnly(nextWeakOnly);
    pickFreshFrom(
      selectedCategory,
      nextWeakOnly,
      conceptItemsProgress,
      false,
      sm2ScheduleMode && !nextWeakOnly,
    );
  }, [weakOnly, selectedCategory, conceptItemsProgress, sm2ScheduleMode, pickFreshFrom]);

  const handleToggleSm2Mode = useCallback(() => {
    const nextSm2 = !sm2ScheduleMode;
    setSm2ScheduleMode(nextSm2);
    pickFreshFrom(
      selectedCategory,
      weakOnly,
      conceptItemsProgress,
      false,
      nextSm2 && !weakOnly,
    );
  }, [sm2ScheduleMode, selectedCategory, weakOnly, conceptItemsProgress, pickFreshFrom]);

  const handleNext = useCallback(() => {
    pickFreshFrom(selectedCategory, weakOnly, conceptItemsProgress, true);
  }, [selectedCategory, weakOnly, conceptItemsProgress, pickFreshFrom]);

  const handleDrillSingle = useCallback(
    (conceptId: string, targetMode: 'flashcard' | 'quiz' = 'flashcard') => {
      const target = concepts.find((c) => c.id === conceptId);
      if (!target) return;
      setWeakOnly(false);
      if (selectedCategory !== 'all' && target.category !== selectedCategory) {
        setSelectedCategory('all');
      }
      setCurrentConceptId(target.id);
      pushRecentId(target.id);
      setQuestionKey((k) => k + 1);
      setMode(targetMode);
    },
    [concepts, selectedCategory, pushRecentId],
  );

  const categoryPool = useMemo(
    () =>
      selectedCategory === 'all'
        ? concepts
        : concepts.filter((c) => c.category === selectedCategory),
    [concepts, selectedCategory],
  );

  const browsePool = useMemo(
    () => getFilteredPool(concepts, selectedCategory, weakOnly, conceptItemsProgress),
    [concepts, selectedCategory, weakOnly, conceptItemsProgress],
  );

  const weakCountInCategory = useMemo(
    () =>
      categoryPool.filter((c) => isWeakFormula(conceptItemsProgress[c.id])).length,
    [categoryPool, conceptItemsProgress],
  );

  const totalMastered = useMemo(
    () =>
      concepts.filter((c) => isMasteredFormula(conceptItemsProgress[c.id])).length,
    [concepts, conceptItemsProgress],
  );

  const sm2Stats = useMemo(
    () => getSpacedQueueStats(categoryPool, conceptItemsProgress),
    [categoryPool, conceptItemsProgress],
  );

  const nextDueLabel = useMemo(() => {
    if (!sm2Stats.nextUpcomingAt) return null;
    const diffHours = Math.max(0.05, (sm2Stats.nextUpcomingAt - Date.now()) / HOUR_MS);
    return formatReviewInterval(diffHours);
  }, [sm2Stats.nextUpcomingAt]);

  const activeCategoryMeta = useMemo(
    () => CONCEPT_CATEGORIES.find((c) => c.id === selectedCategory) ?? null,
    [selectedCategory],
  );

  const hasAnyProgress = Object.keys(conceptItemsProgress).length > 0;

  return (
    <div className="space-y-5">
      {/* Top Hero / Quick Status Strip */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-2xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-teal-500/12 px-2.5 py-0.5 text-xs font-bold text-teal-700 dark:text-teal-300">
                <Lightbulb className="h-3.5 w-3.5" />
                <span>零基础救命打底</span>
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                全 4 章核心定义 · 判定法则 · 易错红线（接入 SM-2 间隔重复）
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-5 text-slate-600 dark:text-slate-300">
              基础薄弱建议先在<strong>「全表速览」</strong>扫一遍人话结论与口诀，再切到
              <strong>「闪卡速判 / 四选一快答」</strong>把高频概念刷成条件反射。
            </p>
          </div>

          {/* 3-Way Mode Switcher */}
          <div className="inline-flex rounded-xl bg-[var(--bg-canvas)] p-1 ring-1 ring-inset ring-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setMode('browse')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                mode === 'browse'
                  ? 'bg-teal-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>全表速览</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('flashcard');
                if (!currentItem) {
                  pickFreshFrom(selectedCategory, weakOnly, conceptItemsProgress, false);
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                mode === 'flashcard'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>闪卡速判</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('quiz');
                if (!currentItem) {
                  pickFreshFrom(selectedCategory, weakOnly, conceptItemsProgress, false);
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                mode === 'quiz'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
              }`}
            >
              <ListChecks className="h-3.5 w-3.5" />
              <span>四选一快答</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Pills */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bg-canvas)] px-2.5 py-1 font-medium text-slate-700 dark:text-slate-200">
              <Award className="h-3.5 w-3.5 text-emerald-500" />
              <span>
                已掌握 <strong className="font-mono">{totalMastered}/{concepts.length}</strong>
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bg-canvas)] px-2.5 py-1 font-medium text-slate-700 dark:text-slate-200">
              <Clock className="h-3.5 w-3.5 text-indigo-500" />
              <span>
                本区待复习 <strong className="font-mono">{sm2Stats.dueCount + sm2Stats.unseenCount}</strong>
                {sm2Stats.dueCount > 0 ? `（${sm2Stats.dueCount} 到期）` : ''}
              </span>
            </span>
            {weakCountInCategory > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/12 px-2.5 py-1 font-semibold text-amber-800 dark:text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>薄弱 {weakCountInCategory} 项</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleWeakOnly}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                weakOnly
                  ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-600 hover:border-amber-400/60 dark:text-slate-300'
              }`}
            >
              <Target className="h-3.5 w-3.5" />
              <span>只看薄弱 ({weakCountInCategory})</span>
            </button>

            {mode !== 'browse' && (
              <button
                type="button"
                onClick={handleToggleSm2Mode}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                  sm2ScheduleMode
                    ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-600 dark:text-slate-300'
                }`}
                title="开启后优先推送 SM-2 到期概念与未学新卡；关闭后可无限自由刷题"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{sm2ScheduleMode ? 'SM-2 排期中' : '自由循环'}</span>
              </button>
            )}

            {mode === 'quiz' && (
              <button
                type="button"
                onClick={() => setAutoAdvanceOnCorrect((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                  autoAdvanceOnCorrect
                    ? 'border-indigo-500/60 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-600 dark:text-slate-300'
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                <span>答对自动切题</span>
              </button>
            )}

            {hasAnyProgress && (
              confirmReset ? (
                <div className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-[11px]">
                  <span className="font-semibold text-rose-700 dark:text-rose-300">确认清空？</span>
                  <button
                    type="button"
                    onClick={() => {
                      onResetProgress();
                      setConfirmReset(false);
                      setWeakOnly(false);
                      pickFreshFrom(selectedCategory, false, {}, false);
                    }}
                    className="rounded bg-rose-600 px-1.5 py-0.5 font-semibold text-white hover:bg-rose-500 cursor-pointer"
                  >
                    清空
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded px-1 py-0.5 text-slate-600 hover:text-slate-900 dark:text-slate-300 cursor-pointer"
                  >
                    取消
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-xs text-slate-500 transition hover:border-rose-400 hover:text-rose-600 dark:text-slate-400 cursor-pointer"
                  title="仅清空「概念定义」熟练度，不影响公式道场与错题本"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>重置进度</span>
                </button>
              )
            )}
          </div>
        </div>
      </div>

      {/* Chapter Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => handleSelectCategory('all')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-slate-900 text-white shadow-2xs dark:bg-slate-100 dark:text-slate-900'
              : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-slate-600 hover:border-teal-500/40 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
          }`}
        >
          <span>全 4 章</span>
          <span className="font-mono opacity-80">
            {totalMastered}/{concepts.length}
          </span>
        </button>

        {CONCEPT_CATEGORIES.map((cat) => {
          const catItems = concepts.filter((c) => c.category === cat.id);
          const catMastered = catItems.filter((c) =>
            isMasteredFormula(conceptItemsProgress[c.id]),
          ).length;
          const isActive = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleSelectCategory(cat.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                isActive
                  ? 'bg-teal-600 text-white shadow-2xs'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-slate-600 hover:border-teal-500/40 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
              }`}
            >
              <span>{cat.label}</span>
              <span className="font-mono opacity-80">
                {catMastered}/{catItems.length}
              </span>
            </button>
          );
        })}
      </div>

      {activeCategoryMeta && (
        <p className="px-1 text-xs text-slate-500 dark:text-slate-400">
          {activeCategoryMeta.description}
        </p>
      )}

      {/* Mode A: 全表速览 (Quick Reference Table / Cards) */}
      {mode === 'browse' ? (
        browsePool.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center">
            <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-500/80" />
            <p className="mt-3 text-sm font-bold text-slate-800 dark:text-slate-100">
              当前筛选下没有薄弱概念！
            </p>
            <button
              type="button"
              onClick={() => setWeakOnly(false)}
              className="mt-3 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-500 cursor-pointer"
            >
              查看全部基础概念
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {browsePool.map((item, idx) => {
              const progress = conceptItemsProgress[item.id];
              const mastery = progress?.mastery ?? 0;
              const mastered = isMasteredFormula(progress);
              const weak = isWeakFormula(progress);
              const catMeta = CONCEPT_CATEGORIES.find((c) => c.id === item.category);
              const statusText = formatCardScheduleStatus(progress);

              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-2xs transition hover:border-teal-500/40 sm:p-5"
                >
                  {/* Card Header */}
                  <div className="flex flex-wrap items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="rounded-md bg-teal-500/12 px-2 py-0.5 font-bold text-teal-700 dark:text-teal-300">
                          {catMeta?.shortLabel ?? item.category} · #{idx + 1}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 font-medium ${
                            mastered
                              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                              : weak
                                ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {mastered ? `已掌握 · ${mastery}%` : statusText}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {item.title}
                      </h3>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDrillSingle(item.id, 'flashcard')}
                        className="inline-flex items-center gap-1 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-500/20 dark:text-indigo-300 cursor-pointer"
                      >
                        <Play className="h-3 w-3" />
                        <span>练这一张</span>
                      </button>
                    </div>
                  </div>

                  {/* Prompt / Core Skeleton */}
                  <div className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-3">
                    {item.promptLead && item.promptLead.length > 0 && (
                      <p className="text-xs leading-6 text-slate-600 dark:text-slate-300 sm:text-sm">
                        <RichMathText segments={item.promptLead} />
                      </p>
                    )}
                    {item.promptTex && (
                      <div className="mt-1.5 text-sm text-slate-900 dark:text-slate-100 sm:text-base">
                        <MathFormula tex={item.promptTex} block ariaLabel={item.title} />
                      </div>
                    )}
                  </div>

                  {/* Core Conclusion (Green) */}
                  <div className="mt-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-3.5 py-2.5">
                    <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      核心结论
                    </p>
                    <p className="cc-prose mt-1 text-sm font-semibold leading-7 text-emerald-950 dark:text-emerald-100">
                      {item.answerSegments ? (
                        <RichMathText segments={item.answerSegments} />
                      ) : (
                        <MathFormula tex={item.answerTex} />
                      )}
                    </p>
                  </div>

                  {/* Mnemonic & Pitfall */}
                  <div className="mt-2.5 grid gap-2.5 md:grid-cols-2">
                    <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3.5 py-2.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                        <Lightbulb className="h-3.5 w-3.5 shrink-0" />
                        <span>直觉口诀</span>
                      </div>
                      {item.mnemonicFormulaTex && (
                        <div className="mt-1.5 overflow-x-auto text-xs text-slate-800 dark:text-slate-100">
                          <MathFormula tex={item.mnemonicFormulaTex} />
                        </div>
                      )}
                      <p className="cc-prose mt-1 text-xs leading-6 text-slate-700 dark:text-slate-200">
                        <RichMathText segments={item.mnemonic} />
                      </p>
                    </div>

                    {item.pitfall && item.pitfall.length > 0 && (
                      <div className="rounded-xl border border-rose-500/25 bg-rose-500/[0.06] px-3.5 py-2.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                          <span>易错禁区</span>
                        </div>
                        <p className="cc-prose mt-1 text-xs leading-6 text-rose-950/90 dark:text-rose-100/90">
                          <RichMathText segments={item.pitfall} />
                        </p>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : currentItem ? (
        mode === 'flashcard' ? (
          <FlashcardDeck
            key={`concept-fc-${currentItem.id}-${questionKey}`}
            item={currentItem}
            progress={conceptItemsProgress[currentItem.id]}
            keyboardEnabled={true}
            onRate={onRecordOutcome}
            onNext={handleNext}
          />
        ) : (
          <QuizCard
            key={`concept-qz-${currentItem.id}-${questionKey}`}
            item={currentItem}
            fallbackPool={concepts}
            progress={conceptItemsProgress[currentItem.id]}
            keyboardEnabled={true}
            autoAdvanceOnCorrect={autoAdvanceOnCorrect}
            onAnswer={onRecordOutcome}
            onNext={handleNext}
          />
        )
      ) : weakOnly ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
          <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">
            本区薄弱概念已全部攻克！
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            可以退出薄弱筛选继续复习其余基础概念，或去公式道场乘胜追击。
          </p>
          <button
            type="button"
            onClick={() => {
              setWeakOnly(false);
              pickFreshFrom(selectedCategory, false, conceptItemsProgress, false);
            }}
            className="mt-4 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-500 cursor-pointer"
          >
            切回全部概念
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/[0.06] px-6 py-12 text-center">
          <Sparkles className="mx-auto h-10 w-10 text-emerald-500" />
          <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">
            🎉 本区 SM-2 概念复习队列已清零！
          </h3>
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
            {nextDueLabel
              ? `所有概念都在记忆保鲜期内，预计 ${nextDueLabel} 后会有下一张到期卡片。`
              : '全部概念都已安排好间隔复习！'}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSm2ScheduleMode(false);
                pickFreshFrom(selectedCategory, false, conceptItemsProgress, false, false);
              }}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer"
            >
              继续自由巩固刷卡
            </button>
            <button
              type="button"
              onClick={() => setMode('browse')}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-slate-700 hover:border-teal-500/40 dark:text-slate-200 cursor-pointer"
            >
              打开全表速览
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
