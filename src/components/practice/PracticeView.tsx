import { FORMULAS } from '../../data/formulas';
import type { ReviewOutcome } from '../../utils/weightedPicker';
import { FlashcardDeck } from '../drill/FlashcardDeck';
import { Activity, useMemo, useRef, useState } from 'react';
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
  Layers,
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
  type SectionExamFocus,
} from '../../types/practice';
import type { CalcCraftStorage, PracticeSubTab } from '../../types/storage';
import { generateMistakeVariantQuestion } from '../../utils/aiPractice';
import { AiSettingsModal } from '../trigger/AiSettingsModal';
import {
  AiGeneratorModal,
  type AiGeneratorInitialPreset,
} from './AiGeneratorModal';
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
  onRateFormula: (id: string, outcome: ReviewOutcome) => void;
  onJumpToLabTrick: () => void;
}

const TYPE_GROUP_ORDER: readonly {
  type: PracticeQuestionType;
  prefix: string;
  label: string;
  badgeClass: string;
}[] = [
  {
    type: 'choice',
    prefix: '一',
    label: '选择题',
    badgeClass:
      'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  },
  {
    type: 'fill',
    prefix: '二',
    label: '填空题',
    badgeClass:
      'bg-sky-500/12 text-sky-700 dark:text-sky-300',
  },
  {
    type: 'written',
    prefix: '三',
    label: '解答题',
    badgeClass:
      'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
  },
];

const EXAM_FOCUS_STYLE: Record<SectionExamFocus, string> = {
  小题为主: 'bg-slate-500/12 text-slate-600 dark:text-slate-300',
  常规计算: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
  高频核心: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  期末压轴: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
};

const DIFF_LABEL: Record<PracticeDifficulty, string> = {
  basic: '基础',
  standard: '常规',
  challenge: '拔高',
};

interface SelectedTopic {
  chapter: PracticeChapterId;
  section: string;
}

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
  onRateFormula,
  onJumpToLabTrick,
}: PracticeViewProps) {
  const practiceRecords = storage.practice.records;
  const savedAiQuestions = storage.practice.savedAiQuestions;
  const reviewIntervalHours = storage.practice.reviewIntervalHours;

  const [chapterFilter, setChapterFilter] = useState<PracticeChapterId | 'all'>('all');
  const [selectedTopic, setSelectedTopic] = useState<SelectedTopic | null>(null);
  const [diffFilter, setDiffFilter] = useState<PracticeDifficulty | 'all'>('all');
  const [onlyUnmastered, setOnlyUnmastered] = useState(false);
  const [onlySavedAi, setOnlySavedAi] = useState(false);

  // Ephemeral AI-generated / variant questions (kept in memory until wrong or manually saved)
  const [ephemeralAiMap, setEphemeralAiMap] = useState<Record<string, PracticeQuestion>>({});
  const formulaDialog = useRef<HTMLDialogElement>(null);
  const [formulaId, setFormulaId] = useState<string | null>(null);
  const linkedFormula = FORMULAS.find(item => item.id === formulaId);
  const openFormula = (id: string) => {
    setFormulaId(id);
    formulaDialog.current?.showModal();
  };
  const [session, setSession] = useState<ActiveSession | null>(null);

  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [generatorPreset, setGeneratorPreset] = useState<AiGeneratorInitialPreset | null>(null);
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

  const selectedTopicMeta = useMemo(() => {
    if (!selectedTopic) return null;
    const ch = getPracticeChapterMeta(selectedTopic.chapter);
    const sec = ch.sections.find((s) => s.id === selectedTopic.section);
    if (!sec) return null;
    return { chapter: ch, section: sec };
  }, [selectedTopic]);

  const openGenerator = (preset: AiGeneratorInitialPreset | null = null) => {
    setGeneratorPreset(preset);
    setGeneratorOpen(true);
  };

  // Questions belonging to the currently active detail view (either a selected section topic OR saved AI pool)
  const detailBaseQuestions = useMemo(() => {
    if (onlySavedAi) {
      return savedAiQuestions;
    }
    if (selectedTopic) {
      return allBankQuestions.filter(
        (q) =>
          q.chapter === selectedTopic.chapter && q.section === selectedTopic.section,
      );
    }
    return allBankQuestions.filter((q) => {
      if (chapterFilter !== 'all' && q.chapter !== chapterFilter) return false;
      return true;
    });
  }, [
    allBankQuestions,
    savedAiQuestions,
    onlySavedAi,
    selectedTopic,
    chapterFilter,
  ]);

  const detailFilteredQuestions = useMemo(() => {
    return detailBaseQuestions.filter((q) => {
      if (diffFilter !== 'all' && q.difficulty !== diffFilter) return false;
      if (onlyUnmastered && practiceRecords[q.id]?.lastStatus === 'correct') return false;
      return true;
    });
  }, [
    detailBaseQuestions,
    diffFilter,
    onlyUnmastered,
    practiceRecords,
  ]);

  const groupedDetailQuestions = useMemo(() => {
    const byType: Record<PracticeQuestionType, PracticeQuestion[]> = {
      choice: [],
      fill: [],
      written: [],
    };
    for (const q of detailFilteredQuestions) {
      byType[q.type].push(q);
    }
    return TYPE_GROUP_ORDER.map((meta) => ({
      ...meta,
      questions: byType[meta.type],
    })).filter((g) => g.questions.length > 0);
  }, [detailFilteredQuestions]);

  // Flat ordered list matching the displayed choice -> fill -> written order
  const orderedDetailQuestions = useMemo(
    () => groupedDetailQuestions.flatMap((g) => g.questions),
    [groupedDetailQuestions],
  );

  // Visible chapters for the top-level 19-topic directory
  const visibleChapters = useMemo(() => {
    return chapterFilter === 'all'
      ? PRACTICE_CHAPTERS
      : PRACTICE_CHAPTERS.filter((c) => c.id === chapterFilter);
  }, [chapterFilter]);

  const startSession = (
    ids: string[],
    label: string,
    startIndex = 0,
    returnTab: PracticeSubTab = activeSubTab,
  ) => {
    if (ids.length === 0) return;
    setVariantError(null);
    onChangeSubTab(returnTab);
    setSession({
      label,
      queueIds: ids,
      index: Math.max(0, Math.min(startIndex, ids.length - 1)),
      returnTab,
    });
  };

  const startShuffledSession = (questions: readonly PracticeQuestion[], label: string) => {
    const ids = questions.map((q) => q.id);
    for (let i = ids.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    startSession(ids, label, 0, 'bank');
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
    <div className="cc-practice space-y-5">
      <dialog
        className="cc-linked"
        ref={formulaDialog}
        aria-label="关联公式速练"
        onClose={() => setFormulaId(null)}
      >
        <div className="flex items-center justify-between gap-2 p-3">
          <strong>关联公式速练</strong>
          <button type="button" className="cc-disclosure" onClick={() => formulaDialog.current?.close()}>
            返回练习
          </button>
        </div>
        {linkedFormula && (
          <FlashcardDeck
            key={linkedFormula.id}
            item={linkedFormula}
            progress={storage.drill.items[linkedFormula.id]}
            keyboardEnabled={false}
            onRate={onRateFormula}
            nextLabel="记住了，返回练习"
            onNext={() => formulaDialog.current?.close()}
          />
        )}
      </dialog>
      {variantError && (
        <div role="alert" className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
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
      {session && currentQuestion && (
        <Activity mode={session.returnTab === activeSubTab ? 'visible' : 'hidden'}>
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
              onJumpToLabFormula={openFormula}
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
        </Activity>
      )}
      {(!session || !currentQuestion || session.returnTab !== activeSubTab) && (
        <>
          {/* Top Sub-Tab Bar + AI Autonomous Question Generator CTA */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="hidden sm:inline-flex rounded-xl bg-[var(--bg-surface)] p-1 ring-1 ring-inset ring-[var(--border-subtle)]">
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

            <details className="cc-fold">
              <summary>AI 出题与设置</summary>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openGenerator(null)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 transition hover:opacity-95 cursor-pointer"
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
                <button
                  type="button"
                  onClick={() => openGenerator({ mode: 'targeted' })}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-500/10 dark:text-indigo-300 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>AI 错题变式</span>
                </button>
              </div>
            </details>
          </div>

          {activeSubTab === 'mistakes' ? (
            <MistakeNotebook
              questions={allBankQuestions}
              records={practiceRecords}
              reviewIntervalHours={reviewIntervalHours}
              generatingVariantForId={generatingVariantForId}
              onOpenBank={() => { setSelectedTopic(null); setOnlySavedAi(false); onChangeSubTab('bank'); }}
              onChangeReviewInterval={onChangeReviewInterval}
              onStartMistakeDrill={(ids, label) => startSession(ids, label, 0, 'mistakes')}
              onOpenQuestion={(id) => startSession([id], '错题重做 / 复测', 0, 'mistakes')}
              onGenerateVariant={(q, rec) => void handleGenerateVariant(q, rec)}
              onOpenAiTargetedGenerator={() => openGenerator({ mode: 'targeted' })}
              onDeleteAiQuestion={onDeleteAiQuestion}
              onUpdateMistakeMeta={onUpdateMistakeMeta}
              onJumpToLabFormula={openFormula}
              onJumpToLabTrick={onJumpToLabTrick}
            />
          ) : selectedTopicMeta || onlySavedAi ? (
            /* ============================================================= */
            /* LEVEL 2: TOPIC / SECTION DETAIL VIEW (Grouped Minimal List)   */
            /* ============================================================= */
            <div className="space-y-4">
              {/* Topic Detail Header Card */}
              <div className="cc-card space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTopic(null);
                        setOnlySavedAi(false);
                        setDiffFilter('all');
                        setOnlyUnmastered(false);
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-emerald-400 hover:text-emerald-700 dark:text-slate-200 dark:hover:text-emerald-300 cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>返回专题列表</span>
                    </button>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {selectedTopicMeta ? (
                          <>
                            <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                              {selectedTopicMeta.chapter.shortTitle}
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${EXAM_FOCUS_STYLE[selectedTopicMeta.section.examFocus]}`}
                            >
                              真考定位：{selectedTopicMeta.section.examFocus}
                            </span>
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/12 px-2 py-0.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                            <Sparkles className="h-3 w-3" />
                            <span>AI 收藏与错题沉淀</span>
                          </span>
                        )}
                      </div>
                      <h2 className="mt-1 break-words text-base font-bold text-slate-900 dark:text-slate-100">
                        {selectedTopicMeta
                          ? selectedTopicMeta.section.label
                          : `AI 收藏/错题题单（${savedAiQuestions.length} 题）`}
                      </h2>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={orderedDetailQuestions.length === 0}
                      onClick={() =>
                        startSession(
                          orderedDetailQuestions.map((q) => q.id),
                          selectedTopicMeta
                            ? `${selectedTopicMeta.section.label} · 整组连刷`
                            : 'AI 收藏题专练',
                          0,
                          'bank',
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-500 disabled:opacity-45 cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>整组连刷 ({orderedDetailQuestions.length})</span>
                    </button>
                    <button
                      type="button"
                      disabled={orderedDetailQuestions.length === 0}
                      onClick={() =>
                        startShuffledSession(
                          orderedDetailQuestions,
                          selectedTopicMeta
                            ? `${selectedTopicMeta.section.shortLabel} · 乱序刷`
                            : 'AI 收藏题乱序刷',
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-emerald-400 hover:text-emerald-700 disabled:opacity-45 dark:text-slate-200 cursor-pointer"
                    >
                      <Shuffle className="h-3.5 w-3.5" />
                      <span>乱序刷</span>
                    </button>
                    {selectedTopicMeta && (
                      <button
                        type="button"
                        onClick={() =>
                          openGenerator({
                            mode: 'topic',
                            chapter: selectedTopicMeta.chapter.id,
                            section: selectedTopicMeta.section.id,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-indigo-500/35 bg-indigo-500/8 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-500/15 dark:text-indigo-300 cursor-pointer"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>本节 AI 加题</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Lightweight difficulty / unmastered filter strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['all', 'basic', 'standard', 'challenge'] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDiffFilter(d)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                          diffFilter === d
                            ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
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

                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    本专题已掌握{' '}
                    <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                      {
                        detailBaseQuestions.filter(
                          (q) => practiceRecords[q.id]?.lastStatus === 'correct',
                        ).length
                      }
                      /{detailBaseQuestions.length}
                    </strong>{' '}
                    题
                  </span>
                </div>
              </div>

              {/* Grouped Minimal Question List (Choice / Fill / Written, NO prompt preview snippet) */}
              {groupedDetailQuestions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center">
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    当前筛选条件下暂无练习题
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDiffFilter('all');
                      setOnlyUnmastered(false);
                    }}
                    className="mt-3 rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                  >
                    显示本专题全部题目
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {groupedDetailQuestions.map((group) => (
                    <section
                      key={group.type}
                      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs"
                    >
                      <div className="mb-3 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-lg px-2 py-0.5 text-xs font-bold ${group.badgeClass}`}
                          >
                            {group.prefix}、{group.label}
                          </span>
                          <span className="font-mono text-xs text-slate-400 dark:text-slate-500">
                            共 {group.questions.length} 题
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            startSession(
                              group.questions.map((q) => q.id),
                              `${selectedTopicMeta ? selectedTopicMeta.section.shortLabel : 'AI 收藏'} · ${group.label}`,
                              0,
                              'bank',
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:text-emerald-600 dark:text-slate-300 dark:hover:text-emerald-300 cursor-pointer"
                        >
                          <Play className="h-3 w-3" />
                          <span>单刷{group.label}</span>
                        </button>
                      </div>

                      <div className="divide-y divide-[var(--border-subtle)]">
                        {group.questions.map((q, itemIdx) => {
                          const rec = practiceRecords[q.id];
                          const stage = getEffectiveMistakeStage(rec);
                          const due = isMistakeReviewDue(rec, now);
                          const isWeakMatch = weakQuestionIdSet.has(q.id);
                          const globalIdx = orderedDetailQuestions.findIndex(
                            (item) => item.id === q.id,
                          );

                          return (
                            <div
                              key={q.id}
                              role="button"
                              tabIndex={0}
                              onClick={() =>
                                startSession(
                                  orderedDetailQuestions.map((item) => item.id),
                                  selectedTopicMeta
                                    ? selectedTopicMeta.section.label
                                    : 'AI 收藏题',
                                  Math.max(0, globalIdx),
                                  'bank',
                                )
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  startSession(
                                    orderedDetailQuestions.map((item) => item.id),
                                    selectedTopicMeta
                                      ? selectedTopicMeta.section.label
                                      : 'AI 收藏题',
                                    Math.max(0, globalIdx),
                                    'bank',
                                  );
                                }
                              }}
                              className="group flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1 transition hover:bg-emerald-500/[0.03] -mx-2 px-2 rounded-xl cursor-pointer"
                            >
                              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-canvas)] font-mono text-xs font-bold text-slate-500 dark:text-slate-400">
                                  {itemIdx + 1}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <h3 className="break-words text-sm font-bold text-slate-900 group-hover:text-emerald-700 dark:text-slate-100 dark:group-hover:text-emerald-300">
                                      {q.title}
                                    </h3>
                                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                      {DIFF_LABEL[q.difficulty]}
                                    </span>
                                    {q.isAiGenerated && (
                                      <span className="inline-flex items-center gap-0.5 rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                                        <Sparkles className="h-2.5 w-2.5" />
                                        <span>{q.aiSource === 'variant' ? '变式' : 'AI'}</span>
                                      </span>
                                    )}
                                    {isWeakMatch && (
                                      <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                                        薄弱关联
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-2">
                                {due ? (
                                  <span title="到期复测">
                                    <Flame className="h-4 w-4 text-orange-500" />
                                  </span>
                                ) : rec?.inMistakeBook && stage === 'first_pass' ? (
                                  <span title="初次做对 · 冷却中">
                                    <Clock className="h-4 w-4 text-sky-500" />
                                  </span>
                                ) : rec?.lastStatus === 'correct' ? (
                                  <span title="已做对">
                                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                                  </span>
                                ) : rec?.inMistakeBook ? (
                                  <span title="错题待攻克">
                                    <XCircle className="h-4 w-4 text-rose-500" />
                                  </span>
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

                                <span className="text-xs font-semibold text-emerald-600 transition group-hover:translate-x-0.5 dark:text-emerald-400">
                                  {rec && rec.attempts > 0 ? '重做 →' : '作答 →'}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* ============================================================= */
            /* LEVEL 1: 19-TOPIC DIRECTORY HALL (Clean Cards, No Prompt Leak)*/
            /* ============================================================= */
            <div className="space-y-4">
              {/* Intuition Lab Linkage + AI Targeted Generation Hero Banner */}
              <div className="cc-bank-head flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-800 dark:text-indigo-300">
                    <FlaskConical className="h-4 w-4" />
                    <span>{weakRec.questionIds.length ? '薄弱项练习' : '按专题练习'}</span>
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
                      道关联题。
                    </p>
                  ) : (
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      选择章节和专题，或直接随机练习。
                    </p>
                  )}
                </div>

                {weakRec.questionIds.length > 0 && (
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
                )}
              </div>

              {/* Chapter Switcher + Quick Start Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setChapterFilter('all');
                      setOnlySavedAi(false);
                    }}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                      chapterFilter === 'all'
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'bg-[var(--bg-canvas)] text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    全教材 4 章 ({allBankQuestions.length})
                  </button>
                  {PRACTICE_CHAPTERS.map((ch) => {
                    const count = allBankQuestions.filter((q) => q.chapter === ch.id).length;
                    const active = chapterFilter === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          setChapterFilter(ch.id);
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
                        setOnlySavedAi(true);
                        setSelectedTopic(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-indigo-500/10 px-3 py-1.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-500/18 dark:text-indigo-300 cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>AI 收藏/错题 ({savedAiQuestions.length})</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-primary={!weakRec.questionIds.length}
                    disabled={detailBaseQuestions.length === 0}
                    onClick={() =>
                      startShuffledSession(
                        detailBaseQuestions,
                        activeChapterMeta
                          ? `${activeChapterMeta.shortTitle}随机乱序刷`
                          : '全教材随机乱序刷',
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-emerald-400 hover:text-emerald-700 disabled:opacity-45 dark:text-slate-200 cursor-pointer"
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                    <span>随机练习 ({detailBaseQuestions.length})</span>
                  </button>
                </div>
              </div>

              {/* Chapters -> Clean Topic Cards Grid (Zero prompt text clutter) */}
              <div className="space-y-6">
                {visibleChapters.map((ch) => {
                  const chQuestions = allBankQuestions.filter((q) => q.chapter === ch.id);
                  const chCorrect = chQuestions.filter(
                    (q) => practiceRecords[q.id]?.lastStatus === 'correct',
                  ).length;

                  return (
                    <section key={ch.id} className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                        <div className="flex items-center gap-2">
                          <Layers className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {ch.title}
                          </h2>
                          <span className="font-mono text-xs text-slate-400">
                            {ch.sections.length} 个专题 · {chQuestions.length} 题
                          </span>
                        </div>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          已掌握{' '}
                          <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                            {chCorrect}/{chQuestions.length}
                          </strong>
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                        {ch.sections.map((sec) => {
                          const secQuestions = chQuestions.filter(
                            (q) => q.section === sec.id,
                          );
                          const choiceCount = secQuestions.filter(
                            (q) => q.type === 'choice',
                          ).length;
                          const fillCount = secQuestions.filter(
                            (q) => q.type === 'fill',
                          ).length;
                          const writtenCount = secQuestions.filter(
                            (q) => q.type === 'written',
                          ).length;
                          const correctCount = secQuestions.filter(
                            (q) => practiceRecords[q.id]?.lastStatus === 'correct',
                          ).length;
                          const mistakeCount = secQuestions.filter((q) => {
                            const r = practiceRecords[q.id];
                            return (
                              r?.inMistakeBook &&
                              getEffectiveMistakeStage(r) !== 'mastered'
                            );
                          }).length;
                          const weakHits = secQuestions.filter((q) =>
                            weakQuestionIdSet.has(q.id),
                          ).length;
                          const pct =
                            secQuestions.length > 0
                              ? Math.round((correctCount / secQuestions.length) * 100)
                              : 0;
                          const cleanTitle = sec.label.replace(/^\d+\.\d+\s*/, '');

                          return (
                            <button
                              key={sec.id}
                              type="button"
                              onClick={() => {
                                setSelectedTopic({ chapter: ch.id, section: sec.id });
                                setDiffFilter('all');
                                setOnlyUnmastered(false);
                              }}
                              className="group flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left transition hover:border-emerald-500/50 hover:shadow-sm cursor-pointer"
                            >
                              <div className="space-y-2.5">
                                {/* Top Badges: Section No + Real Exam Focus + Weak/Mistake */}
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                                      {sec.id}
                                    </span>
                                    <span
                                      className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${EXAM_FOCUS_STYLE[sec.examFocus]}`}
                                    >
                                      {sec.examFocus}
                                    </span>
                                    {weakHits > 0 && (
                                      <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                                        薄弱关联
                                      </span>
                                    )}
                                  </div>
                                  {mistakeCount > 0 ? (
                                    <span className="rounded-full bg-rose-500/12 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-600 dark:text-rose-400">
                                      {mistakeCount}错题
                                    </span>
                                  ) : pct === 100 && secQuestions.length > 0 ? (
                                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                                  ) : null}
                                </div>

                                {/* Clean Topic Title (Zero truncated prompt snippet) */}
                                <h3 className="text-sm font-bold leading-snug text-slate-900 group-hover:text-emerald-700 dark:text-slate-100 dark:group-hover:text-emerald-300">
                                  {cleanTitle}
                                </h3>

                                {/* Exam-aligned Question Type Breakdown Pills */}
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                  {choiceCount > 0 && (
                                    <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-700 dark:text-emerald-300">
                                      {choiceCount} 选择
                                    </span>
                                  )}
                                  {fillCount > 0 && (
                                    <span className="rounded-md bg-sky-500/10 px-2 py-0.5 font-medium text-sky-700 dark:text-sky-300">
                                      {fillCount} 填空
                                    </span>
                                  )}
                                  {writtenCount > 0 && (
                                    <span className="rounded-md bg-indigo-500/10 px-2 py-0.5 font-medium text-indigo-700 dark:text-indigo-300">
                                      {writtenCount} 解答
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Bottom Progress Strip */}
                              <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5">
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                                  <div
                                    className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="font-mono text-slate-500 dark:text-slate-400">
                                    已掌握 {correctCount}/{secQuestions.length} 题
                                  </span>
                                  <span className="font-semibold text-emerald-600 transition group-hover:translate-x-0.5 dark:text-emerald-400">
                                    进入专题 →
                                  </span>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      <AiGeneratorModal
        open={generatorOpen}
        storage={storage}
        allPracticeQuestions={allBankQuestions}
        existingQuestions={allKnownQuestions}
        initialPreset={generatorPreset}
        aiConfig={aiConfig}
        isAiConfigured={isAiConfigured}
        onClose={() => {
          setGeneratorOpen(false);
          setGeneratorPreset(null);
        }}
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
