import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  FlaskConical,
  GraduationCap,
  Loader2,
  Settings2,
  Sparkles,
  Target,
  X,
  XCircle,
} from 'lucide-react';
import type { AiConfig } from '../../types/ai';
import {
  getPracticeChapterMeta,
  PRACTICE_CHAPTERS,
  type PracticeChapterId,
  type PracticeDifficulty,
  type PracticeQuestion,
  type PracticeQuestionType,
} from '../../types/practice';
import type { CalcCraftStorage } from '../../types/storage';
import {
  buildExistingQuestionsAvoidanceList,
  buildTargetedMistakeContext,
  generateAiPracticeQuestions,
} from '../../utils/aiPractice';

export interface AiGeneratorInitialPreset {
  mode?: 'topic' | 'targeted';
  chapter?: PracticeChapterId;
  section?: string;
}

interface AiGeneratorModalProps {
  open: boolean;
  storage: CalcCraftStorage;
  allPracticeQuestions: readonly PracticeQuestion[];
  /** Built-in + saved AI + current-session ephemeral AI questions for automatic deduplication. */
  existingQuestions?: readonly PracticeQuestion[];
  /** Optional preset when launched from a specific topic detail page */
  initialPreset?: AiGeneratorInitialPreset | null;
  aiConfig: AiConfig;
  isAiConfigured: boolean;
  onClose: () => void;
  onOpenAiSettings: () => void;
  onGenerated: (questions: PracticeQuestion[], sessionLabel: string) => void;
}

