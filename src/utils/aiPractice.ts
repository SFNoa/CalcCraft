import { EXAM_TRICKS } from '../data/examTricks';
import { FINAL_EXAM_PROBLEMS } from '../data/finalExamProblems';
import { FORMULAS } from '../data/formulas';
import type { AiChatTurn, AiConfig } from '../types/ai';
import {
  getEffectiveMistakeStage,
  getPracticeChapterMeta,
  MISTAKE_REASON_OPTIONS,
  PRACTICE_CHAPTERS,
  type FillEvalSpec,
  type PracticeChapterId,
  type PracticeChoiceOption,
  type PracticeDifficulty,
  type PracticeQuestion,
  type PracticeQuestionRecord,
  type PracticeQuestionType,
  type ThreeTierHint,
  type WrittenRubricStep,
} from '../types/practice';
import type { CalcCraftStorage } from '../types/storage';
import {
  callChatCompletion,
  parseLooseJsonObject,
  segmentsToPromptText,
} from './aiJudge';
import { parseMixedMathToSegments } from './parseAiMath';
import { stripOuterMathDelimiters, validateTexExpression } from './validateTex';
import { isMasteredFormula, isWeakFormula } from './weightedPicker';

const VALID_FORMULA_ID_SET = new Set<string>(FORMULAS.map((f) => f.id));
const VALID_TRICK_ID_SET = new Set<string>(EXAM_TRICKS.map((t) => t.id));
const VALID_CHAPTER_SET = new Set<string>(PRACTICE_CHAPTERS.map((c) => c.id));

function cleanStandaloneTex(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const { cleaned } = stripOuterMathDelimiters(trimmed);
  if (!cleaned) return undefined;
  if (validateTexExpression(cleaned, true).ok || validateTexExpression(cleaned, false).ok) {
    return cleaned;
  }
  return undefined;
}

function parseThreeTierFromObject(
  parsed: Record<string, unknown>,
  fallbackText: string,
): ThreeTierHint {
  const tier1 =
    typeof parsed.tier1Idea === 'string' && parsed.tier1Idea.trim()
      ? parsed.tier1Idea.trim()
      : '先识别题干核心结构与考点信号，思考该用哪种核心工具切入。';
  const tier2 =
    typeof parsed.tier2KeySteps === 'string' && parsed.tier2KeySteps.trim()
      ? parsed.tier2KeySteps.trim()
      : fallbackText || '写出最关键的变形或代入步骤，注意符号与定义域条件。';
  const tier3 =
    typeof parsed.tier3FullAndCause === 'string' && parsed.tier3FullAndCause.trim()
      ? parsed.tier3FullAndCause.trim()
      : fallbackText || tier2;

  return {
    tier1Idea: tier1,
    tier2KeySteps: tier2,
    tier3FullAndCause: tier3,
  };
}

/**
 * Generates a 3-tier progressive hint ladder BEFORE the learner reveals the solution
 * (single LLM call -> instant 0ms tier-by-tier unlock in UI).
 */
export async function getPracticeThreeTierHint(
  config: AiConfig,
  question: PracticeQuestion,
  signal?: AbortSignal,
): Promise<ThreeTierHint> {
  const systemPrompt = [
    '你是「CalcCraft 高数刷题练兵场」的 1 对 1 高等数学助教，请用第二人称「你」为学习者生成「三段式渐进提示阶梯」：',
    '- tier1Idea（一阶 · 破题思路）：只点破题型信号词、核心切入方向与应该调用的定理/公式名称（1~2 句，严禁直接剧透最终答案）。',
    '- tier2KeySteps（二阶 · 关键 1~2 步）：给出最核心的 1~2 步数学变形、换元、求导或审敛关键式（公式用 $...$ 包裹，仍留最后一步让学习者自己算）。',
    '- tier3FullAndCause（三阶 · 完整展开与归因）：完整展开推导并算出最终结果，同时剖析「为什么要这么做」以及考场最易踩的坑与归因。',
    '输出要求：严格只输出一个合法 JSON 对象（JSON 字符串内 LaTeX 反斜杠请双写如 \\\\frac{1}{2}）：',
    '{"tier1Idea":"...","tier2KeySteps":"...","tier3FullAndCause":"..."}',
  ].join('\n');

  const userPrompt = [
    `【题目】${question.title}（${question.section} ${question.sectionTitle}）`,
    `【题干】${segmentsToPromptText(question.promptSegments)} ${question.promptFormulaTex ? `$$${question.promptFormulaTex}$$` : ''}`,
    `【参考解析（仅供你把控数学严谨性）】${segmentsToPromptText(question.solutionSegments)} ${question.solutionFormulaTex ? `$$${question.solutionFormulaTex}$$` : ''}`,
    '请严格只输出 JSON 对象。',
  ].join('\n');

  const raw = await callChatCompletion(
    config,
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    { maxTokens: 1100, temperature: 0.25, signal },
  );

  const parsed = parseLooseJsonObject(raw);
  return parseThreeTierFromObject(parsed, '');
}

