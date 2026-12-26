import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Bot,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { AiChatTurn, AiConfig } from '../../types/ai';
import type { MockExamSummary } from '../../types/storage';
import {
  computeExamProblemScore,
  type FinalExamProblem,
} from '../../types/trigger';
import { MathFormula } from '../common/MathFormula';
import { RichMathText } from '../common/RichMathText';
import { BattleStage, type BattleInputMode } from '../trigger/BattleStage';
import {
  DerivationLog,
  type UnlockedDerivation,
} from '../trigger/DerivationLog';

interface QuestionOutcome {
  problem: FinalExamProblem;
  score: number;
  mistakes: number;
}

interface MockExamRunnerProps {
  presetTitle: string;
  suggestedMinutes: number;
  problems: readonly FinalExamProblem[];
  aiConfig: AiConfig;
  isAiConfigured: boolean;
  aiModalOpen: boolean;
  onOpenAiSettings: () => void;
  onRecordProblemResult: (
    problemId: string,
    score: number,
    maxScore: number,
    mistakes: number,
  ) => void;
  onFinishMockPaper: (summary: MockExamSummary) => void;
  onReviewProblemInBank: (problemId: string) => void;
  onRestartNewPaper: () => void;
  onExit: () => void;
}

export function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getGradeMeta(ratio: number): {
  label: string;
  badgeClass: string;
  comment: string;
} {
  if (ratio >= 0.9) {
    return {
      label: 'A+ 稳拿高分',
      badgeClass:
        'bg-emerald-500/15 text-emerald-700 border-emerald-500/35 dark:text-emerald-300',
      comment: '解题触发极其敏锐，思路规范、步骤抗坑力强，已经具备期末冲刺 90+ 的实力！',
    };
  }
  if (ratio >= 0.78) {
    return {
      label: 'A- 良好过关',
      badgeClass:
        'bg-indigo-500/15 text-indigo-700 border-indigo-500/35 dark:text-indigo-300',
      comment: '核心主线扎实，个别细节或计算符号有小失误，复盘失分步骤后即可冲向满分！',
    };
  }
  if (ratio >= 0.6) {
    return {
      label: 'B 达标待加固',
      badgeClass:
        'bg-amber-500/15 text-amber-800 border-amber-500/35 dark:text-amber-300',
      comment: '基本过线，但在高频陷阱处容易失步骤分，建议把踩坑题对应的秒杀技巧再刷一遍。',
    };
  }
  return {
    label: '待强化冲刺',
    badgeClass:
      'bg-rose-500/15 text-rose-700 border-rose-500/35 dark:text-rose-300',
    comment: '别慌！现在踩过的每个坑都是期末考场上省下来的分——点击下方薄弱题逐一复盘！',
  };
}

