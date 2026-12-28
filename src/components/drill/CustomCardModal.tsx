import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Loader2,
  PlusCircle,
  Sparkles,
  X,
} from 'lucide-react';
import type { CustomFormulaDraft } from '../../hooks/useCustomFormulas';
import type { AiConfig } from '../../types/ai';
import {
  FORMULA_CATEGORIES,
  TRICK_TOPICS,
  type CoreFormulaCategory,
  type FormulaCategory,
  type TrickTopicTag,
} from '../../types/math';
import { generateCustomCardHelpers } from '../../utils/aiJudge';
import { parseMixedMathToSegments } from '../../utils/parseAiMath';
import { RichMathText } from '../common/RichMathText';

interface CustomCardModalProps {
  open: boolean;
  scope?: 'formula' | 'trick';
  defaultCategory: FormulaCategory;
  defaultTrickTopic?: TrickTopicTag;
  aiConfig: AiConfig;
  isAiConfigured: boolean;
  onClose: () => void;
  onSave: (draft: CustomFormulaDraft, practiceNow: boolean) => void;
}

function toCoreFormulaCategory(cat: FormulaCategory): CoreFormulaCategory {
  return FORMULA_CATEGORIES.some((item) => item.id === cat)
    ? (cat as CoreFormulaCategory)
    : 'trig_deriv';
}