/**
 * Follow-up AI tutor response structured as a 3-tier progressive hint ladder,
 * preserving full per-question multi-turn chat context.
 */
export async function askPracticeFollowUpThreeTier(
  config: AiConfig,
  question: PracticeQuestion,
  history: readonly AiChatTurn[],
  userQuestion: string,
  signal?: AbortSignal,
): Promise<ThreeTierHint> {
  const systemPrompt = [
    '你是「CalcCraft 高数刷题练兵场」的 1 对 1 高等数学助教，请用第二人称「你」承接当前习题的对话上下文，并以「三段式提示阶梯」回答学习者的追问：',
    '- tier1Idea（一阶 · 破题思路）：1~2 句直击问题本质的核心直觉与思路点拨；',
    '- tier2KeySteps（二阶 · 关键 1~2 步）：给出解开这个疑问最关键的 1~2 步推导或反例/特例验证；',
    '- tier3FullAndCause（三阶 · 完整展开与归因）：彻底展开完整推理过程，并归因总结以后遇到同类结构如何一眼看穿、避免踩坑。',
    '所有数学公式必须用 $...$（行内）或 $$...$$（独立行）规范书写。',
    '输出要求：严格只输出一个合法 JSON 对象（JSON 字符串内 LaTeX 反斜杠请双写如 \\\\frac{1}{2}）：',
    '{"tier1Idea":"...","tier2KeySteps":"...","tier3FullAndCause":"..."}',
    '',
    `【当前题目】${question.title}（${question.section} ${question.sectionTitle}）`,
    `【题干】${segmentsToPromptText(question.promptSegments)} ${question.promptFormulaTex ? `$$${question.promptFormulaTex}$$` : ''}`,
    `【参考解析】${segmentsToPromptText(question.solutionSegments)} ${question.solutionFormulaTex ? `$$${question.solutionFormulaTex}$$` : ''}`,
  ].join('\n');

  const recentHistory = history.slice(-14);
  const raw = await callChatCompletion(
    config,
    [
      { role: 'system', content: systemPrompt },
      ...recentHistory.map((turn) => ({ role: turn.role, content: turn.content })),
      {
        role: 'user',
        content: `【我的追问】${userQuestion.trim()}\n请按三段式结构严格只输出 JSON 对象。`,
      },
    ],
    { maxTokens: 1200, temperature: 0.28, signal },
  );

  const parsed = parseLooseJsonObject(raw);
  return parseThreeTierFromObject(parsed, '');
}

export interface TargetedContextSources {
  includePracticeMistakes: boolean;
  includeLabWeak: boolean;
  includeExamMistakes: boolean;
}

export interface TargetedContextSummary {
  promptContext: string;
  practiceMistakeCount: number;
  labWeakCount: number;
  examMistakeCount: number;
  totalSignals: number;
  involvedChapters: PracticeChapterId[];
}

export interface ExistingAvoidanceSummary {
  count: number;
  promptBlock: string;
}

const QUESTION_TYPE_SHORT: Record<PracticeQuestionType, string> = {
  choice: '选',
  fill: '填',
  written: '答',
};

function formatQuestionFingerprint(q: PracticeQuestion): string {
  const typeTag = QUESTION_TYPE_SHORT[q.type];
  const rawPrompt = segmentsToPromptText(q.promptSegments).replace(/\s+/g, ' ').trim();
  const coreSnippet = q.promptFormulaTex
    ? q.promptFormulaTex.replace(/\s+/g, ' ').trim().slice(0, 96)
    : rawPrompt.slice(0, 64);
  const titleClean = q.title.replace(/\s+/g, ' ').trim();
  const suffix = coreSnippet ? ` | ${coreSnippet}` : '';
  return `- [${q.section} ${typeTag}] ${titleClean}${suffix}`;
}

