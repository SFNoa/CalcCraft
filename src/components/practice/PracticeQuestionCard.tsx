import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  FlaskConical,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
  Settings2,
  Sparkles,
  Tag,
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
  getPracticeChapterMeta,
  MISTAKE_REASON_OPTIONS,
  type MistakeReasonTag,
  type PracticeQuestion,
  type PracticeQuestionRecord,
} from '../../types/practice';
import {
  askPracticeFollowUp,
  evaluateFillAnswerWithAi,
  gradeWrittenAnswerWithAi,
  ocrHandwritingToMath,
  type FillAiCheckResult,
  type WrittenAiGradeResult,
} from '../../utils/aiJudge';
import { checkFillAnswer, type FillCheckResult } from '../../utils/mathEquivalence';
import { AiMathText } from '../common/AiMathText';
import { MathFormula } from '../common/MathFormula';
import { RichMathText } from '../common/RichMathText';
import { HandwritingUploader } from './HandwritingUploader';
import { MathIdeEditor } from './MathIdeEditor';

interface PracticeQuestionCardProps {
  question: PracticeQuestion;
  record?: PracticeQuestionRecord;
  aiConfig: AiConfig;
  isAiConfigured: boolean;
  onOpenAiSettings: () => void;
  onRecordAttempt: (
    questionId: string,
    outcome: {
      status: 'correct' | 'partial' | 'wrong';
      score?: number;
      maxScore?: number;
      answerText?: string;
      feedback?: string;
    },
  ) => void;
  onToggleBookmark: (questionId: string) => void;
  onUpdateMistakeMeta: (
    questionId: string,
    patch: {
      reasonTags?: MistakeReasonTag[];
      note?: string;
      inMistakeBook?: boolean;
      mistakeResolved?: boolean;
    },
  ) => void;
  onJumpToLabFormula: () => void;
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
    badgeClass:
      'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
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
  aiConfig,
  isAiConfigured,
  onOpenAiSettings,
  onRecordAttempt,
  onToggleBookmark,
  onUpdateMistakeMeta,
  onJumpToLabFormula,
  onJumpToLabTrick,
  onNextQuestion,
}: PracticeQuestionCardProps) {
  const chapterMeta = getPracticeChapterMeta(question.chapter);
  const diffMeta = DIFFICULTY_META[question.difficulty];
  const preset = getPresetById(aiConfig.presetId);

  // Choice state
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

  // AI loading / error / follow-up state
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [ocrNotice, setOcrNotice] = useState<string | null>(null);
  const [chatHistory, setChatHistory] = useState<AiChatTurn[]>([]);
  const [followUpInput, setFollowUpInput] = useState('');
  const [followUpBusy, setFollowUpBusy] = useState(false);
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

  const isActiveMistake = Boolean(record?.inMistakeBook && !record?.mistakeResolved);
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

  const handleResetTurn = () => {
    abortRef.current?.abort();
    setSelectedChoice(null);
    setEditorValue('');
    setFillResult(null);
    setFillAiResult(null);
    setWrittenGrade(null);
    setSelfGradedStatus(null);
    setShowSolution(false);
    setAiError(null);
    setOcrNotice(null);
  };

  // --- Choice submit ---
  const handleSelectChoice = (idx: number) => {
    if (question.type !== 'choice' || selectedChoice !== null) return;
    setSelectedChoice(idx);
    setShowSolution(true);
    const isCorrect = idx === question.correctIndex;
    onRecordAttempt(question.id, {
      status: isCorrect ? 'correct' : 'wrong',
      answerText: question.options[idx].label,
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
      onRecordAttempt(question.id, {
        status: 'correct',
        answerText: trimmed,
      });
    } else if (res.reason !== 'missing_constant') {
      // Auto-record wrong attempt; if only missing +C let user fix or reveal
      onRecordAttempt(question.id, {
        status: 'wrong',
        answerText: trimmed,
        feedback: res.hint,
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
      onRecordAttempt(question.id, {
        status: res.isEquivalent ? 'correct' : 'wrong',
        answerText: trimmed,
        feedback: res.feedback,
      });
      setChatHistory((prev) => [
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
      onRecordAttempt(question.id, {
        status: result.verdict,
        score: result.score,
        maxScore: result.maxScore,
        answerText: result.recognizedText ?? textAnswer,
        feedback: result.feedback,
      });
      setChatHistory((prev) => [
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
    });
  };

  // --- Per-question follow-up Q&A ---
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
      const reply = await askPracticeFollowUp(
        aiConfig,
        question,
        chatHistory,
        q,
        controller.signal,
      );
      setChatHistory((prev) => [
        ...prev,
        { role: 'user', content: q },
        { role: 'assistant', content: reply },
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
          {record && record.attempts > 0 && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              已练 {record.attempts} 次
              {record.bestScore !== undefined && record.maxScore !== undefined
                ? ` · 最高 ${record.bestScore}/${record.maxScore}`
                : ''}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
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
            onClick={() => onToggleBookmark(question.id)}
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

        {/* Linked Intuition Lab Formula / Trick Chips */}
        {(linkedFormulas.length > 0 || linkedTricks.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-500 dark:text-slate-400">
              <FlaskConical className="h-3.5 w-3.5 text-indigo-500" />
              <span>关联实验室：</span>
            </span>
            {linkedFormulas.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={onJumpToLabFormula}
                className="rounded-full border border-indigo-500/25 bg-indigo-500/8 px-2.5 py-0.5 font-medium text-indigo-700 transition hover:bg-indigo-500/18 dark:text-indigo-300 cursor-pointer"
                title="点击前往直觉实验室 · 公式道场复习"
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
                title="点击前往直觉实验室 · 秒杀技巧库复习"
              >
                技巧 · {t.title}
              </button>
            ))}
          </div>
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
              <button
                key={opt.label}
                type="button"
                disabled={revealed}
                onClick={() => handleSelectChoice(idx)}
                className={`cc-option-btn flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${cardStyle} ${
                  revealed ? 'cursor-default' : 'cursor-pointer'
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold ${
                    revealed && isCorrect
                      ? 'bg-emerald-600 text-white'
                      : revealed && isPicked && !isCorrect
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </span>
                <div className="min-w-0 flex-1 space-y-1 text-sm leading-relaxed">
                  {opt.segments.length > 0 && <RichMathText segments={opt.segments} />}
                  {opt.formulaTex && (
                    <div className="pt-0.5">
                      <MathFormula tex={opt.formulaTex} fit />
                    </div>
                  )}
                </div>
                {revealed && isCorrect && (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                )}
                {revealed && isPicked && !isCorrect && (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                )}
              </button>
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
            placeholder={question.inputPlaceholder}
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

          {/* Local Fill Result Feedback */}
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

          {/* AI Recheck Feedback for Fill */}
          {fillAiResult && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs leading-relaxed ${
                fillAiResult.isEquivalent
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100'
                  : 'border-rose-500/35 bg-rose-500/10 text-rose-900 dark:text-rose-100'
              }`}
            >
              <div className="mb-1 flex items-center gap-1.5 font-bold">
                <Sparkles className="h-4 w-4" />
                <span>
                  {fillAiResult.isEquivalent ? 'AI 复核通过（数学等价）' : 'AI 复核未通过'}
                </span>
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

          {/* Written AI Grading Report */}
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
                {writtenGrade.suggestion && (
                  <div className="mt-1.5 rounded-lg bg-[var(--bg-surface)] px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
                    <AiMathText text={`改进建议：${writtenGrade.suggestion}`} />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* No-AI / Manual Self-Grading Fallback */}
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
      {/* PER-QUESTION AI FOLLOW-UP Q&A                                     */}
      {/* ================================================================= */}
      {showSolution && isAiConfigured && (
        <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
            <MessageSquare className="h-3.5 w-3.5 text-indigo-500" />
            <span>对解析有疑问？直接向 AI 助教追问</span>
          </div>

          {chatHistory.length > 0 && (
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {chatHistory.map((turn, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl px-3 py-2 text-xs leading-relaxed ${
                    turn.role === 'user'
                      ? 'ml-6 bg-indigo-600/10 text-slate-800 dark:text-slate-100'
                      : 'mr-4 border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <AiMathText text={turn.content} />
                </div>
              ))}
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
              placeholder="例如：这一步为什么能换元？端点 x=1 为什么收敛？"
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
      {/* MISTAKE NOTEBOOK REFLECTION PANEL                                 */}
      {/* ================================================================= */}
      {showMistakePanel && (
        <MistakeReflectionInline
          questionId={question.id}
          record={record}
          noteDraft={noteDraft}
          onChangeNoteDraft={setNoteDraft}
          onToggleReasonTag={toggleReasonTag}
          onUpdateMistakeMeta={onUpdateMistakeMeta}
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
    </div>
  );
}

interface MistakeReflectionInlineProps {
  questionId: string;
  record?: PracticeQuestionRecord;
  noteDraft: string;
  onChangeNoteDraft: (val: string) => void;
  onToggleReasonTag: (tag: MistakeReasonTag) => void;
  onUpdateMistakeMeta: PracticeQuestionCardProps['onUpdateMistakeMeta'];
}

function MistakeReflectionInline({
  questionId,
  record,
  noteDraft,
  onChangeNoteDraft,
  onToggleReasonTag,
  onUpdateMistakeMeta,
}: MistakeReflectionInlineProps) {
  const [expanded, setExpanded] = useState(true);
  const selectedTags = record?.reasonTags ?? [];

  return (
    <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-3.5">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-left text-xs font-bold text-amber-900 dark:text-amber-200 cursor-pointer"
      >
        <span className="inline-flex items-center gap-1.5">
          <Tag className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
          <span>
            错题复盘卡（自动云同步）
            {record?.mistakeResolved ? ' · 已攻克' : ''}
          </span>
        </span>
        {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>

      {expanded && (
        <div className="mt-2.5 space-y-2.5">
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
              onUpdateMistakeMeta(questionId, { note: e.target.value });
            }}
            placeholder="记一句下次绝对不再踩坑的提醒（如：端点 x=-1 处变成交错调和级数收敛，别漏闭括号）…"
            className="w-full resize-y rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-slate-800 outline-none focus:border-amber-500 dark:text-slate-100"
          />

          <div className="flex flex-wrap items-center justify-end gap-2 text-[11px]">
            {record?.inMistakeBook && !record.mistakeResolved && (
              <button
                type="button"
                onClick={() =>
                  onUpdateMistakeMeta(questionId, { mistakeResolved: true })
                }
                className="rounded-lg bg-emerald-600/15 px-2.5 py-1 font-semibold text-emerald-700 hover:bg-emerald-600/25 dark:text-emerald-300 cursor-pointer"
              >
                标记为已攻克
              </button>
            )}
            {record?.inMistakeBook && (
              <button
                type="button"
                onClick={() =>
                  onUpdateMistakeMeta(questionId, {
                    inMistakeBook: false,
                    mistakeResolved: false,
                  })
                }
                className="rounded-lg px-2 py-1 font-medium text-slate-500 hover:bg-rose-500/10 hover:text-rose-600 dark:text-slate-400 cursor-pointer"
              >
                移出错题本
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
