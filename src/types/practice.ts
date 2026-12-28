import type { RichTextSegment } from './math';

export type PracticeChapterId = 'ch1' | 'ch2' | 'ch3' | 'ch4';

export type PracticeQuestionType = 'choice' | 'fill' | 'written';

export type PracticeDifficulty = 'basic' | 'standard' | 'challenge';

export type MistakeReasonTag = 'formula' | 'calc' | 'idea' | 'condition';

export type PracticeLastStatus = 'unattempted' | 'correct' | 'partial' | 'wrong';

/**
 * 3-stage Mistake Notebook mastery lifecycle:
 * - `pending`: 未解决（刚错 / 复测又错）
 * - `first_pass`: 初次做对（进入间隔冷却，到期后高亮待复测）
 * - `mastered`: 间隔后复测通过（彻底攻克）
 */
export type MistakeMasteryStage = 'pending' | 'first_pass' | 'mastered';

export type MistakeReviewIntervalHours = 12 | 24 | 72;

export const MISTAKE_REVIEW_INTERVAL_OPTIONS: readonly {
  hours: MistakeReviewIntervalHours;
  label: string;
}[] = [
  { hours: 12, label: '12 小时后复测' },
  { hours: 24, label: '24 小时后复测' },
  { hours: 72, label: '72 小时后复测' },
] as const;

export interface DistilledInsight {
  id: string;
  text: string;
  createdAt: number;
  tierLabel?: string;
}

export interface ThreeTierHint {
  tier1Idea: string;
  tier2KeySteps: string;
  tier3FullAndCause: string;
}

export type SectionExamFocus = '小题为主' | '常规计算' | '高频核心' | '期末压轴';

export interface PracticeSectionMeta {
  id: string;
  label: string;
  shortLabel: string;
  /** Real university exam emphasis tag displayed on topic cards */
  examFocus: SectionExamFocus;
}

export interface PracticeChapterMeta {
  id: PracticeChapterId;
  order: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  sections: readonly PracticeSectionMeta[];
}

export const PRACTICE_CHAPTERS: readonly PracticeChapterMeta[] = [
  {
    id: 'ch1',
    order: 1,
    title: '第 1 章 函数、极限及连续性',
    shortTitle: '第1章 极限与连续',
    subtitle: '函数特性、数列与函数极限、两个重要极限、无穷小比较与间断点',
    sections: [
      { id: '1.1', label: '1.1 函数及其性质', shortLabel: '1.1 函数', examFocus: '小题为主' },
      { id: '1.2', label: '1.2 数列的极限', shortLabel: '1.2 数列极限', examFocus: '常规计算' },
      { id: '1.3', label: '1.3 函数的极限', shortLabel: '1.3 函数极限', examFocus: '小题为主' },
      { id: '1.4', label: '1.4 极限的运算法则', shortLabel: '1.4 运算法则', examFocus: '小题为主' },
      { id: '1.5', label: '1.5 极限存在准则与两个重要极限', shortLabel: '1.5 重要极限', examFocus: '高频核心' },
      { id: '1.6', label: '1.6 无穷小与无穷大', shortLabel: '1.6 无穷小', examFocus: '小题为主' },
      { id: '1.7', label: '1.7 函数的连续性', shortLabel: '1.7 连续性', examFocus: '常规计算' },
    ],
  },
  {
    id: 'ch2',
    order: 2,
    title: '第 2 章 一元函数微分学',
    shortTitle: '第2章 一元微分学',
    subtitle: '导数与高阶导、隐函数与参数方程、中值定理、洛必达与泰勒、极值拐点与曲率',
    sections: [
      { id: '2.1', label: '2.1 导数及微分', shortLabel: '2.1 导数微分', examFocus: '期末压轴' },
      { id: '2.2', label: '2.2 微分中值定理 · Taylor · 洛必达', shortLabel: '2.2 中值/泰勒', examFocus: '期末压轴' },
      { id: '2.3', label: '2.3 导数的应用（极值/拐点/渐近线/曲率）', shortLabel: '2.3 导数应用', examFocus: '期末压轴' },
    ],
  },
  {
    id: 'ch3',
    order: 3,
    title: '第 3 章 一元函数积分学',
    shortTitle: '第3章 一元积分学',
    subtitle: '换元与分部不定积分、牛顿-莱布尼茨与变限积分、反常积分、面积体积弧长与物理应用',
    sections: [
      { id: '3.1', label: '3.1 不定积分', shortLabel: '3.1 不定积分', examFocus: '期末压轴' },
      { id: '3.2', label: '3.2 定积分与反常积分', shortLabel: '3.2 定积分', examFocus: '期末压轴' },
      { id: '3.3', label: '3.3 定积分的应用', shortLabel: '3.3 积分应用', examFocus: '期末压轴' },
    ],
  },
  {
    id: 'ch4',
    order: 4,
    title: '第 4 章 无穷级数',
    shortTitle: '第4章 无穷级数',
    subtitle: '正项级数审敛、交错与绝对收敛、幂级数收敛域与和函数、泰勒展开及 Fourier 级数',
    sections: [
      { id: '4.1', label: '4.1 正项级数', shortLabel: '4.1 正项级数', examFocus: '常规计算' },
      { id: '4.2', label: '4.2 交错级数与任意项级数', shortLabel: '4.2 交错级数', examFocus: '常规计算' },
      { id: '4.3', label: '4.3 幂级数', shortLabel: '4.3 幂级数', examFocus: '高频核心' },
      { id: '4.4', label: '4.4 函数展开成幂级数', shortLabel: '4.4 幂级数展开', examFocus: '高频核心' },
      { id: '4.5', label: '4.5 Fourier 级数', shortLabel: '4.5 Fourier 级数', examFocus: '常规计算' },
      { id: '4.6', label: '4.6 正弦级数与余弦级数', shortLabel: '4.6 正余弦级数', examFocus: '小题为主' },
    ],
  },
] as const;

