import type { RichTextSegment } from './math';

export interface TriggerOption {
  id: string;
  label: readonly RichTextSegment[];
  formulaHintTex?: string;
  isCorrect: boolean;
  pitfallFeedback?: readonly RichTextSegment[];
  stepResultTex?: string;
  stepExplanation?: readonly RichTextSegment[];
}

export interface TriggerStep {
  id: string;
  stepTitle: string;
  prompt: readonly RichTextSegment[];
  currentStateTex: string;
  signalKeywords: readonly (readonly RichTextSegment[])[];
  options: readonly TriggerOption[];
}

export interface TriggerProblem {
  id: string;
  title: string;
  categoryTag: string;
  /** Optional authentic university final-exam badge (e.g. '同济/高校期末真题 · 渐近线') */
  examTag?: string;
  difficulty: 1 | 2 | 3;
  problemStatement: readonly RichTextSegment[];
  problemTex: string;
  steps: readonly TriggerStep[];
  summaryTakeaway: readonly RichTextSegment[];
  summaryFormulaTex?: string;
}

export type ExamSection = '计算大题' | '应用大题' | '证明大题';

export interface FinalExamProblem extends TriggerProblem {
  /** Authentic final-exam question type (计算大题 / 应用大题 / 证明大题) */
  examSection: ExamSection;
  /** Real exam paper point value (e.g. 8, 10, 12) */
  points: number;
  /** Short exam source badge (e.g. '同济/高校期末真题 · 渐近线') */
  examTag: string;
}

/**
 * Partial-credit rubric for a completed final-exam problem:
 * deducts 2 points per mistake, keeping a 20% completion floor.
 */
export function computeExamProblemScore(
  maxPoints: number,
  mistakes: number,
): number {
  const floor = Math.max(2, Math.round(maxPoints * 0.2));
  return Math.max(floor, maxPoints - Math.max(0, mistakes) * 2);
}
