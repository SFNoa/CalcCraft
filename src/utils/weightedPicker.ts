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

export const HOUR_MS = 3_600_000;
export const DEFAULT_EASE_FACTOR = 2.3;
export const MIN_EASE_FACTOR = 1.3;
export const MAX_EASE_FACTOR = 2.8;
export const MAX_INTERVAL_HOURS = 720; // 30 days cap for semester exam prep

function round2(value: number): number {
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
    nextReviewAt: 0,
    intervalHours: 0,
    easeFactor: DEFAULT_EASE_FACTOR,
    reps: 0,
  };
}

/**
 * Computes the next SM-2 scheduling tuple for a given review outcome without mutating state.
 * Used both by `applyReviewOutcome` and by FlashcardDeck buttons to preview next intervals.
 */
export function computeNextSm2Schedule(
  prev: FormulaProgress | undefined,
  outcome: ReviewOutcome,
): {
  intervalHours: number;
  easeFactor: number;
  reps: number;
} {
  const prevEf =
    typeof prev?.easeFactor === 'number' && Number.isFinite(prev.easeFactor)
      ? Math.min(MAX_EASE_FACTOR, Math.max(MIN_EASE_FACTOR, prev.easeFactor))
      : DEFAULT_EASE_FACTOR;
  const prevReps =
    typeof prev?.reps === 'number' && Number.isFinite(prev.reps)
      ? Math.max(0, Math.floor(prev.reps))
      : prev && prev.correct > 0 && prev.wrongStreak === 0
        ? Math.min(3, prev.correct)
        : 0;
  const prevInterval =
    typeof prev?.intervalHours === 'number' && Number.isFinite(prev.intervalHours)
      ? Math.max(0, prev.intervalHours)
      : prevReps >= 2
        ? 36
        : prevReps === 1
          ? 12
          : 0;

  if (outcome === 'wrong') {
    return {
      reps: 0,
      easeFactor: round2(Math.max(MIN_EASE_FACTOR, prevEf - 0.2)),
      intervalHours: 0.08, // ~5 minutes (resurfaces soon within current or next session)
    };
  }

  if (outcome === 'fuzzy') {
    const nextInterval =
      prevInterval >= 12
        ? Math.max(6, Math.round(prevInterval * 0.45))
        : 6;
    return {
      reps: Math.max(1, prevReps),
      easeFactor: round2(Math.max(MIN_EASE_FACTOR, prevEf - 0.12)),
      intervalHours: nextInterval,
    };
  }

  // outcome === 'mastered' (instant recall)
  const nextReps = prevReps + 1;
  const nextEf = round2(Math.min(MAX_EASE_FACTOR, prevEf + 0.08));
  let nextInterval: number;
  if (nextReps === 1) {
    nextInterval = 12; // 12 hours
  } else if (nextReps === 2) {
    nextInterval = 36; // 1.5 days
  } else {
    const base = Math.max(36, prevInterval);
    nextInterval = Math.min(MAX_INTERVAL_HOURS, Math.round(base * nextEf));
  }

  return {
    reps: nextReps,
    easeFactor: nextEf,
    intervalHours: nextInterval,
  };
}

export function formatReviewInterval(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) {
    return '立即';
  }
  if (hours < 1) {
    return `${Math.max(1, Math.round(hours * 60))} 分钟后`;
  }
  if (hours < 24) {
    return `${Math.round(hours)} 小时后`;
  }
  const days = hours / 24;
  if (days < 2) {
    const text = days.toFixed(1).replace(/\.0$/, '');
    return `${text} 天后`;
  }
  return `${Math.round(days)} 天后`;
}

/**
 * Updates mastery, error sampling weight, and lightweight SM-2 schedule:
 * - Mastered ('mastered'): +25% mastery, weight x0.72, interval expands (12h -> 1.5d -> 4d -> 10d -> ...)
 * - Fuzzy ('fuzzy'): -5% mastery, mild weight bump, scheduled ~6h later
 * - Wrong ('wrong'): -15% mastery, bounded weight bump, resets reps & schedules ~5m later
 */
