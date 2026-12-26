import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookmarkCheck,
  BookOpenCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  Play,
  Shuffle,
  Sparkles,
  Target,
  XCircle,
} from 'lucide-react';
import {
  getWeakLabRecommendations,
  PRACTICE_QUESTION_BY_ID,
  PRACTICE_QUESTIONS,
} from '../../data/practice';
import type { AiConfig } from '../../types/ai';
import {
  getPracticeChapterMeta,
  PRACTICE_CHAPTERS,
  type MistakeReasonTag,
  type PracticeChapterId,
  type PracticeDifficulty,
  type PracticeQuestion,
  type PracticeQuestionRecord,
  type PracticeQuestionType,
} from '../../types/practice';
import type { FormulaProgress, PracticeSubTab } from '../../types/storage';
import { RichMathText } from '../common/RichMathText';
import { AiSettingsModal } from '../trigger/AiSettingsModal';
import { MistakeNotebook } from './MistakeNotebook';
import { PracticeQuestionCard } from './PracticeQuestionCard';

interface PracticeViewProps {
  activeSubTab: PracticeSubTab;
  onChangeSubTab: (tab: PracticeSubTab) => void;
  practiceRecords: Record<string, PracticeQuestionRecord>;
  drillItems: Record<string, FormulaProgress>;
  trickItems: Record<string, FormulaProgress>;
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
    },
  ) => void;
  onToggleBookmark: (questionId: string) => void;
  onUpdateMistakeMeta: (
    questionId: string,
    patch: {
      reasonTags?: MistakeReasonTag[];
      note?: string;
      inMistakeBook?: boolean;
      mistakeResolved?: boolean;
    },
  ) => void;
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
  activeSubTab,
  onChangeSubTab,
  practiceRecords,
  drillItems,
  trickItems,
  aiConfig,
  isAiConfigured,
  onUpdateAiConfig,
  onClearAiConfig,
  onRecordAttempt,
  onToggleBookmark,
  onUpdateMistakeMeta,
  onJumpToLabFormula,
  onJumpToLabTrick,
}: PracticeViewProps) {
  const [chapterFilter, setChapterFilter] = useState<PracticeChapterId | 'all'>('all');
  const [sectionFilter, setSectionFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<PracticeQuestionType | 'all'>('all');
  const [diffFilter, setDiffFilter] = useState<PracticeDifficulty | 'all'>('all');
  const [onlyUnmastered, setOnlyUnmastered] = useState(false);
  const [onlyWeakLinked, setOnlyWeakLinked] = useState(false);
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [aiModalOpen, setAiModalOpen] = useState(false);

  const weakRec = useMemo(
    () => getWeakLabRecommendations(drillItems, trickItems),
    [drillItems, trickItems],
  );
  const weakQuestionIdSet = useMemo(() => new Set(weakRec.questionIds), [weakRec.questionIds]);

  const activeMistakeCount = useMemo(
    () =>
      Object.values(practiceRecords).filter((r) => r.inMistakeBook && !r.mistakeResolved).length,
    [practiceRecords],
  );

  const completedCorrectCount = useMemo(
    () =>
      PRACTICE_QUESTIONS.filter((q) => practiceRecords[q.id]?.lastStatus === 'correct').length,
    [practiceRecords],
  );

  const activeChapterMeta =
    chapterFilter === 'all' ? null : getPracticeChapterMeta(chapterFilter);

  const filteredQuestions = useMemo(() => {
    return PRACTICE_QUESTIONS.filter((q) => {
      if (chapterFilter !== 'all' && q.chapter !== chapterFilter) return false;
      if (sectionFilter !== 'all' && q.section !== sectionFilter) return false;
      if (typeFilter !== 'all' && q.type !== typeFilter) return false;
      if (diffFilter !== 'all' && q.difficulty !== diffFilter) return false;
      if (onlyUnmastered && practiceRecords[q.id]?.lastStatus === 'correct') return false;
      if (onlyWeakLinked && !weakQuestionIdSet.has(q.id)) return false;
      return true;
    });
  }, [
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

  const currentQuestion: PracticeQuestion | null = session
    ? PRACTICE_QUESTION_BY_ID.get(session.queueIds[session.index]) ?? null
    : null;

  return (
    <div className="space-y-5">
      {/* Focused Question Practice Session View */}
      {session && currentQuestion ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const backTab = session.returnTab;
                  setSession(null);
                  onChangeSubTab(backTab);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-emerald-400 hover:text-emerald-700 dark:text-slate-200 dark:hover:text-emerald-300 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回列表</span>
              </button>
              <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                {session.label}
              </span>
            </div>

            <div className="flex items-center gap-2">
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
            aiConfig={aiConfig}
            isAiConfigured={isAiConfigured}
            onOpenAiSettings={() => setAiModalOpen(true)}
            onRecordAttempt={onRecordAttempt}
            onToggleBookmark={onToggleBookmark}
            onUpdateMistakeMeta={onUpdateMistakeMeta}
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
          {/* Top Sub-Tab Bar (visible on desktop & mobile top for quick switching) */}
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
                <span>专题刷题 ({PRACTICE_QUESTIONS.length})</span>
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
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {activeMistakeCount}
                  </span>
                )}
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>
                已攻克{' '}
                <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                  {completedCorrectCount}/{PRACTICE_QUESTIONS.length}
                </strong>
              </span>
              <span className="text-slate-300 dark:text-slate-600">|</span>
              <button
                type="button"
                onClick={() => setAiModalOpen(true)}
                className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
              >
                AI / 识图配置
              </button>
            </div>
          </div>

          {activeSubTab === 'mistakes' ? (
            <MistakeNotebook
              questions={PRACTICE_QUESTIONS}
              records={practiceRecords}
              onStartMistakeDrill={(ids) =>
                startSession(ids, '错题本专练', 0, 'mistakes')
              }
              onOpenQuestion={(id) => startSession([id], '错题重做', 0, 'mistakes')}
              onUpdateMistakeMeta={onUpdateMistakeMeta}
              onJumpToLabFormula={onJumpToLabFormula}
              onJumpToLabTrick={onJumpToLabTrick}
            />
          ) : (
            <div className="space-y-4">
              {/* Intuition Lab Linkage Banner */}
              <div className="cc-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-500/25 bg-gradient-to-r from-indigo-500/[0.08] via-emerald-500/[0.05] to-transparent p-4">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-800 dark:text-indigo-300">
                    <FlaskConical className="h-4 w-4" />
                    <span>直觉实验室 · 薄弱公式与技巧定向巩固</span>
                  </div>
                  {weakRec.questionIds.length > 0 ? (
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      检测到你在实验室有{' '}
                      <strong className="font-mono text-indigo-700 dark:text-indigo-300">
                        {weakRec.weakFormulaIds.length}
                      </strong>{' '}
                      条待强化公式与{' '}
                      <strong className="font-mono text-amber-700 dark:text-amber-300">
                        {weakRec.weakTrickIds.length}
                      </strong>{' '}
                      条待强化技巧，已为你匹配{' '}
                      <strong className="font-mono text-emerald-700 dark:text-emerald-300">
                        {weakRec.questionIds.length}
                      </strong>{' '}
                      道关联实战习题！
                    </p>
                  ) : (
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      你在「直觉实验室」记下的公式与秒杀技巧会与本题库自动关联；刷过公式道场或技巧库后，这里会自动为你定制薄弱定向推题。
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {weakRec.questionIds.length > 0 ? (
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
                        <span>定向刷这 {weakRec.questionIds.length} 题</span>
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
                  ) : (
                    <button
                      type="button"
                      onClick={onJumpToLabFormula}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/30 bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-500/10 dark:text-indigo-300 cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>先去背公式</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Chapter + Section + Type Filter Card */}
              <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                {/* Chapter Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setChapterFilter('all');
                      setSectionFilter('all');
                    }}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                      chapterFilter === 'all'
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'bg-[var(--bg-canvas)] text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    全教材 4 章 ({PRACTICE_QUESTIONS.length})
                  </button>
                  {PRACTICE_CHAPTERS.map((ch) => {
                    const count = PRACTICE_QUESTIONS.filter((q) => q.chapter === ch.id).length;
                    const active = chapterFilter === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          setChapterFilter(ch.id);
                          setSectionFilter('all');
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
                </div>

                {/* Section Sub-Chips when a specific chapter is selected */}
                {activeChapterMeta && (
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
                      const secCount = PRACTICE_QUESTIONS.filter(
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

                {/* Question Type, Difficulty & Quick Launch */}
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
                          activeChapterMeta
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
                    const isWeakMatch = weakQuestionIdSet.has(q.id);
                    const chMeta = getPracticeChapterMeta(q.chapter);
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() =>
                          startSession(
                            filteredQuestions.map((item) => item.id),
                            activeChapterMeta ? activeChapterMeta.shortTitle : '专题刷题',
                            idx,
                            'bank',
                          )
                        }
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
                              {isWeakMatch && (
                                <span className="rounded-md bg-indigo-500/12 px-1.5 py-0.5 font-semibold text-indigo-700 dark:text-indigo-300">
                                  薄弱关联
                                </span>
                              )}
                            </div>

                            {rec?.lastStatus === 'correct' ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                            ) : rec?.inMistakeBook && !rec.mistakeResolved ? (
                              <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                            ) : null}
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
                          <span className="shrink-0 font-semibold text-emerald-600 group-hover:translate-x-0.5 transition dark:text-emerald-400">
                            {rec && rec.attempts > 0 ? '继续练习 →' : '开始作答 →'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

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