export function AiGeneratorModal({
  open,
  storage,
  allPracticeQuestions,
  existingQuestions,
  initialPreset,
  aiConfig,
  isAiConfigured,
  onClose,
  onOpenAiSettings,
  onGenerated,
}: AiGeneratorModalProps) {
  const [mode, setMode] = useState<'topic' | 'targeted'>('targeted');
  const [chapter, setChapter] = useState<PracticeChapterId>('ch1');
  const [section, setSection] = useState<string>('all');
  const [questionType, setQuestionType] = useState<PracticeQuestionType | 'mixed'>('mixed');
  const [difficulty, setDifficulty] = useState<PracticeDifficulty>('standard');
  const [count, setCount] = useState<1 | 2 | 3>(2);
  const [customNote, setCustomNote] = useState('');

  // Cross-workspace targeted context toggles
  const [includePracticeMistakes, setIncludePracticeMistakes] = useState(true);
  const [includeLabWeak, setIncludeLabWeak] = useState(true);
  const [includeExamMistakes, setIncludeExamMistakes] = useState(true);
  // Default-on deduplication against existing built-in + saved + current-session AI questions
  const [avoidExistingDuplicates, setAvoidExistingDuplicates] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      abortRef.current = null;
      setLoading(false);
      setError(null);
    }
  }, [open]);

  const contextSummary = useMemo(
    () =>
      buildTargetedMistakeContext(storage, allPracticeQuestions, {
        includePracticeMistakes,
        includeLabWeak,
        includeExamMistakes,
      }),
    [
      storage,
      allPracticeQuestions,
      includePracticeMistakes,
      includeLabWeak,
      includeExamMistakes,
    ],
  );

  const avoidancePool = existingQuestions ?? allPracticeQuestions;
  const avoidanceSummary = useMemo(
    () =>
      buildExistingQuestionsAvoidanceList(avoidancePool, {
        mode,
        chapter: mode === 'topic' ? chapter : undefined,
        section: mode === 'topic' && section !== 'all' ? section : undefined,
        priorityChapters: contextSummary.involvedChapters,
      }),
    [avoidancePool, mode, chapter, section, contextSummary.involvedChapters],
  );

  // Apply explicit topic preset when launched from a section detail page,
  // else smoothly default to 'topic' if the user has zero mistakes yet.
  useEffect(() => {
    if (!open) return;
    if (initialPreset) {
      if (initialPreset.mode) setMode(initialPreset.mode);
      if (initialPreset.chapter) setChapter(initialPreset.chapter);
      setSection(initialPreset.section ?? 'all');
      return;
    }
    if (contextSummary.totalSignals === 0) {
      setMode('topic');
    }
  }, [open, initialPreset, contextSummary.totalSignals]);

  if (!open) return null;

  const chMeta = getPracticeChapterMeta(chapter);

  const handleGenerate = async () => {
    if (loading) return;
    if (!isAiConfigured) {
      onOpenAiSettings();
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);

    try {
      const questions = await generateAiPracticeQuestions(
        aiConfig,
        {
          mode,
          chapter,
          section: section === 'all' ? undefined : section,
          questionType,
          difficulty,
          count,
          customNote,
          targetedContext: mode === 'targeted' ? contextSummary.promptContext : undefined,
          existingAvoidanceContext: avoidExistingDuplicates
            ? avoidanceSummary.promptBlock
            : '',
        },
        controller.signal,
      );

      const label =
        mode === 'targeted'
          ? `AI 错题靶向命题（${questions.length} 题）`
          : `AI 专题命题 · ${chMeta.shortTitle}（${questions.length} 题）`;
      onGenerated(questions, label);
      onClose();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'AI 命题失败，请重试。');
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI 自主命题工坊"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-3 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-emerald-600 text-white shadow-xs">
              <Sparkles className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                AI 自主命题工坊
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                指定教材专题或读取全站错题上下文，实时命制全新高数习题
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--bg-canvas)] p-1 ring-1 ring-inset ring-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setMode('targeted')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                mode === 'targeted'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Target className="h-3.5 w-3.5" />
              <span>错题靶向命题 ({contextSummary.totalSignals})</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('topic')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                mode === 'topic'
                  ? 'bg-emerald-600 text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>指定教材专题命题</span>
            </button>
          </div>

          {/* Mode-Specific Panel */}
          {mode === 'targeted' ? (
            <div className="space-y-2.5 rounded-xl border border-indigo-500/25 bg-indigo-500/[0.04] p-3.5">
              <p className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                勾选作为 AI 命题上下文的错题与薄弱来源：
              </p>

              <label className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs cursor-pointer">
                <span className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={includePracticeMistakes}
                    onChange={(e) => setIncludePracticeMistakes(e.target.checked)}
                    className="rounded accent-indigo-600"
                  />
                  <span>刷题练兵场 · 错题本（含错因标签、笔记与顿悟金句）</span>
                </span>
                <span className="rounded-md bg-rose-500/12 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-700 dark:text-rose-300">
                  {contextSummary.practiceMistakeCount} 题
                </span>
              </label>

              <label className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs cursor-pointer">
                <span className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={includeLabWeak}
                    onChange={(e) => setIncludeLabWeak(e.target.checked)}
                    className="rounded accent-indigo-600"
                  />
                  <FlaskConical className="h-3.5 w-3.5 text-indigo-500" />
                  <span>直觉实验室 · 薄弱公式与秒杀技巧</span>
                </span>
                <span className="rounded-md bg-indigo-500/12 px-2 py-0.5 font-mono text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                  {contextSummary.labWeakCount} 项
                </span>
              </label>

              <label className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs cursor-pointer">
                <span className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={includeExamMistakes}
                    onChange={(e) => setIncludeExamMistakes(e.target.checked)}
                    className="rounded accent-indigo-600"
                  />
                  <GraduationCap className="h-3.5 w-3.5 text-amber-500" />
                  <span>期末实战演练 · 失分/踩坑大题</span>
                </span>
                <span className="rounded-md bg-amber-500/12 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-800 dark:text-amber-300">
                  {contextSummary.examMistakeCount} 题
                </span>
              </label>

              {contextSummary.totalSignals === 0 && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  提示：当前尚未累积错题记录，仍可直接生成（AI 会按高数上高频易错点出题），或切换至「指定教材专题命题」。
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.04] p-3.5">
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  选择教材章节
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {PRACTICE_CHAPTERS.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        setChapter(ch.id);
                        setSection('all');
                      }}
                      className={`rounded-xl border px-3 py-2 text-left text-xs font-semibold transition cursor-pointer ${
                        chapter === ch.id
                          ? 'border-emerald-500 bg-emerald-600 text-white'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {ch.shortTitle}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  细分小节（可选）
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSection('all')}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      section === 'all'
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'bg-[var(--bg-surface)] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    本章综合
                  </button>
                  {chMeta.sections.map((sec) => (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setSection(sec.id)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                        section === sec.id
                          ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                          : 'bg-[var(--bg-surface)] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {sec.shortLabel}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Common Question Controls: Type / Difficulty / Count */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                题型
              </span>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['mixed', '混合'],
                    ['choice', '选择'],
                    ['fill', '填空'],
                    ['written', '解答'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setQuestionType(id)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      questionType === id
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'bg-[var(--bg-canvas)] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                难度
              </span>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['basic', '基础'],
                    ['standard', '常规'],
                    ['challenge', '拔高'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDifficulty(id)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      difficulty === id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-[var(--bg-canvas)] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                生成题数
              </span>
              <div className="flex gap-1">
                {([1, 2, 3] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCount(n)}
                    className={`flex-1 rounded-lg py-1 font-mono text-xs font-bold transition cursor-pointer ${
                      count === n
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[var(--bg-canvas)] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {n} 题
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Optional Custom Instruction */}
          <div className="space-y-1.5">
            <label
              htmlFor="ai-gen-note"
              className="text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              补充命题偏好（可选）
            </label>
            <input
              id="ai-gen-note"
              type="text"
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="例如：侧重端点收敛性检验 / 带参数的分段函数可导 / 含根号三角换元"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:text-slate-100"
            />
          </div>

          {/* Default-on Existing Bank Deduplication */}
          <label className="flex items-start justify-between gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.04] px-3.5 py-2.5 text-xs cursor-pointer">
            <span className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={avoidExistingDuplicates}
                onChange={(e) => setAvoidExistingDuplicates(e.target.checked)}
                className="mt-0.5 rounded accent-emerald-600"
              />
              <span className="leading-relaxed text-slate-700 dark:text-slate-200">
                <strong className="font-semibold">默认注入已有题库防重复</strong>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  自动附带{mode === 'topic' ? `「${chMeta.shortTitle}」` : '全站'}已有内置题、已收藏 AI 题及本次已生成题的紧凑摘要，避免 AI 重复出题
                </span>
              </span>
            </span>
            <span className="shrink-0 rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              {avoidExistingDuplicates ? `${avoidanceSummary.count} 题` : '已关闭'}
            </span>
          </label>

          <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            存储说明：生成的题目默认作为<strong>即练即走</strong>临时练习，不占存储空间；一旦<strong>答错/未满分</strong>或点击<strong>「收藏进题库 / 加入错题本」</strong>，才会持久化保存并同步到 Cloudflare D1 云端。
          </p>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-5 py-3.5">
          {!isAiConfigured ? (
            <button
              type="button"
              onClick={onOpenAiSettings}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 hover:underline dark:text-amber-300 cursor-pointer"
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span>尚未配置 AI 接口，点击前往配置</span>
            </button>
          ) : (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              使用模型：<code className="font-mono">{aiConfig.model}</code>
            </span>
          )}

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
              disabled={loading}
              onClick={() => void handleGenerate()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>AI 命题与验算中…</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{isAiConfigured ? `立即生成 ${count} 题` : '先配置 AI 接口'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
