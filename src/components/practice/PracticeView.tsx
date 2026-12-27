import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookmarkCheck,
  BookOpenCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  FlaskConical,
  Play,
  Shuffle,
  Sparkles,
  Target,
  Trash2,
  Wand2,
  XCircle,
} from 'lucide-react';
import {
  getWeakLabRecommendations,
  PRACTICE_QUESTIONS,
} from '../../data/practice';
import type { AiConfig } from '../../types/ai';
import {
  getEffectiveMistakeStage,
  getPracticeChapterMeta,
  isMistakeReviewDue,
  PRACTICE_CHAPTERS,
  type MistakeMasteryStage,
  type MistakeReasonTag,
  type MistakeReviewIntervalHours,
  type PracticeChapterId,
  type PracticeDifficulty,
  type PracticeQuestion,
  type PracticeQuestionRecord,
  type PracticeQuestionType,
} from '../../types/practice';
import type { CalcCraftStorage, PracticeSubTab } from '../../types/storage';
import { generateMistakeVariantQuestion } from '../../utils/aiPractice';
import { RichMathText } from '../common/RichMathText';
import { AiSettingsModal } from '../trigger/AiSettingsModal';
import { AiGeneratorModal } from './AiGeneratorModal';
import { MistakeNotebook } from './MistakeNotebook';
import { PracticeQuestionCard } from './PracticeQuestionCard';

interface PracticeViewProps {
  storage: CalcCraftStorage;
  activeSubTab: PracticeSubTab;
  onChangeSubTab: (tab: PracticeSubTab) => void;
  aiConfig: AiConfig;
  isAiConfigured: boolean;
  onUpdateAiConfig: (next: AiConfig) => void;
  onClearAiConfig: () => void;
  onRecordAttempt: (
    questionId: string,
    outcome: {
      status: 'correct' | 'partial' | 'wrong';
      score?: number;
      maxScore?: number;
      answerText?: string;
      feedback?: string;
      aiQuestion?: PracticeQuestion;
    },
  ) => void;
  onToggleBookmark: (questionId: string, aiQuestion?: PracticeQuestion) => void;
  onSaveAiQuestion: (question: PracticeQuestion) => void;
  onDeleteAiQuestion: (questionId: string) => void;
  onUpdateMistakeMeta: (
    questionId: string,
    patch: {
      reasonTags?: MistakeReasonTag[];
      note?: string;
      inMistakeBook?: boolean;
      mistakeResolved?: boolean;
      mistakeStage?: MistakeMasteryStage;
    },
  ) => void;
  onAddDistilledInsights: (
    questionId: string,
    items: readonly { text: string; tierLabel?: string }[],
    aiQuestion?: PracticeQuestion,
  ) => void;
  onRemoveDistilledInsight: (questionId: string, insightId: string) => void;
  onChangeReviewInterval: (hours: MistakeReviewIntervalHours) => void;
  onJumpToLabFormula: () => void;
  onJumpToLabTrick: () => void;
}

const TYPE_LABEL: Record<PracticeQuestionType, string> = {
  choice: '选择题',
  fill: '填空题',
  written: '解答题',
};

const DIFF_LABEL: Record<PracticeDifficulty, string> = {
  basic: '基础',
  standard: '常规',
  challenge: '拔高',
};

interface ActiveSession {
  label: string;
  queueIds: string[];
  index: number;
  returnTab: PracticeSubTab;
}