/**
 * Builds a compact, token-efficient deduplication catalog from existing built-in,
 * saved-AI, and current-session AI questions so the LLM avoids repeating or
 * trivially re-parameterizing already-present problems.
 */
export function buildExistingQuestionsAvoidanceList(
  existingQuestions: readonly PracticeQuestion[],
  options: {
    mode: 'topic' | 'targeted' | 'variant';
    chapter?: PracticeChapterId;
    section?: string;
    excludeId?: string;
    priorityChapters?: readonly PracticeChapterId[];
    maxItems?: number;
  },
): ExistingAvoidanceSummary {
  const uniqueMap = new Map<string, PracticeQuestion>();
  for (const q of existingQuestions) {
    if (options.excludeId && q.id === options.excludeId) continue;
    if (!uniqueMap.has(q.id)) {
      uniqueMap.set(q.id, q);
    }
  }
  const pool = Array.from(uniqueMap.values());
  const priorityChapterSet = new Set<PracticeChapterId>(options.priorityChapters ?? []);

  let filtered: PracticeQuestion[];
  if (options.mode === 'topic' && options.chapter) {
    filtered = pool.filter((q) => q.chapter === options.chapter);
  } else if (options.mode === 'variant' && options.chapter) {
    filtered = pool.filter(
      (q) =>
        q.chapter === options.chapter ||
        (options.excludeId !== undefined && q.variantOfId === options.excludeId),
    );
  } else {
    filtered = pool;
  }

  const scoreQuestion = (q: PracticeQuestion): number => {
    let score = 0;
    if (options.excludeId && q.variantOfId === options.excludeId) score += 100;
    if (options.section && q.section === options.section) score += 40;
    if (options.chapter && q.chapter === options.chapter) score += 20;
    if (priorityChapterSet.has(q.chapter)) score += 25;
    if (q.isAiGenerated) score += 15;
    return score;
  };

  const maxItems =
    options.maxItems ??
    (options.mode === 'targeted' ? 70 : options.mode === 'variant' ? 35 : 45);

  const selected = filtered
    .slice()
    .sort((a, b) => {
      const diff = scoreQuestion(b) - scoreQuestion(a);
      if (diff !== 0) return diff;
      return (b.createdAt ?? 0) - (a.createdAt ?? 0);
    })
    .slice(0, maxItems);

  if (selected.length === 0) {
    return { count: 0, promptBlock: '' };
  }

  const lines = selected.map(formatQuestionFingerprint);
  return {
    count: selected.length,
    promptBlock: [
      `【已有题库去重清单（共 ${selected.length} 题，严禁与下列任何题目重复、结构雷同或仅改常数照搬）】`,
      ...lines,
    ].join('\n'),
  };
}

/**
 * Aggregates real mistake context across selected workspaces so AI can author
 * hyper-targeted remedial calculus questions.
 */
