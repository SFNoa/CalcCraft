import { useId, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  Flame,
  FlaskConical,
  Layers,
  Loader2,
  MessageSquare,
  RotateCcw,
  Save,
  Send,
  Settings2,
  Sparkles,
  Tag,
  Trash2,
  Wand2,
  XCircle,
} from 'lucide-react';
import { EXAM_TRICKS } from '../../data/examTricks';
import { FORMULAS } from '../../data/formulas';
import {
  getPresetById,
  type AiChatTurn,
  type AiConfig,
} from '../../types/ai';
import {
  getEffectiveMistakeStage,
  getPracticeChapterMeta,
  isMistakeReviewDue,
  MISTAKE_REASON_OPTIONS,
  type MistakeMasteryStage,
  type MistakeReasonTag,
  type MistakeReviewIntervalHours,
  type PracticeQuestion,
  type PracticeQuestionRecord,
  type ThreeTierHint,
} from '../../types/practice';
import {
  evaluateFillAnswerWithAi,
  gradeWrittenAnswerWithAi,
  ocrHandwritingToMath,
  type FillAiCheckResult,
  type WrittenAiGradeResult,
} from '../../utils/aiJudge';
import {
  askPracticeFollowUpThreeTier,
  getPracticeThreeTierHint,
} from '../../utils/aiPractice';
import { checkFillAnswer, type FillCheckResult } from '../../utils/mathEquivalence';
import {
  splitIntoDistillCandidates,
  type DistillCandidate,
} from '../../utils/sentenceDistill';
import { AiMathText } from '../common/AiMathText';
import { MathFormula } from '../common/MathFormula';
import { RichMathText } from '../common/RichMathText';
import { DistillModal } from './DistillModal';
import { HandwritingUploader } from './HandwritingUploader';
import { MathIdeEditor } from './MathIdeEditor';
import { ThreeTierHintCard } from './ThreeTierHintCard';

interface PracticeChatItem {
  role: 'user' | 'assistant';
  content: string;
  threeTier?: ThreeTierHint;
}

interface PracticeQuestionCardProps {
  question: PracticeQuestion;
  record?: PracticeQuestionRecord;
  isSavedAiQuestion?: boolean;
  reviewIntervalHours: MistakeReviewIntervalHours;
  aiConfig: AiConfig;
  isAiConfigured: boolean;
  variantBusy?: boolean;
  onOpenAiSettings: () => void;
  onRecordAttempt: (
    questionId: string,
    outcome: {
      status: 'correct' | 'partial' | 'wrong';
      score?: number;
      maxScore?: number;
      answerText?: string;
      feedback?: string;
      aiQuestion?: PracticeQuestion;
    },
  ) => void;
  onToggleBookmark: (questionId: string, aiQuestion?: PracticeQuestion) => void;
  onSaveAiQuestion?: (question: PracticeQuestion) => void;
  onUpdateMistakeMeta: (
    questionId: string,
    patch: {
      reasonTags?: MistakeReasonTag[];
      note?: string;
      inMistakeBook?: boolean;
      mistakeResolved?: boolean;
      mistakeStage?: MistakeMasteryStage;
    },
  ) => void;
  onAddDistilledInsights: (
    questionId: string,
    items: readonly { text: string; tierLabel?: string }[],
    aiQuestion?: PracticeQuestion,
  ) => void;
  onRemoveDistilledInsight: (questionId: string, insightId: string) => void;
  onGenerateVariant?: (question: PracticeQuestion, record?: PracticeQuestionRecord) => void;
  onJumpToLabFormula: (id: string) => void;
  onJumpToLabTrick: () => void;
  onNextQuestion?: () => void;
}

const TYPE_LABEL: Record<PracticeQuestion['type'], string> = {
  choice: '选择题',
  fill: '填空题',
  written: '解答题',
};

const DIFFICULTY_META: Record<
  PracticeQuestion['difficulty'],
  { label: string; badgeClass: string }
> = {
  basic: {
    label: '基础巩固',
    badgeClass: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  },
  standard: {
    label: '考场常规',
    badgeClass: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
  },
  challenge: {
    label: '拔高挑战',
    badgeClass: 'bg-violet-500/12 text-violet-700 dark:text-violet-300',
  },
};

