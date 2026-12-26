import { useMemo, useState } from 'react';
import {
  BookmarkCheck,
  CheckCircle2,
  Clock,
  Flame,
  FlaskConical,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  Tag,
  Trash2,
  Wand2,
} from 'lucide-react';
import { EXAM_TRICKS } from '../../data/examTricks';
import { FORMULAS } from '../../data/formulas';
import {
  getEffectiveMistakeStage,
  getPracticeChapterMeta,
  isMistakeReviewDue,
  MISTAKE_REASON_OPTIONS,
  MISTAKE_REVIEW_INTERVAL_OPTIONS,
  PRACTICE_CHAPTERS,
  type MistakeMasteryStage,
  type MistakeReasonTag,
  type MistakeReviewIntervalHours,
  type PracticeChapterId,
  type PracticeQuestion,
  type PracticeQuestionRecord,
  type PracticeQuestionType,
} from '../../types/practice';
import { AiMathText } from '../common/AiMathText';
import { RichMathText } from '../common/RichMathText';

interface MistakeNotebookProps {
  questions: readonly PracticeQuestion[];
  records: Record<string, PracticeQuestionRecord>;
  reviewIntervalHours: MistakeReviewIntervalHours;
  generatingVariantForId: string | null;
  onChangeReviewInterval: (hours: MistakeReviewIntervalHours) => void;
  onStartMistakeDrill: (questionIds: string[], label: string) => void;
  onOpenQuestion: (questionId: string) => void;
  onGenerateVariant: (question: PracticeQuestion, record: PracticeQuestionRecord) => void;
  onDeleteAiQuestion?: (questionId: string) => void;
  onUpdateMistakeMeta: (
    questionId: string,
    patch: {
      inMistakeBook?: boolean;
      mistakeResolved?: boolean;
      mistakeStage?: MistakeMasteryStage;
    },
  ) => void;
  onJumpToLabFormula: () => void;
  onJumpToLabTrick: () => void;
}

const TYPE_LABEL: Record<PracticeQuestionType, string> = {
  choice: '选择',
  fill: '填空',
  written: '解答',
};

function formatRemainingTime(reviewDueAt: number | undefined, now: number): string {
  if (!reviewDueAt || reviewDueAt <= now) return '已到期，可立即复测';
  const diffMs = reviewDueAt - now;
  const totalMins = Math.ceil(diffMs / 60_000);
  if (totalMins < 60) return `还剩 ${totalMins} 分钟到期`;
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `还剩 ${hours} 小时 ${mins} 分到期` : `还剩 ${hours} 小时到期`;
}

