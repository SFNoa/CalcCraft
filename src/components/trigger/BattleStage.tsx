import { useId, useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  KeyRound,
  Lightbulb,
  ListChecks,
  Loader2,
  MessageCircleQuestion,
  Radar,
  Send,
  Settings2,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  getPresetById,
  type AiChatTurn,
  type AiConfig,
  type AiJudgeResult,
} from '../../types/ai';
import type {
  TriggerOption,
  TriggerProblem,
  TriggerStep,
} from '../../types/trigger';
import {
  askTriggerFollowUp,
  formatJudgeResultForHistory,
  judgeTriggerStep,
} from '../../utils/aiJudge';
import { shuffleArray } from '../../utils/weightedPicker';
import { AiMathText } from '../common/AiMathText';
import { MathFormula } from '../common/MathFormula';
import { RichMathText } from '../common/RichMathText';
import type { UnlockedDerivation } from './DerivationLog';

export type BattleInputMode = 'options' | 'ai';

interface BattleStageProps {
  problem: TriggerProblem;
  step: TriggerStep;
  stepIndex: number;
  totalSteps: number;
  isLastStep: boolean;
  inputMode: BattleInputMode;
  onChangeInputMode: (mode: BattleInputMode) => void;
  aiConfig: AiConfig;
  isAiConfigured: boolean;
  problemChatHistory: readonly AiChatTurn[];
  unlockedSteps: readonly UnlockedDerivation[];
  onAppendAiTurns: (turns: readonly AiChatTurn[]) => void;
  onOpenAiSettings: () => void;
  keyboardEnabled: boolean;
  onMistake: () => void;
  onStepCleared: (entry: UnlockedDerivation) => void;
  onAdvance: () => void;
}

/**
 * Note: Parent MUST pass a unique `key` per problem/step (e.g. `${problemId}-${step.id}-${attemptKey}`)
 * so each step mounts cleanly with fresh shuffled options and zero stale feedback flash.
 */