export function buildTargetedMistakeContext(
  storage: CalcCraftStorage,
  allPracticeQuestions: readonly PracticeQuestion[],
  sources: TargetedContextSources,
): TargetedContextSummary {
  const sections: string[] = [];
  let practiceMistakeCount = 0;
  let labWeakCount = 0;
  let examMistakeCount = 0;

  const involvedChapterSet = new Set<PracticeChapterId>();

  // 1. Practice Mistake Notebook (prioritize pending & first_pass, include reason tags + notes + distilled insights)
  if (sources.includePracticeMistakes) {
    const qById = new Map(allPracticeQuestions.map((q) => [q.id, q]));
    const activeMistakes = Object.entries(storage.practice.records)
      .filter(([, rec]) => rec.inMistakeBook && getEffectiveMistakeStage(rec) !== 'mastered')
      .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
      .slice(0, 8);

    practiceMistakeCount = activeMistakes.length;
    if (activeMistakes.length > 0) {
      const lines = activeMistakes.map(([id, rec], i) => {
        const q = qById.get(id);
        if (q) involvedChapterSet.add(q.chapter);
        const reasons = rec.reasonTags
          .map((t) => MISTAKE_REASON_OPTIONS.find((r) => r.id === t)?.label ?? t)
          .join('/');
        const insights = (rec.distilledInsights ?? [])
          .slice(0, 2)
          .map((ins) => ins.text)
          .join('；');
        return `${i + 1}. [${q ? `${q.section} ${q.title}` : id}] 踩坑${rec.mistakeCount}次${reasons ? ` · 错因:${reasons}` : ''}${rec.note ? ` · 笔记:${rec.note}` : ''}${insights ? ` · 顿悟:${insights}` : ''}`;
      });
      sections.push(`【刷题练兵场 · 错题本待攻克项】\n${lines.join('\n')}`);
    }
  }

  // 2. Intuition Lab Weak Formulas & Weak Exam Tricks
  if (sources.includeLabWeak) {
    const weakFormulas = FORMULAS.filter((f) => {
      const p = storage.drill.items[f.id];
      return p && p.attempts > 0 && (isWeakFormula(p) || !isMasteredFormula(p));
    }).slice(0, 8);

    const weakTricks = EXAM_TRICKS.filter((t) => {
      const p = storage.trigger.trickItems[t.id];
      return p && p.attempts > 0 && (isWeakFormula(p) || !isMasteredFormula(p));
    }).slice(0, 6);

    labWeakCount = weakFormulas.length + weakTricks.length;
    if (labWeakCount > 0) {
      const fLines = weakFormulas.map(
        (f) => `- 公式「${f.title}」(${f.id})：$${f.promptTex}$ → $${f.answerTex}$`,
      );
      const tLines = weakTricks.map((t) => `- 技巧「${t.title}」(${t.id})：${t.trickTopic ?? ''}`);
      sections.push(`【直觉实验室 · 薄弱公式与秒杀技巧】\n${[...fLines, ...tLines].join('\n')}`);
    }
  }

  // 3. Final Exam Arena non-perfect problems
  if (sources.includeExamMistakes) {
    const weakExams = FINAL_EXAM_PROBLEMS.filter((p) => {
      const r = storage.exam.records[p.id];
      return r && (r.bestMistakes > 0 || r.bestScore < r.maxScore);
    }).slice(0, 5);

    examMistakeCount = weakExams.length;
    if (weakExams.length > 0) {
      const eLines = weakExams.map((p) => {
        const r = storage.exam.records[p.id];
        return `- 期末大题「${p.title}」(${p.examTag})：最高 ${r.bestScore}/${r.maxScore} 分，最少踩坑 ${r.bestMistakes} 次`;
      });
      sections.push(`【期末实战演练 · 失分/踩坑大题】\n${eLines.join('\n')}`);
    }
  }

  return {
    promptContext: sections.join('\n\n'),
    practiceMistakeCount,
    labWeakCount,
    examMistakeCount,
    totalSignals: practiceMistakeCount + labWeakCount + examMistakeCount,
    involvedChapters: Array.from(involvedChapterSet),
  };
}

/**
 * Strictly parses and sanitizes a single LLM-generated question JSON object into
 * a valid, KaTeX-safe `PracticeQuestion`.
 */