export function PracticeView({
  storage,
  activeSubTab,
  onChangeSubTab,
  aiConfig,
  isAiConfigured,
  onUpdateAiConfig,
  onClearAiConfig,
  onRecordAttempt,
  onToggleBookmark,
  onSaveAiQuestion,
  onDeleteAiQuestion,
  onUpdateMistakeMeta,
  onAddDistilledInsights,
  onRemoveDistilledInsight,
  onChangeReviewInterval,
  onJumpToLabFormula,
  onJumpToLabTrick,
}: PracticeViewProps) {
  const practiceRecords = storage.practice.records;
  const savedAiQuestions = storage.practice.savedAiQuestions;
  const reviewIntervalHours = storage.practice.reviewIntervalHours;

  const [chapterFilter, setChapterFilter] = useState<PracticeChapterId | 'all'>('all');
  const [sectionFilter, setSectionFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<PracticeQuestionType | 'all'>('all');
  const [diffFilter, setDiffFilter] = useState<PracticeDifficulty | 'all'>('all');
  const [onlyUnmastered, setOnlyUnmastered] = useState(false);
  const [onlyWeakLinked, setOnlyWeakLinked] = useState(false);
  const [onlySavedAi, setOnlySavedAi] = useState(false);

  // Ephemeral AI-generated / variant questions (kept in memory until wrong or manually saved)
  const [ephemeralAiMap, setEphemeralAiMap] = useState<Record<string, PracticeQuestion>>({});
  const [session, setSession] = useState<ActiveSession | null>(null);

  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [generatingVariantForId, setGeneratingVariantForId] = useState<string | null>(null);
  const [variantError, setVariantError] = useState<string | null>(null);
  const variantAbortRef = useRef<AbortController | null>(null);

  const allBankQuestions = useMemo(
    () => [...savedAiQuestions, ...PRACTICE_QUESTIONS],
    [savedAiQuestions],
  );

  // Includes current-session ephemeral AI questions so consecutive generations avoid duplicates too
  const allKnownQuestions = useMemo(
    () => [...Object.values(ephemeralAiMap), ...savedAiQuestions, ...PRACTICE_QUESTIONS],
    [ephemeralAiMap, savedAiQuestions],
  );

  const savedAiIdSet = useMemo(
    () => new Set(savedAiQuestions.map((q) => q.id)),
    [savedAiQuestions],
  );

  const questionById = useMemo(() => {
    const map = new Map<string, PracticeQuestion>();
    for (const q of PRACTICE_QUESTIONS) map.set(q.id, q);
    for (const q of savedAiQuestions) map.set(q.id, q);
    for (const q of Object.values(ephemeralAiMap)) map.set(q.id, q);
    return map;
  }, [savedAiQuestions, ephemeralAiMap]);

  const weakRec = useMemo(
    () => getWeakLabRecommendations(storage.drill.items, storage.trigger.trickItems),
    [storage.drill.items, storage.trigger.trickItems],
  );
  const weakQuestionIdSet = useMemo(() => new Set(weakRec.questionIds), [weakRec.questionIds]);

  const now = Date.now();
  const activeMistakeCount = useMemo(
    () =>
      Object.values(practiceRecords).filter(
        (r) => r.inMistakeBook && getEffectiveMistakeStage(r) !== 'mastered',
      ).length,
    [practiceRecords],
  );
  const dueReviewCount = useMemo(
    () =>
      Object.values(practiceRecords).filter((r) => isMistakeReviewDue(r, now)).length,
    [practiceRecords, now],
  );

  const completedCorrectCount = useMemo(
    () =>
      allBankQuestions.filter((q) => practiceRecords[q.id]?.lastStatus === 'correct').length,
    [allBankQuestions, practiceRecords],
  );

  const activeChapterMeta =
    chapterFilter === 'all' ? null : getPracticeChapterMeta(chapterFilter);

  const filteredQuestions = useMemo(() => {
    return allBankQuestions.filter((q) => {
      if (onlySavedAi && !q.isAiGenerated) return false;
      if (chapterFilter !== 'all' && q.chapter !== chapterFilter) return false;
      if (sectionFilter !== 'all' && q.section !== sectionFilter) return false;
      if (typeFilter !== 'all' && q.type !== typeFilter) return false;
      if (diffFilter !== 'all' && q.difficulty !== diffFilter) return false;
      if (onlyUnmastered && practiceRecords[q.id]?.lastStatus === 'correct') return false;
      if (onlyWeakLinked && !weakQuestionIdSet.has(q.id)) return false;
      return true;
    });
  }, [
    allBankQuestions,
    onlySavedAi,
    chapterFilter,
    sectionFilter,
    typeFilter,
    diffFilter,
    onlyUnmastered,
    onlyWeakLinked,
    practiceRecords,
    weakQuestionIdSet,
  ]);

  const startSession = (
    ids: string[],
    label: string,
    startIndex = 0,
    returnTab: PracticeSubTab = activeSubTab,
  ) => {
    if (ids.length === 0) return;
    setVariantError(null);
    setSession({
      label,
      queueIds: ids,
      index: Math.max(0, Math.min(startIndex, ids.length - 1)),
      returnTab,
    });
  };

  const handleShuffleStart = () => {
    const ids = filteredQuestions.map((q) => q.id);
    for (let i = ids.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    startSession(ids, '随机乱序刷题', 0, 'bank');
  };

  const handleAiQuestionsGenerated = (questions: PracticeQuestion[], sessionLabel: string) => {
    setEphemeralAiMap((prev) => {
      const next = { ...prev };
      for (const q of questions) {
        next[q.id] = q;
      }
      return next;
    });
    startSession(
      questions.map((q) => q.id),
      sessionLabel,
      0,
      activeSubTab,
    );
  };

  const handleGenerateVariant = async (
    sourceQuestion: PracticeQuestion,
    sourceRecord?: PracticeQuestionRecord,
  ) => {
    if (generatingVariantForId !== null) return;
    if (!isAiConfigured) {
      setAiModalOpen(true);
      return;
    }

    variantAbortRef.current?.abort();
    const controller = new AbortController();
    variantAbortRef.current = controller;
    setGeneratingVariantForId(sourceQuestion.id);
    setVariantError(null);

    try {
      const variant = await generateMistakeVariantQuestion(
        aiConfig,
        sourceQuestion,
        sourceRecord,
        controller.signal,
        allKnownQuestions,
      );
      setEphemeralAiMap((prev) => ({ ...prev, [variant.id]: variant }));
      startSession(
        [variant.id],
        `同类变式验真 · ${sourceQuestion.title}`,
        0,
        session?.returnTab ?? activeSubTab,
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setVariantError(err instanceof Error ? err.message : '生成同类变式题失败，请重试。');
    } finally {
      setGeneratingVariantForId(null);
      variantAbortRef.current = null;
    }
  };

  const currentQuestion: PracticeQuestion | null = session
    ? questionById.get(session.queueIds[session.index]) ?? null
    : null;

  return (
    <div className="space-y-5">
      {variantError && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2">
            <XCircle className="h-4 w-4 shrink-0" />
            <span>{variantError}</span>
          </div>
          <button
            type="button"
            onClick={() => setVariantError(null)}
            className="text-xs font-semibold hover:underline cursor-pointer"
          >
            关闭
          </button>
        </div>
      )}

      {/* Focused Question Practice Session View */}
      {session && currentQuestion ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const backTab = session.returnTab;
                  setSession(null);
                  onChangeSubTab(backTab);
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-emerald-400 hover:text-emerald-700 dark:text-slate-200 dark:hover:text-emerald-300 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回列表</span>
              </button>
              <span className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">
                {session.label}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span className="rounded-lg bg-emerald-500/12 px-2.5 py-1 font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300">
                {session.index + 1} / {session.queueIds.length}
              </span>
              <button
                type="button"
                disabled={session.index <= 0}
                onClick={() =>
                  setSession((prev) =>
                    prev && prev.index > 0 ? { ...prev, index: prev.index - 1 } : prev,
                  )
                }
                aria-label="上一题"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-slate-600 transition hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={session.index >= session.queueIds.length - 1}
                onClick={() =>
                  setSession((prev) =>
                    prev && prev.index < prev.queueIds.length - 1
                      ? { ...prev, index: prev.index + 1 }
                      : prev,
                  )
                }
                aria-label="下一题"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-slate-600 transition hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <PracticeQuestionCard
            key={currentQuestion.id}
            question={currentQuestion}
            record={practiceRecords[currentQuestion.id]}
            isSavedAiQuestion={savedAiIdSet.has(currentQuestion.id)}
            reviewIntervalHours={reviewIntervalHours}
            aiConfig={aiConfig}
            isAiConfigured={isAiConfigured}
            variantBusy={generatingVariantForId === currentQuestion.id}
            onOpenAiSettings={() => setAiModalOpen(true)}
            onRecordAttempt={onRecordAttempt}
            onToggleBookmark={onToggleBookmark}
            onSaveAiQuestion={onSaveAiQuestion}
            onUpdateMistakeMeta={onUpdateMistakeMeta}
            onAddDistilledInsights={onAddDistilledInsights}
            onRemoveDistilledInsight={onRemoveDistilledInsight}
            onGenerateVariant={(q, rec) => void handleGenerateVariant(q, rec)}
            onJumpToLabFormula={onJumpToLabFormula}
            onJumpToLabTrick={onJumpToLabTrick}
            onNextQuestion={
              session.index < session.queueIds.length - 1
                ? () =>
                    setSession((prev) =>
                      prev ? { ...prev, index: prev.index + 1 } : prev,
                    )
                : undefined
            }
          />
        </div>
      ) : (
        <>
          {/* Top Sub-Tab Bar + AI Autonomous Question Generator CTA */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl bg-[var(--bg-surface)] p-1 ring-1 ring-inset ring-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => onChangeSubTab('bank')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  activeSubTab === 'bank'
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
                }`}
              >
                <BookOpenCheck className="h-3.5 w-3.5" />
                <span>专题刷题 ({allBankQuestions.length})</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeSubTab('mistakes')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  activeSubTab === 'mistakes'
                    ? 'bg-rose-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
                }`}
              >
                <BookmarkCheck className="h-3.5 w-3.5" />
                <span>错题本</span>
                {activeMistakeCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] ${
                      activeSubTab === 'mistakes'
                        ? 'bg-white/25 text-white'
                        : dueReviewCount > 0
                          ? 'bg-orange-500/20 text-orange-700 dark:text-orange-300'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {dueReviewCount > 0 ? `${dueReviewCount}到期` : activeMistakeCount}
                  </span>
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setGeneratorOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95 cursor-pointer"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>AI 自主命题</span>
              </button>
              <span className="hidden text-xs text-slate-500 dark:text-slate-400 sm:inline">
                已攻克{' '}
                <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                  {completedCorrectCount}/{allBankQuestions.length}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setAiModalOpen(true)}
                className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
              >
                AI / 识图设置
              </button>
            </div>
          </div>

          {activeSubTab === 'mistakes' ? (
            <MistakeNotebook
              questions={allBankQuestions}
              records={practiceRecords}
              reviewIntervalHours={reviewIntervalHours}
              generatingVariantForId={generatingVariantForId}
              onChangeReviewInterval={onChangeReviewInterval}
              onStartMistakeDrill={(ids, label) => startSession(ids, label, 0, 'mistakes')}
              onOpenQuestion={(id) => startSession([id], '错题重做 / 复测', 0, 'mistakes')}
              onGenerateVariant={(q, rec) => void handleGenerateVariant(q, rec)}
              onOpenAiTargetedGenerator={() => setGeneratorOpen(true)}
              onDeleteAiQuestion={onDeleteAiQuestion}
              onUpdateMistakeMeta={onUpdateMistakeMeta}
              onJumpToLabFormula={onJumpToLabFormula}
              onJumpToLabTrick={onJumpToLabTrick}
            />
          ) : (
            <div className="space-y-4">
              {/* Intuition Lab Linkage + AI Targeted Generation Hero Banner */}
              <div className="cc-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-500/25 bg-gradient-to-r from-indigo-500/[0.08] via-emerald-500/[0.05] to-transparent p-4">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-800 dark:text-indigo-300">
                    <FlaskConical className="h-4 w-4" />
                    <span>薄弱定向巩固 · AI 靶向自主命题</span>
                  </div>
                  {weakRec.questionIds.length > 0 ? (
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      实验室检测到{' '}
                      <strong className="font-mono text-indigo-700 dark:text-indigo-300">
                        {weakRec.weakFormulaIds.length}
                      </strong>{' '}
                      条待强化公式与{' '}
                      <strong className="font-mono text-amber-700 dark:text-amber-300">
                        {weakRec.weakTrickIds.length}
                      </strong>{' '}
                      条待强化技巧，已匹配{' '}
                      <strong className="font-mono text-emerald-700 dark:text-emerald-300">
                        {weakRec.questionIds.length}
                      </strong>{' '}
                      道关联题；也可点右侧让 AI 读取全站错题定制新题！
                    </p>
                  ) : (
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      支持按教材全 4 章刷内置 64 题，或随时召唤「AI 自主命题」按指定专题 / 错题本上下文实时出新题（三段式渐进提示 + 蒸馏金句回错题本）。
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {weakRec.questionIds.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          startSession(
                            weakRec.questionIds,
                            '直觉实验室薄弱定向巩固',
                            0,
                            'bank',
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 cursor-pointer"
                      >
                        <Target className="h-3.5 w-3.5" />
                        <span>定向刷 {weakRec.questionIds.length} 题</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setOnlyWeakLinked((v) => !v)}
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                          onlyWeakLinked
                            ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {onlyWeakLinked ? '显示全部' : '仅看关联题'}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setGeneratorOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-500/10 dark:text-indigo-300 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>错题靶向出新题</span>
                  </button>
                </div>
              </div>

              {/* Chapter + Section + Type Filter Card */}
              <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setChapterFilter('all');
                      setSectionFilter('all');
                      setOnlySavedAi(false);
                    }}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                      chapterFilter === 'all' && !onlySavedAi
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'bg-[var(--bg-canvas)] text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    全教材 4 章 ({allBankQuestions.length})
                  </button>
                  {PRACTICE_CHAPTERS.map((ch) => {
                    const count = allBankQuestions.filter((q) => q.chapter === ch.id).length;
                    const active = chapterFilter === ch.id && !onlySavedAi;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          setChapterFilter(ch.id);
                          setSectionFilter('all');
                          setOnlySavedAi(false);
                        }}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                          active
                            ? 'bg-emerald-600 text-white shadow-2xs'
                            : 'bg-[var(--bg-canvas)] text-slate-600 hover:text-slate-900 dark:text-slate-300'
                        }`}
                      >
                        {ch.shortTitle} ({count})
                      </button>
                    );
                  })}
                  {savedAiQuestions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setOnlySavedAi((v) => !v);
                        setChapterFilter('all');
                        setSectionFilter('all');
                      }}
                      className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                        onlySavedAi
                          ? 'bg-indigo-600 text-white shadow-2xs'
                          : 'bg-indigo-500/10 text-indigo-700 hover:bg-indigo-500/18 dark:text-indigo-300'
                      }`}
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>AI 收藏/错题 ({savedAiQuestions.length})</span>
                    </button>
                  )}
                </div>

                {activeChapterMeta && !onlySavedAi && (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)] pt-2.5">
                    <span className="text-[11px] font-semibold text-slate-400">小节：</span>
                    <button
                      type="button"
                      onClick={() => setSectionFilter('all')}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
                        sectionFilter === 'all'
                          ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                          : 'bg-[var(--bg-canvas)] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      本章全部
                    </button>
                    {activeChapterMeta.sections.map((sec) => {
                      const secCount = allBankQuestions.filter(
                        (q) => q.chapter === activeChapterMeta.id && q.section === sec.id,
                      ).length;
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => setSectionFilter(sec.id)}
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
                            sectionFilter === sec.id
                              ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                              : 'bg-[var(--bg-canvas)] text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {sec.shortLabel} ({secCount})
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['all', 'choice', 'fill', 'written'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTypeFilter(t)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                          typeFilter === t
                            ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                            : 'bg-[var(--bg-canvas)] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {t === 'all' ? '全题型' : TYPE_LABEL[t]}
                      </button>
                    ))}
                    <span className="mx-0.5 text-slate-300 dark:text-slate-700">|</span>
                    {(['all', 'basic', 'standard', 'challenge'] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDiffFilter(d)}
                        className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                          diffFilter === d
                            ? 'bg-indigo-600 text-white'
                            : 'bg-[var(--bg-canvas)] text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {d === 'all' ? '全难度' : DIFF_LABEL[d]}
                      </button>
                    ))}
                    <label className="ml-1 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={onlyUnmastered}
                        onChange={(e) => setOnlyUnmastered(e.target.checked)}
                        className="rounded accent-emerald-600"
                      />
                      <span>仅看未掌握</span>
                    </label>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={filteredQuestions.length === 0}
                      onClick={() =>
                        startSession(
                          filteredQuestions.map((q) => q.id),
                          onlySavedAi
                            ? 'AI 收藏题专练'
                            : activeChapterMeta
                              ? `${activeChapterMeta.shortTitle}顺序刷题`
                              : '当前筛选顺序刷题',
                          0,
                          'bank',
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-500 disabled:opacity-45 cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>顺序刷 ({filteredQuestions.length})</span>
                    </button>
                    <button
                      type="button"
                      disabled={filteredQuestions.length === 0}
                      onClick={handleShuffleStart}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-emerald-400 hover:text-emerald-700 disabled:opacity-45 dark:text-slate-200 cursor-pointer"
                    >
                      <Shuffle className="h-3.5 w-3.5" />
                      <span>乱序刷</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Question List Grid */}
              {filteredQuestions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center">
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    当前筛选条件下暂无题目
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setChapterFilter('all');
                      setSectionFilter('all');
                      setTypeFilter('all');
                      setDiffFilter('all');
                      setOnlyUnmastered(false);
                      setOnlyWeakLinked(false);
                      setOnlySavedAi(false);
                    }}
                    className="mt-3 rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                  >
                    重置筛选条件
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {filteredQuestions.map((q, idx) => {
                    const rec = practiceRecords[q.id];
                    const stage = getEffectiveMistakeStage(rec);
                    const due = isMistakeReviewDue(rec, now);
                    const isWeakMatch = weakQuestionIdSet.has(q.id);
                    const chMeta = getPracticeChapterMeta(q.chapter);
                    return (
                      <div
                        key={q.id}
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          startSession(
                            filteredQuestions.map((item) => item.id),
                            onlySavedAi
                              ? 'AI 收藏题'
                              : activeChapterMeta
                                ? activeChapterMeta.shortTitle
                                : '专题刷题',
                            idx,
                            'bank',
                          )
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            startSession(
                              filteredQuestions.map((item) => item.id),
                              activeChapterMeta ? activeChapterMeta.shortTitle : '专题刷题',
                              idx,
                              'bank',
                            );
                          }
                        }}
                        className="group flex flex-col justify-between gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left transition hover:border-emerald-500/50 hover:shadow-sm cursor-pointer"
                      >
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 font-bold text-emerald-700 dark:text-emerald-300">
                                {chMeta.order}.{q.section.split('.')[1] ?? '1'} · {TYPE_LABEL[q.type]}
                              </span>
                              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                {DIFF_LABEL[q.difficulty]}
                              </span>
                              {q.isAiGenerated && (
                                <span className="inline-flex items-center gap-0.5 rounded-md bg-indigo-500/15 px-1.5 py-0.5 font-bold text-indigo-700 dark:text-indigo-300">
                                  <Sparkles className="h-3 w-3" />
                                  <span>{q.aiSource === 'variant' ? '变式' : 'AI'}</span>
                                </span>
                              )}
                              {isWeakMatch && (
                                <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-800 dark:text-amber-300">
                                  薄弱关联
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1">
                              {due ? (
                                <Flame className="h-4 w-4 shrink-0 text-orange-500" />
                              ) : rec?.inMistakeBook && stage === 'first_pass' ? (
                                <Clock className="h-4 w-4 shrink-0 text-sky-500" />
                              ) : rec?.lastStatus === 'correct' ? (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                              ) : rec?.inMistakeBook ? (
                                <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                              ) : null}

                              {q.isAiGenerated && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onDeleteAiQuestion(q.id);
                                  }}
                                  title="删除该 AI 收藏题"
                                  className="rounded p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 dark:text-slate-100 dark:group-hover:text-emerald-300">
                            {q.title}
                          </h3>
                          <div className="line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                            <RichMathText segments={q.promptSegments} />
                          </div>
                        </div>

                        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2 text-[11px] text-slate-400 dark:text-slate-500">
                          <span className="truncate">{q.sectionTitle}</span>
                          <span className="shrink-0 font-semibold text-emerald-600 transition group-hover:translate-x-0.5 dark:text-emerald-400">
                            {rec && rec.attempts > 0 ? '继续练习 →' : '开始作答 →'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      <AiGeneratorModal
        open={generatorOpen}
        storage={storage}
        allPracticeQuestions={allBankQuestions}
        existingQuestions={allKnownQuestions}
        aiConfig={aiConfig}
        isAiConfigured={isAiConfigured}
        onClose={() => setGeneratorOpen(false)}
        onOpenAiSettings={() => {
          setGeneratorOpen(false);
          setAiModalOpen(true);
        }}
        onGenerated={handleAiQuestionsGenerated}
      />

      <AiSettingsModal
        open={aiModalOpen}
        config={aiConfig}
        onClose={() => setAiModalOpen(false)}
        onSave={onUpdateAiConfig}
        onClear={onClearAiConfig}
      />
    </div>
  );
}
