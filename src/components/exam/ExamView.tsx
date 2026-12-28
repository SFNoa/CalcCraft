import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Bot,
  CheckCircle2,
  ClipboardList,
  Clock,
  GraduationCap,
  Loader2,
  MessageCircleQuestion,
  Play,
  RotateCcw,
  Send,
  Settings2,
  Sparkles,
  Star,
  Timer,
  Trophy,
} from 'lucide-react';
import {
  buildMockExamPaper,
  CLASSIC_EXAM_PROBLEMS,
  EXAM_PAPER_YEARS,
  EXAM_SECTIONS,
  FINAL_EXAM_PROBLEMS,
  MOCK_EXAM_PRESETS,
  type MockExamPresetId,
} from '../../data/finalExamProblems';
import type { AiChatTurn, AiConfig } from '../../types/ai';
import type {
  ExamProblemRecord,
  ExamSubTab,
  MockExamSummary,
} from '../../types/storage';
import {
  computeExamProblemScore,
  type ExamPaperYear,
  type ExamSection,
  type FinalExamProblem,
} from '../../types/trigger';
import { askTriggerFollowUp } from '../../utils/aiJudge';
import { AiMathText } from '../common/AiMathText';
import { MathFormula } from '../common/MathFormula';
import { RichMathText } from '../common/RichMathText';
import { AiSettingsModal } from '../trigger/AiSettingsModal';
import { BattleStage, type BattleInputMode } from '../trigger/BattleStage';
import {
  DerivationLog,
  type UnlockedDerivation,
} from '../trigger/DerivationLog';
import { formatDuration, MockExamRunner } from './MockExamRunner';

interface ActiveMockPaper {
  runKey: number;
  presetId: MockExamPresetId;
  presetTitle: string;
  suggestedMinutes: number;
  problems: FinalExamProblem[];
}

interface ExamViewProps {
  activeSubTab: ExamSubTab;
  onChangeSubTab: (tab: ExamSubTab) => void;
  examRecords: Record<string, ExamProblemRecord>;
  mockHistory: readonly MockExamSummary[];
  aiConfig: AiConfig;
  isAiConfigured: boolean;
  onUpdateAiConfig: (next: AiConfig) => void;
  onClearAiConfig: () => void;
  onRecordProblemResult: (
    problemId: string,
    score: number,
    maxScore: number,
    mistakes: number,
  ) => void;
  onFinishMockPaper: (summary: MockExamSummary) => void;
}

function DifficultyStars({ level }: { level: 1 | 2 | 3 }) {
  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={`难度 ${level} 星`}
      title={`难度 ${level} 星`}
    >
      {[1, 2, 3].map((n) => (
        <Star
          key={n}
          className={`h-3.5 w-3.5 ${
            n <= level
              ? 'fill-amber-400 text-amber-400'
              : 'text-slate-300 dark:text-slate-700'
          }`}
        />
      ))}
    </span>
  );
}