export function BattleStage({
  problem,
  step,
  stepIndex,
  totalSteps,
  isLastStep,
  inputMode,
  onChangeInputMode,
  aiConfig,
  isAiConfigured,
  problemChatHistory,
  unlockedSteps,
  onAppendAiTurns,
  onOpenAiSettings,
  keyboardEnabled,
  onMistake,
  onStepCleared,
  onAdvance,
}: BattleStageProps) {
  const choiceId = useId();
  const [options] = useState<TriggerOption[]>(() => shuffleArray(step.options));
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  const [activePitfall, setActivePitfall] = useState<TriggerOption | null>(null);
  const [clearedOption, setClearedOption] = useState<TriggerOption | null>(null);

  // AI natural-language judging state
  const [userAnswer, setUserAnswer] = useState('');
  const [isJudging, setIsJudging] = useState(false);
  const [aiResult, setAiResult] = useState<AiJudgeResult | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  // Post-step follow-up Q&A thread
  const [followUpInput, setFollowUpInput] = useState('');
  const [followUpHistory, setFollowUpHistory] = useState<AiChatTurn[]>([]);
  const [isAskingFollowUp, setIsAskingFollowUp] = useState(false);
  const [followUpError, setFollowUpError] = useState<string | null>(null);

  const clearedRef = useRef(false);
  const wrongIdsRef = useRef<Set<string>>(new Set());
  const abortRef = useRef<AbortController | null>(null);
  const followUpAbortRef = useRef<AbortController | null>(null);
  const onAdvanceRef = useRef(onAdvance);
  onAdvanceRef.current = onAdvance;

  const isCleared = clearedOption !== null;
  const presetMeta = getPresetById(aiConfig.presetId);

  // Abort any pending AI request on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
      followUpAbortRef.current?.abort();
      followUpAbortRef.current = null;
    };
  }, []);

  const unlockCanonicalStep = useCallback(
    (opt: TriggerOption) => {
      if (clearedRef.current) {
        return;
      }
      clearedRef.current = true;
      setActivePitfall(null);
      setClearedOption(opt);
      onStepCleared({
        stepId: step.id,
        stepTitle: step.stepTitle,
        resultTex: opt.stepResultTex ?? step.currentStateTex,
        explanation: opt.stepExplanation ?? [],
      });
    },
    [onStepCleared, step.currentStateTex, step.id, step.stepTitle],
  );

  const handleChooseOption = useCallback(
    (opt: TriggerOption) => {
      if (clearedRef.current) {
        return;
      }

      if (opt.isCorrect) {
        setAiError(null);
        unlockCanonicalStep(opt);
        return;
      }

      setActivePitfall(opt);
      if (!wrongIdsRef.current.has(opt.id)) {
        wrongIdsRef.current.add(opt.id);
        setWrongIds((prev) => (prev.includes(opt.id) ? prev : [...prev, opt.id]));
        onMistake();
      }
    },
    [onMistake, unlockCanonicalStep],
  );

  const handleSubmitAiAnswer = useCallback(async () => {
    const trimmed = userAnswer.trim();
    if (!trimmed || isJudging || clearedRef.current || !isAiConfigured) {
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsJudging(true);
    setAiError(null);

    try {
      const result = await judgeTriggerStep(
        aiConfig,
        problem,
        step,
        trimmed,
        problemChatHistory,
        unlockedSteps,
        controller.signal,
      );
      setAiResult(result);
      onAppendAiTurns([
        { role: 'user', content: `[${step.stepTitle}] ${trimmed}` },
        {
          role: 'assistant',
          content: formatJudgeResultForHistory(step.stepTitle, result),
        },
      ]);

      if (result.verdict === 'correct') {
        const canonical = step.options.find((o) => o.isCorrect);
        if (canonical) {
          unlockCanonicalStep(canonical);
        }
      } else if (result.verdict === 'wrong') {
        onMistake();
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setAiError(err instanceof Error ? err.message : 'AI 判题请求失败');
    } finally {
      setIsJudging(false);
      abortRef.current = null;
    }
  }, [
    userAnswer,
    isJudging,
    isAiConfigured,
    aiConfig,
    problem,
    step,
    problemChatHistory,
    unlockedSteps,
    onAppendAiTurns,
    unlockCanonicalStep,
    onMistake,
  ]);

  const handleCancelJudging = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsJudging(false);
  };

  const handleSubmitFollowUp = useCallback(async () => {
    const q = followUpInput.trim();
    if (!q || isAskingFollowUp || !isAiConfigured) {
      return;
    }

    followUpAbortRef.current?.abort();
    const controller = new AbortController();
    followUpAbortRef.current = controller;

    setIsAskingFollowUp(true);
    setFollowUpError(null);

    try {
      const reply = await askTriggerFollowUp(
        aiConfig,
        problem,
        step,
        problemChatHistory,
        unlockedSteps,
        q,
        controller.signal,
      );
      const newTurns: AiChatTurn[] = [
        { role: 'user', content: q },
        { role: 'assistant', content: reply },
      ];
      setFollowUpHistory((prev) => [...prev, ...newTurns]);
      onAppendAiTurns(newTurns);
      setFollowUpInput('');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setFollowUpError(err instanceof Error ? err.message : '追问请求失败');
    } finally {
      setIsAskingFollowUp(false);
      followUpAbortRef.current = null;
    }
  }, [
    followUpInput,
    isAskingFollowUp,
    isAiConfigured,
    aiConfig,
    problem,
    step,
    problemChatHistory,
    unlockedSteps,
    onAppendAiTurns,
  ]);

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
        (target.closest('[role=math]') ||
          (target.closest('button') && (event.key === 'Enter' || event.key === ' ')) ||
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (!isCleared && inputMode === 'options') {
        if (event.key >= '1' && event.key <= String(options.length)) {
          const idx = Number(event.key) - 1;
          const chosen = options[idx];
          if (chosen && !wrongIdsRef.current.has(chosen.id)) {
            event.preventDefault();
            handleChooseOption(chosen);
          }
        }
      } else if (isCleared && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        onAdvanceRef.current();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [keyboardEnabled, isCleared, inputMode, options, handleChooseOption]);

  return (
    <section className="cc-card rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs sm:p-6">
      {/* Step Header & Input Mode Toggle */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
            <span>
              步骤 {stepIndex + 1} / {totalSteps}
            </span>
          </span>

          {/* Mode Segmented Toggle: Options vs AI Free-Text */}
          <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onChangeInputMode('options');
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                inputMode === 'options'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <ListChecks className="h-3.5 w-3.5" />
              <span>选项决策</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onChangeInputMode('ai');
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                inputMode === 'ai'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Bot className="h-3.5 w-3.5" />
              <span>自由作答 (AI)</span>
            </button>
          </div>
        </div>

        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
          {step.stepTitle}
        </h3>

        {/* Signal Keywords */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Radar className="h-3.5 w-3.5 text-indigo-500" />
            <span>信号词：</span>
          </span>
          {step.signalKeywords.map((kw, idx) => (
            <span
              key={idx}
              className="inline-flex items-center rounded-lg border border-indigo-500/20 bg-indigo-500/8 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:border-indigo-400/25 dark:bg-indigo-500/12 dark:text-indigo-200"
            >
              <RichMathText segments={kw} />
            </span>
          ))}
        </div>
      </div>

      {/* Current Mathematical State */}
      <div className="cc-prompt-stage mt-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-4 text-slate-900 dark:text-slate-100">
        <MathFormula
          tex={step.currentStateTex}
          block
          ariaLabel={step.stepTitle}
        />
      </div>

      {/* Decision Prompt */}
      <p className="cc-prose mt-4 text-sm font-medium leading-7 text-slate-800 dark:text-slate-200">
        <RichMathText segments={step.prompt} />
      </p>

      {/* =================================================================== */}
      {/* Mode 1: Multiple-Choice Options                                     */}
      {/* =================================================================== */}
      {inputMode === 'options' && (
        <>
          <div className="mt-4 space-y-2.5">
            {options.map((opt, idx) => {
              const isTriedWrong = wrongIds.includes(opt.id);
              const isChosenCorrect = clearedOption?.id === opt.id;
              const isDisabled = isCleared || isTriedWrong;

              let cardClass =
                'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-indigo-400 hover:bg-indigo-50/40 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-500/10';
              let badgeClass =
                'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';

              if (isChosenCorrect) {
                cardClass =
                  'border-emerald-500/70 bg-emerald-500/10 ring-1 ring-emerald-500/30 dark:border-emerald-400/70 dark:bg-emerald-500/15';
                badgeClass = 'bg-emerald-600 text-white dark:bg-emerald-500';
              } else if (isTriedWrong) {
                cardClass =
                  'border-rose-500/45 bg-rose-500/8 opacity-75 dark:border-rose-400/45 dark:bg-rose-500/10';
                badgeClass = 'bg-rose-600 text-white dark:bg-rose-500';
              } else if (isCleared) {
                cardClass =
                  'border-[var(--border-subtle)] bg-[var(--bg-canvas)] opacity-50';
              }

              return (
                <div
                  key={opt.id}
                  className={`cc-choice cc-option-btn flex w-full items-start gap-3 rounded-xl border px-4 py-3.5 text-left transition-colors ${
                    isDisabled ? 'cursor-default' : 'cursor-pointer'
                  } ${cardClass}`}
                >
                  <button
                    type="button"
                    className="cc-choice-action"
                    aria-label={`选项 ${idx + 1}${isChosenCorrect ? '，正确答案' : isTriedWrong ? '，选择错误' : ''}`}
                    aria-describedby={`${choiceId}-${idx}`}
                    disabled={isDisabled}
                    onClick={() => handleChooseOption(opt)}
                  />
                  <span aria-hidden="true"
                    className={`cc-option-badge mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold transition-colors ${badgeClass}`}
                  >
                    {idx + 1}
                  </span>

                  <div id={`${choiceId}-${idx}`} className="min-w-0 flex-1 space-y-1.5">
                    <div className="cc-prose text-sm leading-7 text-slate-800 dark:text-slate-100">
                      <RichMathText segments={opt.label} />
                    </div>
                    {opt.formulaHintTex && (
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200">
                        <MathFormula tex={opt.formulaHintTex} fit />
                      </div>
                    )}
                  </div>

                  {isChosenCorrect && (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  )}
                  {isTriedWrong && (
                    <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md bg-rose-500/12 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                      <XCircle className="h-3.5 w-3.5" />
                      <span>已踩坑</span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {!isCleared && (
            <div className="desktop-only-hint mt-3 text-right text-[11px] text-slate-400 dark:text-slate-500">
              支持键盘数字键 1 ~ {options.length} 快捷选择
            </div>
          )}

          {/* Pitfall Warning Card (Options mode) */}
          {activePitfall && !isCleared && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/10 p-4"
            >
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-xs font-bold text-rose-700 dark:text-rose-300">
                    考场避坑解析（请重新选择下一步操作）
                  </div>
                  <p className="text-sm leading-7 text-slate-800 dark:text-slate-200">
                    {activePitfall.pitfallFeedback && (
                      <RichMathText segments={activePitfall.pitfallFeedback} />
                    )}
                  </p>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* =================================================================== */}
      {/* Mode 2: Natural-Language AI Judging                                 */}
      {/* =================================================================== */}
      {inputMode === 'ai' && (
        <div className="mt-4 space-y-3.5">
          {!isAiConfigured ? (
            <div className="rounded-xl border border-dashed border-indigo-400/50 bg-indigo-500/6 p-5 text-center dark:bg-indigo-500/10">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600/15 text-indigo-600 dark:text-indigo-300">
                <KeyRound className="h-5 w-5" />
              </div>
              <h4 className="mt-3 text-sm font-bold text-slate-900 dark:text-slate-100">
                填入大模型 API Key，开启自然语言判题
              </h4>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                支持 DeepSeek、硅基流动、阿里百炼、Google Gemini、OpenAI 及本地 Ollama。Key 仅存储在你的浏览器本地。
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onOpenAiSettings}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 cursor-pointer"
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  <span>立即配置 API Key</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeInputMode('options')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-slate-600 transition hover:text-slate-900 dark:text-slate-300 cursor-pointer"
                >
                  <ListChecks className="h-3.5 w-3.5" />
                  <span>先用选项模式</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <textarea
                  rows={3}
                  disabled={isCleared || isJudging}
                  value={userAnswer}
                  onChange={(e) => setUserAnswer(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      e.preventDefault();
                      void handleSubmitAiAnswer();
                    }
                  }}
                  placeholder="用大白话写下你这一步的思路，也可以顺带提问（例如：还要除以 x'(t)，顺便讲讲这一步为什么是除以？）"
                  className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-3 text-sm leading-relaxed text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-65 dark:text-slate-100 dark:placeholder:text-slate-500"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={onOpenAiSettings}
                      className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-indigo-300 cursor-pointer"
                    >
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      <span>
                        {presetMeta.name} · <code className="font-mono">{aiConfig.model}</code>
                      </span>
                      <Settings2 className="h-3 w-3 opacity-70" />
                    </button>
                    <span className="rounded-md bg-indigo-500/8 px-2 py-0.5 text-[11px] font-medium text-indigo-600 dark:bg-indigo-500/12 dark:text-indigo-300">
                      本题共享上下文 · 已记忆 {Math.floor(problemChatHistory.length / 2)} 轮
                    </span>
                  </div>

                  {!isCleared && (
                    <div className="flex items-center gap-2">
                      {isJudging ? (
                        <button
                          type="button"
                          onClick={handleCancelJudging}
                          className="rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          取消
                        </button>
                      ) : null}

                      <button
                        type="button"
                        disabled={isJudging || userAnswer.trim().length === 0}
                        onClick={() => void handleSubmitAiAnswer()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                      >
                        {isJudging ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>AI 正在判题…</span>
                          </>
                        ) : (
                          <>
                            <Send className="h-3.5 w-3.5" />
                            <span>
                              提交思路
                              <span className="desktop-only-hint"> (Ctrl+Enter)</span>
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* AI Request Error */}
              {aiError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-xs text-rose-700 dark:text-rose-300"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span className="leading-relaxed">{aiError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenAiSettings}
                    className="shrink-0 rounded-lg border border-rose-500/35 bg-white/70 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-white dark:bg-slate-900/60 dark:text-rose-200 cursor-pointer"
                  >
                    检查模型设置
                  </button>
                </div>
              )}

              {/* AI Partial / Wrong / Question Verdict Card */}
              {aiResult && aiResult.verdict !== 'correct' && !isCleared && (
                <div
                  role="alert"
                  className={`space-y-2.5 rounded-xl border p-4 ${
                    aiResult.verdict === 'question'
                      ? 'border-indigo-500/35 bg-indigo-500/8 dark:bg-indigo-500/12'
                      : aiResult.verdict === 'partial'
                        ? 'border-amber-500/35 bg-amber-500/10'
                        : 'border-rose-500/35 bg-rose-500/10'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {aiResult.verdict === 'question' ? (
                      <MessageCircleQuestion className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                    ) : aiResult.verdict === 'partial' ? (
                      <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
                    ) : (
                      <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
                    )}
                    <div className="min-w-0 flex-1 space-y-2">
                      <div
                        className={`text-xs font-bold ${
                          aiResult.verdict === 'question'
                            ? 'text-indigo-700 dark:text-indigo-300'
                            : aiResult.verdict === 'partial'
                              ? 'text-amber-800 dark:text-amber-300'
                              : 'text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {aiResult.verdict === 'question'
                          ? 'AI 助教答疑（未计入踩坑，理解后可继续作答）'
                          : aiResult.verdict === 'partial'
                            ? 'AI 判定：方向接近，再补全关键一步（未计入踩坑）'
                            : 'AI 判定：思路踩坑，请修改后重试'}
                      </div>
                      <AiMathText
                        text={aiResult.feedback}
                        className="text-sm text-slate-800 dark:text-slate-200"
                      />
                      {aiResult.answerToQuestion && (
                        <div className="rounded-lg border border-indigo-500/20 bg-white/80 px-3.5 py-2.5 text-sm text-slate-800 dark:bg-slate-900/60 dark:text-slate-200">
                          <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-300">
                            <MessageCircleQuestion className="h-3.5 w-3.5" />
                            <span>原理讲解</span>
                          </div>
                          <AiMathText text={aiResult.answerToQuestion} />
                        </div>
                      )}
                      {aiResult.suggestion && (
                        <div className="rounded-lg bg-white/70 px-3 py-2 text-xs text-slate-700 dark:bg-slate-900/50 dark:text-slate-300">
                          <span className="font-semibold">思考提示：</span>
                          <AiMathText text={aiResult.suggestion} className="inline" />
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => onChangeInputMode('options')}
                      className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                    >
                      卡住了？切回「选项决策」对照 →
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* Unified Step Cleared Derivation Card (shared by both modes)         */}
      {/* =================================================================== */}
      {clearedOption && (
        <div className="mt-5 space-y-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 sm:p-5">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            {aiResult?.verdict === 'correct' ? (
              <>
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>AI 判定通过！已为你解锁本步标准推导：</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>决策精准！本步推导已解锁：</span>
              </>
            )}
          </div>

          {aiResult?.verdict === 'correct' && (
            <div className="space-y-2.5 rounded-xl border border-emerald-500/20 bg-white/75 px-3.5 py-2.5 text-sm text-slate-800 dark:bg-slate-900/50 dark:text-slate-200">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <Bot className="h-3.5 w-3.5" />
                <span>AI 助教回复</span>
              </div>
              <AiMathText text={aiResult.feedback} />
              {aiResult.answerToQuestion && (
                <div className="rounded-lg border border-indigo-500/20 bg-indigo-500/6 px-3 py-2.5 dark:bg-indigo-500/10">
                  <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                    <MessageCircleQuestion className="h-3.5 w-3.5" />
                    <span>回答你的提问</span>
                  </div>
                  <AiMathText text={aiResult.answerToQuestion} />
                </div>
              )}
            </div>
          )}

          {clearedOption.stepResultTex && (
            <div className="rounded-xl border border-emerald-500/20 bg-white/85 px-3 py-2.5 text-slate-900 dark:bg-slate-900/65 dark:text-slate-100">
              <MathFormula
                tex={clearedOption.stepResultTex}
                block
                ariaLabel="本步推导结果"
              />
            </div>
          )}

          {clearedOption.stepExplanation &&
            clearedOption.stepExplanation.length > 0 && (
              <p className="text-sm leading-7 text-slate-800 dark:text-slate-200">
                <RichMathText segments={clearedOption.stepExplanation} />
              </p>
            )}

          {/* Post-Step Follow-up Q&A with AI */}
          {isAiConfigured && (
            <div className="space-y-2.5 border-t border-emerald-500/20 pt-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <MessageCircleQuestion className="h-3.5 w-3.5 text-indigo-500" />
                <span>对这一步的原理还有疑问？可以继续追问 AI 助教</span>
              </div>

              {followUpHistory.length > 0 && (
                <div className="space-y-2">
                  {followUpHistory.map((turn, idx) => (
                    <div
                      key={idx}
                      className={`rounded-xl px-3.5 py-2.5 text-xs sm:text-sm ${
                        turn.role === 'user'
                          ? 'ml-6 bg-indigo-600/12 text-slate-900 dark:bg-indigo-500/20 dark:text-slate-100'
                          : 'border border-[var(--border-subtle)] bg-white/85 text-slate-800 dark:bg-slate-900/70 dark:text-slate-200'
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

              {followUpError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  {followUpError}
                </p>
              )}

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  disabled={isAskingFollowUp}
                  value={followUpInput}
                  onChange={(e) => setFollowUpInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSubmitFollowUp();
                    }
                  }}
                  placeholder="例如：为什么这里要除以 x'(t) 而不是乘？按 Enter 提问…"
                  className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-white/90 px-3 py-2 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60 dark:bg-slate-900/80 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
                <button
                  type="button"
                  disabled={isAskingFollowUp || followUpInput.trim().length === 0}
                  onClick={() => void handleSubmitFollowUp()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  {isAskingFollowUp ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  <span>{isAskingFollowUp ? '思考中' : '追问'}</span>
                </button>
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onAdvanceRef.current();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 cursor-pointer"
            >
              <span>
                {isLastStep ? '查看通关总结' : '进入下一步'}
                <span className="desktop-only-hint"> (Enter)</span>
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