export const MISTAKE_REASON_OPTIONS: readonly {
  id: MistakeReasonTag;
  label: string;
  hint: string;
}[] = [
  { id: 'formula', label: '公式记混', hint: '导数/积分/展开/级数公式记错或漏符号' },
  { id: 'calc', label: '计算粗心', hint: '代数化简、系数或上下限代入出错' },
  { id: 'idea', label: '思路卡壳', hint: '未识别出对应题型触发信号或秒杀技巧' },
  { id: 'condition', label: '漏条件边界', hint: '忽略端点收敛性、绝对值、定义域或 +C' },
] as const;

export interface PracticeChoiceOption {
  label: 'A' | 'B' | 'C' | 'D';
  segments: readonly RichTextSegment[];
  formulaTex?: string;
}

export interface FillEvalSpec {
  kind: 'constant' | 'expression' | 'antiderivative' | 'interval' | 'text';
  /** Main independent variable for expression/antiderivative sampling (default 'x'). */
  variable?: string;
  /** Interior domain points safe from singularities or log(<=0). */
  samplePoints?: readonly number[];
  /** Absolute / relative numeric tolerance (default 1e-4). */
  tolerance?: number;
}

export interface WrittenRubricStep {
  title: string;
  points: number;
  keyFormulaTex?: string;
  description: readonly RichTextSegment[];
}

export interface PracticeQuestionBase {
  id: string;
  chapter: PracticeChapterId;
  section: string;
  sectionTitle: string;
  type: PracticeQuestionType;
  difficulty: PracticeDifficulty;
  title: string;
  promptSegments: readonly RichTextSegment[];
  promptFormulaTex?: string;
  solutionSegments: readonly RichTextSegment[];
  solutionFormulaTex?: string;
  /** Linked formula IDs from src/data/formulas.ts (td-*, ei-*, mc-*, bi-*) */
  relatedFormulaIds: readonly string[];
  /** Linked exam trick IDs from src/data/examTricks.ts (tk-*) */
  relatedTrickIds: readonly string[];
  tags: readonly string[];
  /** Optional metadata for AI-generated & variant questions */
  isAiGenerated?: boolean;
  aiSource?: 'topic' | 'targeted' | 'variant';
  variantOfId?: string;
  variantOfTitle?: string;
  createdAt?: number;
}

export interface PracticeChoiceQuestion extends PracticeQuestionBase {
  type: 'choice';
  options: readonly [
    PracticeChoiceOption,
    PracticeChoiceOption,
    PracticeChoiceOption,
    PracticeChoiceOption,
  ];
  correctIndex: 0 | 1 | 2 | 3;
}

export interface PracticeFillQuestion extends PracticeQuestionBase {
  type: 'fill';
  answerTex: string;
  /** Equivalent canonical LaTeX/ASCII/Chinese answers accepted locally. */
  acceptedAnswers: readonly string[];
  evalSpec?: FillEvalSpec;
  inputPlaceholder?: string;
}

export interface PracticeWrittenQuestion extends PracticeQuestionBase {
  type: 'written';
  maxScore: number;
  rubric: readonly WrittenRubricStep[];
}

export type PracticeQuestion =
  | PracticeChoiceQuestion
  | PracticeFillQuestion
  | PracticeWrittenQuestion;

export interface PracticeQuestionRecord {
  attempts: number;
  correctCount: number;
  lastStatus: PracticeLastStatus;
  bestScore?: number;
  maxScore?: number;
  /** Trimmed text/LaTeX answer or OCR recognized text (raw images are never stored). */
  lastAnswerText?: string;
  lastFeedback?: string;
  inMistakeBook: boolean;
  /** Derived backward-compatible flag: true when mistakeStage === 'mastered' */
  mistakeResolved: boolean;
  /** 3-stage mastery flow: pending -> first_pass -> mastered */
  mistakeStage?: MistakeMasteryStage;
  firstPassedAt?: number;
  reviewDueAt?: number;
  masteredAt?: number;
  mistakeCount: number;
  manualBookmarked?: boolean;
  reasonTags: MistakeReasonTag[];
  note: string;
  /** Distilled enlightening quotes picked by the learner from AI tutor chats */
  distilledInsights?: DistilledInsight[];
  updatedAt: number;
}

export function getEffectiveMistakeStage(
  record: PracticeQuestionRecord | undefined,
): MistakeMasteryStage {
  if (!record) return 'pending';
  if (
    record.mistakeStage === 'pending' ||
    record.mistakeStage === 'first_pass' ||
    record.mistakeStage === 'mastered'
  ) {
    return record.mistakeStage;
  }
  return record.mistakeResolved ? 'mastered' : 'pending';
}

export function isMistakeReviewDue(
  record: PracticeQuestionRecord | undefined,
  now = Date.now(),
): boolean {
  if (!record || !record.inMistakeBook) return false;
  if (getEffectiveMistakeStage(record) !== 'first_pass') return false;
  return (record.reviewDueAt ?? 0) <= now;
}

export function getPracticeChapterMeta(id: PracticeChapterId): PracticeChapterMeta {
  return PRACTICE_CHAPTERS.find((c) => c.id === id) ?? PRACTICE_CHAPTERS[0];
}