export function MockExamRunner({
  presetTitle,
  suggestedMinutes,
  problems,
  aiConfig,
  isAiConfigured,
  aiModalOpen,
  onOpenAiSettings,
  onRecordProblemResult,
  onFinishMockPaper,
  onReviewProblemInBank,
  onRestartNewPaper,
  onExit,
}: MockExamRunnerProps) {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [unlockedSteps, setUnlockedSteps] = useState<UnlockedDerivation[]>([]);
  const [currentMistakes, setCurrentMistakes] = useState(0);
  const [questionDone, setQuestionDone] = useState(false);
  const [inputMode, setInputMode] = useState<BattleInputMode>('options');
  const [problemChatHistory, setProblemChatHistory] = useState<AiChatTurn[]>([]);

  const [outcomes, setOutcomes] = useState<QuestionOutcome[]>([]);
  const [paperFinished, setPaperFinished] = useState(false);

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);

  const currentMistakesRef = useRef(0);
  const elapsedRef = useRef(0);
  elapsedRef.current = elapsedSeconds;

  const totalMaxScore = useMemo(
    () => problems.reduce((sum, p) => sum + p.points, 0),
    [problems],
  );

  const earnedScoreSoFar = useMemo(
    () => outcomes.reduce((sum, o) => sum + o.score, 0),
    [outcomes],
  );

  // Live exam timer (pauses cleanly when user clicks pause or paper finishes)
  useEffect(() => {
    if (paperFinished || isPaused) {
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [paperFinished, isPaused]);

  const activeProblem = problems[questionIndex];
  const currentStep = activeProblem?.steps[stepIndex];

  const handleMistake = useCallback(() => {
    currentMistakesRef.current += 1;
    setCurrentMistakes(currentMistakesRef.current);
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
        const finalMistakes = currentMistakesRef.current;
        const earned = computeExamProblemScore(
          activeProblem.points,
          finalMistakes,
        );
        onRecordProblemResult(
          activeProblem.id,
          earned,
          activeProblem.points,
          finalMistakes,
        );
        setOutcomes((prev) => {
          if (prev.some((o) => o.problem.id === activeProblem.id)) {
            return prev;
          }
          return [
            ...prev,
            { problem: activeProblem, score: earned, mistakes: finalMistakes },
          ];
        });
      }
    },
    [activeProblem, stepIndex, onRecordProblemResult],
  );

  const handleAdvanceStep = useCallback(() => {
    if (!activeProblem) return;
    if (stepIndex < activeProblem.steps.length - 1) {
      setStepIndex((idx) => idx + 1);
    } else {
      setQuestionDone(true);
    }
  }, [activeProblem, stepIndex]);

  const handleProceedNextQuestion = useCallback(() => {
    if (questionIndex < problems.length - 1) {
      setQuestionIndex((idx) => idx + 1);
      setStepIndex(0);
      setUnlockedSteps([]);
      setCurrentMistakes(0);
      currentMistakesRef.current = 0;
      setQuestionDone(false);
      setProblemChatHistory([]);
    } else {
      // Submit paper & record history
      const finalScore = outcomes.reduce((sum, o) => sum + o.score, 0);
      const perfectCount = outcomes.filter((o) => o.mistakes === 0).length;
      const summary: MockExamSummary = {
        id: `mock-${Date.now().toString(36)}`,
        presetTitle,
        score: finalScore,
        maxScore: totalMaxScore,
        elapsedSeconds: elapsedRef.current,
        problemCount: problems.length,
        perfectCount,
        completedAt: Date.now(),
      };
      onFinishMockPaper(summary);
      setPaperFinished(true);
    }
  }, [
    questionIndex,
    problems.length,
    outcomes,
    presetTitle,
    totalMaxScore,
    onFinishMockPaper,
  ]);

  // =========================================================================
  // Final Report Card View
  // =========================================================================
  if (paperFinished) {
    const finalScore = outcomes.reduce((sum, o) => sum + o.score, 0);
    const ratio = totalMaxScore > 0 ? finalScore / totalMaxScore : 0;
    const pct = Math.round(ratio * 100);
    const perfectCount = outcomes.filter((o) => o.mistakes === 0).length;
    const grade = getGradeMeta(ratio);
    const weakTags = Array.from(
      new Set(
        outcomes
          .filter((o) => o.mistakes > 0)
          .map((o) => `${o.problem.examSection} · ${o.problem.categoryTag}`),
      ),
    );

    return (
      <div className="space-y-5">
        <section className="rounded-2xl border border-amber-500/35 bg-[var(--bg-surface)] p-6 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                  <Trophy className="h-3.5 w-3.5" />
                  <span>模拟小卷已交卷</span>
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${grade.badgeClass}`}
                >
                  {grade.label}
                </span>
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                {presetTitle} · 考场成绩单
              </h2>
              <p className="max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {grade.comment}
              </p>
            </div>

            <div className="flex flex-col items-end rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-5 py-3.5">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                卷面总分（得分率 {pct}%）
              </span>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="font-mono text-3xl font-extrabold text-amber-600 dark:text-amber-400">
                  {finalScore}
                </span>
                <span className="font-mono text-sm font-semibold text-slate-400">
                  / {totalMaxScore} 分
                </span>
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-3">
            <div className="rounded-xl bg-[var(--bg-canvas)] px-3.5 py-2.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                实际用时
              </div>
              <div className="mt-1 font-mono text-base font-bold text-slate-900 dark:text-slate-100">
                {formatDuration(elapsedSeconds)}
                <span className="ml-1.5 text-[11px] font-normal text-slate-400">
                  (建议 {suggestedMinutes} 分钟)
                </span>
              </div>
            </div>
            <div className="rounded-xl bg-[var(--bg-canvas)] px-3.5 py-2.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                满分零踩坑
              </div>
              <div className="mt-1 font-mono text-base font-bold text-emerald-600 dark:text-emerald-400">
                {perfectCount} / {problems.length} 题
              </div>
            </div>
            <div className="rounded-xl bg-[var(--bg-canvas)] px-3.5 py-2.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                待巩固薄弱点
              </div>
              <div className="mt-1 truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
                {weakTags.length > 0 ? weakTags.join('、') : '全卷零失误！'}
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onRestartNewPaper}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-amber-500 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>再抽一套新卷</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2 text-xs font-semibold text-slate-700 transition hover:border-indigo-400 hover:text-indigo-700 dark:text-slate-200 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>返回模拟卷大厅</span>
            </button>
          </div>
        </section>

        {/* Per-Question Breakdown */}
        <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            逐题得分与复盘入口
          </h3>
          <div className="space-y-2.5">
            {outcomes.map((o, idx) => {
              const full = o.mistakes === 0;
              return (
                <div
                  key={o.problem.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-400">
                        第 {idx + 1} 题
                      </span>
                      <span className="rounded-full bg-amber-500/12 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                        {o.problem.examSection}
                      </span>
                      <span className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                        {o.problem.title}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {o.problem.examTag} ·{' '}
                      {full ? '零踩坑满分' : `本题踩坑 ${o.mistakes} 次`}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span
                      className={`font-mono text-sm font-bold ${
                        full
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {o.score} / {o.problem.points} 分
                    </span>
                    <button
                      type="button"
                      onClick={() => onReviewProblemInBank(o.problem.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-500/20 dark:text-indigo-300 cursor-pointer"
                    >
                      <span>单独复盘</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  if (!activeProblem) {
    return null;
  }

  const currentOutcome = outcomes.find((o) => o.problem.id === activeProblem.id);
  const overtime = elapsedSeconds > suggestedMinutes * 60;

  // =========================================================================
  // Active Timed Mock Paper Arena
  // =========================================================================
  return (
    <div className="space-y-5">
      {/* Top Exam Paper Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-[var(--bg-surface)] px-4 py-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          {!confirmExit ? (
            <button
              type="button"
              onClick={() => setConfirmExit(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-rose-400 hover:text-rose-600 dark:text-slate-200 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>退出小卷</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 text-xs">
              <span className="font-semibold text-rose-700 dark:text-rose-300">
                确认退出？
              </span>
              <button
                type="button"
                onClick={onExit}
                className="rounded-md bg-rose-600 px-2 py-0.5 font-semibold text-white cursor-pointer"
              >
                退出
              </button>
              <button
                type="button"
                onClick={() => setConfirmExit(false)}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                继续考
              </button>
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {presetTitle}
              </span>
              <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-800 dark:text-amber-300">
                第 {questionIndex + 1} / {problems.length} 题
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Timer Pill */}
          <div
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-xs font-bold ${
              overtime
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-800 dark:text-slate-100'
            }`}
          >
            <Clock className="h-3.5 w-3.5 text-amber-500" />
            <span>{formatDuration(elapsedSeconds)}</span>
            <span className="text-[10px] font-normal text-slate-400">
              /{suggestedMinutes}m
            </span>
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              aria-label={isPaused ? '继续计时' : '暂停计时'}
              title={isPaused ? '继续计时' : '暂停计时'}
              className="ml-1 inline-flex h-5 w-5 items-center justify-center rounded-md bg-slate-200/80 text-slate-700 hover:bg-indigo-600 hover:text-white dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              {isPaused ? (
                <Play className="h-3 w-3" />
              ) : (
                <Pause className="h-3 w-3" />
              )}
            </button>
          </div>

          <span className="inline-flex items-center gap-1 rounded-xl bg-amber-500/12 px-3 py-1.5 font-mono text-xs font-bold text-amber-800 dark:text-amber-300">
            <Award className="h-3.5 w-3.5" />
            <span>
              已得 {earnedScoreSoFar}/{totalMaxScore} 分
            </span>
          </span>

          <button
            type="button"
            onClick={onOpenAiSettings}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              isAiConfigured
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-600 dark:text-slate-300'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            <span>{isAiConfigured ? 'AI 已就绪' : '配置 AI'}</span>
          </button>
        </div>
      </div>

      {/* Question Progress Strip */}
      <div className="flex flex-wrap items-center gap-2">
        {problems.map((p, idx) => {
          const done = outcomes.find((o) => o.problem.id === p.id);
          const isCurrent = idx === questionIndex;
          return (
            <div
              key={p.id}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                isCurrent
                  ? 'border-amber-500 bg-amber-500/15 text-amber-900 dark:text-amber-200'
                  : done
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-slate-400 dark:text-slate-500'
              }`}
            >
              <span>Q{idx + 1}</span>
              <span className="font-mono text-[11px]">
                {done ? `${done.score}/${p.points}分` : `${p.points}分`}
              </span>
              {done && <CheckCircle2 className="h-3 w-3" />}
            </div>
          );
        })}
      </div>

      {isPaused && (
        <div className="flex items-center justify-between rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
          <span>计时器已暂停，整理好草稿纸随时点击继续。</span>
          <button
            type="button"
            onClick={() => setIsPaused(false)}
            className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1 text-white cursor-pointer"
          >
            <Play className="h-3 w-3" />
            <span>继续计时</span>
          </button>
        </div>
      )}

      {/* Problem Statement Card */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-mono text-xs font-bold text-amber-800 dark:text-amber-300">
              本题 {activeProblem.points} 分
            </span>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
              {activeProblem.examSection}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {activeProblem.examTag}
            </span>
          </div>

          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              currentMistakes === 0
                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
            }`}
          >
            <AlertCircle className="h-3.5 w-3.5" />
            <span>本题踩坑：{currentMistakes}</span>
          </span>
        </div>

        <h3 className="mt-2.5 text-base font-bold text-slate-900 dark:text-slate-100">
          第 {questionIndex + 1} 题：{activeProblem.title}
        </h3>

        <p className="mt-2 text-sm leading-7 text-slate-700 dark:text-slate-300">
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

      {/* 2-Column Step Arena */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          {!questionDone && currentStep ? (
            <BattleStage
              key={`mock-${activeProblem.id}-${currentStep.id}`}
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
              onOpenAiSettings={onOpenAiSettings}
              keyboardEnabled={!aiModalOpen}
              onMistake={handleMistake}
              onStepCleared={handleStepCleared}
              onAdvance={handleAdvanceStep}
            />
          ) : (
            <section className="rounded-2xl border border-emerald-500/35 bg-[var(--bg-surface)] p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    <Sparkles className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      第 {questionIndex + 1} 题完成！
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      本题得分{' '}
                      <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                        {currentOutcome?.score ?? activeProblem.points} /{' '}
                        {activeProblem.points} 分
                      </strong>
                      （踩坑 {currentMistakes} 次）
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleProceedNextQuestion}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-amber-500 cursor-pointer"
                >
                  <span>
                    {questionIndex < problems.length - 1
                      ? `进入第 ${questionIndex + 2} 题`
                      : '交卷并查看成绩单'}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {activeProblem.summaryFormulaTex && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 text-slate-900 dark:text-slate-100">
                  <MathFormula tex={activeProblem.summaryFormulaTex} block />
                </div>
              )}

              <p className="text-sm leading-7 text-slate-700 dark:text-slate-300">
                <RichMathText segments={activeProblem.summaryTakeaway} />
              </p>
            </section>
          )}
        </div>

        <div className="lg:col-span-5">
          <DerivationLog
            problem={activeProblem}
            unlockedSteps={unlockedSteps}
            activeStepIndex={stepIndex}
            isCompleted={questionDone}
          />
        </div>
      </div>
    </div>
  );
}
