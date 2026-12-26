import { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Bot,
  CheckCircle2,
  Crosshair,
  Loader2,
  MessageCircleQuestion,
  RotateCcw,
  Send,
  Settings2,
  Sparkles,
  Star,
  Trophy,
  Zap,
} from 'lucide-react';
import { TRIGGER_PROBLEMS } from '../../data/triggerProblems';
import type { CustomFormulaDraft } from '../../hooks/useCustomFormulas';
import type { AiChatTurn, AiConfig } from '../../types/ai';
import type { FormulaItem } from '../../types/math';
import type { FormulaProgress, TriggerRecord } from '../../types/storage';
import type { TriggerProblem } from '../../types/trigger';
import { askTriggerFollowUp } from '../../utils/aiJudge';
import {
  isMasteredFormula,
  type ReviewOutcome,
} from '../../utils/weightedPicker';
import { AiMathText } from '../common/AiMathText';
import { MathFormula } from '../common/MathFormula';
import { RichMathText } from '../common/RichMathText';
import { AiSettingsModal } from './AiSettingsModal';
import { BattleStage, type BattleInputMode } from './BattleStage';
import { DerivationLog, type UnlockedDerivation } from './DerivationLog';
import { TricksHub } from './TricksHub';

type TriggerSection = 'problems' | 'tricks';

