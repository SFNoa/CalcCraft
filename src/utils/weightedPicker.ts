import type { FormulaItem } from '../types/math';
import type { FormulaProgress } from '../types/storage';

export type ReviewOutcome = 'mastered' | 'fuzzy' | 'wrong';

export const DEFAULT_WEIGHT = 1.0;
export const MIN_WEIGHT = 0.35;
export const MAX_WEIGHT = 3.0;
export const WEAK_WEIGHT_THRESHOLD = 1.5;
export const MIN_WRONG_WEIGHT = 1.8;
export const MASTERED_THRESHOLD = 75;
export const UNSEEN_SAMPLING_WEIGHT = 2.2;
export const DEFAULT_COOLDOWN_WINDOW = 3;

function roundWeight(value: number): number {
  return Math.round(value * 100) / 100;
}

export function createDefaultFormulaProgress(): FormulaProgress {
  return {
    attempts: 0,
    correct: 0,
    wrongStreak: 0,
    mastery: 0,
    weight: DEFAULT_WEIGHT,
    lastReviewedAt: 0,
  };
}

/**
 * Updates mastery and sampling weight with a balanced curve:
 * - Correct ('mastered'): +25% mastery (3 hits -> 75% mastered), weight decays smoothly (x0.72)
 * - Fuzzy ('fuzzy'): -5% mastery, mild weight bump (+0.4, at least 1.5)
 * - Wrong ('wrong'): -15% mastery, bounded weight bump (+0.85, clamped to [1.8, 3.0])
 *   so wrong items resurface for spaced review without starving unseen formulas.
 */
export function applyReviewOutcome(
  prev: FormulaProgress | undefined,
  outcome: ReviewOutcome,
  now = Date.now(),
): FormulaProgress {
  const base = prev ?? createDefaultFormulaProgress();

  if (outcome === 'mastered') {
    return {
      attempts: base.attempts + 1,
      correct: base.correct + 1,
      wrongStreak: 0,
      mastery: Math.min(100, base.mastery + 25),
      weight: roundWeight(Math.max(MIN_WEIGHT, base.weight * 0.72)),
      lastReviewedAt: now,
    };
  }

  if (outcome === 'fuzzy') {
    return {
      attempts: base.attempts + 1,
      correct: base.correct,
      wrongStreak: base.wrongStreak,
      mastery: Math.max(0, base.mastery - 5),
      weight: roundWeight(
        Math.min(MAX_WEIGHT, Math.max(WEAK_WEIGHT_THRESHOLD, base.weight + 0.4)),
      ),
      lastReviewedAt: now,
    };
  }

  return {
    attempts: base.attempts + 1,
    correct: base.correct,
    wrongStreak: base.wrongStreak + 1,
    mastery: Math.max(0, base.mastery - 15),
    weight: roundWeight(
      Math.min(MAX_WEIGHT, Math.max(MIN_WRONG_WEIGHT, base.weight + 0.85)),
    ),
    lastReviewedAt: now,
  };
}

/**
 * A formula belongs to the weak/error reinforcement pool ONLY when its error weight
 * is elevated (>= WEAK_WEIGHT_THRESHOLD) or it currently has an active wrong streak.
 */
export function isWeakFormula(progress: FormulaProgress | undefined): boolean {
  if (!progress) {
    return false;
  }
  return progress.weight >= WEAK_WEIGHT_THRESHOLD || progress.wrongStreak > 0;
}

export function isMasteredFormula(progress: FormulaProgress | undefined): boolean {
  return (progress?.mastery ?? 0) >= MASTERED_THRESHOLD;
}

function getEffectiveSamplingWeight(progress: FormulaProgress | undefined): number {
  if (!progress || progress.attempts === 0) {
    return UNSEEN_SAMPLING_WEIGHT;
  }
  if (isWeakFormula(progress)) {
    return Math.min(MAX_WEIGHT, progress.weight);
  }
  if (isMasteredFormula(progress)) {
    return Math.max(0.2, progress.weight * 0.55);
  }
  return Math.max(MIN_WEIGHT, progress.weight);
}

/**
 * Balanced weighted sampling with:
 * 1. Multi-card cooldown window (up to last 3 cards excluded so wrong items never ping-pong).
 * 2. Unseen-coverage boost (unpracticed items get steady priority so the whole bank is finishable).
 */
export function pickNextFormula(
  pool: readonly FormulaItem[],
  itemsProgress: Record<string, FormulaProgress>,
  recentIds: readonly string[] = [],
  rng: () => number = Math.random,
): FormulaItem | null {
  if (pool.length === 0) {
    return null;
  }
  if (pool.length === 1) {
    return pool[0];
  }

  const maxCooldown = Math.min(DEFAULT_COOLDOWN_WINDOW, pool.length - 1);
  const blocked = new Set(recentIds.slice(-maxCooldown));
  let candidates = pool.filter((item) => !blocked.has(item.id));

  if (candidates.length === 0) {
    const lastId = recentIds[recentIds.length - 1];
    candidates = lastId ? pool.filter((item) => item.id !== lastId) : [...pool];
  }
  if (candidates.length === 0) {
    candidates = [...pool];
  }

  const weights = candidates.map((item) =>
    getEffectiveSamplingWeight(itemsProgress[item.id]),
  );
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);

  if (totalWeight <= 0) {
    return candidates[0];
  }

  let cursor = rng() * totalWeight;
  for (let i = 0; i < candidates.length; i += 1) {
    cursor -= weights[i];
    if (cursor <= 0) {
      return candidates[i];
    }
  }

  return candidates[candidates.length - 1];
}

/**
 * Fisher-Yates shuffle returning a new array.
 */
export function shuffleArray<T>(
  items: readonly T[],
  rng: () => number = Math.random,
): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