export function sanitizeGeneratedQuestion(
  raw: unknown,
  meta: {
    aiSource: 'topic' | 'targeted' | 'variant';
    fallbackChapter: PracticeChapterId;
    fallbackSection?: string;
    fallbackDifficulty?: PracticeDifficulty;
    variantOf?: { id: string; title: string };
  },
  index = 0,
): PracticeQuestion | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const chapter: PracticeChapterId = VALID_CHAPTER_SET.has(String(obj.chapter))
    ? (obj.chapter as PracticeChapterId)
    : meta.fallbackChapter;
  const chMeta = getPracticeChapterMeta(chapter);
  const rawSection = typeof obj.section === 'string' ? obj.section.trim() : '';
  const matchedSection =
    chMeta.sections.find((s) => s.id === rawSection) ??
    chMeta.sections.find((s) => s.id === meta.fallbackSection) ??
    chMeta.sections[0];

  const type: PracticeQuestionType =
    obj.type === 'choice' || obj.type === 'fill' || obj.type === 'written'
      ? obj.type
      : 'choice';
  const difficulty: PracticeDifficulty =
    obj.difficulty === 'basic' || obj.difficulty === 'standard' || obj.difficulty === 'challenge'
      ? obj.difficulty
      : meta.fallbackDifficulty ?? 'standard';

  const title =
    typeof obj.title === 'string' && obj.title.trim()
      ? obj.title.trim().slice(0, 64)
      : `${chMeta.shortTitle} · AI 命题`;
  const promptText = typeof obj.prompt === 'string' ? obj.prompt.trim() : '';
  const promptFormulaTex = cleanStandaloneTex(obj.promptFormulaTex);
  const promptSegments = parseMixedMathToSegments(promptText || title);

  const solutionText = typeof obj.solution === 'string' ? obj.solution.trim() : '';
  const solutionFormulaTex = cleanStandaloneTex(obj.solutionFormulaTex);
  const solutionSegments = parseMixedMathToSegments(
    solutionText || '请对照关键公式与步骤完成推导。',
  );

  const relatedFormulaIds = Array.isArray(obj.relatedFormulaIds)
    ? obj.relatedFormulaIds.filter(
        (id): id is string => typeof id === 'string' && VALID_FORMULA_ID_SET.has(id),
      )
    : [];
  const relatedTrickIds = Array.isArray(obj.relatedTrickIds)
    ? obj.relatedTrickIds.filter(
        (id): id is string => typeof id === 'string' && VALID_TRICK_ID_SET.has(id),
      )
    : [];
  const tags = Array.isArray(obj.tags)
    ? obj.tags
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim().slice(0, 16))
        .slice(0, 4)
    : [matchedSection.shortLabel];

  const now = Date.now();
  const id = `ai-${meta.aiSource}-${now}-${index}-${Math.random().toString(36).slice(2, 6)}`;

  const base = {
    id,
    chapter,
    section: matchedSection.id,
    sectionTitle: matchedSection.label,
    difficulty,
    title,
    promptSegments,
    ...(promptFormulaTex ? { promptFormulaTex } : {}),
    solutionSegments,
    ...(solutionFormulaTex ? { solutionFormulaTex } : {}),
    relatedFormulaIds,
    relatedTrickIds,
    tags,
    isAiGenerated: true as const,
    aiSource: meta.aiSource,
    ...(meta.variantOf
      ? { variantOfId: meta.variantOf.id, variantOfTitle: meta.variantOf.title }
      : {}),
    createdAt: now + index,
  };

  if (type === 'choice') {
    const rawOpts = Array.isArray(obj.options) ? obj.options : [];
    if (rawOpts.length < 4) return null;
    const labels: readonly ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];
    const options = labels.map((label, i): PracticeChoiceOption => {
      const item = rawOpts[i];
      if (typeof item === 'string') {
        const cleanedTex = cleanStandaloneTex(item);
        const hasCjk = /[\u4e00-\u9fff]/.test(item);
        if (!hasCjk && cleanedTex && !item.includes('$')) {
          return { label, segments: [], formulaTex: cleanedTex };
        }
        return { label, segments: parseMixedMathToSegments(item) };
      }
      const o = (item ?? {}) as Record<string, unknown>;
      const text = typeof o.text === 'string' ? o.text.trim() : '';
      const formulaTex = cleanStandaloneTex(o.formulaTex);
      return {
        label,
        segments: text ? parseMixedMathToSegments(text) : [],
        ...(formulaTex ? { formulaTex } : {}),
      };
    }) as [PracticeChoiceOption, PracticeChoiceOption, PracticeChoiceOption, PracticeChoiceOption];

    const rawIdx = typeof obj.correctIndex === 'number' ? Math.floor(obj.correctIndex) : 0;
    const correctIndex: 0 | 1 | 2 | 3 =
      rawIdx === 0 || rawIdx === 1 || rawIdx === 2 || rawIdx === 3 ? rawIdx : 0;

    return {
      ...base,
      type: 'choice',
      options,
      correctIndex,
    };
  }

  if (type === 'fill') {
    const rawAnswerTex = typeof obj.answerTex === 'string' ? obj.answerTex.trim() : '';
    const answerTex = cleanStandaloneTex(rawAnswerTex) ?? rawAnswerTex.replace(/\$/g, '').trim();
    if (!answerTex) return null;

    const rawAccepted = Array.isArray(obj.acceptedAnswers)
      ? obj.acceptedAnswers.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [];
    const acceptedAnswers = Array.from(new Set([answerTex, ...rawAccepted]));

    const rawEval =
      obj.evalSpec && typeof obj.evalSpec === 'object'
        ? (obj.evalSpec as Record<string, unknown>)
        : {};
    const kind =
      rawEval.kind === 'constant' ||
      rawEval.kind === 'expression' ||
      rawEval.kind === 'antiderivative' ||
      rawEval.kind === 'interval' ||
      rawEval.kind === 'text'
        ? rawEval.kind
        : answerTex.includes('+ C') || answerTex.includes('+C')
          ? 'antiderivative'
          : /[xtn]/.test(answerTex.replace(/\\[a-zA-Z]+/g, ''))
            ? 'expression'
            : 'constant';

    const evalSpec: FillEvalSpec = {
      kind,
      ...(typeof rawEval.variable === 'string' && rawEval.variable.trim()
        ? { variable: rawEval.variable.trim().slice(0, 4) }
        : {}),
      ...(Array.isArray(rawEval.samplePoints)
        ? {
            samplePoints: rawEval.samplePoints
              .filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
              .slice(0, 6),
          }
        : {}),
    };

    return {
      ...base,
      type: 'fill',
      answerTex,
      acceptedAnswers,
      evalSpec,
      inputPlaceholder: '输入答案（支持 genhao / fenshu / pi 等 IDE 补全）',
    };
  }

  // Written question
  const rawRubric = Array.isArray(obj.rubric) ? obj.rubric : [];
  const rubric: WrittenRubricStep[] = rawRubric
    .slice(0, 5)
    .map((item, idx) => {
      const r = (item ?? {}) as Record<string, unknown>;
      const desc = typeof r.description === 'string' ? r.description.trim() : '';
      const keyFormulaTex = cleanStandaloneTex(r.keyFormulaTex);
      const pts =
        typeof r.points === 'number' && Number.isFinite(r.points)
          ? Math.max(1, Math.min(10, Math.round(r.points)))
          : 3;
      return {
        title:
          typeof r.title === 'string' && r.title.trim()
            ? r.title.trim().slice(0, 40)
            : `关键步骤 ${idx + 1}`,
        points: pts,
        ...(keyFormulaTex ? { keyFormulaTex } : {}),
        description: parseMixedMathToSegments(desc || '完成该步核心推导。'),
      };
    });

  if (rubric.length === 0) {
    rubric.push(
      {
        title: '建立核心变形与方法',
        points: 4,
        description: parseMixedMathToSegments('正确识别题型并写出核心公式或换元关系。'),
      },
      {
        title: '完成主要演算过程',
        points: 4,
        description: parseMixedMathToSegments('准确完成中间推导、积分或求导化简。'),
      },
      {
        title: '得出最终结论与边界核验',
        points: 2,
        description: parseMixedMathToSegments('写出最终答案并核查符号、端点或定义域条件。'),
      },
    );
  }

  const maxScore = rubric.reduce((s, step) => s + step.points, 0);

  return {
    ...base,
    type: 'written',
    maxScore,
    rubric,
  };
}