export function applyReviewOutcome(
  prev: FormulaProgress | undefined,
  outcome: ReviewOutcome,
  now = Date.now(),
): FormulaProgress {
  const base = prev ?? createDefaultFormulaProgress();
  const sm2 = computeNextSm2Schedule(base, outcome);
  const nextReviewAt = now + Math.round(sm2.intervalHours * HOUR_MS);

  if (outcome === 'mastered') {
    return {
      attempts: base.attempts + 1,
      correct: base.correct + 1,
      wrongStreak: 0,
      mastery: Math.min(100, base.mastery + 25),
      weight: round2(Math.max(MIN_WEIGHT, base.weight * 0.72)),
      lastReviewedAt: now,
      nextReviewAt,
      intervalHours: sm2.intervalHours,
      easeFactor: sm2.easeFactor,
      reps: sm2.reps,
    };
  }

  if (outcome === 'fuzzy') {
    return {
      attempts: base.attempts + 1,
      correct: base.correct,
      wrongStreak: base.wrongStreak,
      mastery: Math.max(0, base.mastery - 5),
      weight: round2(
        Math.min(MAX_WEIGHT, Math.max(WEAK_WEIGHT_THRESHOLD, base.weight + 0.4)),
      ),
      lastReviewedAt: now,
      nextReviewAt,
      intervalHours: sm2.intervalHours,
      easeFactor: sm2.easeFactor,
      reps: sm2.reps,
    };
  }

  return {
    attempts: base.attempts + 1,
    correct: base.correct,
    wrongStreak: base.wrongStreak + 1,
    mastery: Math.max(0, base.mastery - 15),
    weight: round2(
      Math.min(MAX_WEIGHT, Math.max(MIN_WRONG_WEIGHT, base.weight + 0.85)),
    ),
    lastReviewedAt: now,
    nextReviewAt,
    intervalHours: sm2.intervalHours,
    easeFactor: sm2.easeFactor,
    reps: sm2.reps,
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

/**
 * Returns the effective nextReviewAt timestamp, gracefully synthesizing one for
 * legacy localStorage entries created before SM-2 fields existed.
 */
export function getEffectiveNextReviewAt(
  progress: FormulaProgress | undefined,
): number {
  if (!progress || progress.attempts === 0) {
    return 0;
  }
  if (typeof progress.nextReviewAt === 'number' && progress.nextReviewAt > 0) {
    return progress.nextReviewAt;
  }
  if (isWeakFormula(progress)) {
    return progress.lastReviewedAt;
  }
  const legacyHours = isMasteredFormula(progress) ? 36 : 12;
  return progress.lastReviewedAt + legacyHours * HOUR_MS;
}

/**
 * True when an already-practiced card has reached or passed its SM-2 scheduled review time.
 */
export function isDueForReview(
  progress: FormulaProgress | undefined,
  now = Date.now(),
): boolean {
  if (!progress || progress.attempts === 0) {
    return false;
  }
  return getEffectiveNextReviewAt(progress) <= now;
}

export function formatCardScheduleStatus(
  progress: FormulaProgress | undefined,
  now = Date.now(),
): string {
  if (!progress || progress.attempts === 0) {
    return '未学新卡';
  }
  const nextAt = getEffectiveNextReviewAt(progress);
  if (nextAt <= now) {
    return '已到期复测';
  }
  const remainingHours = Math.max(0.05, (nextAt - now) / HOUR_MS);
  return `${formatReviewInterval(remainingHours)}复测`;
}

export interface SpacedQueueStats {
  dueCount: number;
  unseenCount: number;
  scheduledCount: number;
  nextUpcomingAt: number | null;
}

export function getSpacedQueueStats(
  pool: readonly FormulaItem[],
  itemsProgress: Record<string, FormulaProgress>,
  now = Date.now(),
): SpacedQueueStats {
  let dueCount = 0;
  let unseenCount = 0;
  let scheduledCount = 0;
  let nextUpcomingAt: number | null = null;

  for (const item of pool) {
    const p = itemsProgress[item.id];
    if (!p || p.attempts === 0) {
      unseenCount += 1;
    } else if (isDueForReview(p, now)) {
      dueCount += 1;
    } else {
      scheduledCount += 1;
      const dueAt = getEffectiveNextReviewAt(p);
      if (nextUpcomingAt === null || dueAt < nextUpcomingAt) {
        nextUpcomingAt = dueAt;
      }
    }
  }

  return { dueCount, unseenCount, scheduledCount, nextUpcomingAt };
}

function getEffectiveSamplingWeight(
  progress: FormulaProgress | undefined,
  now: number,
): number {
  if (!progress || progress.attempts === 0) {
    return UNSEEN_SAMPLING_WEIGHT;
  }
  if (isDueForReview(progress, now)) {
    const overdueHours = Math.max(
      0,
      (now - getEffectiveNextReviewAt(progress)) / HOUR_MS,
    );
    const ef = progress.easeFactor ?? DEFAULT_EASE_FACTOR;
    const difficultyBoost = Math.max(0.8, 2.8 - ef);
    const overdueBoost = Math.min(2.0, overdueHours / 12);
    return Math.min(
      5.0,
      Math.max(1.4, progress.weight * difficultyBoost + overdueBoost),
    );
  }
  if (isWeakFormula(progress)) {
    return Math.min(MAX_WEIGHT, progress.weight);
  }
  if (isMasteredFormula(progress)) {
    return Math.max(0.2, progress.weight * 0.55);
  }
  return Math.max(MIN_WEIGHT, progress.weight);
}

function sampleWeighted(
  candidates: readonly FormulaItem[],
  itemsProgress: Record<string, FormulaProgress>,
  now: number,
  rng: () => number,
): FormulaItem {
  const weights = candidates.map((item) =>
    getEffectiveSamplingWeight(itemsProgress[item.id], now),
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

export interface PickNextFormulaOptions {
  /** When true, returns null once all due & unseen cards are cleared so UI can celebrate. */
  respectSchedule?: boolean;
  now?: number;
}

/**
 * Lightweight SM-2 spaced repetition + multi-card cooldown sampler:
 * 1. Due SM-2 cards first (most overdue & lowest easeFactor prioritized).
 * 2. Unseen cards next (steady coverage across the entire deck).
 * 3. Scheduled future cards last (skipped if `respectSchedule: true`).
 */
export function pickNextFormula(
  pool: readonly FormulaItem[],
  itemsProgress: Record<string, FormulaProgress>,
  recentIds: readonly string[] = [],
  rng: () => number = Math.random,
  options?: PickNextFormulaOptions,
): FormulaItem | null {
  if (pool.length === 0) {
    return null;
  }

  const now = options?.now ?? Date.now();
  const respectSchedule = options?.respectSchedule ?? false;

  const dueAll = pool.filter((item) => isDueForReview(itemsProgress[item.id], now));
  const unseenAll = pool.filter(
    (item) => (itemsProgress[item.id]?.attempts ?? 0) === 0,
  );

  // Choose active priority tier
  let activeTier: readonly FormulaItem[];
  if (dueAll.length > 0) {
    activeTier = dueAll;
  } else if (unseenAll.length > 0) {
    activeTier = unseenAll;
  } else if (respectSchedule) {
    return null;
  } else {
    activeTier = pool;
  }

  if (activeTier.length === 1) {
    return activeTier[0];
  }

  const maxCooldown = Math.min(DEFAULT_COOLDOWN_WINDOW, activeTier.length - 1);
  const blocked = new Set(recentIds.slice(-maxCooldown));
  let candidates = activeTier.filter((item) => !blocked.has(item.id));

  if (candidates.length === 0) {
    const lastId = recentIds[recentIds.length - 1];
    candidates = lastId
      ? activeTier.filter((item) => item.id !== lastId)
      : [...activeTier];
  }
  if (candidates.length === 0) {
    candidates = [...activeTier];
  }

  return sampleWeighted(candidates, itemsProgress, now, rng);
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