export function ExamView({
  activeSubTab,
  onChangeSubTab,
  examRecords,
  mockHistory,
  aiConfig,
  isAiConfigured,
  onUpdateAiConfig,
  onClearAiConfig,
  onRecordProblemResult,
  onFinishMockPaper,
}: ExamViewProps) {
  const [selectedYear, setSelectedYear] = useState<
    'all' | ExamPaperYear | 'classic'
  >('all');
  const [selectedSection, setSelectedSection] = useState<ExamSection | 'all'>(
    'all',
  );
  const [activeProblemId, setActiveProblemId] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [unlockedSteps, setUnlockedSteps] = useState<UnlockedDerivation[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [lastEarnedScore, setLastEarnedScore] = useState<number | null>(null);
  const [isCompleted, setIsCompleted] = useState(false);
  const [attemptKey, setAttemptKey] = useState(1);
  const [inputMode, setInputMode] = useState<BattleInputMode>('options');
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false);

  const [problemChatHistory, setProblemChatHistory] = useState<AiChatTurn[]>([]);
  const [summaryFollowUpInput, setSummaryFollowUpInput] = useState('');
  const [summaryFollowUpTurns, setSummaryFollowUpTurns] = useState<AiChatTurn[]>(
    [],
  );
  const [isSummaryAsking, setIsSummaryAsking] = useState(false);
  const [summaryAskError, setSummaryAskError] = useState<string | null>(null);

  const [activeMockPaper, setActiveMockPaper] =
    useState<ActiveMockPaper | null>(null);

  const mistakesRef = useRef(0);
  const mockCounterRef = useRef(1);
  const summaryAbortRef = useRef<AbortController | null>(null);

  // Cleanly align active sub-view when user switches sidebar between 真题大厅 and 模拟小卷
  useEffect(() => {
    if (activeSubTab === 'mock') {
      summaryAbortRef.current?.abort();
      summaryAbortRef.current = null;
      setActiveProblemId(null);
    } else if (activeSubTab === 'bank') {
      setActiveMockPaper(null);
    }
  }, [activeSubTab]);

  const yearScopedProblems = useMemo(() => {
    if (selectedYear === 'all') {
      return FINAL_EXAM_PROBLEMS;
    }
    if (selectedYear === 'classic') {
      return CLASSIC_EXAM_PROBLEMS;
    }
    return FINAL_EXAM_PROBLEMS.filter((p) => p.examYear === selectedYear);
  }, [selectedYear]);

  const filteredProblems = useMemo(() => {
    if (selectedSection === 'all') {
      return yearScopedProblems;
    }
    return yearScopedProblems.filter((p) => p.examSection === selectedSection);
  }, [yearScopedProblems, selectedSection]);

  const activeYearMeta = useMemo(
    () => EXAM_PAPER_YEARS.find((y) => y.id === selectedYear) ?? null,
    [selectedYear],
  );

  const activeProblem: FinalExamProblem | null = useMemo(
    () => FINAL_EXAM_PROBLEMS.find((p) => p.id === activeProblemId) ?? null,
    [activeProblemId],
  );

  const startSingleProblem = useCallback(
    (problemId: string) => {
      summaryAbortRef.current?.abort();
      summaryAbortRef.current = null;
      setActiveMockPaper(null);
      if (activeSubTab !== 'bank') {
        onChangeSubTab('bank');
      }
      setActiveProblemId(problemId);
      setStepIndex(0);
      setUnlockedSteps([]);
      setMistakes(0);
      mistakesRef.current = 0;
      setLastEarnedScore(null);
      setIsCompleted(false);
      setProblemChatHistory([]);
      setSummaryFollowUpInput('');
      setSummaryFollowUpTurns([]);
      setSummaryAskError(null);
      setIsSummaryAsking(false);
      setAttemptKey((k) => k + 1);
    },
    [activeSubTab, onChangeSubTab],
  );

  const startMockPaper = useCallback(
    (presetId: MockExamPresetId) => {
      const preset =
        MOCK_EXAM_PRESETS.find((p) => p.id === presetId) ?? MOCK_EXAM_PRESETS[0];
      const paperProblems = buildMockExamPaper(preset.id);
      mockCounterRef.current += 1;
      setActiveProblemId(null);
      if (activeSubTab !== 'mock') {
        onChangeSubTab('mock');
      }
      setActiveMockPaper({
        runKey: mockCounterRef.current,
        presetId: preset.id,
        presetTitle: preset.title,
        suggestedMinutes: preset.suggestedMinutes,
        problems: paperProblems,
      });
    },
    [activeSubTab, onChangeSubTab],
  );

  const handleBackToBank = useCallback(() => {
    summaryAbortRef.current?.abort();
    summaryAbortRef.current = null;
    setActiveProblemId(null);
  }, []);

  const handleMistake = useCallback(() => {
    mistakesRef.current += 1;
    setMistakes(mistakesRef.current);
  }, []);

  const handleAppendAiTurns = useCallback((turns: readonly AiChatTurn[]) => {
    setProblemChatHistory((prev) => [...prev, ...turns]);
  }, []);

  const handleStepCleared = useCallback(
    (entry: UnlockedDerivation) => {
      setUnlockedSteps((prev) =>
        prev.some((item) => item.stepId === entry.stepId)
          ? prev
          : [...prev, entry],
      );

      if (activeProblem && stepIndex === activeProblem.steps.length - 1) {
        const score = computeExamProblemScore(
          activeProblem.points,
          mistakesRef.current,
        );
        setLastEarnedScore(score);
        onRecordProblemResult(
          activeProblem.id,
          score,
          activeProblem.points,
          mistakesRef.current,
        );
      }
    },
    [activeProblem, stepIndex, onRecordProblemResult],
  );

  const handleAdvanceStep = useCallback(() => {
    if (!activeProblem) return;
    if (stepIndex < activeProblem.steps.length - 1) {
      setStepIndex((idx) => idx + 1);
    } else {
      setIsCompleted(true);
    }
  }, [activeProblem, stepIndex]);

  const handleSummaryFollowUp = useCallback(async () => {
    const q = summaryFollowUpInput.trim();
    if (!q || isSummaryAsking || !isAiConfigured || !activeProblem) {
      return;
    }

    summaryAbortRef.current?.abort();
    const controller = new AbortController();
    summaryAbortRef.current = controller;

    setIsSummaryAsking(true);
    setSummaryAskError(null);

    try {
      const reply = await askTriggerFollowUp(
        aiConfig,
        activeProblem,
        null,
        problemChatHistory,
        unlockedSteps,
        q,
        controller.signal,
      );
      const newTurns: AiChatTurn[] = [
        { role: 'user', content: q },
        { role: 'assistant', content: reply },
      ];
      setSummaryFollowUpTurns((prev) => [...prev, ...newTurns]);
      setProblemChatHistory((prev) => [...prev, ...newTurns]);
      setSummaryFollowUpInput('');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setSummaryAskError(err instanceof Error ? err.message : '追问请求失败');
    } finally {
      setIsSummaryAsking(false);
      summaryAbortRef.current = null;
    }
  }, [
    summaryFollowUpInput,
    isSummaryAsking,
    isAiConfigured,
    activeProblem,
    aiConfig,
    problemChatHistory,
    unlockedSteps,
  ]);

  const nextProblemId = useMemo(() => {
    if (!activeProblem) return null;
    const currentIdx = FINAL_EXAM_PROBLEMS.findIndex(
      (p) => p.id === activeProblem.id,
    );
    for (let offset = 1; offset < FINAL_EXAM_PROBLEMS.length; offset += 1) {
      const candidate =
        FINAL_EXAM_PROBLEMS[(currentIdx + offset) % FINAL_EXAM_PROBLEMS.length];
      if (!examRecords[candidate.id]?.completed) {
        return candidate.id;
      }
    }
    return FINAL_EXAM_PROBLEMS[(currentIdx + 1) % FINAL_EXAM_PROBLEMS.length].id;
  }, [activeProblem, examRecords]);

  // Aggregate Bank Stats
  const completedCount = useMemo(
    () =>
      FINAL_EXAM_PROBLEMS.filter((p) => examRecords[p.id]?.completed).length,
    [examRecords],
  );

  const maxTotalScore = useMemo(
    () => FINAL_EXAM_PROBLEMS.reduce((sum, p) => sum + p.points, 0),
    [],
  );

  const bestTotalScore = useMemo(
    () =>
      FINAL_EXAM_PROBLEMS.reduce(
        (sum, p) => sum + (examRecords[p.id]?.bestScore ?? 0),
        0,
      ),
    [examRecords],
  );

  // =========================================================================
  // View 1: Active Timed Mock Paper Runner
  // =========================================================================
  if (activeMockPaper) {
    return (
      <>
        <MockExamRunner
          key={activeMockPaper.runKey}
          presetTitle={activeMockPaper.presetTitle}
          suggestedMinutes={activeMockPaper.suggestedMinutes}
          problems={activeMockPaper.problems}
          aiConfig={aiConfig}
          isAiConfigured={isAiConfigured}
          aiModalOpen={aiSettingsOpen}
          onOpenAiSettings={() => setAiSettingsOpen(true)}
          onRecordProblemResult={onRecordProblemResult}
          onFinishMockPaper={onFinishMockPaper}
          onReviewProblemInBank={(pid) => startSingleProblem(pid)}
          onRestartNewPaper={() => startMockPaper(activeMockPaper.presetId)}
          onExit={() => setActiveMockPaper(null)}
        />

        <AiSettingsModal
          open={aiSettingsOpen}
          config={aiConfig}
          onClose={() => setAiSettingsOpen(false)}
          onSave={onUpdateAiConfig}
          onClear={onClearAiConfig}
        />
      </>
    );
  }

  // =========================================================================
  // View 2: Single Real Final-Exam Problem Arena
  // =========================================================================
  if (activeProblem) {
    const currentStep = activeProblem.steps[stepIndex];
    const rec = examRecords[activeProblem.id];

    return (
      <div className="space-y-5">
        {/* Top Arena Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-[var(--bg-surface)] px-4 py-3 shadow-xs">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={handleBackToBank}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-amber-500 hover:text-amber-700 dark:text-slate-200 dark:hover:text-amber-300 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>真题大厅</span>
            </button>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-800 dark:text-amber-300">
                  {activeProblem.points} 分
                </span>
                <h2 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100 sm:text-base">
                  {activeProblem.title}
                </h2>
                <DifficultyStars level={activeProblem.difficulty} />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAiSettingsOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                isAiConfigured
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-600 hover:border-indigo-400 hover:text-indigo-700 dark:text-slate-300'
              }`}
            >
              <Bot className="h-3.5 w-3.5" />
              <span>{isAiConfigured ? 'AI 已就绪' : '配置 AI 判题'}</span>
            </button>

            <span
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                mistakes === 0
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
              }`}
            >
              <AlertCircle className="h-3.5 w-3.5" />
              <span>本次踩坑：{mistakes}</span>
            </span>

            <button
              type="button"
              onClick={() => startSingleProblem(activeProblem.id)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-amber-500 hover:text-amber-700 dark:text-slate-300 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>重做</span>
            </button>
          </div>
        </div>

        {/* Original Exam Problem Card */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                {activeProblem.examSection}
              </span>
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                {activeProblem.categoryTag}
              </span>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {activeProblem.examTag}
              </span>
            </div>

            {rec?.completed && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <Trophy className="h-3 w-3" />
                <span>
                  历史最高：{rec.bestScore}/{activeProblem.points} 分
                </span>
              </span>
            )}
          </div>

          <p className="mt-2.5 text-sm leading-7 text-slate-700 dark:text-slate-300">
            <RichMathText segments={activeProblem.problemStatement} />
          </p>

          <div className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 text-slate-900 dark:text-slate-100">
            <MathFormula
              tex={activeProblem.problemTex}
              block
              ariaLabel={activeProblem.title}
            />
          </div>
        </section>

        {/* 2-Column Workspace */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            {!isCompleted && currentStep ? (
              <BattleStage
                key={`${activeProblem.id}-${currentStep.id}-${attemptKey}`}
                problem={activeProblem}
                step={currentStep}
                stepIndex={stepIndex}
                totalSteps={activeProblem.steps.length}
                isLastStep={stepIndex === activeProblem.steps.length - 1}
                inputMode={inputMode}
                onChangeInputMode={setInputMode}
                aiConfig={aiConfig}
                isAiConfigured={isAiConfigured}
                problemChatHistory={problemChatHistory}
                unlockedSteps={unlockedSteps}
                onAppendAiTurns={handleAppendAiTurns}
                onOpenAiSettings={() => setAiSettingsOpen(true)}
                keyboardEnabled={!aiSettingsOpen}
                onMistake={handleMistake}
                onStepCleared={handleStepCleared}
                onAdvance={handleAdvanceStep}
              />
            ) : (
              <section className="rounded-2xl border border-emerald-500/35 bg-[var(--bg-surface)] p-6 shadow-xs space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      <Trophy className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {mistakes === 0
                          ? '满分零踩坑通关！'
                          : '真题大题已完成！'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        本次卷面折算得分：
                        <strong className="ml-1 font-mono text-emerald-600 dark:text-emerald-400">
                          {lastEarnedScore ?? activeProblem.points} /{' '}
                          {activeProblem.points} 分
                        </strong>
                        （踩坑 {mistakes} 次）
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => startSingleProblem(activeProblem.id)}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-semibold text-slate-700 hover:border-amber-500 dark:text-slate-200 cursor-pointer"
                    >
                      再刷一遍
                    </button>
                    {nextProblemId && (
                      <button
                        type="button"
                        onClick={() => startSingleProblem(nextProblemId)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-amber-500 cursor-pointer"
                      >
                        <span>下一道期末真题</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {activeProblem.summaryFormulaTex && (
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 text-slate-900 dark:text-slate-100">
                    <MathFormula tex={activeProblem.summaryFormulaTex} block />
                  </div>
                )}

                <div className="rounded-xl border border-amber-500/25 bg-amber-500/8 p-4 text-sm leading-7 text-slate-800 dark:text-slate-200">
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>期末考场评分要点总结</span>
                  </div>
                  <RichMathText segments={activeProblem.summaryTakeaway} />
                </div>

                {/* Shared-Context Post-Completion AI Follow-Up */}
                {isAiConfigured && (
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                      <MessageCircleQuestion className="h-3.5 w-3.5" />
                      <span>还有细节没吃透？基于本题完整上下文继续问 AI 助教</span>
                    </div>

                    {summaryFollowUpTurns.length > 0 && (
                      <div className="space-y-2.5">
                        {summaryFollowUpTurns.map((turn, idx) => (
                          <div
                            key={idx}
                            className={`rounded-xl px-3.5 py-2.5 text-sm leading-7 ${
                              turn.role === 'user'
                                ? 'bg-indigo-500/10 text-slate-800 dark:text-slate-100'
                                : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            <div className="mb-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              {turn.role === 'user' ? '你追问' : 'AI 助教'}
                            </div>
                            <AiMathText text={turn.content} />
                          </div>
                        ))}
                      </div>
                    )}

                    {summaryAskError && (
                      <p className="text-xs text-rose-600 dark:text-rose-400">
                        {summaryAskError}
                      </p>
                    )}

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={summaryFollowUpInput}
                        disabled={isSummaryAsking}
                        onChange={(e) => setSummaryFollowUpInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            void handleSummaryFollowUp();
                          }
                        }}
                        placeholder="例如：这题期末如果改成绕 y 轴旋转怎么列式？/ 还有别的解法吗？"
                        className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        disabled={
                          isSummaryAsking || !summaryFollowUpInput.trim()
                        }
                        onClick={() => void handleSummaryFollowUp()}
                        className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                      >
                        {isSummaryAsking ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                        <span>追问</span>
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}
          </div>

          <div className="lg:col-span-5">
            <DerivationLog
              problem={activeProblem}
              unlockedSteps={unlockedSteps}
              activeStepIndex={stepIndex}
              isCompleted={isCompleted}
            />
          </div>
        </div>

        <AiSettingsModal
          open={aiSettingsOpen}
          config={aiConfig}
          onClose={() => setAiSettingsOpen(false)}
          onSave={onUpdateAiConfig}
          onClear={onClearAiConfig}
        />
      </div>
    );
  }

  // =========================================================================
  // View 3: Sub-Tab 'mock' — Mock Paper Preset Lobby + History
  // =========================================================================
  if (activeSubTab === 'mock') {
    return (
      <div className="space-y-5">
        {/* Hero Callout */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-500/30 bg-gradient-to-r from-amber-500/10 via-[var(--bg-surface)] to-[var(--bg-surface)] p-5 shadow-xs">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
              <Timer className="h-3.5 w-3.5" />
              <span>全真模拟考场 · 支持计时与 AI 自由口述</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              抽题限时演练，交卷即出成绩单与薄弱考点诊断
            </h2>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              模拟卷按高校真实高数上册期末分值计分（每踩坑一次扣 2 分步骤分），做完可一键复盘任意失分大题。
            </p>
          </div>

          <button
            type="button"
            onClick={() => setAiSettingsOpen(true)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              isAiConfigured
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-indigo-500/30 bg-indigo-500/8 text-indigo-700 dark:text-indigo-300'
            }`}
          >
            {isAiConfigured ? (
              <>
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>AI 判题：{aiConfig.model}</span>
              </>
            ) : (
              <>
                <Settings2 className="h-3.5 w-3.5" />
                <span>配置 AI 判题</span>
              </>
            )}
          </button>
        </section>

        {/* Preset Cards */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {MOCK_EXAM_PRESETS.map((preset) => (
            <article
              key={preset.id}
              className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs transition hover:border-amber-500/60"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                    {preset.badge}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <Clock className="h-3.5 w-3.5 text-amber-500" />
                    <span>建议 {preset.suggestedMinutes} 分钟</span>
                  </span>
                </div>

                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {preset.title}
                </h3>

                <p className="text-xs leading-6 text-slate-600 dark:text-slate-400">
                  {preset.subtitle}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3.5">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {preset.isAuthenticPaper
                    ? `共 ${preset.questionCount} 个题块 · 完整 100 分原卷`
                    : `共 ${preset.questionCount} 道真实期末大题`}
                </span>
                <button
                  type="button"
                  onClick={() => startMockPaper(preset.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-amber-500 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{preset.isAuthenticPaper ? '整卷开考' : '抽题开考'}</span>
                </button>
              </div>
            </article>
          ))}
        </section>

        {/* Recent Mock History */}
        <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              最近模拟交卷记录（{mockHistory.length}）
            </h3>
            <span className="text-[11px] text-slate-400">
              仅保存在本地浏览器
            </span>
          </div>

          {mockHistory.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border-subtle)] py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              还没有交卷记录，挑上面任意一套模拟小卷开启你的第一场期末实战吧！
            </p>
          ) : (
            <div className="space-y-2">
              {mockHistory.map((item) => {
                const pct = Math.round((item.score / item.maxScore) * 100);
                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-bold text-slate-900 dark:text-slate-100">
                        {item.presetTitle}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">
                        用时 {formatDuration(item.elapsedSeconds)} · 满分{' '}
                        {item.perfectCount}/{item.problemCount} 题
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-mono font-bold text-amber-800 dark:text-amber-300">
                        {item.score} / {item.maxScore} 分（{pct}%）
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <AiSettingsModal
          open={aiSettingsOpen}
          config={aiConfig}
          onClose={() => setAiSettingsOpen(false)}
          onSave={onUpdateAiConfig}
          onClear={onClearAiConfig}
        />
      </div>
    );
  }

  // =========================================================================
  // View 4: Sub-Tab 'bank' — Authentic University Final-Exam Problem Hall
  // =========================================================================
  return (
    <div className="space-y-5">
      {/* Top 3 KPI Stats Strip */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-xs sm:p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>真题已通关</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-xl font-bold text-slate-900 dark:text-slate-100 sm:text-2xl">
              {completedCount}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              / {FINAL_EXAM_PROBLEMS.length} 道大题
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-xs sm:p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>累计最高得分</span>
            <Award className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-xl font-bold text-slate-900 dark:text-slate-100 sm:text-2xl">
              {bestTotalScore}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              / {maxTotalScore} 分
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onChangeSubTab('mock')}
          className="col-span-2 rounded-2xl border border-amber-500/35 bg-amber-500/8 p-3.5 text-left shadow-xs transition hover:border-amber-500 hover:bg-amber-500/12 cursor-pointer sm:col-span-1 sm:p-4"
        >
          <div className="flex items-center justify-between text-xs text-amber-800 dark:text-amber-300">
            <span>全真模拟小卷</span>
            <Timer className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-1.5">
            <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {mockHistory.length > 0
                ? `已考 ${mockHistory.length} 次`
                : '抽题计时开考'}
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
          </div>
        </button>
      </section>

      {/* Filter & Actions Bar */}
      <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
        {/* Academic Year / Paper Set Selector */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-subtle)] pb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedYear('all')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                selectedYear === 'all'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-[var(--bg-canvas)] text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              全部真题 ({FINAL_EXAM_PROBLEMS.length})
            </button>
            {EXAM_PAPER_YEARS.map((yr) => {
              const active = selectedYear === yr.id;
              return (
                <button
                  key={yr.id}
                  type="button"
                  onClick={() => setSelectedYear(yr.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-[var(--bg-canvas)] text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {yr.shortLabel} ({yr.totalPoints}分)
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setSelectedYear('classic')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                selectedYear === 'classic'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-[var(--bg-canvas)] text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              经典精选 ({CLASSIC_EXAM_PROBLEMS.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeYearMeta ? (
              <button
                type="button"
                onClick={() => startMockPaper(activeYearMeta.presetId)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-indigo-500 cursor-pointer"
              >
                <GraduationCap className="h-3.5 w-3.5" />
                <span>整套 {activeYearMeta.shortLabel} 开考（100分）</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => startMockPaper('paper_2425')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-amber-500 cursor-pointer"
              >
                <GraduationCap className="h-3.5 w-3.5" />
                <span>开考最新 24–25 真题全卷</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setAiSettingsOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                isAiConfigured
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-600 hover:border-indigo-400 dark:text-slate-300'
              }`}
            >
              {isAiConfigured ? (
                <>
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span>AI：{aiConfig.model}</span>
                </>
              ) : (
                <>
                  <Settings2 className="h-3.5 w-3.5" />
                  <span>配置 AI 判题</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Section Type Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedSection('all')}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
              selectedSection === 'all'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'bg-[var(--bg-canvas)] text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            全题型 ({yearScopedProblems.length})
          </button>
          {EXAM_SECTIONS.map((sec) => {
            const count = yearScopedProblems.filter(
              (p) => p.examSection === sec,
            ).length;
            if (count === 0) return null;
            const active = selectedSection === sec;
            return (
              <button
                key={sec}
                type="button"
                onClick={() => setSelectedSection(sec)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-[var(--bg-canvas)] text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {sec} ({count})
              </button>
            );
          })}
        </div>
      </section>

      {/* Authentic Final-Exam Cards Grid */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filteredProblems.map((problem) => {
          const rec = examRecords[problem.id];
          const cleared = Boolean(rec?.completed);
          const fullMarks = cleared && rec?.bestScore === problem.points;

          return (
            <article
              key={problem.id}
              onClick={() => startSingleProblem(problem.id)}
              className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs transition hover:border-amber-500/75 hover:shadow-sm"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-800 dark:text-amber-300">
                      {problem.points} 分
                    </span>
                    <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                      {problem.examSection}
                    </span>
                    {problem.examYear && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {problem.examYear}
                      </span>
                    )}
                    <DifficultyStars level={problem.difficulty} />
                  </div>

                  {fullMarks ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      <Trophy className="h-3 w-3" />
                      <span>满分 {problem.points}/{problem.points}</span>
                    </span>
                  ) : cleared ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      <CheckCircle2 className="h-3 w-3" />
                      <span>最高 {rec.bestScore}/{problem.points} 分</span>
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      待实战
                    </span>
                  )}
                </div>

                <h3 className="mt-3 text-base font-bold text-slate-900 transition group-hover:text-amber-600 dark:text-slate-100 dark:group-hover:text-amber-400">
                  {problem.title}
                </h3>

                <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {problem.examTag}
                </p>

                <p className="mt-2 text-xs leading-6 text-slate-600 dark:text-slate-300">
                  <RichMathText segments={problem.problemStatement} />
                </p>

                <div className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5 text-slate-900 dark:text-slate-100">
                  <MathFormula
                    tex={problem.problemTex}
                    block
                    ariaLabel={problem.title}
                  />
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <ClipboardList className="h-3.5 w-3.5 text-amber-500" />
                  <span>{problem.steps.length} 步阅卷给分点</span>
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 transition group-hover:translate-x-0.5 dark:text-amber-400">
                  <span>{cleared ? '再次演练' : '开始实战'}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </article>
          );
        })}
      </section>

      <AiSettingsModal
        open={aiSettingsOpen}
        config={aiConfig}
        onClose={() => setAiSettingsOpen(false)}
        onSave={onUpdateAiConfig}
        onClear={onClearAiConfig}
      />
    </div>
  );
}
