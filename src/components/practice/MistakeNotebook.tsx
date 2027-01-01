import { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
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
  Target,
  Trash2,
  BookmarkMinus,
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

interface MistakeNotebookProps {
  questions: readonly PracticeQuestion[];
  records: Record<string, PracticeQuestionRecord>;
  reviewIntervalHours: MistakeReviewIntervalHours;
  generatingVariantForId: string | null;
  onChangeReviewInterval: (hours: MistakeReviewIntervalHours) => void;
  onStartMistakeDrill: (questionIds: string[], label: string) => void;
  onOpenQuestion: (questionId: string) => void;
  onGenerateVariant: (question: PracticeQuestion, record: PracticeQuestionRecord) => void;
  onOpenAiTargetedGenerator?: () => void;
  onDeleteAiQuestion?: (questionId: string) => void;
  onUpdateMistakeMeta: (
    questionId: string,
    patch: {
      inMistakeBook?: boolean;
      mistakeResolved?: boolean;
      mistakeStage?: MistakeMasteryStage;
    },
  ) => void;
  onOpenBank: () => void;
  onJumpToLabFormula: (id: string) => void;
  onJumpToLabTrick: () => void;
}

const TYPE_LABEL: Record<PracticeQuestionType, string> = {
  choice: '选择',
  fill: '填空',
  written: '解答',
};

const TYPE_GROUP_ORDER: readonly {
  type: PracticeQuestionType;
  label: string;
  dotClass: string;
}[] = [
  { type: 'choice', label: '一、选择题', dotClass: 'bg-sky-500' },
  { type: 'fill', label: '二、填空题', dotClass: 'bg-amber-500' },
  { type: 'written', label: '三、解答题', dotClass: 'bg-indigo-500' },
];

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
  onOpenAiTargetedGenerator,
  onDeleteAiQuestion,
  onUpdateMistakeMeta,
  onOpenBank,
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

    // In first_pass tab, bubble due-for-review items to the very top;
    // otherwise prioritize higher mistake counts then most recently updated.
    if (stageTab === 'first_pass') {
      return [...list].sort((a, b) => {
        const dueA = isMistakeReviewDue(a.record, now) ? 1 : 0;
        const dueB = isMistakeReviewDue(b.record, now) ? 1 : 0;
        if (dueA !== dueB) return dueB - dueA;
        return (a.record.reviewDueAt ?? 0) - (b.record.reviewDueAt ?? 0);
      });
    }

    return [...list].sort((a, b) => {
      if (b.record.mistakeCount !== a.record.mistakeCount) {
        return b.record.mistakeCount - a.record.mistakeCount;
      }
      return b.record.updatedAt - a.record.updatedAt;
    });
  }, [allMistakeEntries, stageTab, chapterFilter, typeFilter, reasonFilter, now]);

  const groupedFiltered = useMemo(() => {
    return TYPE_GROUP_ORDER.map((group) => ({
      ...group,
      items: filtered.filter(({ question }) => question.type === group.type),
    })).filter((group) => group.items.length > 0);
  }, [filtered]);

  const dueIds = useMemo(
    () =>
      allMistakeEntries
        .filter(({ record }) => isMistakeReviewDue(record, now))
        .map(({ question }) => question.id),
    [allMistakeEntries, now],
  );

  // Weakness diagnostics: reason distribution + chapter heatmap + top weak sections
  const diagnostics = useMemo(() => {
    const activeEntries = allMistakeEntries.filter(
      ({ record }) => getEffectiveMistakeStage(record) !== 'mastered',
    );
    const baseEntries = activeEntries.length > 0 ? activeEntries : allMistakeEntries;

    const reasonCounts: Record<MistakeReasonTag, number> = {
      formula: 0,
      calc: 0,
      idea: 0,
      condition: 0,
    };
    let untaggedCount = 0;
    let totalReasonTags = 0;

    const chapterStats: Record<
      PracticeChapterId,
      { total: number; active: number; mistakeHits: number }
    > = {
      ch1: { total: 0, active: 0, mistakeHits: 0 },
      ch2: { total: 0, active: 0, mistakeHits: 0 },
      ch3: { total: 0, active: 0, mistakeHits: 0 },
      ch4: { total: 0, active: 0, mistakeHits: 0 },
    };

    const sectionMap = new Map<
      string,
      {
        section: string;
        sectionTitle: string;
        chapter: PracticeChapterId;
        count: number;
        mistakeHits: number;
      }
    >();

    for (const { question, record } of allMistakeEntries) {
      const ch = chapterStats[question.chapter];
      const isActive = getEffectiveMistakeStage(record) !== 'mastered';
      ch.total += 1;
      if (isActive) ch.active += 1;
      ch.mistakeHits += Math.max(1, record.mistakeCount);
    }

    for (const { question, record } of baseEntries) {
      if (record.reasonTags.length === 0) {
        untaggedCount += 1;
      } else {
        for (const tag of record.reasonTags) {
          reasonCounts[tag] += 1;
          totalReasonTags += 1;
        }
      }

      const secKey = `${question.chapter}-${question.section}`;
      const existing = sectionMap.get(secKey);
      const hits = Math.max(1, record.mistakeCount);
      if (existing) {
        existing.count += 1;
        existing.mistakeHits += hits;
      } else {
        sectionMap.set(secKey, {
          section: question.section,
          sectionTitle: question.sectionTitle,
          chapter: question.chapter,
          count: 1,
          mistakeHits: hits,
        });
      }
    }

    const sortedReasons = MISTAKE_REASON_OPTIONS.map((opt) => ({
      ...opt,
      count: reasonCounts[opt.id],
      pct: totalReasonTags > 0 ? Math.round((reasonCounts[opt.id] / totalReasonTags) * 100) : 0,
    })).sort((a, b) => b.count - a.count);

    const topReason = sortedReasons[0]?.count > 0 ? sortedReasons[0] : null;

    const maxChapterActive = Math.max(
      1,
      ...PRACTICE_CHAPTERS.map((ch) => chapterStats[ch.id].active || chapterStats[ch.id].total),
    );

    const topWeakSections = Array.from(sectionMap.values())
      .sort((a, b) => b.mistakeHits - a.mistakeHits || b.count - a.count)
      .slice(0, 3);

    return {
      usingActiveOnly: activeEntries.length > 0,
      baseCount: baseEntries.length,
      sortedReasons,
      topReason,
      untaggedCount,
      chapterStats,
      maxChapterActive,
      topWeakSections,
    };
  }, [allMistakeEntries]);

  const hasFilters = chapterFilter !== 'all' || typeFilter !== 'all' || reasonFilter !== 'all';
  if (!allMistakeEntries.length) {
    return (
      <section className="cc-empty">
        <BookmarkCheck aria-hidden="true" />
        <h2>错题本还是空的</h2>
        <p>练习中答错的题会自动收录。重新做对后，按设定的间隔再复测一次。</p>
        <button type="button" data-primary="true" onClick={onOpenBank}>选择专题练习</button>
      </section>
    );
  }

  return (
    <div className="cc-notebook space-y-4">
      <div className="cc-card space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold">错题复习</h2>
          <div className="flex flex-wrap items-center gap-2">
            {dueIds.length > 0 && (
              <button
                type="button"
                onClick={() => onStartMistakeDrill(dueIds, `到期错题间隔复测（${dueIds.length} 题）`)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-orange-800 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-orange-900 cursor-pointer"
              >
                <Flame className="h-3.5 w-3.5" />
                <span>复测到期题 ({dueIds.length})</span>
              </button>
            )}

            <button
              type="button"
              data-primary={dueIds.length === 0}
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-subtle)] px-4 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              <span>练习本组 ({filtered.length})</span>
            </button>
          </div>
        </div>

        {/* Spaced Review Cooldown Preference */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <Clock className="h-3.5 w-3.5 text-sky-500" />
            <span>首次做对后，间隔多久复测？</span>
          </span>
          <div className="cc-interval inline-flex rounded-lg bg-[var(--bg-canvas)] p-0.5 ring-1 ring-inset ring-[var(--border-subtle)]">
            {MISTAKE_REVIEW_INTERVAL_OPTIONS.map((opt) => (
              <button
                key={opt.hours}
                type="button"
                aria-pressed={reviewIntervalHours === opt.hours}
                onClick={() => onChangeReviewInterval(opt.hours)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                  reviewIntervalHours === opt.hours
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                {opt.hours} 小时
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Weakness Diagnostics & Death-Cause Stats Panel */}
      {allMistakeEntries.length > 0 && (
        <details className="cc-fold">
          <summary>薄弱章节与错因分析</summary>
          <section className="cc-card grid grid-cols-1 gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs lg:grid-cols-2 sm:p-5">
            {/* Left: 4 Death-Cause Distribution */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-rose-500" />
                  <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 sm:text-sm">
                    错因死因诊断
                  </h3>
                  <span className="rounded-md bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    {diagnostics.usingActiveOnly
                      ? `基于 ${diagnostics.baseCount} 道待攻克错题`
                      : `基于 ${diagnostics.baseCount} 道全部错题`}
                  </span>
                </div>
                {diagnostics.topReason && (
                  <span className="rounded-full bg-rose-500/12 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                    头号元凶：{diagnostics.topReason.label} ({diagnostics.topReason.pct}%)
                  </span>
                )}
              </div>

              <div className="space-y-2">
                {diagnostics.sortedReasons.map((item) => {
                  const selected = reasonFilter === item.id;
                  const barColors: Record<MistakeReasonTag, string> = {
                    formula: 'bg-indigo-500',
                    calc: 'bg-amber-500',
                    idea: 'bg-rose-500',
                    condition: 'bg-sky-500',
                  };
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        setReasonFilter((prev) => (prev === item.id ? 'all' : item.id))
                      }
                      className={`w-full rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                        selected
                          ? 'border-rose-500/50 bg-rose-500/[0.06] ring-1 ring-rose-500/20'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {item.label}
                          <span className="ml-1.5 hidden text-[11px] font-normal text-slate-400 sm:inline">
                            {item.hint}
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-[11px] font-bold text-slate-600 dark:text-slate-300">
                          {item.count} 题 · {item.pct}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${barColors[item.id]}`}
                          style={{ width: `${item.count > 0 ? Math.max(6, item.pct) : 0}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              {diagnostics.untaggedCount > 0 && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  提示：还有 <strong className="font-mono">{diagnostics.untaggedCount}</strong>{' '}
                  道错题未标记死因，点进错题在下方复盘卡勾选死因标签后，诊断统计与 AI 靶向出题会更精准。
                </p>
              )}
            </div>

            {/* Right: Chapter Heatmap + Top Weak Sections + Direct AI Targeted CTA */}
            <div className="flex flex-col justify-between gap-3 border-t border-[var(--border-subtle)] pt-3 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-indigo-500" />
                    <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 sm:text-sm">
                      章节弱点热力分布
                    </h3>
                  </div>
                  <span className="text-[11px] text-slate-400">点击章节可一键筛选</span>
                </div>

                <div className="space-y-2">
                  {PRACTICE_CHAPTERS.map((ch) => {
                    const st = diagnostics.chapterStats[ch.id];
                    const metric = diagnostics.usingActiveOnly ? st.active : st.total;
                    const pct = Math.round((metric / diagnostics.maxChapterActive) * 100);
                    const selected = chapterFilter === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() =>
                          setChapterFilter((prev) => (prev === ch.id ? 'all' : ch.id))
                        }
                        className={`w-full rounded-xl border px-3 py-1.5 text-left transition cursor-pointer ${
                          selected
                            ? 'border-indigo-500/50 bg-indigo-500/[0.07] ring-1 ring-indigo-500/20'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="break-words font-semibold text-slate-800 dark:text-slate-200">
                            {ch.shortTitle}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                            待攻克 {st.active} / 共 {st.total} 题
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              metric > 0 ? 'bg-indigo-500' : 'bg-transparent'
                            }`}
                            style={{ width: `${metric > 0 ? Math.max(8, pct) : 0}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>

                {diagnostics.topWeakSections.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      <Target className="h-3.5 w-3.5 text-amber-500" />
                      <span>最高频失分小节 Top {diagnostics.topWeakSections.length}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {diagnostics.topWeakSections.map((sec) => (
                        <button
                          key={`${sec.chapter}-${sec.section}`}
                          type="button"
                          aria-pressed={chapterFilter === sec.chapter}
                          onClick={() => setChapterFilter(sec.chapter)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-500/15 dark:text-amber-300 cursor-pointer"
                        >
                          <span>
                            {sec.section} {sec.sectionTitle}
                          </span>
                          <span className="font-mono text-[10px] opacity-80">
                            ×{sec.mistakeHits}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {onOpenAiTargetedGenerator && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-500/25 bg-indigo-500/[0.06] px-3 py-2.5">
                  <span className="text-[11px] font-medium text-indigo-900 dark:text-indigo-200">
                    已汇总错因、笔记与薄弱小节，可直接靶向出题攻克
                  </span>
                  <button
                    type="button"
                    onClick={onOpenAiTargetedGenerator}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>AI 靶向攻克弱项</span>
                  </button>
                </div>
              )}
            </div>
          </section>
        </details>
      )}

      {/* Filters */}
      <div className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* 3-Stage Tabs */}
          <div className="inline-flex flex-wrap rounded-xl bg-[var(--bg-canvas)] p-1 ring-1 ring-inset ring-[var(--border-subtle)]">
            <button
              type="button"
              aria-pressed={stageTab === 'pending'}
              onClick={() => setStageTab('pending')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                stageTab === 'pending'
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              未解决 ({counts.pending})
            </button>
            <button
              type="button"
              aria-pressed={stageTab === 'first_pass'}
              onClick={() => setStageTab('first_pass')}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                stageTab === 'first_pass'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <span>待复测 ({counts.firstPass})</span>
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
              aria-pressed={stageTab === 'mastered'}
              onClick={() => setStageTab('mastered')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                stageTab === 'mastered'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              已掌握 ({counts.mastered})
            </button>
          </div>
        </div>
        <details className="cc-fold">
          <summary>{hasFilters ? '已应用筛选 · 修改条件' : '按题型、章节或错因筛选'}</summary>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'choice', 'fill', 'written'] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={typeFilter === t}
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

          {/* Chapter & Reason Tag Filters */}
          <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)] pt-2.5">
            <button
              type="button"
              aria-pressed={chapterFilter === 'all'}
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
                aria-pressed={chapterFilter === ch.id}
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
              aria-pressed={reasonFilter === 'all'}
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
                aria-pressed={reasonFilter === r.id}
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
        </details>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center">
          <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-500/70" />
          <p className="mt-3 text-sm font-bold text-slate-800 dark:text-slate-100">
            {hasFilters ? '没有符合筛选条件的题目' : stageTab === 'pending'
              ? '当前没有未解决的错题'
              : stageTab === 'first_pass' ? '暂无待复测的题目' : '暂无已掌握的错题'}
          </p>
          {hasFilters ? (
            <button className="cc-disclosure" type="button" onClick={() => {
              setChapterFilter('all');
              setTypeFilter('all');
              setReasonFilter('all');
            }}>清除筛选</button>
          ) : (
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              首次做对后进入待复测，再次通过复测后进入已掌握。
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {groupedFiltered.map((group) => (
            <section key={group.type} className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${group.dotClass}`} />
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {group.label}
                  </h3>
                  <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-500 ring-1 ring-inset ring-[var(--border-subtle)] dark:text-slate-400">
                    {group.items.length} 题
                  </span>
                </div>
                {group.items.length >= 2 && (
                  <button
                    type="button"
                    onClick={() =>
                      onStartMistakeDrill(
                        group.items.map(({ question }) => question.id),
                        `错题专练 · ${group.label}（${group.items.length} 题）`,
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-emerald-500/45 hover:text-emerald-700 dark:text-slate-200 dark:hover:text-emerald-300 cursor-pointer"
                  >
                    <Play className="h-3 w-3" />
                    <span>连刷本组</span>
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {group.items.map(({ question, record }) => {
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
                        <div className="min-w-0 flex-1 basis-64 space-y-2">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 font-bold text-emerald-700 dark:text-emerald-300">
                              {chapterMeta.shortTitle} · {question.sectionTitle.startsWith(question.section) ? question.sectionTitle : `${question.section} ${question.sectionTitle}`}
                            </span>
                            {question.isAiGenerated && (
                              <span className="inline-flex items-center gap-0.5 rounded-md bg-indigo-500/12 px-1.5 py-0.5 font-semibold text-indigo-700 dark:text-indigo-300">
                                <Sparkles className="h-3 w-3" />
                                <span>{question.aiSource === 'variant' ? '变式题' : 'AI 命题'}</span>
                              </span>
                            )}
                            {record.mistakeCount > 0 && (
                              <span className="rounded-md bg-rose-500/12 px-2 py-0.5 font-semibold text-rose-700 dark:text-rose-300">
                                答错 {record.mistakeCount} 次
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

                          <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {question.title}
                          </h4>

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
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
                              <FlaskConical className="h-3 w-3 text-indigo-500" />
                              {formulas.slice(0, 2).map((f) => (
                                <button
                                  key={f.id}
                                  type="button"
                                  onClick={() => onJumpToLabFormula(f.id)}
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
                        <div className="cc-mistake-actions flex max-w-full flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenQuestion(question.id)}
                            className={`rounded-xl px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer ${
                              due
                                ? 'bg-orange-600 hover:bg-orange-900'
                                : stage === 'first_pass'
                                  ? 'bg-sky-600 hover:bg-sky-500'
                                  : 'bg-emerald-600 hover:bg-emerald-500'
                            }`}
                          >
                            {stage === 'first_pass'
                              ? due
                                ? '立即复测'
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
                              aria-label={`重置回未解决：${question.title}`}
                              title="重置回未解决"
                              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-slate-500 hover:border-amber-400 hover:text-amber-600 cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateMistakeMeta(question.id, { mistakeStage: 'mastered' })
                              }
                              aria-label={`手动标记为彻底掌握：${question.title}`}
                              title="手动标记为彻底掌握"
                              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-slate-500 hover:border-emerald-400 hover:text-emerald-600 cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              if (question.isAiGenerated) {
                                if (!onDeleteAiQuestion || !window.confirm(
                                  `永久删除 AI 收藏题「${question.title}」及其练习记录？开启同步后，删除也会同步到其他设备。此操作无法撤销。选择取消可保留题目。`,
                                )) return;
                                onDeleteAiQuestion(question.id);
                              } else {
                                onUpdateMistakeMeta(question.id, {
                                  inMistakeBook: false,
                                  mistakeStage: 'pending',
                                });
                              }
                            }}
                            disabled={question.isAiGenerated && !onDeleteAiQuestion}
                            aria-label={`${question.isAiGenerated ? '永久删除 AI 收藏题' : '移出错题本'}：${question.title}`}
                            title={question.isAiGenerated ? '永久删除 AI 收藏题' : '移出错题本'}
                            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-slate-500 hover:border-rose-400 hover:text-rose-600 cursor-pointer"
                          >
                            {question.isAiGenerated ? <Trash2 size={16} /> : <BookmarkMinus size={16} />}
                            <span className="px-1 text-xs">{question.isAiGenerated ? '永久删除' : '移出'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
