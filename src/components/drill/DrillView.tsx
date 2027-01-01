import { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  SlidersHorizontal,
  Flame,
  Layers,
  ListChecks,
  Plus,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import type { CustomFormulaDraft } from '../../hooks/useCustomFormulas';
import type { AiConfig } from '../../types/ai';
import {
  FORMULA_CATEGORIES,
  type DrillMode,
  type FormulaCategory,
  type FormulaItem,
} from '../../types/math';
import type { CalcCraftStorage } from '../../types/storage';
import {
  formatReviewInterval,
  getSpacedQueueStats,
  HOUR_MS,
  isMasteredFormula,
  isWeakFormula,
  pickNextFormula,
  type ReviewOutcome,
} from '../../utils/weightedPicker';
import { CustomCardModal } from './CustomCardModal';
import { FlashcardDeck } from './FlashcardDeck';
import { MasteryDrawer } from './MasteryDrawer';
import { QuizCard } from './QuizCard';

interface DrillViewProps {
  formulas: readonly FormulaItem[];
  drillState: CalcCraftStorage['drill'];
  aiConfig: AiConfig;
  isAiConfigured: boolean;
  onRecordOutcome: (formulaId: string, outcome: ReviewOutcome) => void;
  onAddCustomCard: (draft: CustomFormulaDraft) => FormulaItem;
  onDeleteCustomCard: (formulaId: string) => void;
  onResetDrill: () => void;
}

function getFilteredPool(
  formulas: readonly FormulaItem[],
  category: FormulaCategory | 'all',
  weakOnly: boolean,
  itemsProgress: CalcCraftStorage['drill']['items'],
) {
  const byCategory =
    category === 'all'
      ? formulas
      : formulas.filter((item) => item.category === category);
  return weakOnly
    ? byCategory.filter((item) => isWeakFormula(itemsProgress[item.id]))
    : byCategory;
}

export function DrillView({
  formulas,
  drillState,
  aiConfig,
  isAiConfigured,
  onRecordOutcome,
  onAddCustomCard,
  onDeleteCustomCard,
  onResetDrill,
}: DrillViewProps) {
  const [expanded, setExpanded] = useState(false);
  const [mode, setMode] = useState<DrillMode>('quiz');
  const [selectedCategory, setSelectedCategory] = useState<
    FormulaCategory | 'all'
  >('all');
  const [weakOnly, setWeakOnly] = useState(false);
  /** SM-2 smart queue mode: stops and celebrates once all due + unseen cards are cleared */
  const [sm2ScheduleMode, setSm2ScheduleMode] = useState(true);
  const [autoAdvanceOnCorrect, setAutoAdvanceOnCorrect] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [sessionAnswered, setSessionAnswered] = useState(0);
  const [sessionCorrect, setSessionCorrect] = useState(0);

  const [currentFormulaId, setCurrentFormulaId] = useState<string | null>(() => {
    const initial = pickNextFormula(formulas, drillState.items, [], Math.random, {
      respectSchedule: true,
    });
    return initial?.id ?? null;
  });
  const [questionKey, setQuestionKey] = useState(1);

  // Rolling cooldown queue (last 4 shown IDs) so wrong items never ping-pong back-to-back
  const recentIdsRef = useRef<string[]>(
    currentFormulaId ? [currentFormulaId] : [],
  );

  const pushRecentId = useCallback((id: string | null) => {
    if (!id) {
      return;
    }
    const next = [...recentIdsRef.current.filter((x) => x !== id), id].slice(-4);
    recentIdsRef.current = next;
  }, []);

  const currentItem = useMemo(
    () => formulas.find((item) => item.id === currentFormulaId) ?? null,
    [formulas, currentFormulaId],
  );

  const pickFreshFrom = useCallback(
    (
      sourceFormulas: readonly FormulaItem[],
      category: FormulaCategory | 'all',
      nextWeakOnly: boolean,
      itemsProgress: CalcCraftStorage['drill']['items'],
      useCooldown: boolean,
      respectSchedule = sm2ScheduleMode && !nextWeakOnly,
    ) => {
      const pool = getFilteredPool(
        sourceFormulas,
        category,
        nextWeakOnly,
        itemsProgress,
      );
      const next = pickNextFormula(
        pool,
        itemsProgress,
        useCooldown ? recentIdsRef.current : [],
        Math.random,
        { respectSchedule },
      );
      setCurrentFormulaId(next?.id ?? null);
      pushRecentId(next?.id ?? null);
      setQuestionKey((k) => k + 1);
    },
    [pushRecentId, sm2ScheduleMode],
  );

  const handleSelectCategory = useCallback(
    (nextCategory: FormulaCategory | 'all') => {
      setSelectedCategory(nextCategory);
      pickFreshFrom(formulas, nextCategory, weakOnly, drillState.items, true);
    },
    [formulas, weakOnly, drillState.items, pickFreshFrom],
  );

  const handleToggleWeakOnly = useCallback(() => {
    const nextWeakOnly = !weakOnly;
    setWeakOnly(nextWeakOnly);
    pickFreshFrom(
      formulas,
      selectedCategory,
      nextWeakOnly,
      drillState.items,
      false,
      sm2ScheduleMode && !nextWeakOnly,
    );
  }, [
    formulas,
    weakOnly,
    selectedCategory,
    drillState.items,
    sm2ScheduleMode,
    pickFreshFrom,
  ]);

  const handleToggleSm2Mode = useCallback(() => {
    const nextSm2 = !sm2ScheduleMode;
    setSm2ScheduleMode(nextSm2);
    pickFreshFrom(
      formulas,
      selectedCategory,
      weakOnly,
      drillState.items,
      false,
      nextSm2 && !weakOnly,
    );
  }, [
    formulas,
    sm2ScheduleMode,
    selectedCategory,
    weakOnly,
    drillState.items,
    pickFreshFrom,
  ]);

  const handleExitWeakOnly = useCallback(() => {
    setWeakOnly(false);
    pickFreshFrom(formulas, selectedCategory, false, drillState.items, true);
  }, [formulas, selectedCategory, drillState.items, pickFreshFrom]);

  const handleNext = useCallback(() => {
    pickFreshFrom(formulas, selectedCategory, weakOnly, drillState.items, true);
  }, [formulas, selectedCategory, weakOnly, drillState.items, pickFreshFrom]);

  const handleRecordOutcome = useCallback(
    (formulaId: string, outcome: ReviewOutcome) => {
      onRecordOutcome(formulaId, outcome);
      setSessionAnswered((n) => n + 1);
      if (outcome === 'mastered') {
        setSessionCorrect((n) => n + 1);
      }
    },
    [onRecordOutcome],
  );

  const handlePracticeFormula = useCallback(
    (formulaId: string) => {
      const target = formulas.find((f) => f.id === formulaId);
      if (!target) {
        return;
      }
      setWeakOnly(false);
      if (selectedCategory !== 'all' && target.category !== selectedCategory) {
        setSelectedCategory('all');
      }
      setCurrentFormulaId(target.id);
      pushRecentId(target.id);
      setQuestionKey((k) => k + 1);
    },
    [formulas, selectedCategory, pushRecentId],
  );

  const handleSaveCustomCard = useCallback(
    (draft: CustomFormulaDraft, practiceNow: boolean) => {
      const created = onAddCustomCard(draft);
      if (practiceNow) {
        setWeakOnly(false);
        if (selectedCategory !== 'all' && created.category !== selectedCategory) {
          setSelectedCategory(created.category);
        }
        setExpanded(false);
        setCurrentFormulaId(created.id);
        pushRecentId(created.id);
        setQuestionKey((k) => k + 1);
        setDrawerOpen(false);
      }
    },
    [onAddCustomCard, selectedCategory, pushRecentId],
  );

  const handleDeleteCustomCard = useCallback(
    (formulaId: string) => {
      onDeleteCustomCard(formulaId);
      if (currentFormulaId === formulaId) {
        const remaining = formulas.filter((f) => f.id !== formulaId);
        pickFreshFrom(
          remaining,
          selectedCategory,
          weakOnly,
          drillState.items,
          false,
        );
      }
    },
    [
      onDeleteCustomCard,
      currentFormulaId,
      formulas,
      selectedCategory,
      weakOnly,
      drillState.items,
      pickFreshFrom,
    ],
  );

  const handleResetDrill = useCallback(() => {
    onResetDrill();
    setSessionAnswered(0);
    setSessionCorrect(0);
    setWeakOnly(false);
    setSelectedCategory('all');
    recentIdsRef.current = [];
    const next = pickNextFormula(formulas, {}, []);
    setCurrentFormulaId(next?.id ?? null);
    pushRecentId(next?.id ?? null);
    setQuestionKey((k) => k + 1);
  }, [onResetDrill, formulas, pushRecentId]);

  // Aggregate metrics
  const totalMastered = useMemo(
    () =>
      formulas.filter((item) => isMasteredFormula(drillState.items[item.id]))
        .length,
    [formulas, drillState.items],
  );

  const totalPracticed = useMemo(
    () =>
      formulas.filter((item) => (drillState.items[item.id]?.attempts ?? 0) > 0)
        .length,
    [formulas, drillState.items],
  );

  const totalWeakCount = useMemo(
    () =>
      formulas.filter((item) => isWeakFormula(drillState.items[item.id])).length,
    [formulas, drillState.items],
  );

  const activeCategoryItems = useMemo(
    () =>
      selectedCategory === 'all'
        ? formulas
        : formulas.filter((item) => item.category === selectedCategory),
    [formulas, selectedCategory],
  );

  const activeCategoryPracticed = useMemo(
    () =>
      activeCategoryItems.filter(
        (item) => (drillState.items[item.id]?.attempts ?? 0) > 0,
      ).length,
    [activeCategoryItems, drillState.items],
  );

  const activeCategoryMastered = useMemo(
    () =>
      activeCategoryItems.filter((item) =>
        isMasteredFormula(drillState.items[item.id]),
      ).length,
    [activeCategoryItems, drillState.items],
  );

  const spacedStats = useMemo(
    () => getSpacedQueueStats(activeCategoryItems, drillState.items),
    [activeCategoryItems, drillState.items],
  );

  const nextUpcomingText = useMemo(() => {
    if (!spacedStats.nextUpcomingAt) return null;
    const hours = Math.max(0.05, (spacedStats.nextUpcomingAt - Date.now()) / HOUR_MS);
    return formatReviewInterval(hours);
  }, [spacedStats.nextUpcomingAt]);

  const overallAccuracy =
    drillState.totalAnswered > 0
      ? Math.round((drillState.totalCorrect / drillState.totalAnswered) * 100)
      : null;

  const sessionAccuracy =
    sessionAnswered > 0
      ? Math.round((sessionCorrect / sessionAnswered) * 100)
      : null;

  const modalDefaultCategory: FormulaCategory =
    selectedCategory === 'all' ? 'trig_deriv' : selectedCategory;

  return (
    <div className="cc-stack cc-drill flex flex-col gap-5" data-expanded={expanded}>
      <div className="cc-compact sm:hidden">
        <button
          type="button"
          className="cc-disclosure"
          aria-expanded={expanded}
          aria-controls="drill-stats drill-actions drill-categories"
          onClick={() => setExpanded(!expanded)}
        >
          <SlidersHorizontal size={16} />
          {expanded ? '收起' : '分类与设置'}
        </button>
        <span>
          {FORMULA_CATEGORIES.find(cat => cat.id === selectedCategory)?.shortLabel ?? '全部'}
          {' · '}{weakOnly ? '薄弱专练' : sm2ScheduleMode ? '间隔复习' : '自由练习'}
          {mode === 'quiz' && (autoAdvanceOnCorrect ? ' · 自动切题' : ' · 手动切题')}
        </span>
      </div>
      {/* Top KPI Stats Strip */}
      <section id="drill-stats" className="cc-kpi-grid grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="cc-kpi-card rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>当前连击</span>
            <Flame
              className={`h-4 w-4 ${
                drillState.currentCombo >= 3
                  ? 'text-orange-500'
                  : 'text-slate-400 dark:text-slate-500'
              }`}
            />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span key={drillState.currentCombo} className="cc-number cc-kpi-value font-mono text-2xl font-bold text-slate-900 dark:text-slate-100">
              {drillState.currentCombo}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              最高 {drillState.bestCombo}
            </span>
          </div>
        </div>

        <div className="cc-kpi-card rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>累计正确率</span>
            <Target className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span key={overallAccuracy} className="cc-number cc-kpi-value font-mono text-2xl font-bold text-slate-900 dark:text-slate-100">
              {overallAccuracy !== null ? `${overallAccuracy}%` : '--'}
            </span>
            <span className="truncate text-xs text-slate-500 dark:text-slate-400">
              {sessionAccuracy !== null
                ? `本次 ${sessionAccuracy}%`
                : `共 ${drillState.totalAnswered} 题`}
            </span>
          </div>
        </div>

        <div className="cc-kpi-card rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>已掌握卡片</span>
            <Award className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span key={totalMastered} className="cc-number cc-kpi-value font-mono text-2xl font-bold text-slate-900 dark:text-slate-100">
              {totalMastered}
            </span>
            <span className="truncate text-xs text-slate-500 dark:text-slate-400">
              / {formulas.length}（已练 {totalPracticed}）
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            handleToggleWeakOnly();
          }}
          aria-pressed={weakOnly}
          className={`cc-kpi-card rounded-2xl border p-4 text-left shadow-xs transition cursor-pointer ${
            weakOnly
              ? 'border-amber-500/60 bg-amber-500/12 ring-1 ring-amber-500/30'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-amber-400/60'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>待强化错题</span>
            <AlertTriangle
              className={`h-4 w-4 ${
                totalWeakCount > 0
                  ? 'text-amber-500'
                  : 'text-slate-400 dark:text-slate-500'
              }`}
            />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span key={totalWeakCount} className="cc-number cc-kpi-value font-mono text-2xl font-bold text-slate-900 dark:text-slate-100">
              {totalWeakCount}
            </span>
            <span className="truncate text-xs font-medium text-amber-700 dark:text-amber-300">
              {weakOnly
                ? '专刷中 · 点此退出'
                : totalWeakCount > 0
                  ? '点击专刷'
                  : '暂无错题'}
            </span>
          </div>
        </button>
      </section>

      {/* Mode Switch & Filter Toolbar */}
      <section className="cc-toolbar space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Mode Segmented Control */}
          <div className="cc-modes inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1">
            <button
              aria-pressed={mode === 'quiz'}
              type="button"
              onClick={() => {
                setMode('quiz');
              }}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition sm:flex-initial cursor-pointer"
            >
              <ListChecks className="h-3.5 w-3.5" />
              <span>四选一快答</span>
            </button>
            <button
              aria-pressed={mode === 'flashcard'}
              type="button"
              onClick={() => {
                setMode('flashcard');
              }}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition sm:flex-initial cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>闪卡速判</span>
            </button>
          </div>

          {/* Right Action Controls */}
          <div id="drill-actions" className="flex flex-wrap items-center gap-2">
            <button
              aria-pressed={sm2ScheduleMode}
              type="button"
              onClick={() => {
                handleToggleSm2Mode();
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                sm2ScheduleMode
                  ? 'border-indigo-500/40 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>{sm2ScheduleMode ? 'SM-2 间隔队列：开' : '自由全池加练'}</span>
            </button>

            {mode === 'quiz' && (
              <button
                aria-pressed={autoAdvanceOnCorrect}
                type="button"
                onClick={() => {
                  setAutoAdvanceOnCorrect((v) => !v);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                  autoAdvanceOnCorrect
                    ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                <span>答对自动切题：{autoAdvanceOnCorrect ? '开' : '关'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setCustomModalOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-indigo-500/30 bg-indigo-500/8 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-500/15 dark:text-indigo-300 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>新增卡片</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-400 hover:text-indigo-700 dark:text-slate-200 dark:hover:border-indigo-500/50 dark:hover:text-indigo-300 cursor-pointer"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>公式矩阵 ({formulas.length})</span>
            </button>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div id="drill-categories" className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
          <button
            aria-pressed={selectedCategory === 'all'}
            type="button"
            onClick={() => {
              handleSelectCategory('all');
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'bg-[var(--bg-canvas)] text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            全部 ({formulas.length})
          </button>

          {FORMULA_CATEGORIES.map((cat) => {
            const catItems = formulas.filter((f) => f.category === cat.id);
            const catPracticed = catItems.filter(
              (f) => (drillState.items[f.id]?.attempts ?? 0) > 0,
            ).length;
            const active = selectedCategory === cat.id;

            return (
              <button
                key={cat.id}
                aria-pressed={active}
                type="button"
                onClick={() => {
                  handleSelectCategory(cat.id);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-[var(--bg-canvas)] text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <span>{cat.shortLabel}</span>
                <span
                  className={`rounded px-1 font-mono text-[10px] ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/80 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {catPracticed}/{catItems.length}
                </span>
              </button>
            );
          })}
        </div>

        {/* Active Pool Coverage & SM-2 Queue Strip */}
        <div className="cc-queue">
          <span>
            <strong className="cc-number text-amber-700 dark:text-amber-300" key={spacedStats.dueCount}>{spacedStats.dueCount}</strong> 到期 ·{' '}
            <strong className="cc-number" key={`new-${spacedStats.unseenCount}`}>{spacedStats.unseenCount}</strong> 未学 ·{' '}
            {activeCategoryMastered} 已掌握
          </span>
          <span>已练 {activeCategoryPracticed}/{activeCategoryItems.length}</span>
          <progress aria-label="当前分类已练卡片" value={activeCategoryPracticed} max={activeCategoryItems.length || 1} />
        </div>
      </section>

      {/* Active Drill Card OR Empty Weak Pool / SM-2 Cleared State */}
      {currentItem ? (
        mode === 'quiz' ? (
          <QuizCard
            key={`quiz-${currentItem.id}-${questionKey}`}
            item={currentItem}
            fallbackPool={formulas}
            progress={drillState.items[currentItem.id]}
            keyboardEnabled={!drawerOpen && !customModalOpen}
            autoAdvanceOnCorrect={autoAdvanceOnCorrect}
            onAnswer={handleRecordOutcome}
            onNext={handleNext}
          />
        ) : (
          <FlashcardDeck
            key={`flash-${currentItem.id}-${questionKey}`}
            item={currentItem}
            progress={drillState.items[currentItem.id]}
            keyboardEnabled={!drawerOpen && !customModalOpen}
            onRate={handleRecordOutcome}
            onNext={handleNext}
          />
        )
      ) : weakOnly ? (
        <section className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-slate-100">
            当前分类暂无薄弱错题！
          </h3>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            所有错题已被攻克或尚未产生失误记录。切换回全量题库继续保持高速条件反射，或打开公式矩阵查看各题熟练度。
          </p>
          <button
            type="button"
            onClick={handleExitWeakOnly}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>返回全部题库继续刷题</span>
          </button>
        </section>
      ) : (
        <section className="flex flex-col items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.05] px-6 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-slate-100">
            当前分类今日 SM-2 到期复习已全部清零！
          </h3>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            所有到期卡片和未学新卡都已完成排期，无需再做从头翻到尾的无效重复。
            {nextUpcomingText
              ? `下一张最早将于「${nextUpcomingText}」到期复测。`
              : ''}
          </p>
          <button
            type="button"
            onClick={handleToggleSm2Mode}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>切换「自由全池加练」提前巩固</span>
          </button>
        </section>
      )}

      {/* Mastery Drawer */}
      <MasteryDrawer
        open={drawerOpen}
        formulas={formulas}
        itemsProgress={drillState.items}
        onClose={() => setDrawerOpen(false)}
        onPracticeFormula={handlePracticeFormula}
        onOpenAddCustom={() => setCustomModalOpen(true)}
        onDeleteCustomCard={handleDeleteCustomCard}
        onResetProgress={handleResetDrill}
      />

      {/* Add Custom Card Modal */}
      <CustomCardModal
        open={customModalOpen}
        scope="formula"
        defaultCategory={modalDefaultCategory}
        aiConfig={aiConfig}
        isAiConfigured={isAiConfigured}
        onClose={() => setCustomModalOpen(false)}
        onSave={handleSaveCustomCard}
      />
    </div>
  );
}