const QUESTION_JSON_SCHEMA_INSTRUCTIONS = [
  '严格只输出一个合法 JSON 对象：{"questions":[ ... ]}，不要输出任何额外文字（JSON 字符串内 LaTeX 反斜杠必须双写如 \\\\frac{1}{2}，且 standalone 字段如 promptFormulaTex / answerTex / solutionFormulaTex / keyFormulaTex 严禁外层 $ 或 $$）。',
  '每道题字段规范：',
  '- 公共字段：chapter("ch1"|"ch2"|"ch3"|"ch4"), section("1.1"~"4.6"), type("choice"|"fill"|"written"), difficulty("basic"|"standard"|"challenge"), title(简短考点标题), prompt(题干文字，行内公式用 $...$), promptFormulaTex(可选独立公式，纯 LaTeX 无 $), solution(详尽解析文字，公式用 $...$), solutionFormulaTex(可选完整推导式，纯 LaTeX 无 $), tags(2~3个短标签)。',
  '- 若 type="choice"：options 为 4 个对象数组 [{"text":"文字或空","formulaTex":"纯LaTeX或空"}, ...]（4个选项互不等价），correctIndex(0|1|2|3)。',
  '- 若 type="fill"：answerTex(纯LaTeX标准答案无$), acceptedAnswers(2~3个等价写法字符串), evalSpec({"kind":"constant"|"expression"|"antiderivative"|"interval"|"text","variable":"x","samplePoints":[0.3,0.7,1.3,2.1]})。',
  '- 若 type="written"：rubric 为 3~4 个采分点数组 [{"title":"步骤名","points":3,"keyFormulaTex":"可选纯LaTeX无$","description":"采分点说明（公式用 $...$）"}]，各步 points 之和为 10。',
  '数学严谨性铁律：独立验算每一道题的导数、积分、极限、端点收敛性与选择题唯一正确答案，绝不能出算错数或无解/多解的废题！',
].join('\n');

