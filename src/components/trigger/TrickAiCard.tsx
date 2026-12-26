import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Eye,
  Lightbulb,
  Loader2,
  MessageCircleQuestion,
  RotateCcw,
  Send,
  Settings2,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  AI_PROVIDER_PRESETS,
  type AiChatTurn,
  type AiConfig,
  type AiJudgeResult,
} from '../../types/ai';
import type { FormulaItem } from '../../types/math';
import type { FormulaProgress } from '../../types/storage';
import {
  askTrickFollowUp,
  formatJudgeResultForHistory,
  judgeExamTrick,
} from '../../utils/aiJudge';
import {
  DEFAULT_WEIGHT,
  isWeakFormula,
  type ReviewOutcome,
} from '../../utils/weightedPicker';
import { AiMathText } from '../common/AiMathText';
import { MathFormula } from '../common/MathFormula';
import { RichMathText } from '../common/RichMathText';

interface TrickAiCardProps {
  item: FormulaItem;
  progress: FormulaProgress | undefined;
  aiConfig: AiConfig;
  isAiConfigured: boolean;
  keyboardEnabled: boolean;
  onOpenAiSettings: () => void;
  onSwitchToQuiz: () => void;
  onAnswer: (trickId: string, outcome: ReviewOutcome) => void;
  onNext: () => void;
}

/**
 * Natural-language oral reflex trainer for exam tricks powered by the user's BYOK LLM.
 * Parent MUST pass a unique `key` per card round (e.g. `trick-ai-${item.id}-${questionKey}`)
 * so conversation history and verdict states reset cleanly on every new trick.
 */
