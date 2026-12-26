import { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Bot,
  CheckCircle2,
  Eye,
  EyeOff,
  Layers,
  Lightbulb,
  ListChecks,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import type { CustomFormulaDraft } from '../../hooks/useCustomFormulas';
import type { AiConfig } from '../../types/ai';
import {
  TRICK_TOPICS,
  type FormulaItem,
  type TrickTopicTag,
} from '../../types/math';
import type { FormulaProgress } from '../../types/storage';
import {
  isMasteredFormula,
  isWeakFormula,
  pickNextFormula,
  type ReviewOutcome,
} from '../../utils/weightedPicker';
import { MathFormula } from '../common/MathFormula';
import { RichMathText } from '../common/RichMathText';
import { CustomCardModal } from '../drill/CustomCardModal';
import { FlashcardDeck } from '../drill/FlashcardDeck';
import { QuizCard } from '../drill/QuizCard';
import { TrickAiCard } from './TrickAiCard';

type TricksSurface = 'atlas' | 'practice';
type TrickPracticeMode = 'quiz' | 'flashcard' | 'ai';

interface TricksHubProps {
  tricks: readonly FormulaItem[];
  trickItemsProgress: Record<string, FormulaProgress>;
  aiConfig: AiConfig;
  isAiConfigured: boolean;
  parentModalOpen: boolean;
  onOpenAiSettings: () => void;
  onRecordTrickOutcome: (trickId: string, outcome: ReviewOutcome) => void;
  onAddCustomTrick: (draft: CustomFormulaDraft) => FormulaItem;
  onDeleteCustomTrick: (trickId: string) => void;
  onResetTrickProgress: () => void;
}

function getTrickPool(
  tricks: readonly FormulaItem[],
  topic: TrickTopicTag | 'all',
  weakOnly: boolean,
  progressMap: Record<string, FormulaProgress>,
): readonly FormulaItem[] {
  const byTopic =
    topic === 'all'
      ? tricks
      : tricks.filter((item) => (item.trickTopic ?? '极限与连续') === topic);
  return weakOnly
    ? byTopic.filter((item) => isWeakFormula(progressMap[item.id]))
    : byTopic;
}

export function TricksHub({
  tricks,
  trickItemsProgress,
  aiConfig,
  isAiConfigured,
  parentModalOpen,
  onOpenAiSettings,
  onRecordTrickOutcome,
  onAddCustomTrick,
  onDeleteCustomTrick,
  onResetTrickProgress,
}: TricksHubProps) {
  const [surface, setSurface] = useState<TricksSurface>('atlas');
  const [practiceMode, setPracticeMode] = useState<TrickPracticeMode>('quiz');
  const [selectedTopic, setSelectedTopic] = useState<TrickTopicTag | 'all'>('all');
  const [weakOnly, setWeakOnly] = useState(false);
  const [autoAdvanceOnCorrect, setAutoAdvanceOnCorrect] = useState(true);
  const [hideAnswersInAtlas, setHideAnswersInAtlas] = useState(false);
  const [peekedIds, setPeekedIds] = useState<Record<string, boolean>>({});
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);

  const [currentTrickId, setCurrentTrickId] = useState<string>(
    () => tricks[0]?.id ?? '',
  );
  const [questionKey, setQuestionKey] = useState<number>(1);
  const recentIdsRef = useRef<string[]>(tricks[0]?.id ? [tricks[0].id] : []);

  const topicTricks = useMemo(
    () => getTrickPool(tricks, selectedTopic, false, trickItemsProgress),
    [tricks, selectedTopic, trickItemsProgress],
  );

  const activePool = useMemo(
    () => getTrickPool(tricks, selectedTopic, weakOnly, trickItemsProgress),
    [tricks, selectedTopic, weakOnly, trickItemsProgress],
  );

  const currentItem: FormulaItem | null = useMemo(() => {
    if (activePool.length === 0) return null;
    return activePool.find((t) => t.id === currentTrickId) ?? activePool[0];
  }, [activePool, currentTrickId]);

  const totalMastered = useMemo(
    () =>
      tricks.filter((t) => isMasteredFormula(trickItemsProgress[t.id])).length,
    [tricks, trickItemsProgress],
  );

  const totalPracticed = useMemo(
    () =>
      tricks.filter((t) => (trickItemsProgress[t.id]?.attempts ?? 0) > 0).length,
    [tricks, trickItemsProgress],
  );

  const totalWeak = useMemo(
    () => tricks.filter((t) => isWeakFormula(trickItemsProgress[t.id])).length,
    [tricks, trickItemsProgress],
  );

  const topicPracticed = useMemo(
    () =>
      topicTricks.filter((t) => (trickItemsProgress[t.id]?.attempts ?? 0) > 0)
        .length,
    [topicTricks, trickItemsProgress],
  );

  const topicMastered = useMemo(
    () =>
      topicTricks.filter((t) => isMasteredFormula(trickItemsProgress[t.id]))
        .length,
    [topicTricks, trickItemsProgress],
  );

  const selectNextFromPool = useCallback(
    (
      pool: readonly FormulaItem[],
      recentHistory: readonly string[],
      progressOverride?: Record<string, FormulaProgress>,
    ) => {
      const next = pickNextFormula(
        pool,
        progressOverride ?? trickItemsProgress,
        recentHistory,
      );
      if (next) {
        setCurrentTrickId(next.id);
        setQuestionKey((k) => k + 1);
        recentIdsRef.current = [...recentHistory, next.id].slice(-4);
      }
    },
    [trickItemsProgress],
  );

  const handleNext = useCallback(() => {
    const history = currentItem
      ? [...recentIdsRef.current.filter((id) => id !== currentItem.id), currentItem.id].slice(-4)
      : recentIdsRef.current;
    selectNextFromPool(activePool, history);
  }, [activePool, currentItem, selectNextFromPool]);

  const handleSelectTopic = useCallback(
    (topic: TrickTopicTag | 'all') => {
      setSelectedTopic(topic);
      const nextPool = getTrickPool(tricks, topic, weakOnly, trickItemsProgress);
      recentIdsRef.current = [];
      selectNextFromPool(nextPool, []);
    },
    [tricks, weakOnly, trickItemsProgress, selectNextFromPool],
  );

  const handleToggleWeakOnly = useCallback(() => {
    const nextWeakOnly = !weakOnly;
    setWeakOnly(nextWeakOnly);
    if (nextWeakOnly) {
      setSurface('practice');
    }
    const nextPool = getTrickPool(
      tricks,
      selectedTopic,
      nextWeakOnly,
      trickItemsProgress,
    );
    recentIdsRef.current = [];
    selectNextFromPool(nextPool, []);
  }, [weakOnly, tricks, selectedTopic, trickItemsProgress, selectNextFromPool]);

  const handleJumpPracticeSingle = useCallback(
    (trickId: string, mode: TrickPracticeMode) => {
      setWeakOnly(false);
      setPracticeMode(mode);
      setSurface('practice');
      setCurrentTrickId(trickId);
      setQuestionKey((k) => k + 1);
      recentIdsRef.current = [trickId];
    },
    [],
  );

  const handleSaveCustomTrick = useCallback(
    (draft: CustomFormulaDraft, practiceNow: boolean) => {
      const created = onAddCustomTrick({
        ...draft,
        category: 'exam_tricks',
      });
      if (practiceNow) {
        setSelectedTopic('all');
        setWeakOnly(false);
        setSurface('practice');
        setCurrentTrickId(created.id);
        setQuestionKey((k) => k + 1);
        recentIdsRef.current = [created.id];
      }
    },
    [onAddCustomTrick],
  );

  const handleDeleteTrick = useCallback(
    (trickId: string) => {
      onDeleteCustomTrick(trickId);
      if (currentTrickId === trickId) {
        const remaining = activePool.filter((item) => item.id !== trickId);
        recentIdsRef.current = recentIdsRef.current.filter((id) => id !== trickId);
        selectNextFromPool(remaining, recentIdsRef.current);
      }
    },
    [onDeleteCustomTrick, currentTrickId, activePool, selectNextFromPool],
  );

  const toggleHideAnswers = useCallback(() => {
    setHideAnswersInAtlas((prev) => {
      const next = !prev;
      if (next) {
        setPeekedIds({});
      }
      return next;
    });
  }, []);

  const modalDefaultTopic: TrickTopicTag =
    selectedTopic === 'all' ? '极限与连续' : selectedTopic;

  return (
    <div className="space-y-5">
      {/* Top 3 Stats Strip */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>已掌握秒杀技巧</span>
            <Award className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-100">
              {totalMastered}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              / {tricks.length} 招（已练 {totalPracticed}）
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            handleToggleWeakOnly();
          }}
          className={`rounded-2xl border p-4 text-left shadow-xs transition cursor-pointer ${
            weakOnly && surface === 'practice'
              ? 'border-amber-500/50 bg-amber-500/10'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-amber-400/60'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>待强化技巧</span>
            <AlertTriangle
              className={`h-4 w-4 ${
                totalWeak > 0 ? 'text-amber-500' : 'text-slate-400'
              }`}
            />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-100">
              {totalWeak}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {weakOnly && surface === 'practice'
                ? '正在专攻薄弱项'
                : totalWeak > 0
                  ? '点击专攻错题'
                  : '目前零失误'}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenAiSettings}
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left shadow-xs transition hover:border-indigo-400/60 cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>AI 自由口述判题</span>
            {isAiConfigured ? (
              <Bot className="h-4 w-4 text-emerald-500" />
            ) : (
              <Settings2 className="h-4 w-4 text-indigo-500" />
            )}
          </div>
          <div className="mt-2 flex items-center gap-2">
            {isAiConfigured ? (
              <>
                <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                <span className="truncate font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                  {aiConfig.model}
                </span>
              </>
            ) : (
              <span className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                配置 API Key 解锁口述
              </span>
            )}
          </div>
        </button>
      </section>

      {/* Main Toolbar */}
      <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Surface Switcher: Atlas vs Practice */}
          <div className="inline-flex rounded-xl bg-[var(--bg-canvas)] p-1 ring-1 ring-inset ring-[var(--border-subtle)]">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                setSurface('atlas');
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                surface === 'atlas'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>图鉴速览 ({tricks.length})</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                setSurface('practice');
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                surface === 'practice'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              <span>互动速练</span>
            </button>
          </div>

          {/* Right Context Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {surface === 'atlas' ? (
              <button
                type="button"
                onClick={toggleHideAnswers}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  hideAnswersInAtlas
                    ? 'border-amber-500/45 bg-amber-500/12 text-amber-800 dark:text-amber-300'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-600 hover:border-indigo-400 dark:text-slate-300'
                }`}
              >
                {hideAnswersInAtlas ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
                <span>{hideAnswersInAtlas ? '已遮盖答案（自测中）' : '遮盖答案自测'}</span>
              </button>
            ) : (
              <>
                {/* 3 Practice Sub-Modes */}
                <div className="inline-flex rounded-xl bg-[var(--bg-canvas)] p-1 ring-1 ring-inset ring-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setPracticeMode('quiz');
                    }}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                      practiceMode === 'quiz'
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    <ListChecks className="h-3.5 w-3.5" />
                    <span>四选一</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setPracticeMode('flashcard');
                    }}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                      practiceMode === 'flashcard'
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>闪卡</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setPracticeMode('ai');
                    }}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                      practiceMode === 'ai'
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    <Bot className="h-3.5 w-3.5" />
                    <span>AI 口述</span>
                  </button>
                </div>

                {practiceMode === 'quiz' && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setAutoAdvanceOnCorrect((prev) => !prev);
                    }}
                    className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                      autoAdvanceOnCorrect
                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Zap className="h-3.5 w-3.5" />
                    <span>自动切题</span>
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                setCustomModalOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-indigo-500/30 bg-indigo-500/8 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-500/15 dark:text-indigo-300 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>新增技巧</span>
            </button>
          </div>
        </div>

        {/* Topic Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                handleSelectTopic('all');
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                selectedTopic === 'all'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-[var(--bg-canvas)] text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              全部专题 ({tricks.length})
            </button>

            {TRICK_TOPICS.map((topic) => {
              const count = tricks.filter(
                (t) => (t.trickTopic ?? '极限与连续') === topic,
              ).length;
              const active = selectedTopic === topic;
              return (
                <button
                  key={topic}
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handleSelectTopic(topic);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-[var(--bg-canvas)] text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {topic} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              本专题：
              <strong className="font-mono text-slate-700 dark:text-slate-200">
                {topicPracticed}/{topicTricks.length}
              </strong>{' '}
              已练 ·{' '}
              <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                {topicMastered}/{topicTricks.length}
              </strong>{' '}
              已掌握
            </span>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* Surface A: Atlas Gallery                                            */}
      {/* =================================================================== */}
      {surface === 'atlas' ? (
        <div className="space-y-4">
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {topicTricks.map((trick) => {
              const stat = trickItemsProgress[trick.id];
              const mastered = isMasteredFormula(stat);
              const weak = isWeakFormula(stat);
              const mastery = stat?.mastery ?? 0;
              const masked = hideAnswersInAtlas && !peekedIds[trick.id];

              return (
                <article
                  key={trick.id}
                  className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs transition hover:border-indigo-400/60"
                >
                  <div className="space-y-3">
                    {/* Card Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                          {trick.trickTopic ?? '秒杀技巧'}
                        </span>
                        {trick.isCustom && (
                          <span className="rounded-full bg-violet-500/12 px-2 py-0.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                            自定义
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {mastered ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            已掌握 {mastery}%
                          </span>
                        ) : weak ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/12 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                            <RotateCcw className="h-3 w-3" />
                            待强化 {mastery}%
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                            {mastery > 0 ? `熟练度 ${mastery}%` : '未练'}
                          </span>
                        )}

                        {trick.isCustom && (
                          <button
                            type="button"
                            aria-label={`删除自定义技巧 ${trick.title}`}
                            title="删除此自定义技巧"
                            onClick={() => handleDeleteTrick(trick.id)}
                            className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-rose-500/25 bg-rose-500/8 text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Title */}
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {trick.title}
                    </h3>

                    {/* Trigger Signal */}
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-3 space-y-2">
                      {trick.promptLead && (
                        <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">
                          <RichMathText segments={trick.promptLead} />
                        </p>
                      )}
                      {trick.promptTex && (
                        <div className="text-slate-900 dark:text-slate-100">
                          <MathFormula
                            tex={trick.promptTex}
                            block
                            ariaLabel={trick.title}
                          />
                        </div>
                      )}
                    </div>

                    {/* Action & Mnemonic (maskable for self-testing) */}
                    {masked ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPeekedIds((prev) => ({ ...prev, [trick.id]: true }))
                        }
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-indigo-400/60 bg-indigo-500/5 px-4 py-4 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-500/12 dark:text-indigo-300 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>心里想好动作了吗？点击揭晓秒杀公式与口诀</span>
                      </button>
                    ) : (
                      <div className="space-y-2.5">
                        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-3.5 py-3 space-y-2 dark:bg-emerald-500/10">
                          <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                            一秒触发动作
                          </div>
                          <div className="text-sm font-medium leading-7 text-slate-900 dark:text-slate-100">
                            {trick.answerSegments ? (
                              <RichMathText segments={trick.answerSegments} />
                            ) : (
                              <MathFormula tex={trick.answerTex} block />
                            )}
                          </div>
                          {trick.mnemonicFormulaTex && (
                            <div className="cc-mnemonic-formula rounded-lg border border-emerald-500/20 bg-[var(--bg-surface)] px-3 py-2 text-xs text-slate-900 dark:text-slate-100">
                              <MathFormula tex={trick.mnemonicFormulaTex} block />
                            </div>
                          )}
                        </div>

                        <div className="flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/8 px-3 py-2.5 text-xs leading-6 text-slate-700 dark:text-slate-300">
                          <Lightbulb className="mt-1 h-3.5 w-3.5 shrink-0 text-amber-500" />
                          <div className="min-w-0 flex-1">
                            <RichMathText segments={trick.mnemonic} />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Card Footer Actions */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                    <button
                      type="button"
                      onClick={() => handleJumpPracticeSingle(trick.id, 'quiz')}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-400 hover:text-indigo-700 dark:text-slate-200 dark:hover:text-indigo-300 cursor-pointer"
                    >
                      <Play className="h-3 w-3" />
                      <span>刷这一招</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleJumpPracticeSingle(trick.id, 'ai')}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600/10 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-600/20 dark:bg-indigo-500/15 dark:text-indigo-300 cursor-pointer"
                    >
                      <Bot className="h-3.5 w-3.5" />
                      <span>AI 口述考我</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </section>

          {/* Subtle Reset Footer */}
          {totalPracticed > 0 && (
            <div className="flex items-center justify-end">
              {!confirmingReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmingReset(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>重置技巧熟练度（保留自定义技巧）</span>
                </button>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/8 px-3 py-1.5">
                  <span className="text-xs font-medium text-rose-700 dark:text-rose-300">
                    确认清空全部技巧熟练度？
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onResetTrickProgress();
                      setConfirmingReset(false);
                    }}
                    className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer"
                  >
                    确认
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingReset(false)}
                    className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    取消
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* ================================================================= */
        /* Surface B: Interactive Practice (Quiz / Flashcard / AI Oral)      */
        /* ================================================================= */
        <div>
          {currentItem ? (
            practiceMode === 'quiz' ? (
              <QuizCard
                key={`trick-quiz-${currentItem.id}-${questionKey}`}
                item={currentItem}
                fallbackPool={tricks}
                progress={trickItemsProgress[currentItem.id]}
                keyboardEnabled={!customModalOpen && !parentModalOpen}
                autoAdvanceOnCorrect={autoAdvanceOnCorrect}
                onAnswer={onRecordTrickOutcome}
                onNext={handleNext}
              />
            ) : practiceMode === 'flashcard' ? (
              <FlashcardDeck
                key={`trick-flash-${currentItem.id}-${questionKey}`}
                item={currentItem}
                progress={trickItemsProgress[currentItem.id]}
                keyboardEnabled={!customModalOpen && !parentModalOpen}
                onRate={onRecordTrickOutcome}
                onNext={handleNext}
              />
            ) : (
              <TrickAiCard
                key={`trick-ai-${currentItem.id}-${questionKey}`}
                item={currentItem}
                progress={trickItemsProgress[currentItem.id]}
                aiConfig={aiConfig}
                isAiConfigured={isAiConfigured}
                keyboardEnabled={!customModalOpen && !parentModalOpen}
                onOpenAiSettings={onOpenAiSettings}
                onSwitchToQuiz={() => setPracticeMode('quiz')}
                onAnswer={onRecordTrickOutcome}
                onNext={handleNext}
              />
            )
          ) : (
            <section className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-slate-100">
                当前专题暂无待强化技巧！
              </h3>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                所有技巧错题已攻克或尚未产生失误，切回全部技巧继续保持高速触发直觉，或切回「图鉴速览」快速浏览。
              </p>
              <button
                type="button"
                onClick={() => {
                  setWeakOnly(false);
                  const pool = getTrickPool(
                    tricks,
                    selectedTopic,
                    false,
                    trickItemsProgress,
                  );
                  selectNextFromPool(pool, []);
                }}
                className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>返回全部技巧继续速练</span>
              </button>
            </section>
          )}
        </div>
      )}

      {/* Add Custom Trick Modal */}
      <CustomCardModal
        open={customModalOpen}
        scope="trick"
        defaultCategory="exam_tricks"
        defaultTrickTopic={modalDefaultTopic}
        aiConfig={aiConfig}
        isAiConfigured={isAiConfigured}
        onClose={() => setCustomModalOpen(false)}
        onSave={handleSaveCustomTrick}
      />
    </div>
  );
}