export interface AiGenerateRequest {
  mode: 'topic' | 'targeted';
  chapter: PracticeChapterId;
  section?: string;
  questionType: PracticeQuestionType | 'mixed';
  difficulty: PracticeDifficulty;
  count: 1 | 2 | 3;
  customNote?: string;
  targetedContext?: string;
  /** Prebuilt avoidance catalog block; if omitted and existingQuestions is passed, built automatically. */
  existingAvoidanceContext?: string;
  existingQuestions?: readonly PracticeQuestion[];
  priorityChapters?: readonly PracticeChapterId[];
}

/**
 * Generates 1–3 university-level Higher Mathematics practice questions on demand
 * (either by textbook chapter/section or targeted from the learner's mistake context).
 */
export async function generateAiPracticeQuestions(
  config: AiConfig,
  req: AiGenerateRequest,
  signal?: AbortSignal,
): Promise<PracticeQuestion[]> {
  const chMeta = getPracticeChapterMeta(req.chapter);
  const secMeta = req.section
    ? chMeta.sections.find((s) => s.id === req.section)
    : undefined;

  const typeDesc =
    req.questionType === 'mixed'
      ? req.count === 1
        ? 'choice / fill / written 中任选最贴合考点的 1 种题型'
        : '尽量混合覆盖选择题、填空题与解答题'
      : `全部为 "${req.questionType}" 题型`;

  const avoidanceBlock =
    req.existingAvoidanceContext !== undefined
      ? req.existingAvoidanceContext.trim()
      : req.existingQuestions && req.existingQuestions.length > 0
        ? buildExistingQuestionsAvoidanceList(req.existingQuestions, {
            mode: req.mode,
            chapter: req.mode === 'topic' ? req.chapter : undefined,
            section: req.mode === 'topic' ? req.section : undefined,
            priorityChapters: req.priorityChapters,
          }).promptBlock
        : '';

  const systemPrompt = [
    '你是资深高校《高等数学（上）》命题专家，精通教材 4 章体系（第1章函数极限连续、第2章一元微分学、第3章一元积分学、第4章无穷级数含Fourier级数）。',
    '去重铁律：若用户消息附带「已有题库去重清单」，你命制的每一道新题都必须在函数结构、被积/求导/展开对象或设问角度上明显区别于清单中的已有题，严禁照抄原题或仅改动个别常数/上下限敷衍交差。',
    QUESTION_JSON_SCHEMA_INSTRUCTIONS,
  ].join('\n\n');

  const userPrompt =
    req.mode === 'targeted'
      ? [
          `【命题任务】请基于以下学习者真实的错题与薄弱点上下文，靶向命制 ${req.count} 道全新高等数学巩固题（换函数结构与参数，精准打击同类易错点，不要照抄原题！）。`,
          `【题型要求】${typeDesc}`,
          `【难度要求】${req.difficulty}`,
          req.customNote?.trim() ? `【学习者补充要求】${req.customNote.trim()}` : '',
          `【学习者错题与薄弱点上下文】\n${req.targetedContext?.trim() || '暂未检测到错题，请围绕高数上高频易错考点（等价无穷小、变限积分、幂级数端点收敛等）出题。'}`,
          avoidanceBlock,
          '请严格只输出 {"questions":[...]} JSON 对象。',
        ]
          .filter(Boolean)
          .join('\n\n')
      : [
          `【命题任务】请严格围绕教材专题「${chMeta.title}${secMeta ? ` · ${secMeta.label}` : ''}」命制 ${req.count} 道全新高质量高等数学练习题。`,
          `【题型要求】${typeDesc}`,
          `【难度要求】${req.difficulty}`,
          req.customNote?.trim() ? `【学习者补充要求】${req.customNote.trim()}` : '',
          avoidanceBlock,
          '请确保题目贴合大学高数期中/期末与考研基础风格，计算量适中、套路典型、与已有题库明显区分且答案严格验算无误。严格只输出 {"questions":[...]} JSON 对象。',
        ]
          .filter(Boolean)
          .join('\n\n');

  const raw = await callChatCompletion(
    config,
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    {
      maxTokens: req.count === 1 ? 1400 : req.count === 2 ? 2300 : 3200,
      temperature: 0.5,
      signal,
      timeoutMs: 55_000,
    },
  );

  const parsed = parseLooseJsonObject(raw);
  const rawList = Array.isArray(parsed.questions)
    ? parsed.questions
    : Array.isArray(parsed)
      ? parsed
      : [parsed];

  const cleanQuestions = rawList
    .map((item, idx) =>
      sanitizeGeneratedQuestion(
        item,
        {
          aiSource: req.mode,
          fallbackChapter: req.chapter,
          fallbackSection: req.section,
          fallbackDifficulty: req.difficulty,
        },
        idx,
      ),
    )
    .filter((q): q is PracticeQuestion => q !== null);

  if (cleanQuestions.length === 0) {
    throw new Error('AI 生成的题目格式校验未通过，请重试一次或更换指令遵循更好的模型。');
  }

  return cleanQuestions;
}