interface TriggerViewProps {
  records: Record<string, TriggerRecord>;
  tricks: readonly FormulaItem[];
  trickItemsProgress: Record<string, FormulaProgress>;
  aiConfig: AiConfig;
  isAiConfigured: boolean;
  onUpdateAiConfig: (next: AiConfig) => void;
  onClearAiConfig: () => void;
  onCompleteProblem: (problemId: string, mistakes: number) => void;
  onRecordTrickOutcome: (trickId: string, outcome: ReviewOutcome) => void;
  onAddCustomTrick: (draft: CustomFormulaDraft) => FormulaItem;
  onDeleteCustomTrick: (trickId: string) => void;
  onResetTrickProgress: () => void;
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

export function TriggerView({
  records,
  tricks,
  trickItemsProgress,
  aiConfig,
  isAiConfigured,
  onUpdateAiConfig,
  onClearAiConfig,
  onCompleteProblem,
  onRecordTrickOutcome,
  onAddCustomTrick,
  onDeleteCustomTrick,
  onResetTrickProgress,
}: TriggerViewProps) {
  const [activeSection, setActiveSection] = useState<TriggerSection>('problems');
  const [selectedTag, setSelectedTag] = useState<string>('all');
  const [activeProblemId, setActiveProblemId] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [unlockedSteps, setUnlockedSteps] = useState<UnlockedDerivation[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [isCompleted, setIsCompleted] = useState(false);
  const [attemptKey, setAttemptKey] = useState(1);
  const [inputMode, setInputMode] = useState<BattleInputMode>('options');
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false);

  // Per-problem shared AI conversation memory (spans all steps, retries, and follow-ups)
  const [problemChatHistory, setProblemChatHistory] = useState<AiChatTurn[]>([]);
  const [summaryFollowUpInput, setSummaryFollowUpInput] = useState('');
  const [summaryFollowUpTurns, setSummaryFollowUpTurns] = useState<AiChatTurn[]>([]);
  const [isSummaryAsking, setIsSummaryAsking] = useState(false);
  const [summaryAskError, setSummaryAskError] = useState<string | null>(null);

  const mistakesRef = useRef(0);
  const summaryAbortRef = useRef<AbortController | null>(null);

  const categoryTags = useMemo(() => {
    const tags = new Set<string>();
    for (const p of TRIGGER_PROBLEMS) {
      tags.add(p.categoryTag);
    }
    return Array.from(tags);
  }, []);

  const filteredProblems = useMemo(() => {
    if (selectedTag === 'all') {
      return TRIGGER_PROBLEMS;
    }
    return TRIGGER_PROBLEMS.filter((p) => p.categoryTag === selectedTag);
  }, [selectedTag]);

  const activeProblem: TriggerProblem | null = useMemo(
    () => TRIGGER_PROBLEMS.find((p) => p.id === activeProblemId) ?? null,
    [activeProblemId],
  );

  const startProblem = useCallback((problemId: string) => {
    summaryAbortRef.current?.abort();
    summaryAbortRef.current = null;
    setActiveProblemId(problemId);
    setStepIndex(0);
    setUnlockedSteps([]);
    setMistakes(0);
    mistakesRef.current = 0;
    setIsCompleted(false);
    setProblemChatHistory([]);
    setSummaryFollowUpInput('');
    setSummaryFollowUpTurns([]);
    setSummaryAskError(null);
    setIsSummaryAsking(false);
    setAttemptKey((k) => k + 1);
  }, []);

  const handleBackToLobby = useCallback(() => {
    summaryAbortRef.current?.abort();
    summaryAbortRef.current = null;
    setActiveProblemId(null);
  }, []);

  const handleAppendAiTurns = useCallback((turns: readonly AiChatTurn[]) => {
    setProblemChatHistory((prev) => [...prev, ...turns]);
  }, []);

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

  const handleMistake = useCallback(() => {
    mistakesRef.current += 1;
    setMistakes(mistakesRef.current);
  }, []);

  const handleStepCleared = useCallback(
    (entry: UnlockedDerivation) => {
      setUnlockedSteps((prev) =>
        prev.some((item) => item.stepId === entry.stepId)
          ? prev
          : [...prev, entry],
      );

      if (
        activeProblem &&
        stepIndex === activeProblem.steps.length - 1
      ) {
        onCompleteProblem(activeProblem.id, mistakesRef.current);
      }
    },
    [activeProblem, stepIndex, onCompleteProblem],
  );

  const handleAdvance = useCallback(() => {
    if (!activeProblem) {
      return;
    }
    if (stepIndex < activeProblem.steps.length - 1) {
      setStepIndex((idx) => idx + 1);
    } else {
      setIsCompleted(true);
    }
  }, [activeProblem, stepIndex]);

  const nextProblemId = useMemo(() => {
    if (!activeProblem) {
      return null;
    }
    const currentIdx = TRIGGER_PROBLEMS.findIndex(
      (p) => p.id === activeProblem.id,
    );
    // Prefer the next uncompleted problem, otherwise cycle to the next problem in order
    for (let offset = 1; offset < TRIGGER_PROBLEMS.length; offset += 1) {
      const candidate =
        TRIGGER_PROBLEMS[(currentIdx + offset) % TRIGGER_PROBLEMS.length];
      if (!records[candidate.id]?.completed) {
        return candidate.id;
      }
    }
    return TRIGGER_PROBLEMS[(currentIdx + 1) % TRIGGER_PROBLEMS.length].id;
  }, [activeProblem, records]);

  // Lobby summary stats
  const completedCount = useMemo(
    () =>
      TRIGGER_PROBLEMS.filter((p) => records[p.id]?.completed).length,
    [records],
  );

  const perfectCount = useMemo(
    () =>
      TRIGGER_PROBLEMS.filter(
        (p) => records[p.id]?.completed && records[p.id]?.bestMistakes === 0,
      ).length,
    [records],
  );

  const totalStepsCount = useMemo(
    () => TRIGGER_PROBLEMS.reduce((sum, p) => sum + p.steps.length, 0),
    [],
  );

  const trickMasteredCount = useMemo(
    () =>
      tricks.filter((t) => isMasteredFormula(trickItemsProgress[t.id])).length,
    [tricks, trickItemsProgress],
  );

  // =========================================================================
  // Battle Arena View (active problem selected)
  // =========================================================================
  if (activeProblem) {
    const currentStep = activeProblem.steps[stepIndex];
    const record = records[activeProblem.id];

    return (
      <div className="space-y-5">
        {/* Top Arena Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 shadow-xs">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={handleBackToLobby}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-400 hover:text-indigo-700 dark:text-slate-200 dark:hover:border-indigo-500/50 dark:hover:text-indigo-300 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>母题列表</span>
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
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
              onClick={() => startProblem(activeProblem.id)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-indigo-400 hover:text-indigo-700 dark:text-slate-300 dark:hover:text-indigo-300 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>重来</span>
            </button>
          </div>
        </div>

        {/* Original Problem Statement Card */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                {activeProblem.categoryTag}
              </span>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                原题题干
              </span>
            </div>
            {record?.completed && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <Trophy className="h-3 w-3" />
                <span>
                  历史最佳：{record.bestMistakes === 0 ? '零踩坑' : `${record.bestMistakes} 坑`}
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

        {/* Main 2-Column Battle Workspace */}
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
                onAdvance={handleAdvance}
              />
            ) : (
              /* Completion Reflex Summary Card */
              <section className="space-y-5 rounded-2xl border border-emerald-500/35 bg-[var(--bg-surface)] p-6 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      <Trophy className="h-6 w-6" />
                    </div>
                    <div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        <Sparkles className="h-3 w-3" />
                        <span>
                          {mistakes === 0
                            ? '零踩坑完美通关！'
                            : `成功通关（本次踩坑 ${mistakes} 次）`}
                        </span>
                      </span>
                      <h3 className="mt-1.5 text-lg font-bold text-slate-900 dark:text-slate-100">
                        考场条件反射总结卡
                      </h3>
                    </div>
                  </div>
                </div>

                {activeProblem.summaryFormulaTex && (
                  <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/6 px-4 py-3.5 text-slate-900 dark:bg-indigo-500/10 dark:text-slate-100">
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-300">
                      核心决策模板
                    </div>
                    <MathFormula
                      tex={activeProblem.summaryFormulaTex}
                      block
                      ariaLabel="核心决策模板"
                    />
                  </div>
                )}

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                  <p className="text-sm leading-7 text-slate-800 dark:text-slate-200">
                    <RichMathText segments={activeProblem.summaryTakeaway} />
                  </p>
                </div>

                {isAiConfigured && (
                  <div className="space-y-2.5 rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-4 dark:bg-indigo-500/10">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                        <MessageCircleQuestion className="h-3.5 w-3.5" />
                        <span>结合本题全部对话上下文，向 AI 助教复盘追问</span>
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        已承接 {Math.floor(problemChatHistory.length / 2)} 轮记忆
                      </span>
                    </div>

                    {summaryFollowUpTurns.length > 0 && (
                      <div className="space-y-2">
                        {summaryFollowUpTurns.map((turn, idx) => (
                          <div
                            key={idx}
                            className={`rounded-xl px-3.5 py-2.5 text-xs sm:text-sm ${
                              turn.role === 'user'
                                ? 'ml-6 bg-indigo-600/12 text-slate-900 dark:bg-indigo-500/20 dark:text-slate-100'
                                : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            <div className="mb-1 text-[10px] font-semibold opacity-70">
                              {turn.role === 'user' ? '你的追问' : 'AI 助教'}
                            </div>
                            {turn.role === 'user' ? (
                              <p className="leading-relaxed">{turn.content}</p>
                            ) : (
                              <AiMathText text={turn.content} />
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {summaryAskError && (
                      <p className="text-xs text-rose-600 dark:text-rose-400">
                        {summaryAskError}
                      </p>
                    )}

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        disabled={isSummaryAsking}
                        value={summaryFollowUpInput}
                        onChange={(e) => setSummaryFollowUpInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            void handleSummaryFollowUp();
                          }
                        }}
                        placeholder="例如：帮我总结一下刚才我踩过的坑，或者出一道变式题考考我…"
                        className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60 dark:text-slate-100 dark:placeholder:text-slate-500"
                      />
                      <button
                        type="button"
                        disabled={isSummaryAsking || summaryFollowUpInput.trim().length === 0}
                        onClick={() => void handleSummaryFollowUp()}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                      >
                        {isSummaryAsking ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                        <span>{isSummaryAsking ? '思考中' : '追问'}</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => startProblem(activeProblem.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-indigo-400 hover:text-indigo-700 dark:text-slate-200 dark:hover:text-indigo-300 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>再刷一遍</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleBackToLobby}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-indigo-400 hover:text-indigo-700 dark:text-slate-200 dark:hover:text-indigo-300 cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>返回母题列表</span>
                    </button>
                  </div>

                  {nextProblemId && (
                    <button
                      type="button"
                      onClick={() => startProblem(nextProblemId)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 cursor-pointer"
                    >
                      <span>挑战下一母题</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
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
  // Trigger Lobby View: Dual Tabs (Mother-Problems + Exam Tricks Hub)
  // =========================================================================
  return (
    <div className="space-y-5">
      {/* Top Dual-Section Tab Bar */}
      <section
        aria-label="解题触发分区切换"
        className="grid grid-cols-2 gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 shadow-xs sm:gap-2.5 sm:p-2"
      >
        <button
          type="button"
          onClick={() => setActiveSection('problems')}
          className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-2.5 text-left transition cursor-pointer sm:px-4 sm:py-3 ${
            activeSection === 'problems'
              ? 'bg-indigo-600 text-white shadow-xs shadow-indigo-600/20'
              : 'bg-transparent text-slate-700 hover:bg-[var(--bg-canvas)] dark:text-slate-200'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                activeSection === 'problems'
                  ? 'bg-white/15 text-white'
                  : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-300'
              }`}
            >
              <Crosshair className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-bold">母题多步拆解</div>
              <div
                className={`truncate text-[11px] ${
                  activeSection === 'problems'
                    ? 'text-indigo-100'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {TRIGGER_PROBLEMS.length} 道期中期末母题 · 已通关 {completedCount}/{TRIGGER_PROBLEMS.length}
              </div>
            </div>
          </div>
          <span
            className={`hidden shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold sm:inline-block ${
              activeSection === 'problems'
                ? 'bg-white/18 text-white'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {TRIGGER_PROBLEMS.length} 题
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('tricks')}
          className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-2.5 text-left transition cursor-pointer sm:px-4 sm:py-3 ${
            activeSection === 'tricks'
              ? 'bg-indigo-600 text-white shadow-xs shadow-indigo-600/20'
              : 'bg-transparent text-slate-700 hover:bg-[var(--bg-canvas)] dark:text-slate-200'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                activeSection === 'tricks'
                  ? 'bg-white/15 text-white'
                  : 'bg-amber-500/12 text-amber-600 dark:text-amber-300'
              }`}
            >
              <Zap className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-bold">秒杀技巧库</div>
              <div
                className={`truncate text-[11px] ${
                  activeSection === 'tricks'
                    ? 'text-indigo-100'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                图鉴速览 + 互动速练（含 AI 口述）· 已掌握 {trickMasteredCount}/{tricks.length}
              </div>
            </div>
          </div>
          <span
            className={`hidden shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold sm:inline-block ${
              activeSection === 'tricks'
                ? 'bg-white/18 text-white'
                : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
            }`}
          >
            {tricks.length} 招
          </span>
        </button>
      </section>

      {activeSection === 'tricks' ? (
        <TricksHub
          tricks={tricks}
          trickItemsProgress={trickItemsProgress}
          aiConfig={aiConfig}
          isAiConfigured={isAiConfigured}
          parentModalOpen={aiSettingsOpen}
          onOpenAiSettings={() => setAiSettingsOpen(true)}
          onRecordTrickOutcome={onRecordTrickOutcome}
          onAddCustomTrick={onAddCustomTrick}
          onDeleteCustomTrick={onDeleteCustomTrick}
          onResetTrickProgress={onResetTrickProgress}
        />
      ) : (
        <>
          {/* Top Stats Strip */}
      <section className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-xs sm:p-4">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 sm:text-xs">
            <span className="truncate">已通关母题</span>
            <CheckCircle2 className="hidden h-4 w-4 shrink-0 text-emerald-500 sm:block" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1 sm:mt-2 sm:gap-1.5">
            <span className="font-mono text-xl font-bold text-slate-900 dark:text-slate-100 sm:text-2xl">
              {completedCount}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 sm:text-xs">
              / {TRIGGER_PROBLEMS.length} 题
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-xs sm:p-4">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 sm:text-xs">
            <span className="truncate">零踩坑完美</span>
            <Trophy className="hidden h-4 w-4 shrink-0 text-amber-500 sm:block" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1 sm:mt-2 sm:gap-1.5">
            <span className="font-mono text-xl font-bold text-slate-900 dark:text-slate-100 sm:text-2xl">
              {perfectCount}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 sm:text-xs">
              题一次过
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-xs sm:p-4">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 sm:text-xs">
            <span className="truncate">决策关卡数</span>
            <Award className="hidden h-4 w-4 shrink-0 text-indigo-500 sm:block" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1 sm:mt-2 sm:gap-1.5">
            <span className="font-mono text-xl font-bold text-slate-900 dark:text-slate-100 sm:text-2xl">
              {totalStepsCount}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 sm:text-xs">
              步拆解
            </span>
          </div>
        </div>
      </section>

      {/* Filter Pills */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedTag('all')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              selectedTag === 'all'
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'bg-[var(--bg-canvas)] text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            全部母题 ({TRIGGER_PROBLEMS.length})
          </button>
          {categoryTags.map((tag) => {
            const count = TRIGGER_PROBLEMS.filter(
              (p) => p.categoryTag === tag,
            ).length;
            const active = selectedTag === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedTag(tag)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-[var(--bg-canvas)] text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {tag} ({count})
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setAiSettingsOpen(true)}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
            isAiConfigured
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300'
              : 'border-indigo-500/30 bg-indigo-500/8 text-indigo-700 hover:bg-indigo-500/15 dark:text-indigo-300'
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
              <span>配置 AI 判题 (API Key)</span>
            </>
          )}
        </button>
      </section>

      {/* Mother-Problem Cards Grid */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filteredProblems.map((problem) => {
          const rec = records[problem.id];
          const cleared = Boolean(rec?.completed);
          const perfect = cleared && rec?.bestMistakes === 0;

          return (
            <article
              key={problem.id}
              onClick={() => startProblem(problem.id)}
              className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs transition hover:border-indigo-400/80 hover:shadow-sm dark:hover:border-indigo-500/50"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                      {problem.categoryTag}
                    </span>
                    <DifficultyStars level={problem.difficulty} />
                  </div>

                  {perfect ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      <Trophy className="h-3 w-3" />
                      <span>零踩坑通关</span>
                    </span>
                  ) : cleared ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      <span>已通关 · 最少 {rec.bestMistakes} 坑</span>
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      待挑战
                    </span>
                  )}
                </div>

                <h3 className="mt-3 text-base font-bold text-slate-900 transition group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-300">
                  {problem.title}
                </h3>

                <p className="mt-1.5 text-xs leading-6 text-slate-600 dark:text-slate-400">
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
                  <Crosshair className="h-3.5 w-3.5 text-indigo-500" />
                  <span>共 {problem.steps.length} 步决策拆解</span>
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 transition group-hover:translate-x-0.5 dark:text-indigo-400">
                  <span>{cleared ? '再次复盘' : '开始拆解'}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </article>
          );
        })}
      </section>
        </>
      )}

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