export function PracticeQuestionCard({
  question,
  record,
  isSavedAiQuestion = false,
  reviewIntervalHours,
  aiConfig,
  isAiConfigured,
  variantBusy = false,
  onOpenAiSettings,
  onRecordAttempt,
  onToggleBookmark,
  onSaveAiQuestion,
  onUpdateMistakeMeta,
  onAddDistilledInsights,
  onRemoveDistilledInsight,
  onGenerateVariant,
  onJumpToLabFormula,
  onJumpToLabTrick,
  onNextQuestion,
}: PracticeQuestionCardProps) {
  const chapterMeta = getPracticeChapterMeta(question.chapter);
  const diffMeta = DIFFICULTY_META[question.difficulty];
  const preset = getPresetById(aiConfig.presetId);

  // Choice state
  const choiceId = useId();
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);

  // Fill & Written input state
  const [editorValue, setEditorValue] = useState('');
  const [showPhotoPanel, setShowPhotoPanel] = useState(question.type === 'written');
  const [fillResult, setFillResult] = useState<FillCheckResult | null>(null);
  const [fillAiResult, setFillAiResult] = useState<FillAiCheckResult | null>(null);
  const [writtenGrade, setWrittenGrade] = useState<WrittenAiGradeResult | null>(null);
  const [selfGradedStatus, setSelfGradedStatus] = useState<'correct' | 'partial' | 'wrong' | null>(
    null,
  );
  const [showSolution, setShowSolution] = useState(false);

  // 3-stage transition feedback banner for current attempt
  const [stageNotice, setStageNotice] = useState<string | null>(null);

  // Pre-answer 3-tier AI hint
  const [preHint, setPreHint] = useState<ThreeTierHint | null>(null);
  const [preHintBusy, setPreHintBusy] = useState(false);

  // AI loading / error / follow-up state (3-tier enabled)
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [ocrNotice, setOcrNotice] = useState<string | null>(null);
  const [chatItems, setChatItems] = useState<PracticeChatItem[]>([]);
  const [followUpInput, setFollowUpInput] = useState('');
  const [followUpBusy, setFollowUpBusy] = useState(false);

  // Distillation modal state
  const [distillOpen, setDistillOpen] = useState(false);
  const [distillCandidates, setDistillCandidates] = useState<DistillCandidate[]>([]);
  const [distillSavedToast, setDistillSavedToast] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  // Local reflection note draft synced with record
  const [noteDraft, setNoteDraft] = useState(record?.note ?? '');

  useEffect(() => {
    setNoteDraft(record?.note ?? '');
  }, [question.id, record?.note]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const linkedFormulas = useMemo(
    () =>
      question.relatedFormulaIds
        .map((id) => FORMULAS.find((f) => f.id === id))
        .filter((item): item is (typeof FORMULAS)[number] => Boolean(item)),
    [question.relatedFormulaIds],
  );

  const linkedTricks = useMemo(
    () =>
      question.relatedTrickIds
        .map((id) => EXAM_TRICKS.find((t) => t.id === id))
        .filter((item): item is (typeof EXAM_TRICKS)[number] => Boolean(item)),
    [question.relatedTrickIds],
  );

  const currentStage = getEffectiveMistakeStage(record);
  const isActiveMistake = Boolean(record?.inMistakeBook && currentStage !== 'mastered');
  const isDueForReview = isMistakeReviewDue(record);
  const aiQuestionPayload = question.isAiGenerated ? question : undefined;

  const hasSubmittedThisTurn =
    selectedChoice !== null ||
    fillResult !== null ||
    fillAiResult !== null ||
    writtenGrade !== null ||
    selfGradedStatus !== null;

  const showMistakePanel =
    Boolean(record?.inMistakeBook) ||
    (question.type === 'choice' &&
      selectedChoice !== null &&
      selectedChoice !== question.correctIndex) ||
    (fillResult !== null && !fillResult.matched && !fillAiResult?.isEquivalent) ||
    (writtenGrade !== null && writtenGrade.verdict !== 'correct') ||
    (selfGradedStatus !== null && selfGradedStatus !== 'correct');

  const computeTransitionNotice = (status: 'correct' | 'partial' | 'wrong') => {
    if (status !== 'correct') {
      if (record?.inMistakeBook && currentStage !== 'pending') {
        setStageNotice('本次复测未完全通过，已自动回退至「未解决」队列，建议重温解析并标记错因。');
      } else if (question.isAiGenerated) {
        setStageNotice('已自动将这道 AI 题目持久化收入错题本，便于后续间隔复测与云端同步。');
      } else {
        setStageNotice(null);
      }
      return;
    }
    if (record?.inMistakeBook) {
      if (currentStage === 'pending') {
        setStageNotice(
          `初次做对！已进入「待间隔复测」状态（${reviewIntervalHours} 小时后自动高亮提醒复测，也可随时提前复测验证）。`,
        );
      } else if (currentStage === 'first_pass') {
        setStageNotice('间隔复测通过！该错题已正式晋升为「彻底掌握」，真棒！');
      }
    }
  };

  const handleResetTurn = () => {
    abortRef.current?.abort();
    setSelectedChoice(null);
    setEditorValue('');
    setFillResult(null);
    setFillAiResult(null);
    setWrittenGrade(null);
    setSelfGradedStatus(null);
    setShowSolution(false);
    setStageNotice(null);
    setAiError(null);
    setOcrNotice(null);
  };

  const openDistillWithCandidates = (candidates: DistillCandidate[]) => {
    setDistillCandidates(candidates);
    setDistillOpen(true);
  };

  const handleConfirmDistill = (selected: { text: string; tierLabel?: string }[]) => {
    onAddDistilledInsights(question.id, selected, aiQuestionPayload);
    setDistillSavedToast(`已成功蒸馏 ${selected.length} 条启发金句到本题错题本（云端同步中）！`);
    window.setTimeout(() => setDistillSavedToast(null), 4000);
  };

  // --- Pre-answer 3-tier AI Hint ---
  const handleRequestPreHint = async () => {
    if (preHintBusy) return;
    if (!isAiConfigured) {
      onOpenAiSettings();
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setPreHintBusy(true);
    setAiError(null);

    try {
      const hint = await getPracticeThreeTierHint(aiConfig, question, controller.signal);
      setPreHint(hint);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setAiError(err instanceof Error ? err.message : '获取三段式提示失败，请重试。');
    } finally {
      setPreHintBusy(false);
    }
  };

  // --- Choice submit ---
  const handleSelectChoice = (idx: number) => {
    if (question.type !== 'choice' || selectedChoice !== null) return;
    setSelectedChoice(idx);
    setShowSolution(true);
    const isCorrect = idx === question.correctIndex;
    const status = isCorrect ? 'correct' : 'wrong';
    computeTransitionNotice(status);
    onRecordAttempt(question.id, {
      status,
      answerText: question.options[idx].label,
      aiQuestion: aiQuestionPayload,
    });
  };

  // --- Fill local check ---
  const handleCheckFill = () => {
    if (question.type !== 'fill') return;
    const trimmed = editorValue.trim();
    if (!trimmed) return;
    setAiError(null);
    setFillAiResult(null);
    const res = checkFillAnswer(
      trimmed,
      question.acceptedAnswers,
      question.answerTex,
      question.evalSpec,
    );
    setFillResult(res);
    if (res.matched) {
      setShowSolution(true);
      computeTransitionNotice('correct');
      onRecordAttempt(question.id, {
        status: 'correct',
        answerText: trimmed,
        aiQuestion: aiQuestionPayload,
      });
    } else if (res.reason !== 'missing_constant') {
      computeTransitionNotice('wrong');
      onRecordAttempt(question.id, {
        status: 'wrong',
        answerText: trimmed,
        feedback: res.hint,
        aiQuestion: aiQuestionPayload,
      });
    }
  };

  // --- Fill AI recheck ---
  const handleFillAiRecheck = async () => {
    if (question.type !== 'fill' || aiBusy) return;
    if (!isAiConfigured) {
      onOpenAiSettings();
      return;
    }
    const trimmed = editorValue.trim();
    if (!trimmed) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setAiBusy(true);
    setAiError(null);

    try {
      const res = await evaluateFillAnswerWithAi(aiConfig, question, trimmed, controller.signal);
      setFillAiResult(res);
      setShowSolution(true);
      const status = res.isEquivalent ? 'correct' : 'wrong';
      computeTransitionNotice(status);
      onRecordAttempt(question.id, {
        status,
        answerText: trimmed,
        feedback: res.feedback,
        aiQuestion: aiQuestionPayload,
      });
      setChatItems((prev) => [
        ...prev,
        { role: 'user', content: `我的填空作答：${trimmed}` },
        { role: 'assistant', content: res.feedback },
      ]);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setAiError(err instanceof Error ? err.message : 'AI 复核失败，请重试。');
    } finally {
      setAiBusy(false);
    }
  };

  // --- OCR handwritten photo -> IDE editor ---
  const handleOcrToEditor = async (imageDataUrl: string) => {
    if (aiBusy) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setAiBusy(true);
    setAiError(null);
    setOcrNotice(null);

    try {
      const recognized = await ocrHandwritingToMath(
        aiConfig,
        imageDataUrl,
        question,
        controller.signal,
      );
      setEditorValue((prev) =>
        prev.trim() && question.type === 'written' ? `${prev.trim()}\n${recognized}` : recognized,
      );
      setOcrNotice('已将手写内容识别并填入上方编辑器，核对或微调后即可提交判定！');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setAiError(err instanceof Error ? err.message : '手写识别失败，请检查识图模型配置。');
    } finally {
      setAiBusy(false);
    }
  };

  // --- Written AI grading (text and/or photo) ---
  const handleWrittenAiGrade = async (imageDataUrl?: string) => {
    if (question.type !== 'written' || aiBusy) return;
    if (!imageDataUrl && !isAiConfigured) {
      onOpenAiSettings();
      return;
    }
    const textAnswer = editorValue.trim();
    if (!imageDataUrl && !textAnswer) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setAiBusy(true);
    setAiError(null);
    setOcrNotice(null);

    try {
      const result = await gradeWrittenAnswerWithAi(
        aiConfig,
        question,
        { textAnswer: textAnswer || undefined, imageDataUrl },
        controller.signal,
      );
      setWrittenGrade(result);
      setShowSolution(true);
      computeTransitionNotice(result.verdict);
      onRecordAttempt(question.id, {
        status: result.verdict,
        score: result.score,
        maxScore: result.maxScore,
        answerText: result.recognizedText ?? textAnswer,
        feedback: result.feedback,
        aiQuestion: aiQuestionPayload,
      });
      setChatItems((prev) => [
        ...prev,
        {
          role: 'user',
          content: result.recognizedText
            ? `【手写拍照识别过程】\n${result.recognizedText}`
            : textAnswer,
        },
        {
          role: 'assistant',
          content: `得分 ${result.score}/${result.maxScore}。${result.feedback}`,
          ...(result.threeTierGuidance ? { threeTier: result.threeTierGuidance } : {}),
        },
      ]);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setAiError(err instanceof Error ? err.message : 'AI 批改失败，请重试。');
    } finally {
      setAiBusy(false);
    }
  };

  // --- Written no-AI self grade ---
  const handleSelfGrade = (status: 'correct' | 'partial' | 'wrong') => {
    if (question.type !== 'written') return;
    setSelfGradedStatus(status);
    setShowSolution(true);
    computeTransitionNotice(status);
    const score =
      status === 'correct'
        ? question.maxScore
        : status === 'partial'
          ? Math.round(question.maxScore * 0.6)
          : 0;
    onRecordAttempt(question.id, {
      status,
      score,
      maxScore: question.maxScore,
      answerText: editorValue.trim() || undefined,
      aiQuestion: aiQuestionPayload,
    });
  };

  // --- Per-question 3-Tier Follow-up Q&A ---
  const handleFollowUp = async () => {
    const q = followUpInput.trim();
    if (!q || followUpBusy) return;
    if (!isAiConfigured) {
      onOpenAiSettings();
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setFollowUpBusy(true);
    setAiError(null);

    try {
      const historyTurns: AiChatTurn[] = chatItems.map((item) => ({
        role: item.role,
        content: item.content,
      }));
      const threeTier = await askPracticeFollowUpThreeTier(
        aiConfig,
        question,
        historyTurns,
        q,
        controller.signal,
      );
      const flatSummary = `${threeTier.tier1Idea}\n${threeTier.tier2KeySteps}\n${threeTier.tier3FullAndCause}`;
      setChatItems((prev) => [
        ...prev,
        { role: 'user', content: q },
        { role: 'assistant', content: flatSummary, threeTier },
      ]);
      setFollowUpInput('');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setAiError(err instanceof Error ? err.message : '追问请求失败，请重试。');
    } finally {
      setFollowUpBusy(false);
    }
  };

  const toggleReasonTag = (tag: MistakeReasonTag) => {
    const current = record?.reasonTags ?? [];
    const next = current.includes(tag)
      ? current.filter((t) => t !== tag)
      : [...current, tag];
    onUpdateMistakeMeta(question.id, { reasonTags: next });
  };

  return (
    <div className="cc-card space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
      {/* Header Metadata Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
            {chapterMeta.shortTitle} · {question.section}
          </span>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {TYPE_LABEL[question.type]}
            {question.type === 'written' ? ` · ${question.maxScore}分` : ''}
          </span>
          <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${diffMeta.badgeClass}`}>
            {diffMeta.label}
          </span>

          {question.isAiGenerated && (
            <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/15 px-2 py-0.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
              <Sparkles className="h-3 w-3" />
              <span>
                {question.aiSource === 'variant'
                  ? '同类变式题'
                  : question.aiSource === 'targeted'
                    ? 'AI 靶向命题'
                    : 'AI 专题命题'}
              </span>
            </span>
          )}

          {record?.inMistakeBook && (
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                currentStage === 'mastered'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : isDueForReview
                    ? 'bg-orange-500/18 text-orange-800 dark:text-orange-200'
                    : currentStage === 'first_pass'
                      ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
              }`}
            >
              {currentStage === 'mastered' ? (
                <>
                  <CheckCircle2 className="h-3 w-3" />
                  <span>复测已掌握</span>
                </>
              ) : isDueForReview ? (
                <>
                  <Flame className="h-3 w-3" />
                  <span>到期复测中</span>
                </>
              ) : currentStage === 'first_pass' ? (
                <>
                  <Clock className="h-3 w-3" />
                  <span>初次做对 · 待复测</span>
                </>
              ) : (
                <span>未解决错题</span>
              )}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {question.isAiGenerated && !isSavedAiQuestion && onSaveAiQuestion && (
            <button
              type="button"
              onClick={() => onSaveAiQuestion(question)}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/35 bg-indigo-500/10 px-2.5 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-500/20 dark:text-indigo-300 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              <span>收藏进题库</span>
            </button>
          )}

          {hasSubmittedThisTurn && (
            <button
              type="button"
              onClick={handleResetTurn}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>重做</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onToggleBookmark(question.id, aiQuestionPayload)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
              isActiveMistake
                ? 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                : 'border-[var(--border-subtle)] text-slate-600 hover:border-rose-400 hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-300'
            }`}
          >
            {isActiveMistake ? (
              <>
                <BookmarkCheck className="h-3.5 w-3.5" />
                <span>已在错题本</span>
              </>
            ) : (
              <>
                <Bookmark className="h-3.5 w-3.5" />
                <span>加入错题本</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Variant Source Banner */}
      {question.variantOfTitle && (
        <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/[0.06] px-3.5 py-2 text-xs text-indigo-900 dark:text-indigo-200">
          <span className="font-bold">同类变式验真</span> · 针对错题「{question.variantOfTitle}」同考点换结构生成（答错或手动收藏将自动持久云同步）
        </div>
      )}

      {/* Question Title & Prompt */}
      <div className="space-y-3">
        <h3 className="text-base font-bold leading-snug text-slate-900 dark:text-slate-100">
          {question.title}
        </h3>

        <div className="cc-prompt-box rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3.5">
          <div className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
            <RichMathText segments={question.promptSegments} />
          </div>
          {question.promptFormulaTex && (
            <div className="mt-3 text-slate-900 dark:text-slate-100">
              <MathFormula tex={question.promptFormulaTex} block fit />
            </div>
          )}
        </div>

        {/* Linked Lab Chips + Pre-Answer 3-Tier Hint Button */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {(linkedFormulas.length > 0 || linkedTricks.length > 0) && (
              <>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-500 dark:text-slate-400">
                  <FlaskConical className="h-3.5 w-3.5 text-indigo-500" />
                  <span>关联：</span>
                </span>
                {linkedFormulas.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onJumpToLabFormula(f.id)}
                    className="rounded-full border border-indigo-500/25 bg-indigo-500/8 px-2.5 py-0.5 font-medium text-indigo-700 transition hover:bg-indigo-500/18 dark:text-indigo-300 cursor-pointer"
                  >
                    公式 · {f.title}
                  </button>
                ))}
                {linkedTricks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={onJumpToLabTrick}
                    className="rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 py-0.5 font-medium text-amber-800 transition hover:bg-amber-500/20 dark:text-amber-300 cursor-pointer"
                  >
                    技巧 · {t.title}
                  </button>
                ))}
              </>
            )}
          </div>

          {!preHint && (
            <button
              type="button"
              disabled={preHintBusy}
              onClick={() => void handleRequestPreHint()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/[0.07] px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-500/15 disabled:opacity-50 dark:text-indigo-300 cursor-pointer"
            >
              {preHintBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Layers className="h-3.5 w-3.5" />
              )}
              <span>{preHintBusy ? '生成三阶提示中…' : '卡住了？向 AI 要三阶提示'}</span>
            </button>
          )}
        </div>

        {/* Pre-Answer 3-Tier Progressive Hint Card */}
        {preHint && (
          <ThreeTierHintCard
            hint={preHint}
            title="AI 做题前 · 三段式提示阶梯"
            initialTier={1}
            onDistill={openDistillWithCandidates}
          />
        )}
      </div>

      {/* ================================================================= */}
      {/* 1. MULTIPLE CHOICE INTERACTION                                    */}
      {/* ================================================================= */}
      {question.type === 'choice' && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {question.options.map((opt, idx) => {
            const isPicked = selectedChoice === idx;
            const isCorrect = idx === question.correctIndex;
            const revealed = selectedChoice !== null;

            let cardStyle =
              'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-emerald-400/70 hover:bg-emerald-500/[0.04]';
            if (revealed) {
              if (isCorrect) {
                cardStyle =
                  'border-emerald-500 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100';
              } else if (isPicked && !isCorrect) {
                cardStyle =
                  'border-rose-500 bg-rose-500/10 text-rose-900 dark:text-rose-100';
              } else {
                cardStyle = 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] opacity-60';
              }
            }

            return (
              <div
                key={opt.label}
                className={`cc-choice cc-option-btn flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${cardStyle} ${
                  revealed ? 'cursor-default' : 'cursor-pointer'
                }`}
              >
                <button
                  type="button"
                  className="cc-choice-action"
                  aria-label={`选项 ${opt.label}${revealed && isCorrect ? '，正确答案' : isPicked ? '，选择错误' : ''}`}
                  aria-describedby={`${choiceId}-${idx}`}
                  disabled={revealed}
                  onClick={() => handleSelectChoice(idx)}
                />
                <span aria-hidden="true"
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold ${
                    revealed && isCorrect
                      ? 'bg-emerald-600 text-white'
                      : revealed && isPicked && !isCorrect
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {revealed && isCorrect ? (
                    <CheckCircle2 aria-label={`${opt.label} 正确答案`} className="size-4" />
                  ) : isPicked ? (
                    <XCircle aria-label={`${opt.label} 选择错误`} className="size-4" />
                  ) : opt.label}
                </span>
                <div id={`${choiceId}-${idx}`} className="min-w-0 flex-1 space-y-1 text-sm leading-relaxed">
                  {opt.segments.length > 0 && <RichMathText segments={opt.segments} />}
                  {opt.formulaTex && (
                    <div className="pt-0.5">
                      <MathFormula tex={opt.formulaTex} fit />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ================================================================= */}
      {/* 2. FILL-IN-THE-BLANK INTERACTION                                  */}
      {/* ================================================================= */}
      {question.type === 'fill' && (
        <div className="space-y-3">
          <MathIdeEditor
            mode="formula"
            value={editorValue}
            onChange={(next) => {
              setEditorValue(next);
              if (fillResult?.reason === 'missing_constant') {
                setFillResult(null);
              }
            }}
            placeholder={
              question.inputPlaceholder ??
              (question.evalSpec?.kind === 'interval'
                ? '输入区间，注意开闭端点，如 (a, b] 或 [a, b)'
                : question.evalSpec?.kind === 'antiderivative'
                  ? '输入原函数表达式，别忘了 +C（支持 fenshu / genhao / ln 等补全）'
                  : question.evalSpec?.kind === 'expression'
                    ? '输入解析式（支持 fenshu / genhao / ln / pi 等补全）'
                    : '输入数值结果（支持分数 a/b、根号 genhao、pi、e 等补全）')
            }
            disabled={aiBusy}
            onSubmitShortcut={handleCheckFill}
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!editorValue.trim() || aiBusy}
                onClick={handleCheckFill}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>提交判定</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPhotoPanel((v) => !v)}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-indigo-400 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-300 cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>{showPhotoPanel ? '收起拍照识图' : '手写拍照识公式'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowSolution((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-300 cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{showSolution ? '隐藏答案与解析' : '直接看标准答案'}</span>
            </button>
          </div>

          {showPhotoPanel && (
            <HandwritingUploader
              aiConfig={aiConfig}
              mode="fill"
              busy={aiBusy}
              onOpenAiSettings={onOpenAiSettings}
              onOcrToEditor={handleOcrToEditor}
            />
          )}

          {ocrNotice && (
            <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/10 px-3.5 py-2 text-xs font-medium text-indigo-800 dark:text-indigo-200">
              {ocrNotice}
            </div>
          )}

          {fillResult && !fillAiResult && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs leading-relaxed ${
                fillResult.matched
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                  : fillResult.reason === 'missing_constant'
                    ? 'border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-200'
                    : 'border-rose-500/35 bg-rose-500/10 text-rose-800 dark:text-rose-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold">
                  {fillResult.matched ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>
                        回答正确！（
                        {fillResult.reason === 'exact' ? '标准匹配' : '本地数学等价验证通过'}）
                      </span>
                    </>
                  ) : fillResult.reason === 'missing_constant' ? (
                    <>
                      <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>{fillResult.hint}</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                      <span>
                        {fillResult.hint ?? '与标准答案不一致，已自动收入错题本。'}
                      </span>
                    </>
                  )}
                </div>

                {!fillResult.matched && fillResult.reason !== 'missing_constant' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={aiBusy}
                      onClick={() => void handleFillAiRecheck()}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/35 bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-500/10 dark:text-indigo-300 cursor-pointer"
                    >
                      {aiBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Sparkles className="h-3 w-3" />
                      )}
                      <span>写法不同？让 AI 复核</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSolution(true)}
                      className="rounded-lg bg-rose-600/15 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-600/25 dark:text-rose-200 cursor-pointer"
                    >
                      查看解析
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {fillAiResult && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs leading-relaxed ${
                fillAiResult.isEquivalent
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100'
                  : 'border-rose-500/35 bg-rose-500/10 text-rose-900 dark:text-rose-100'
              }`}
            >
              <div className="mb-1 flex items-center justify-between gap-2 font-bold">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4" />
                  <span>
                    {fillAiResult.isEquivalent ? 'AI 复核通过（数学等价）' : 'AI 复核未通过'}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    openDistillWithCandidates(
                      splitIntoDistillCandidates(
                        [fillAiResult.feedback, fillAiResult.suggestion]
                          .filter(Boolean)
                          .join('\n'),
                        'AI 复核',
                      ),
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-800 hover:bg-amber-500/25 dark:text-amber-200 cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>蒸馏进错题本</span>
                </button>
              </div>
              <AiMathText text={fillAiResult.feedback} />
              {fillAiResult.suggestion && (
                <div className="mt-1.5 text-[11px] opacity-90">
                  <AiMathText text={`提示：${fillAiResult.suggestion}`} />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 3. WRITTEN FREE-RESPONSE INTERACTION                              */}
      {/* ================================================================= */}
      {question.type === 'written' && (
        <div className="space-y-3.5">
          <MathIdeEditor
            mode="mixed"
            value={editorValue}
            onChange={setEditorValue}
            disabled={aiBusy}
            onSubmitShortcut={() => {
              if (isAiConfigured && editorValue.trim()) {
                void handleWrittenAiGrade();
              }
            }}
          />

          <HandwritingUploader
            aiConfig={aiConfig}
            mode="written"
            busy={aiBusy}
            onOpenAiSettings={onOpenAiSettings}
            onOcrToEditor={handleOcrToEditor}
            onDirectGrade={(imgUrl) => handleWrittenAiGrade(imgUrl)}
          />

          {ocrNotice && (
            <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/10 px-3.5 py-2 text-xs font-medium text-indigo-800 dark:text-indigo-200">
              {ocrNotice}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={aiBusy || !editorValue.trim()}
                onClick={() => void handleWrittenAiGrade()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {aiBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>{isAiConfigured ? '提交文字让 AI 按采分点批改' : '配置 AI 后开启自动批改'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenAiSettings}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs font-medium text-slate-600 hover:border-indigo-400 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-300 cursor-pointer"
              >
                <Settings2 className="h-3.5 w-3.5" />
                <span>
                  {isAiConfigured ? `${preset.name} · ${aiConfig.model}` : 'AI 设置'}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowSolution((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-emerald-600 dark:text-slate-300 dark:hover:text-emerald-400 cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>{showSolution ? '收起采分点解析' : '看分步采分点 / 自评'}</span>
            </button>
          </div>

          {writtenGrade && (
            <div
              className={`space-y-3 rounded-2xl border p-4 ${
                writtenGrade.verdict === 'correct'
                  ? 'border-emerald-500/35 bg-emerald-500/[0.07]'
                  : writtenGrade.verdict === 'partial'
                    ? 'border-amber-500/35 bg-amber-500/[0.07]'
                    : 'border-rose-500/35 bg-rose-500/[0.07]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    AI 采分点批改结果
                  </span>
                </div>
                <span
                  className={`rounded-full px-3 py-0.5 font-mono text-xs font-bold ${
                    writtenGrade.verdict === 'correct'
                      ? 'bg-emerald-600 text-white'
                      : writtenGrade.verdict === 'partial'
                        ? 'bg-amber-600 text-white'
                        : 'bg-rose-600 text-white'
                  }`}
                >
                  {writtenGrade.score} / {writtenGrade.maxScore} 分
                </span>
              </div>

              {writtenGrade.recognizedText && (
                <details className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs">
                  <summary className="cursor-pointer font-semibold text-indigo-700 dark:text-indigo-300">
                    查看 AI 识别出的手写内容（核对是否有误识）
                  </summary>
                  <div className="mt-2 border-t border-[var(--border-subtle)] pt-2 text-slate-700 dark:text-slate-200">
                    <AiMathText text={writtenGrade.recognizedText} />
                  </div>
                </details>
              )}

              <div className="space-y-1.5">
                {writtenGrade.stepReviews.map((step, i) => (
                  <div
                    key={`${step.title}-${i}`}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 font-semibold text-slate-800 dark:text-slate-100">
                      <span>
                        步骤 {i + 1} · {step.title}
                      </span>
                      <span
                        className={`font-mono ${
                          step.earned === step.maxPoints
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : step.earned > 0
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        +{step.earned} / {step.maxPoints} 分
                      </span>
                    </div>
                    <div className="mt-1 text-slate-600 dark:text-slate-300">
                      <AiMathText text={step.comment} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                <AiMathText text={writtenGrade.feedback} />
              </div>

              {writtenGrade.threeTierGuidance && (
                <ThreeTierHintCard
                  hint={writtenGrade.threeTierGuidance}
                  title="AI 扣分纠偏 · 三段式提示阶梯"
                  initialTier={1}
                  onDistill={openDistillWithCandidates}
                />
              )}
            </div>
          )}

          {showSolution && !writtenGrade && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                对照下方采分点自评（无需 AI 也可记录进度与错题本）：
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSelfGrade('correct')}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition cursor-pointer ${
                    selfGradedStatus === 'correct'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-emerald-500/12 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
                  }`}
                >
                  完全掌握 ({question.maxScore}分)
                </button>
                <button
                  type="button"
                  onClick={() => handleSelfGrade('partial')}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition cursor-pointer ${
                    selfGradedStatus === 'partial'
                      ? 'bg-amber-600 text-white'
                      : 'bg-amber-500/12 text-amber-800 hover:bg-amber-500/20 dark:text-amber-300'
                  }`}
                >
                  漏步/小错 (进错题本)
                </button>
                <button
                  type="button"
                  onClick={() => handleSelfGrade('wrong')}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition cursor-pointer ${
                    selfGradedStatus === 'wrong'
                      ? 'bg-rose-600 text-white'
                      : 'bg-rose-500/12 text-rose-700 hover:bg-rose-500/20 dark:text-rose-300'
                  }`}
                >
                  没思路 (进错题本)
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3-Stage Mistake Transition Notice */}
      {stageNotice && (
        <div className="flex items-start gap-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-2.5 text-xs font-semibold text-indigo-800 dark:text-indigo-200">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
          <span>{stageNotice}</span>
        </div>
      )}

      {/* Distill Saved Toast */}
      {distillSavedToast && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/12 px-3.5 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>{distillSavedToast}</span>
        </div>
      )}

      {/* AI Error Banner */}
      {aiError && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{aiError}</span>
        </div>
      )}

      {/* ================================================================= */}
      {/* OFFICIAL SOLUTION & RUBRIC PANEL                                  */}
      {/* ================================================================= */}
      {showSolution && (
        <div className="space-y-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.04] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
              <BookOpen className="h-4 w-4" />
              <span>标准答案与详尽解析</span>
            </span>
            {question.type === 'fill' && (
              <span className="rounded-md bg-emerald-600/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
                标准答案
              </span>
            )}
          </div>

          {question.type === 'fill' && (
            <div className="rounded-xl border border-emerald-500/20 bg-[var(--bg-surface)] px-3.5 py-2.5 text-slate-900 dark:text-slate-100">
              <MathFormula tex={question.answerTex} block fit />
            </div>
          )}

          {question.type === 'written' && (
            <div className="space-y-2">
              {question.rubric.map((step, idx) => (
                <div
                  key={`${step.title}-${idx}`}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                    <span>
                      采分点 {idx + 1}：{step.title}
                    </span>
                    <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                      {step.points} 分
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    <RichMathText segments={step.description} />
                  </div>
                  {step.keyFormulaTex && (
                    <div className="mt-2 rounded-lg bg-[var(--bg-canvas)] px-3 py-1.5 text-slate-900 dark:text-slate-100">
                      <MathFormula tex={step.keyFormulaTex} block fit />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
            <RichMathText segments={question.solutionSegments} />
          </div>
          {question.solutionFormulaTex && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-slate-900 dark:text-slate-100">
              <MathFormula tex={question.solutionFormulaTex} block fit />
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* PER-QUESTION 3-TIER AI FOLLOW-UP Q&A + DISTILLATION               */}
      {/* ================================================================= */}
      {(showSolution || preHint || hasSubmittedThisTurn) && (
        <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
              <MessageSquare className="h-3.5 w-3.5 text-indigo-500" />
              <span>向 AI 助教追问（默认按三段式阶梯回复，支持选句蒸馏进错题本）</span>
            </div>
            {!isAiConfigured && (
              <button
                type="button"
                onClick={onOpenAiSettings}
                className="text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
              >
                去配置 AI Key →
              </button>
            )}
          </div>

          {chatItems.length > 0 && (
            <div className="space-y-2.5">
              {chatItems.map((turn, idx) =>
                turn.role === 'user' ? (
                  <div
                    key={idx}
                    className="ml-6 rounded-xl bg-indigo-600/10 px-3 py-2 text-xs leading-relaxed text-slate-800 dark:text-slate-100"
                  >
                    <AiMathText text={turn.content} />
                  </div>
                ) : turn.threeTier ? (
                  <div key={idx} className="mr-1">
                    <ThreeTierHintCard
                      hint={turn.threeTier}
                      title="AI 助教追问回复 · 三段式阶梯"
                      initialTier={1}
                      onDistill={openDistillWithCandidates}
                    />
                  </div>
                ) : (
                  <div
                    key={idx}
                    className="mr-4 space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200"
                  >
                    <AiMathText text={turn.content} />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          openDistillWithCandidates(
                            splitIntoDistillCandidates(turn.content, 'AI 回复'),
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-md bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold text-amber-800 hover:bg-amber-500/20 dark:text-amber-200 cursor-pointer"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>蒸馏进错题本</span>
                      </button>
                    </div>
                  </div>
                ),
              )}
            </div>
          )}

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={followUpInput}
              disabled={followUpBusy}
              onChange={(e) => setFollowUpInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleFollowUp();
                }
              }}
              placeholder="例如：为什么这步不能直接等价无穷小代换？端点 x=-1 怎么判？"
              className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:text-slate-100"
            />
            <button
              type="button"
              disabled={followUpBusy || !followUpInput.trim()}
              onClick={() => void handleFollowUp()}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
            >
              {followUpBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>追问</span>
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MISTAKE NOTEBOOK REFLECTION + DISTILLED INSIGHTS + VARIANT CTA    */}
      {/* ================================================================= */}
      {showMistakePanel && (
        <MistakeReflectionInline
          question={question}
          record={record}
          noteDraft={noteDraft}
          variantBusy={variantBusy}
          onChangeNoteDraft={setNoteDraft}
          onToggleReasonTag={toggleReasonTag}
          onUpdateMistakeMeta={onUpdateMistakeMeta}
          onRemoveDistilledInsight={onRemoveDistilledInsight}
          onGenerateVariant={onGenerateVariant}
        />
      )}

      {/* Next Question Bar */}
      {onNextQuestion && (
        <div className="flex justify-end border-t border-[var(--border-subtle)] pt-3">
          <button
            type="button"
            onClick={onNextQuestion}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200 cursor-pointer"
          >
            <span>下一题 →</span>
          </button>
        </div>
      )}

      <DistillModal
        open={distillOpen}
        candidates={distillCandidates}
        onClose={() => setDistillOpen(false)}
        onConfirm={handleConfirmDistill}
      />
    </div>
  );
}

interface MistakeReflectionInlineProps {
  question: PracticeQuestion;
  record?: PracticeQuestionRecord;
  noteDraft: string;
  variantBusy: boolean;
  onChangeNoteDraft: (val: string) => void;
  onToggleReasonTag: (tag: MistakeReasonTag) => void;
  onUpdateMistakeMeta: PracticeQuestionCardProps['onUpdateMistakeMeta'];
  onRemoveDistilledInsight: (questionId: string, insightId: string) => void;
  onGenerateVariant?: (question: PracticeQuestion, record?: PracticeQuestionRecord) => void;
}

function MistakeReflectionInline({
  question,
  record,
  noteDraft,
  variantBusy,
  onChangeNoteDraft,
  onToggleReasonTag,
  onUpdateMistakeMeta,
  onRemoveDistilledInsight,
  onGenerateVariant,
}: MistakeReflectionInlineProps) {
  const [expanded, setExpanded] = useState(true);
  const selectedTags = record?.reasonTags ?? [];
  const insights = record?.distilledInsights ?? [];
  const stage = getEffectiveMistakeStage(record);

  const stageLabel =
    stage === 'mastered'
      ? '间隔复测通过 · 彻底掌握'
      : stage === 'first_pass'
        ? isMistakeReviewDue(record)
          ? '已到期 · 待复测验证'
          : '初次做对 · 冷却中'
        : '未解决';

  return (
    <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-3.5">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-left text-xs font-bold text-amber-900 dark:text-amber-200 cursor-pointer"
      >
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <Tag className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
          <span>错题复盘卡（{stageLabel}）</span>
          {insights.length > 0 && (
            <span className="rounded-full bg-amber-500/20 px-2 py-0.2 text-[10px]">
              {insights.length} 条 AI 金句
            </span>
          )}
        </span>
        {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>

      {expanded && (
        <div className="mt-2.5 space-y-2.5">
          {/* Distilled AI Insights */}
          {insights.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-amber-500/25 bg-[var(--bg-surface)] p-2.5">
              <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                ✨ 从 AI 追问中蒸馏的顿悟金句
              </p>
              {insights.map((ins) => (
                <div
                  key={ins.id}
                  className="flex items-start justify-between gap-2 rounded-lg bg-amber-500/[0.07] px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200"
                >
                  <div className="min-w-0 flex-1">
                    {ins.tierLabel && (
                      <span className="mr-1.5 rounded bg-indigo-500/15 px-1.5 py-0.2 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                        {ins.tierLabel}
                      </span>
                    )}
                    <AiMathText text={ins.text} />
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveDistilledInsight(question.id, ins.id)}
                    title="移除该金句"
                    className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              错因标记：
            </span>
            {MISTAKE_REASON_OPTIONS.map((opt) => {
              const active = selectedTags.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onToggleReasonTag(opt.id)}
                  title={opt.hint}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
                    active
                      ? 'border-amber-600 bg-amber-600 text-white'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-slate-600 hover:border-amber-400 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <textarea
            rows={2}
            value={noteDraft}
            onChange={(e) => {
              onChangeNoteDraft(e.target.value);
              onUpdateMistakeMeta(question.id, { note: e.target.value });
            }}
            placeholder="记一句下次绝对不再踩坑的提醒（或从上方 AI 追问里一键蒸馏金句）…"
            className="w-full resize-y rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-slate-800 outline-none focus:border-amber-500 dark:text-slate-100"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            {onGenerateVariant ? (
              <button
                type="button"
                disabled={variantBusy}
                onClick={() => onGenerateVariant(question, record)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 font-semibold text-white shadow-2xs transition hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
              >
                {variantBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wand2 className="h-3.5 w-3.5" />
                )}
                <span>{variantBusy ? 'AI 生成变式题中…' : 'AI 一键生成同类变式题'}</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex flex-wrap items-center gap-2">
              {record?.inMistakeBook && stage !== 'mastered' && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateMistakeMeta(question.id, { mistakeStage: 'mastered' })
                  }
                  className="rounded-lg bg-emerald-600/15 px-2.5 py-1 font-semibold text-emerald-700 hover:bg-emerald-600/25 dark:text-emerald-300 cursor-pointer"
                >
                  手动标记已掌握
                </button>
              )}
              {record?.inMistakeBook && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateMistakeMeta(question.id, {
                      inMistakeBook: false,
                      mistakeStage: 'pending',
                    })
                  }
                  className="rounded-lg px-2 py-1 font-medium text-slate-500 hover:bg-rose-500/10 hover:text-rose-600 dark:text-slate-400 cursor-pointer"
                >
                  移出错题本
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