/**
 * Generates 1 isomorphic variant question for a specific Mistake Notebook problem,
 * changing numbers/functions while preserving the exact mathematical trap & method.
 */
export async function generateMistakeVariantQuestion(
  config: AiConfig,
  sourceQuestion: PracticeQuestion,
  record?: PracticeQuestionRecord,
  signal?: AbortSignal,
  existingQuestions?: readonly PracticeQuestion[],
): Promise<PracticeQuestion> {
  const reasons = (record?.reasonTags ?? [])
    .map((t) => MISTAKE_REASON_OPTIONS.find((r) => r.id === t)?.label ?? t)
    .join('、');
  const insights = (record?.distilledInsights ?? [])
    .slice(0, 3)
    .map((i) => i.text)
    .join('；');

  const avoidanceBlock =
    existingQuestions && existingQuestions.length > 0
      ? buildExistingQuestionsAvoidanceList(existingQuestions, {
          mode: 'variant',
          chapter: sourceQuestion.chapter,
          section: sourceQuestion.section,
          excludeId: sourceQuestion.id,
        }).promptBlock
      : '';

  const systemPrompt = [
    '你是资深高校《高等数学（上）》命题专家。现在学习者刚刚复盘完一道错题，请你立刻命制 1 道「同类变式题」检验他是否真正掌握：',
    '变式原则：保持相同核心考点、相同核心解法与同类考场陷阱，但必须更换具体函数表达式、参数或区间（绝不能只改个无关常数，更不能照抄原题或与已有题库/历史变式题重复），题型保持与原题一致。',
    QUESTION_JSON_SCHEMA_INSTRUCTIONS,
  ].join('\n\n');

  const userPrompt = [
    `【原错题】${sourceQuestion.title}（${sourceQuestion.chapter} · ${sourceQuestion.section} ${sourceQuestion.sectionTitle}，题型：${sourceQuestion.type}，难度：${sourceQuestion.difficulty}）`,
    `【原题干】${segmentsToPromptText(sourceQuestion.promptSegments)} ${sourceQuestion.promptFormulaTex ? `$$${sourceQuestion.promptFormulaTex}$$` : ''}`,
    `【原题核心解析】${segmentsToPromptText(sourceQuestion.solutionSegments)}`,
    reasons ? `【学习者标记的错因】${reasons}` : '',
    record?.note ? `【学习者复盘笔记】${record.note}` : '',
    insights ? `【学习者蒸馏的 AI 顿悟金句】${insights}` : '',
    avoidanceBlock,
    '请命制 1 道同题型、且与原题及去重清单均不重复的高质量变式题，严格只输出 {"questions":[{...}]} JSON 对象。',
  ]
    .filter(Boolean)
    .join('\n\n');

  const raw = await callChatCompletion(
    config,
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    {
      maxTokens: 1500,
      temperature: 0.5,
      signal,
      timeoutMs: 50_000,
    },
  );

  const parsed = parseLooseJsonObject(raw);
  const rawList = Array.isArray(parsed.questions) ? parsed.questions : [parsed];
  const variant = sanitizeGeneratedQuestion(
    rawList[0],
    {
      aiSource: 'variant',
      fallbackChapter: sourceQuestion.chapter,
      fallbackSection: sourceQuestion.section,
      fallbackDifficulty: sourceQuestion.difficulty,
      variantOf: { id: sourceQuestion.id, title: sourceQuestion.title },
    },
    0,
  );

  if (!variant) {
    throw new Error('同类变式题格式校验未通过，请重试一次。');
  }

  return variant;
}