export function TrickAiCard({
  item,
  progress,
  aiConfig,
  isAiConfigured,
  keyboardEnabled,
  onOpenAiSettings,
  onSwitchToQuiz,
  onAnswer,
  onNext,
}: TrickAiCardProps) {
  const [userInput, setUserInput] = useState('');
  const [isJudging, setIsJudging] = useState(false);
  const [judgeResult, setJudgeResult] = useState<AiJudgeResult | null>(null);
  const [judgeError, setJudgeError] = useState<string | null>(null);
  const [isCleared, setIsCleared] = useState(false);
  const [revealedDirectly, setRevealedDirectly] = useState(false);

  // Per-trick shared conversation memory across retries & post-pass follow-ups
  const [chatHistory, setChatHistory] = useState<AiChatTurn[]>([]);
  const [followUpInput, setFollowUpInput] = useState('');
  const [followUpTurns, setFollowUpTurns] = useState<AiChatTurn[]>([]);
  const [isAskingFollowUp, setIsAskingFollowUp] = useState(false);
  const [followUpError, setFollowUpError] = useState<string | null>(null);

  const outcomeRecordedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const followUpAbortRef = useRef<AbortController | null>(null);
  const onNextRef = useRef(onNext);
  onNextRef.current = onNext;

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      followUpAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!keyboardEnabled || (!isCleared && !revealedDirectly)) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        onNextRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [keyboardEnabled, isCleared, revealedDirectly]);

  const topicLabel = item.trickTopic ?? '秒杀技巧';
  const mastery = progress?.mastery ?? 0;
  const weight = progress?.weight ?? DEFAULT_WEIGHT;
  const weak = isWeakFormula(progress);
  const providerName =
    AI_PROVIDER_PRESETS.find((p) => p.id === aiConfig.presetId)?.name ??
    '自定义接口';

  const handleSubmit = useCallback(async () => {
    const trimmed = userInput.trim();
    if (!trimmed || isJudging || isCleared || revealedDirectly || !isAiConfigured) {
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsJudging(true);
    setJudgeError(null);

    try {
      const result = await judgeExamTrick(
        aiConfig,
        item,
        trimmed,
        chatHistory,
        controller.signal,
      );

      setJudgeResult(result);
      setChatHistory((prev) => [
        ...prev,
        { role: 'user', content: trimmed },
        { role: 'assistant', content: formatJudgeResultForHistory(item.title, result) },
      ]);

      if (result.verdict === 'correct') {
        setIsCleared(true);
        if (!outcomeRecordedRef.current) {
          outcomeRecordedRef.current = true;
          onAnswer(item.id, 'mastered');
        }
      } else if (result.verdict === 'partial' || result.verdict === 'wrong') {
        if (!outcomeRecordedRef.current) {
          outcomeRecordedRef.current = true;
          onAnswer(item.id, 'wrong');
        }
      }
      // pure_question: no mastery penalty; learner can continue answering
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setJudgeError(err instanceof Error ? err.message : 'AI 判题请求失败');
    } finally {
      setIsJudging(false);
      abortRef.current = null;
    }
  }, [
    userInput,
    isJudging,
    isCleared,
    revealedDirectly,
    isAiConfigured,
    aiConfig,
    item,
    chatHistory,
    onAnswer,
  ]);

  const handleRevealDirectly = useCallback(() => {
    if (isCleared || revealedDirectly) return;
    abortRef.current?.abort();
    setRevealedDirectly(true);
    if (!outcomeRecordedRef.current) {
      outcomeRecordedRef.current = true;
      onAnswer(item.id, 'wrong');
    }
  }, [isCleared, revealedDirectly, item.id, onAnswer]);

  const handleFollowUp = useCallback(async () => {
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
      const reply = await askTrickFollowUp(
        aiConfig,
        item,
        chatHistory,
        q,
        controller.signal,
      );
      const newTurns: AiChatTurn[] = [
        { role: 'user', content: q },
        { role: 'assistant', content: reply },
      ];
      setFollowUpTurns((prev) => [...prev, ...newTurns]);
      setChatHistory((prev) => [...prev, ...newTurns]);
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
  }, [followUpInput, isAskingFollowUp, isAiConfigured, aiConfig, item, chatHistory]);

  const showAnswerPanel = isCleared || revealedDirectly;

  return (
    <div className="cc-card rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs sm:p-6">
      {/* Header Meta */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
            {topicLabel}
          </span>
          <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            {item.title}
          </span>
          {item.isCustom && (
            <span className="rounded-full bg-violet-500/12 px-2 py-0.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
              自定义
            </span>
          )}
          {weak && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/12 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              <RotateCcw className="h-3 w-3" />
              错题强化 ×{weight.toFixed(1)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>本招熟练度</span>
          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-indigo-500 transition-all duration-300"
              style={{ width: `${mastery}%` }}
            />
          </div>
          <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
            {mastery}%
          </span>
        </div>
      </div>

      {/* Trigger Signal Prompt */}
      <div className="cc-prompt-stage mt-5 flex min-h-36 flex-col items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-5 py-7">
        {item.conditionTex && (
          <div className="mb-3 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs text-slate-600 dark:text-slate-300">
            <span className="mr-1.5 text-slate-400">条件</span>
            <MathFormula tex={item.conditionTex} />
          </div>
        )}
        {item.promptLead && (
          <p
            className={`max-w-2xl text-center text-sm leading-7 text-slate-700 dark:text-slate-200 ${
              item.promptTex ? 'mb-3' : 'text-base font-medium'
            }`}
          >
            <RichMathText segments={item.promptLead} />
          </p>
        )}
        {item.promptTex && (
          <div className="w-full text-xl text-slate-900 dark:text-slate-50 sm:text-2xl">
            <MathFormula tex={item.promptTex} block ariaLabel={item.title} />
          </div>
        )}
      </div>

      {/* AI Input Area OR Unconfigured Prompt */}
      {!isAiConfigured ? (
        <div className="mt-5 rounded-2xl border border-dashed border-indigo-400/50 bg-indigo-500/5 p-5 text-center dark:bg-indigo-500/10">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600/12 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300">
            <Bot className="h-5 w-5" />
          </div>
          <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-slate-100">
            配置自己的大模型 API Key，即可用自然语言口述秒杀思路
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            支持阿里云百炼、DeepSeek、硅基流动、Gemini、OpenAI、Ollama 等所有 OpenAI 兼容接口，密钥仅保存在本地浏览器。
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
              onClick={onSwitchToQuiz}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-slate-600 transition hover:border-indigo-400 hover:text-indigo-600 dark:text-slate-300 cursor-pointer"
            >
              先用四选一快答
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {!showAnswerPanel && (
            <div className="space-y-3">
              <textarea
                rows={3}
                value={userInput}
                disabled={isJudging}
                onChange={(e) => setUserInput(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void handleSubmit();
                  }
                }}
                placeholder="用自己的话口述：看到这个特征第一秒应该怎么变形或避坑？（也可以顺带提问「为什么」；按 Ctrl+Enter 提交）"
                className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 text-sm leading-relaxed text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60 dark:text-slate-100"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    <span>
                      {providerName} ·{' '}
                      <code className="font-mono text-[11px]">{aiConfig.model}</code>
                    </span>
                  </span>
                  {chatHistory.length > 0 && (
                    <span className="rounded-full bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-300">
                      本招连续对话 · {Math.floor(chatHistory.length / 2)} 轮
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isJudging}
                    onClick={handleRevealDirectly}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-slate-600 transition hover:border-amber-400 hover:text-amber-700 disabled:opacity-50 dark:text-slate-300 dark:hover:text-amber-300 cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>忘了，看答案</span>
                  </button>
                  <button
                    type="button"
                    disabled={isJudging || !userInput.trim()}
                    onClick={() => void handleSubmit()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    {isJudging ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {isJudging ? (
                        'AI 判定中…'
                      ) : (
                        <>
                          提交思路
                          <span className="desktop-only-hint"> (Ctrl+Enter)</span>
                        </>
                      )}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Error Banner */}
          {judgeError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-xs text-rose-700 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="space-y-1">
                <p className="font-semibold">AI 判题请求出错</p>
                <p className="leading-relaxed">{judgeError}</p>
              </div>
            </div>
          )}

          {/* Non-passing AI Feedback (partial / wrong / question) */}
          {judgeResult && !showAnswerPanel && (
            <div
              className={`rounded-2xl border p-4 space-y-3 ${
                judgeResult.verdict === 'question'
                  ? 'border-indigo-500/35 bg-indigo-500/8 dark:bg-indigo-500/12'
                  : judgeResult.verdict === 'partial'
                    ? 'border-amber-500/40 bg-amber-500/8 dark:bg-amber-500/12'
                    : 'border-rose-500/35 bg-rose-500/8 dark:bg-rose-500/12'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold">
                {judgeResult.verdict === 'question' ? (
                  <>
                    <MessageCircleQuestion className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <span className="text-indigo-700 dark:text-indigo-300">
                      AI 助教答疑（未计入错题，理解后可继续口述）
                    </span>
                  </>
                ) : judgeResult.verdict === 'partial' ? (
                  <>
                    <Lightbulb className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    <span className="text-amber-800 dark:text-amber-300">
                      思路接近！补全关键细节再试一次
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                    <span className="text-rose-700 dark:text-rose-300">
                      触发偏了（已提高本招权重，可修改后再试或直接看标准动作）
                    </span>
                  </>
                )}
              </div>

              <div className="text-sm leading-7 text-slate-800 dark:text-slate-200">
                <AiMathText text={judgeResult.feedback} />
              </div>

              {judgeResult.answerToQuestion && (
                <div className="rounded-xl border border-indigo-500/20 bg-[var(--bg-surface)] p-3.5">
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                    <MessageCircleQuestion className="h-3.5 w-3.5" />
                    <span>原理讲解</span>
                  </div>
                  <div className="text-sm leading-7 text-slate-800 dark:text-slate-200">
                    <AiMathText text={judgeResult.answerToQuestion} />
                  </div>
                </div>
              )}

              {judgeResult.suggestion && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs leading-6 text-slate-600 dark:text-slate-300">
                  <span className="mr-1.5 font-semibold text-amber-700 dark:text-amber-300">
                    思路提示：
                  </span>
                  <AiMathText text={judgeResult.suggestion} />
                </div>
              )}
            </div>
          )}

          {/* Cleared or Revealed Standard Answer + Follow-Up Panel */}
          {showAnswerPanel && (
            <div
              className={`rounded-2xl border p-4 space-y-4 ${
                isCleared
                  ? 'border-emerald-500/40 bg-emerald-500/8 dark:bg-emerald-500/12'
                  : 'border-amber-500/35 bg-amber-500/8 dark:bg-amber-500/12'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold">
                  {isCleared ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      <span className="text-emerald-800 dark:text-emerald-300">
                        AI 判定通过！条件反射精准触发
                      </span>
                    </>
                  ) : (
                    <>
                      <Lightbulb className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                      <span className="text-amber-800 dark:text-amber-300">
                        标准秒杀动作与记忆口诀（已提高错题权重）
                      </span>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onNextRef.current()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 cursor-pointer"
                >
                  <span>
                    下一招
                    <span className="desktop-only-hint"> (Enter)</span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {isCleared && judgeResult && (
                <div className="space-y-2.5 rounded-xl border border-emerald-500/20 bg-[var(--bg-surface)] p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>AI 助教点评</span>
                  </div>
                  <div className="text-sm leading-7 text-slate-800 dark:text-slate-200">
                    <AiMathText text={judgeResult.feedback} />
                  </div>
                  {judgeResult.answerToQuestion && (
                    <div className="mt-2 rounded-lg border border-indigo-500/20 bg-indigo-500/5 p-3">
                      <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                        <MessageCircleQuestion className="h-3.5 w-3.5" />
                        <span>顺便回答你的问题</span>
                      </div>
                      <div className="text-sm leading-7 text-slate-800 dark:text-slate-200">
                        <AiMathText text={judgeResult.answerToQuestion} />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Standard Action & Formula */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  标准秒杀动作
                </div>
                <div className="text-sm font-medium leading-7 text-slate-900 dark:text-slate-100">
                  {item.answerSegments ? (
                    <RichMathText segments={item.answerSegments} />
                  ) : (
                    <MathFormula tex={item.answerTex} block />
                  )}
                </div>

                {item.mnemonicFormulaTex && (
                  <div className="cc-mnemonic-formula rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-slate-900 dark:text-slate-100">
                    <MathFormula tex={item.mnemonicFormulaTex} block />
                  </div>
                )}

                <div className="border-t border-[var(--border-subtle)] pt-2.5 text-xs leading-7 text-slate-700 dark:text-slate-300">
                  <span className="mr-1.5 font-semibold text-amber-700 dark:text-amber-300">
                    避坑口诀：
                  </span>
                  <RichMathText segments={item.mnemonic} />
                </div>
              </div>

              {/* Post-Answer Follow-Up Q&A */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                  <MessageCircleQuestion className="h-3.5 w-3.5" />
                  <span>还有疑问？继续追问 AI 助教（原理 / 举例 / 考场变式）</span>
                </div>

                {followUpTurns.length > 0 && (
                  <div className="space-y-2.5">
                    {followUpTurns.map((turn, idx) => (
                      <div
                        key={idx}
                        className={`rounded-xl px-3.5 py-2.5 text-sm leading-7 ${
                          turn.role === 'user'
                            ? 'bg-indigo-500/10 text-slate-800 dark:text-slate-100'
                            : 'border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-800 dark:text-slate-200'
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

                {followUpError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">
                    {followUpError}
                  </p>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={followUpInput}
                    disabled={isAskingFollowUp}
                    onChange={(e) => setFollowUpInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleFollowUp();
                      }
                    }}
                    placeholder="例如：这一招什么时候不能用？能举个真题例子吗？"
                    className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-slate-900 outline-none transition focus:border-indigo-500 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={isAskingFollowUp || !followUpInput.trim()}
                    onClick={() => void handleFollowUp()}
                    className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                  >
                    {isAskingFollowUp ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>追问</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