export function MistakeNotebook({
  questions,
  records,
  reviewIntervalHours,
  generatingVariantForId,
  onChangeReviewInterval,
  onStartMistakeDrill,
  onOpenQuestion,
  onGenerateVariant,
  onDeleteAiQuestion,
  onUpdateMistakeMeta,
  onJumpToLabFormula,
  onJumpToLabTrick,
}: MistakeNotebookProps) {
  const [stageTab, setStageTab] = useState<MistakeMasteryStage>('pending');
  const [chapterFilter, setChapterFilter] = useState<PracticeChapterId | 'all'>('all');
  const [typeFilter, setTypeFilter] = useState<PracticeQuestionType | 'all'>('all');
  const [reasonFilter, setReasonFilter] = useState<MistakeReasonTag | 'all'>('all');

  const now = Date.now();

  const allMistakeEntries = useMemo(() => {
    return questions
      .map((q) => ({ question: q, record: records[q.id] }))
      .filter(
        (entry): entry is { question: PracticeQuestion; record: PracticeQuestionRecord } =>
          Boolean(entry.record?.inMistakeBook),
      )
      .sort((a, b) => b.record.updatedAt - a.record.updatedAt);
  }, [questions, records]);

  const counts = useMemo(() => {
    let pending = 0;
    let firstPass = 0;
    let dueCount = 0;
    let mastered = 0;
    for (const { record } of allMistakeEntries) {
      const stage = getEffectiveMistakeStage(record);
      if (stage === 'pending') pending += 1;
      else if (stage === 'first_pass') {
        firstPass += 1;
        if (isMistakeReviewDue(record, now)) dueCount += 1;
      } else {
        mastered += 1;
      }
    }
    return { pending, firstPass, dueCount, mastered };
  }, [allMistakeEntries, now]);

  const filtered = useMemo(() => {
    const list = allMistakeEntries.filter(({ question, record }) => {
      if (getEffectiveMistakeStage(record) !== stageTab) return false;
      if (chapterFilter !== 'all' && question.chapter !== chapterFilter) return false;
      if (typeFilter !== 'all' && question.type !== typeFilter) return false;
      if (reasonFilter !== 'all' && !record.reasonTags.includes(reasonFilter)) return false;
      return true;
    });

    // In first_pass tab, bubble due-for-review items to the very top
    if (stageTab === 'first_pass') {
      return [...list].sort((a, b) => {
        const dueA = isMistakeReviewDue(a.record, now) ? 1 : 0;
        const dueB = isMistakeReviewDue(b.record, now) ? 1 : 0;
        if (dueA !== dueB) return dueB - dueA;
        return (a.record.reviewDueAt ?? 0) - (b.record.reviewDueAt ?? 0);
      });
    }

    return list;
  }, [allMistakeEntries, stageTab, chapterFilter, typeFilter, reasonFilter, now]);

  const dueIds = useMemo(
    () =>
      allMistakeEntries
        .filter(({ record }) => isMistakeReviewDue(record, now))
        .map(({ question }) => question.id),
    [allMistakeEntries, now],
  );

  return (
    <div className="space-y-4">
      {/* 3-Stage Mastery Hero + Interval Preference */}
      <div className="cc-card space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <BookmarkCheck className="h-5 w-5 text-rose-500" />
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                专属错题本 · 三阶段间隔掌握
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              流转路径：
              <strong className="text-rose-600 dark:text-rose-400">未解决 ({counts.pending})</strong>{' '}
              →{' '}
              <strong className="text-sky-600 dark:text-sky-400">
                初次做对 ({counts.firstPass}
                {counts.dueCount > 0 ? `，其中 ${counts.dueCount} 题到期` : ''})
              </strong>{' '}
              →{' '}
              <strong className="text-emerald-600 dark:text-emerald-400">
                间隔复测通过 ({counts.mastered})
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {dueIds.length > 0 && (
              <button
                type="button"
                onClick={() => onStartMistakeDrill(dueIds, `到期错题间隔复测（${dueIds.length} 题）`)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-orange-500 cursor-pointer"
              >
                <Flame className="h-3.5 w-3.5" />
                <span>立即复测到期 ({dueIds.length})</span>
              </button>
            )}

            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() =>
                onStartMistakeDrill(
                  filtered.map((e) => e.question.id),
                  stageTab === 'pending'
                    ? '未解决错题专练'
                    : stageTab === 'first_pass'
                      ? '初次做对 · 间隔复测专练'
                      : '已掌握错题回刷',
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              <span>开始本栏专练 ({filtered.length})</span>
            </button>
          </div>
        </div>

        {/* Spaced Review Cooldown Preference */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <Clock className="h-3.5 w-3.5 text-sky-500" />
            <span>初次做对后的推荐复测间隔（到期自动高亮，亦可随时提前复测）：</span>
          </span>
          <div className="inline-flex rounded-lg bg-[var(--bg-canvas)] p-0.5 ring-1 ring-inset ring-[var(--border-subtle)]">
            {MISTAKE_REVIEW_INTERVAL_OPTIONS.map((opt) => (
              <button
                key={opt.hours}
                type="button"
                onClick={() => onChangeReviewInterval(opt.hours)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                  reviewIntervalHours === opt.hours
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                {opt.hours}h
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* 3-Stage Tabs */}
          <div className="inline-flex flex-wrap rounded-xl bg-[var(--bg-canvas)] p-1 ring-1 ring-inset ring-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setStageTab('pending')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                stageTab === 'pending'
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              1. 未解决 ({counts.pending})
            </button>
            <button
              type="button"
              onClick={() => setStageTab('first_pass')}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                stageTab === 'first_pass'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <span>2. 初次做对 · 待复测 ({counts.firstPass})</span>
              {counts.dueCount > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] font-bold ${
                    stageTab === 'first_pass'
                      ? 'bg-white/25 text-white'
                      : 'bg-orange-500/20 text-orange-700 dark:text-orange-300'
                  }`}
                >
                  {counts.dueCount}到期
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setStageTab('mastered')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                stageTab === 'mastered'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              3. 复测通过 ({counts.mastered})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'choice', 'fill', 'written'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                  typeFilter === t
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'bg-[var(--bg-canvas)] text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                {t === 'all' ? '全题型' : TYPE_LABEL[t]}
              </button>
            ))}
          </div>
        </div>

        {/* Chapter & Reason Tag Filters */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)] pt-2.5">
          <button
            type="button"
            onClick={() => setChapterFilter('all')}
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
              chapterFilter === 'all'
                ? 'bg-emerald-600 text-white'
                : 'bg-[var(--bg-canvas)] text-slate-600 dark:text-slate-300'
            }`}
          >
            全 4 章
          </button>
          {PRACTICE_CHAPTERS.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => setChapterFilter(ch.id)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                chapterFilter === ch.id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[var(--bg-canvas)] text-slate-600 dark:text-slate-300'
              }`}
            >
              {ch.shortTitle}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <Tag className="h-3 w-3" />
            <span>错因：</span>
          </span>
          <button
            type="button"
            onClick={() => setReasonFilter('all')}
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
              reasonFilter === 'all'
                ? 'bg-amber-600 text-white'
                : 'bg-[var(--bg-canvas)] text-slate-600 dark:text-slate-300'
            }`}
          >
            不限
          </button>
          {MISTAKE_REASON_OPTIONS.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setReasonFilter(r.id)}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
                reasonFilter === r.id
                  ? 'bg-amber-600 text-white'
                  : 'bg-[var(--bg-canvas)] text-slate-600 dark:text-slate-300'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center">
          <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-500/70" />
          <p className="mt-3 text-sm font-bold text-slate-800 dark:text-slate-100">
            {stageTab === 'pending'
              ? '当前筛选下暂无未解决错题'
              : stageTab === 'first_pass'
                ? '当前没有处于间隔冷却中的待复测错题'
                : '还没有通过间隔复测的彻底掌握错题'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            错题重做首次全对后会自动进入「初次做对 · 待复测」，隔一段时间再次做对才算真正拿下！
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(({ question, record }) => {
            const chapterMeta = getPracticeChapterMeta(question.chapter);
            const stage = getEffectiveMistakeStage(record);
            const due = isMistakeReviewDue(record, now);
            const isGeneratingThis = generatingVariantForId === question.id;
            const insights = record.distilledInsights ?? [];

            const formulas = question.relatedFormulaIds
              .map((id) => FORMULAS.find((f) => f.id === id))
              .filter((f): f is (typeof FORMULAS)[number] => Boolean(f));
            const tricks = question.relatedTrickIds
              .map((id) => EXAM_TRICKS.find((t) => t.id === id))
              .filter((t): t is (typeof EXAM_TRICKS)[number] => Boolean(t));

            return (
              <div
                key={question.id}
                className={`rounded-2xl border bg-[var(--bg-surface)] p-4 transition ${
                  due
                    ? 'border-orange-500/55 ring-1 ring-orange-500/20'
                    : 'border-[var(--border-subtle)] hover:border-emerald-500/40'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 font-bold text-emerald-700 dark:text-emerald-300">
                        {chapterMeta.shortTitle} · {question.section}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {TYPE_LABEL[question.type]}
                      </span>
                      {question.isAiGenerated && (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-indigo-500/12 px-1.5 py-0.5 font-semibold text-indigo-700 dark:text-indigo-300">
                          <Sparkles className="h-3 w-3" />
                          <span>{question.aiSource === 'variant' ? '变式题' : 'AI 命题'}</span>
                        </span>
                      )}
                      {record.mistakeCount > 0 && (
                        <span className="rounded-md bg-rose-500/12 px-2 py-0.5 font-semibold text-rose-700 dark:text-rose-300">
                          踩坑 {record.mistakeCount} 次
                        </span>
                      )}
                      {stage === 'first_pass' && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold ${
                            due
                              ? 'bg-orange-500/18 text-orange-800 dark:text-orange-200'
                              : 'bg-sky-500/12 text-sky-700 dark:text-sky-300'
                          }`}
                        >
                          {due ? <Flame className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                          <span>{formatRemainingTime(record.reviewDueAt, now)}</span>
                        </span>
                      )}
                      {record.reasonTags.map((tag) => {
                        const meta = MISTAKE_REASON_OPTIONS.find((r) => r.id === tag);
                        return (
                          <span
                            key={tag}
                            className="rounded-full bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-800 dark:text-amber-300"
                          >
                            {meta?.label ?? tag}
                          </span>
                        );
                      })}
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {question.title}
                    </h3>
                    <div className="line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                      <RichMathText segments={question.promptSegments} />
                    </div>

                    {/* Distilled AI Insights preview */}
                    {insights.length > 0 && (
                      <div className="space-y-1 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2 text-xs">
                        <p className="text-[10px] font-bold text-amber-800 dark:text-amber-300">
                          ✨ AI 顿悟金句（{insights.length}）
                        </p>
                        {insights.slice(0, 2).map((ins) => (
                          <div key={ins.id} className="leading-relaxed text-slate-800 dark:text-slate-200">
                            <AiMathText text={ins.text} />
                          </div>
                        ))}
                        {insights.length > 2 && (
                          <p className="text-[10px] text-slate-500">
                            还有 {insights.length - 2} 条金句，进入本题查看全部…
                          </p>
                        )}
                      </div>
                    )}

                    {record.note && (
                      <p className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs text-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
                        复盘笔记：{record.note}
                      </p>
                    )}

                    {(formulas.length > 0 || tricks.length > 0) && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                        <FlaskConical className="h-3 w-3 text-indigo-500" />
                        {formulas.slice(0, 2).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={onJumpToLabFormula}
                            className="rounded-full bg-indigo-500/10 px-2 py-0.5 font-medium text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300 cursor-pointer"
                          >
                            {f.title}
                          </button>
                        ))}
                        {tricks.slice(0, 2).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={onJumpToLabTrick}
                            className="rounded-full bg-amber-500/10 px-2 py-0.5 font-medium text-amber-800 hover:bg-amber-500/20 dark:text-amber-300 cursor-pointer"
                          >
                            {t.title}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Card Actions */}
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenQuestion(question.id)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer ${
                        due
                          ? 'bg-orange-600 hover:bg-orange-500'
                          : stage === 'first_pass'
                            ? 'bg-sky-600 hover:bg-sky-500'
                            : 'bg-emerald-600 hover:bg-emerald-500'
                      }`}
                    >
                      {stage === 'first_pass'
                        ? due
                          ? '🔥 立即复测'
                          : '提前复测'
                        : '立即重做'}
                    </button>

                    <button
                      type="button"
                      disabled={generatingVariantForId !== null}
                      onClick={() => onGenerateVariant(question, record)}
                      className="inline-flex items-center gap-1 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-500/20 disabled:opacity-45 dark:text-indigo-300 cursor-pointer"
                      title="AI 基于本题考点、错因与笔记一键生成同类变式题"
                    >
                      {isGeneratingThis ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Wand2 className="h-3.5 w-3.5" />
                      )}
                      <span>{isGeneratingThis ? '生成中…' : '同类变式'}</span>
                    </button>

                    {stage === 'mastered' ? (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateMistakeMeta(question.id, { mistakeStage: 'pending' })
                        }
                        title="重置回未解决"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-slate-500 hover:border-amber-400 hover:text-amber-600 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateMistakeMeta(question.id, { mistakeStage: 'mastered' })
                        }
                        title="手动标记为彻底掌握"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-slate-500 hover:border-emerald-400 hover:text-emerald-600 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (question.isAiGenerated && onDeleteAiQuestion) {
                          onDeleteAiQuestion(question.id);
                        } else {
                          onUpdateMistakeMeta(question.id, {
                            inMistakeBook: false,
                            mistakeStage: 'pending',
                          });
                        }
                      }}
                      title={question.isAiGenerated ? '删除该 AI 收藏题' : '移出错题本'}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-slate-500 hover:border-rose-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
