import { useMemo, useState } from 'react';
import {
  BookmarkCheck,
  CheckCircle2,
  FlaskConical,
  Play,
  RotateCcw,
  Tag,
  Trash2,
} from 'lucide-react';
import { EXAM_TRICKS } from '../../data/examTricks';
import { FORMULAS } from '../../data/formulas';
import {
  getPracticeChapterMeta,
  MISTAKE_REASON_OPTIONS,
  PRACTICE_CHAPTERS,
  type MistakeReasonTag,
  type PracticeChapterId,
  type PracticeQuestion,
  type PracticeQuestionRecord,
  type PracticeQuestionType,
} from '../../types/practice';
import { RichMathText } from '../common/RichMathText';

interface MistakeNotebookProps {
  questions: readonly PracticeQuestion[];
  records: Record<string, PracticeQuestionRecord>;
  onStartMistakeDrill: (questionIds: string[]) => void;
  onOpenQuestion: (questionId: string) => void;
  onUpdateMistakeMeta: (
    questionId: string,
    patch: {
      inMistakeBook?: boolean;
      mistakeResolved?: boolean;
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

export function MistakeNotebook({
  questions,
  records,
  onStartMistakeDrill,
  onOpenQuestion,
  onUpdateMistakeMeta,
  onJumpToLabFormula,
  onJumpToLabTrick,
}: MistakeNotebookProps) {
  const [bucket, setBucket] = useState<'active' | 'resolved'>('active');
  const [chapterFilter, setChapterFilter] = useState<PracticeChapterId | 'all'>('all');
  const [typeFilter, setTypeFilter] = useState<PracticeQuestionType | 'all'>('all');
  const [reasonFilter, setReasonFilter] = useState<MistakeReasonTag | 'all'>('all');

  const allMistakeEntries = useMemo(() => {
    return questions
      .map((q) => ({ question: q, record: records[q.id] }))
      .filter(
        (entry): entry is { question: PracticeQuestion; record: PracticeQuestionRecord } =>
          Boolean(entry.record?.inMistakeBook),
      )
      .sort((a, b) => b.record.updatedAt - a.record.updatedAt);
  }, [questions, records]);

  const activeCount = useMemo(
    () => allMistakeEntries.filter((e) => !e.record.mistakeResolved).length,
    [allMistakeEntries],
  );

  const resolvedCount = useMemo(
    () => allMistakeEntries.filter((e) => e.record.mistakeResolved).length,
    [allMistakeEntries],
  );

  const filtered = useMemo(() => {
    return allMistakeEntries.filter(({ question, record }) => {
      if (bucket === 'active' && record.mistakeResolved) return false;
      if (bucket === 'resolved' && !record.mistakeResolved) return false;
      if (chapterFilter !== 'all' && question.chapter !== chapterFilter) return false;
      if (typeFilter !== 'all' && question.type !== typeFilter) return false;
      if (reasonFilter !== 'all' && !record.reasonTags.includes(reasonFilter)) return false;
      return true;
    });
  }, [allMistakeEntries, bucket, chapterFilter, typeFilter, reasonFilter]);

  return (
    <div className="space-y-4">
      {/* Mistake Notebook Hero & CTA */}
      <div className="cc-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BookmarkCheck className="h-5 w-5 text-rose-500" />
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              专属错题本
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            待攻克 <strong className="font-mono text-rose-600 dark:text-rose-400">{activeCount}</strong> 题 · 已攻克归档{' '}
            <strong className="font-mono text-emerald-600 dark:text-emerald-400">{resolvedCount}</strong> 题 · 重做全对即自动攻克并云端同步
          </p>
        </div>

        <button
          type="button"
          disabled={filtered.length === 0}
          onClick={() => onStartMistakeDrill(filtered.map((e) => e.question.id))}
          className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
        >
          <Play className="h-3.5 w-3.5" />
          <span>
            {bucket === 'active'
              ? `开始错题专练（${filtered.length} 题）`
              : `再刷一遍已攻克（${filtered.length} 题）`}
          </span>
        </button>
      </div>

      {/* Filters */}
      <div className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-[var(--bg-canvas)] p-1 ring-1 ring-inset ring-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setBucket('active')}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                bucket === 'active'
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              待攻克 ({activeCount})
            </button>
            <button
              type="button"
              onClick={() => setBucket('resolved')}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                bucket === 'resolved'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              已攻克 ({resolvedCount})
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
                {t === 'all' ? '全部题型' : TYPE_LABEL[t]}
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
            {bucket === 'active'
              ? '当前筛选下暂无待攻克错题'
              : '还没有已攻克归档的错题'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            在「专题刷题」中答错、解答未满分或点击「加入错题本」的题目都会自动沉淀到这里。
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(({ question, record }) => {
            const chapterMeta = getPracticeChapterMeta(question.chapter);
            const formulas = question.relatedFormulaIds
              .map((id) => FORMULAS.find((f) => f.id === id))
              .filter((f): f is (typeof FORMULAS)[number] => Boolean(f));
            const tricks = question.relatedTrickIds
              .map((id) => EXAM_TRICKS.find((t) => t.id === id))
              .filter((t): t is (typeof EXAM_TRICKS)[number] => Boolean(t));

            return (
              <div
                key={question.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 transition hover:border-emerald-500/40"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 font-bold text-emerald-700 dark:text-emerald-300">
                        {chapterMeta.shortTitle} · {question.section}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {TYPE_LABEL[question.type]}
                      </span>
                      {record.mistakeCount > 0 && (
                        <span className="rounded-md bg-rose-500/12 px-2 py-0.5 font-semibold text-rose-700 dark:text-rose-300">
                          踩坑 {record.mistakeCount} 次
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

                    {record.note && (
                      <p className="rounded-lg bg-amber-500/8 px-2.5 py-1.5 text-xs text-amber-900 dark:text-amber-200">
                        笔记：{record.note}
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

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenQuestion(question.id)}
                      className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 cursor-pointer"
                    >
                      立即重做
                    </button>
                    {record.mistakeResolved ? (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateMistakeMeta(question.id, { mistakeResolved: false })
                        }
                        title="重新放回待攻克"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-slate-500 hover:border-amber-400 hover:text-amber-600 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateMistakeMeta(question.id, { mistakeResolved: true })
                        }
                        title="直接标记已攻克"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-slate-500 hover:border-emerald-400 hover:text-emerald-600 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateMistakeMeta(question.id, {
                          inMistakeBook: false,
                          mistakeResolved: false,
                        })
                      }
                      title="移出错题本"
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