export function CustomCardModal({
  open,
  scope = 'formula',
  defaultCategory,
  defaultTrickTopic = '极限与连续',
  aiConfig,
  isAiConfigured,
  onClose,
  onSave,
}: CustomCardModalProps) {
  const isTrickScope = scope === 'trick';
  const [category, setCategory] = useState<CoreFormulaCategory>(() =>
    toCoreFormulaCategory(defaultCategory),
  );
  const [trickTopic, setTrickTopic] = useState<TrickTopicTag>(defaultTrickTopic);
  const [title, setTitle] = useState('');
  const [promptRaw, setPromptRaw] = useState('');
  const [answerRaw, setAnswerRaw] = useState('');
  const [d1, setD1] = useState('');
  const [d2, setD2] = useState('');
  const [d3, setD3] = useState('');
  const [mnemonicRaw, setMnemonicRaw] = useState('');
  const [practiceNow, setPracticeNow] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (open) {
      setCategory(toCoreFormulaCategory(defaultCategory));
      setTrickTopic(defaultTrickTopic);
      setTitle('');
      setPromptRaw('');
      setAnswerRaw('');
      setD1('');
      setD2('');
      setD3('');
      setMnemonicRaw('');
      setPracticeNow(true);
      setGenError(null);
      setIsGenerating(false);
    } else {
      abortRef.current?.abort();
      abortRef.current = null;
    }
  }, [open, defaultCategory, defaultTrickTopic]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const promptPreview = useMemo(
    () => parseMixedMathToSegments(promptRaw),
    [promptRaw],
  );
  const answerPreview = useMemo(
    () => parseMixedMathToSegments(answerRaw),
    [answerRaw],
  );
  const mnemonicPreview = useMemo(
    () => parseMixedMathToSegments(mnemonicRaw),
    [mnemonicRaw],
  );

  if (!open) {
    return null;
  }

  const canSave =
    title.trim().length > 0 &&
    promptRaw.trim().length > 0 &&
    answerRaw.trim().length > 0;

  const handleGenerateWithAi = async () => {
    if (!canSave || !isAiConfigured || isGenerating) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsGenerating(true);
    setGenError(null);

    try {
      const catLabel = isTrickScope
        ? `秒杀技巧 · ${trickTopic}`
        : (FORMULA_CATEGORIES.find((c) => c.id === category)?.label ??
          category);
      const helpers = await generateCustomCardHelpers(
        aiConfig,
        catLabel,
        title.trim(),
        promptRaw.trim(),
        answerRaw.trim(),
        controller.signal,
      );
      setD1(helpers.distractors[0]);
      setD2(helpers.distractors[1]);
      setD3(helpers.distractors[2]);
      setMnemonicRaw(helpers.mnemonic);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setGenError(err instanceof Error ? err.message : 'AI 自动生成失败');
    } finally {
      setIsGenerating(false);
      abortRef.current = null;
    }
  };

  const handleSubmit = () => {
    if (!canSave) return;
    onSave(
      {
        category: isTrickScope ? 'exam_tricks' : category,
        trickTopic: isTrickScope ? trickTopic : undefined,
        title: title.trim(),
        promptRaw: promptRaw.trim(),
        answerRaw: answerRaw.trim(),
        distractorsRaw: [d1.trim(), d2.trim(), d3.trim()],
        mnemonicRaw: mnemonicRaw.trim(),
      },
      practiceNow,
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isTrickScope ? '新增自定义秒杀技巧' : '新增自定义公式卡片'}
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600/12 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300">
              <PlusCircle className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isTrickScope ? '新增自定义秒杀技巧' : '新增自定义公式卡片'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                支持直接写 LaTeX 或用 <code className="font-mono">$...$</code> 混排数学公式，仅存于本地浏览器
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Category / Topic Pills */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {isTrickScope ? '所属专题 *' : '所属公式分类 *'}
            </label>
            <div className="flex flex-wrap gap-2">
              {isTrickScope
                ? TRICK_TOPICS.map((topic) => {
                    const active = topic === trickTopic;
                    return (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => setTrickTopic(topic)}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                          active
                            ? 'border-indigo-500 bg-indigo-600 text-white shadow-2xs'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-600 hover:border-indigo-400 dark:text-slate-300'
                        }`}
                      >
                        {topic}
                      </button>
                    );
                  })
                : FORMULA_CATEGORIES.map((cat) => {
                    const active = cat.id === category;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategory(cat.id)}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                          active
                            ? 'border-indigo-500 bg-indigo-600 text-white shadow-2xs'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-600 hover:border-indigo-400 dark:text-slate-300'
                        }`}
                      >
                        {cat.shortLabel}
                      </button>
                    );
                  })}
            </div>
          </div>

          {/* Title */}
          <div className="space-y-1.5">
            <label
              htmlFor="custom-card-title"
              className="text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {isTrickScope ? '技巧名称 *' : '公式名称 *'}
            </label>
            <input
              id="custom-card-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                isTrickScope
                  ? '例如：对称区间偶倍奇零 / 变限积分含 x 换元'
                  : '例如：双曲正弦求导 / 幂指函数求导模板'
              }
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:text-slate-100"
            />
          </div>

          {/* Prompt + Live KaTeX Preview */}
          <div className="space-y-1.5">
            <label
              htmlFor="custom-card-prompt"
              className="text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {isTrickScope ? '触发信号 / 题面特征 *' : '题干公式 *'}（支持纯 LaTeX 或中文 +{' '}
              <code className="font-mono">$...$</code> 混排）
            </label>
            <textarea
              id="custom-card-prompt"
              rows={2}
              value={promptRaw}
              onChange={(e) => setPromptRaw(e.target.value)}
              placeholder={
                isTrickScope
                  ? '例如：看到 $1^\\infty$ 型极限 $\\lim f(x)^{g(x)}$ 时，第一秒怎么变形？'
                  : '例如：\\frac{d}{dx}(\\sinh x) = ? 或 \\int \\frac{1}{\\sqrt{x^2+a^2}}\\,dx = ?'
              }
              className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:text-slate-100"
            />
            {promptPreview.length > 0 && (
              <div className="rounded-lg border border-indigo-500/20 bg-indigo-500/5 px-3 py-2 text-sm leading-7 text-slate-800 dark:bg-indigo-500/10 dark:text-slate-200">
                <span className="mr-2 text-[11px] font-semibold text-indigo-600 dark:text-indigo-300">
                  题干预览：
                </span>
                <RichMathText segments={promptPreview} />
              </div>
            )}
          </div>

          {/* Answer + Live KaTeX Preview */}
          <div className="space-y-1.5">
            <label
              htmlFor="custom-card-answer"
              className="text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {isTrickScope ? '秒杀动作 / 标准拆解 *' : '标准答案 *'}
            </label>
            <textarea
              id="custom-card-answer"
              rows={2}
              value={answerRaw}
              onChange={(e) => setAnswerRaw(e.target.value)}
              placeholder={
                isTrickScope
                  ? '例如：底数减 $1$ 乘指数放 $e$ 头上：$e^{\\lim g(x)[f(x)-1]}$'
                  : '例如：\\cosh x 或 \\ln|x + \\sqrt{x^2 + a^2}| + C'
              }
              className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:text-slate-100"
            />
            {answerPreview.length > 0 && (
              <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/8 px-3 py-2 text-sm leading-7 text-emerald-800 dark:text-emerald-200">
                <span className="mr-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  答案预览：
                </span>
                <RichMathText segments={answerPreview} />
              </div>
            )}
          </div>

          {/* Optional Distractors & Mnemonic + AI Auto-Fill */}
          <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  选填：干扰项（3 个）与记忆口诀
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  留空干扰项也能直接保存，四选一时会自动从同分类题库随机补足干扰项
                </p>
              </div>

              {isAiConfigured && (
                <button
                  type="button"
                  disabled={!canSave || isGenerating}
                  onClick={() => void handleGenerateWithAi()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  {isGenerating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {isGenerating ? 'AI 生成中…' : 'AI 一键生成干扰项与口诀'}
                  </span>
                </button>
              )}
            </div>

            {genError && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{genError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {[
                { label: '干扰项 1', val: d1, set: setD1 },
                { label: '干扰项 2', val: d2, set: setD2 },
                { label: '干扰项 3', val: d3, set: setD3 },
              ].map((field) => (
                <input
                  key={field.label}
                  type="text"
                  value={field.val}
                  onChange={(e) => field.set(e.target.value)}
                  placeholder={`${field.label}（选填）`}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-slate-900 outline-none transition focus:border-indigo-500 dark:text-slate-100"
                />
              ))}
            </div>

            <div className="space-y-1.5">
              <input
                type="text"
                value={mnemonicRaw}
                onChange={(e) => setMnemonicRaw(e.target.value)}
                placeholder="记忆口诀（选填，答错时展示，同样支持 $...$ 公式）"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-slate-900 outline-none transition focus:border-indigo-500 dark:text-slate-100"
              />
              {mnemonicPreview.length > 0 && (
                <div className="rounded-lg border border-amber-500/20 bg-amber-500/8 px-3 py-1.5 text-xs leading-6 text-slate-700 dark:text-slate-300">
                  <span className="mr-1.5 font-semibold text-amber-700 dark:text-amber-300">
                    口诀预览：
                  </span>
                  <RichMathText segments={mnemonicPreview} />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-5 py-3.5">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={practiceNow}
              onChange={(e) => setPracticeNow(e.target.checked)}
              className="h-4 w-4 rounded accent-indigo-600"
            />
            <span>{isTrickScope ? '保存后立即速练这一招' : '保存后立即练习这张卡片'}</span>
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              disabled={!canSave}
              onClick={handleSubmit}
              className="rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              {isTrickScope ? '保存到技巧库' : '保存到公式库'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
