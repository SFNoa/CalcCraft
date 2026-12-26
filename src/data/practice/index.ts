import type { PracticeQuestion } from '../../types/practice';
import type { FormulaProgress } from '../../types/storage';
import { isMasteredFormula, isWeakFormula } from '../../utils/weightedPicker';
import { CH1_LIMITS_QUESTIONS } from './ch1Limits';
import { CH2_DIFF_QUESTIONS } from './ch2Diff';
import { CH3_INTEG_QUESTIONS } from './ch3Integ';
import { CH4_SERIES_QUESTIONS } from './ch4Series';

export const PRACTICE_QUESTIONS: readonly PracticeQuestion[] = [
  ...CH1_LIMITS_QUESTIONS,
  ...CH2_DIFF_QUESTIONS,
  ...CH3_INTEG_QUESTIONS,
  ...CH4_SERIES_QUESTIONS,
];

export const PRACTICE_QUESTION_BY_ID: ReadonlyMap<string, PracticeQuestion> = new Map(
  PRACTICE_QUESTIONS.map((q) => [q.id, q]),
);

export interface WeakLabRecommendation {
  questionIds: string[];
  weakFormulaIds: string[];
  weakTrickIds: string[];
}

/**
 * Computes targeted Practice Arena questions linked to formulas or exam tricks
 * that are currently weak (high error weight or unmastered after attempts) in Intuition Lab.
 */
export function getWeakLabRecommendations(
  drillItems: Record<string, FormulaProgress>,
  trickItems: Record<string, FormulaProgress>,
): WeakLabRecommendation {
  const weakFormulaIds: string[] = [];
  const weakTrickIds: string[] = [];

  for (const [id, progress] of Object.entries(drillItems)) {
    if (
      progress.attempts > 0 &&
      (isWeakFormula(progress) || !isMasteredFormula(progress))
    ) {
      weakFormulaIds.push(id);
    }
  }

  for (const [id, progress] of Object.entries(trickItems)) {
    if (
      progress.attempts > 0 &&
      (isWeakFormula(progress) || !isMasteredFormula(progress))
    ) {
      weakTrickIds.push(id);
    }
  }

  const weakFormulaSet = new Set(weakFormulaIds);
  const weakTrickSet = new Set(weakTrickIds);

  const scored: { id: string; score: number }[] = [];
  for (const q of PRACTICE_QUESTIONS) {
    let score = 0;
    for (const fid of q.relatedFormulaIds) {
      if (weakFormulaSet.has(fid)) {
        score += isWeakFormula(drillItems[fid]) ? 3 : 1.5;
      }
    }
    for (const tid of q.relatedTrickIds) {
      if (weakTrickSet.has(tid)) {
        score += isWeakFormula(trickItems[tid]) ? 3 : 1.5;
      }
    }
    if (score > 0) {
      scored.push({ id: q.id, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  return {
    questionIds: scored.map((s) => s.id),
    weakFormulaIds,
    weakTrickIds,
  };
}
