import type { CustomFormulaRecord } from '../hooks/useCustomFormulas';
import {
  FORMULA_CATEGORIES,
  TRICK_TOPICS,
  type FormulaCategory,
  type TrickTopicTag,
} from '../types/math';
import {
  getEffectiveMistakeStage,
  MISTAKE_REASON_OPTIONS,
  PRACTICE_CHAPTERS,
  type DistilledInsight,
  type MistakeMasteryStage,
  type MistakeReasonTag,
  type MistakeReviewIntervalHours,
  type PracticeChapterId,
  type PracticeLastStatus,
  type PracticeQuestion,
  type PracticeQuestionRecord,
} from '../types/practice';
import type {
  CalcCraftStorage,
  ExamProblemRecord,
  FormulaProgress,
  MockExamSummary,
  ThemeMode,
  TriggerRecord,
} from '../types/storage';
import type { BackupEnvelope, SyncMeta, SyncPayload } from '../types/sync';
import { DEFAULT_WEIGHT, MAX_WEIGHT, MIN_WEIGHT } from './weightedPicker';

const SYNC_KEY_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const TOMBSTONE_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;
const MAX_MOCK_HISTORY = 20;

const VALID_CATEGORIES = new Set<string>([
  ...FORMULA_CATEGORIES.map((c) => c.id),
  'exam_tricks',
]);
const VALID_TRICK_TOPICS = new Set<string>(TRICK_TOPICS);
const VALID_REASON_TAGS = new Set<string>(MISTAKE_REASON_OPTIONS.map((r) => r.id));
const VALID_CHAPTER_IDS = new Set<string>(PRACTICE_CHAPTERS.map((c) => c.id));
const MAX_SAVED_AI_QUESTIONS = 60;

export function createEmptySyncMeta(): SyncMeta {
  return {
    deletedCustomIds: {},
    deletedAiQuestionIds: {},
  };
}

/**
 * Generate a high-entropy, human-readable sync key using Web Crypto (~117 bits).
 * Example: cc-k7m9-p4x2-w8q5-n3v6-r2t9-h5j8
 */
export function generateSyncKey(): string {
  const bytes = new Uint8Array(24);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    throw new Error('当前环境不支持安全随机数生成 (Web Crypto)。');
  }

  let raw = '';
  for (let i = 0; i < bytes.length; i += 1) {
    raw += SYNC_KEY_ALPHABET[bytes[i] % SYNC_KEY_ALPHABET.length];
  }
  const groups = raw.match(/.{1,4}/g) ?? [raw];
  return `cc-${groups.join('-')}`;
}

export function normalizeSyncKey(input: string): string {
  return input.trim().replace(/\s+/g, '');
}

export function isValidSyncKey(input: string): boolean {
  const key = normalizeSyncKey(input);
  return /^[A-Za-z0-9_-]{16,128}$/.test(key);
}

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

function sanitizeFormulaProgress(raw: unknown): FormulaProgress | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const attempts = Math.max(0, Math.floor(clampNum(obj.attempts, 0, 1_000_000, 0)));
  const correct = Math.min(
    attempts,
    Math.max(0, Math.floor(clampNum(obj.correct, 0, 1_000_000, 0))),
  );
  const wrongStreak = Math.max(0, Math.floor(clampNum(obj.wrongStreak, 0, 10_000, 0)));
  const mastery = Math.round(clampNum(obj.mastery, 0, 100, 0));
  const weight =
    Math.round(clampNum(obj.weight, MIN_WEIGHT, MAX_WEIGHT, DEFAULT_WEIGHT) * 100) / 100;
  const lastReviewedAt = Math.max(
    0,
    Math.floor(clampNum(obj.lastReviewedAt, 0, Number.MAX_SAFE_INTEGER, 0)),
  );
  const nextReviewAt =
    typeof obj.nextReviewAt === 'number' && Number.isFinite(obj.nextReviewAt) && obj.nextReviewAt > 0
      ? Math.floor(clampNum(obj.nextReviewAt, 0, Number.MAX_SAFE_INTEGER, 0))
      : undefined;
  const intervalHours =
    typeof obj.intervalHours === 'number' && Number.isFinite(obj.intervalHours) && obj.intervalHours >= 0
      ? Math.round(clampNum(obj.intervalHours, 0, 720, 0) * 100) / 100
      : undefined;
  const easeFactor =
    typeof obj.easeFactor === 'number' && Number.isFinite(obj.easeFactor)
      ? Math.round(clampNum(obj.easeFactor, 1.3, 2.8, 2.3) * 100) / 100
      : undefined;
  const reps =
    typeof obj.reps === 'number' && Number.isFinite(obj.reps)
      ? Math.max(0, Math.floor(clampNum(obj.reps, 0, 10_000, 0)))
      : undefined;

  return {
    attempts,
    correct,
    wrongStreak,
    mastery,
    weight,
    lastReviewedAt,
    ...(nextReviewAt !== undefined ? { nextReviewAt } : {}),
    ...(intervalHours !== undefined ? { intervalHours } : {}),
    ...(easeFactor !== undefined ? { easeFactor } : {}),
    ...(reps !== undefined ? { reps } : {}),
  };
}

function sanitizeTriggerRecord(raw: unknown): TriggerRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  return {
    completed: Boolean(obj.completed),
    bestMistakes: Math.max(0, Math.floor(clampNum(obj.bestMistakes, 0, 10_000, 0))),
    completedAt:
      typeof obj.completedAt === 'number' && Number.isFinite(obj.completedAt)
        ? Math.max(0, Math.floor(obj.completedAt))
        : undefined,
  };
}

function sanitizeExamRecord(raw: unknown): ExamProblemRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const maxScore = Math.max(1, Math.floor(clampNum(obj.maxScore, 1, 100, 10)));
  return {
    completed: Boolean(obj.completed),
    bestScore: Math.floor(clampNum(obj.bestScore, 0, maxScore, 0)),
    maxScore,
    bestMistakes: Math.max(0, Math.floor(clampNum(obj.bestMistakes, 0, 10_000, 0))),
    completedAt:
      typeof obj.completedAt === 'number' && Number.isFinite(obj.completedAt)
        ? Math.max(0, Math.floor(obj.completedAt))
        : undefined,
  };
}

function sanitizeMockSummary(raw: unknown): MockExamSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id.trim() || typeof obj.presetTitle !== 'string') {
    return null;
  }
  const maxScore = Math.max(1, Math.floor(clampNum(obj.maxScore, 1, 500, 50)));
  const problemCount = Math.max(1, Math.floor(clampNum(obj.problemCount, 1, 50, 5)));
  return {
    id: obj.id,
    presetTitle: obj.presetTitle,
    score: Math.floor(clampNum(obj.score, 0, maxScore, 0)),
    maxScore,
    elapsedSeconds: Math.max(0, Math.floor(clampNum(obj.elapsedSeconds, 0, 86_400, 0))),
    problemCount,
    perfectCount: Math.floor(clampNum(obj.perfectCount, 0, problemCount, 0)),
    completedAt: Math.max(
      0,
      Math.floor(clampNum(obj.completedAt, 0, Number.MAX_SAFE_INTEGER, Date.now())),
    ),
  };
}

function sanitizeIntervalHours(raw: unknown): MistakeReviewIntervalHours {
  if (raw === 12 || raw === 24 || raw === 72) return raw;
  return 24;
}

function sanitizeDistilledInsights(raw: unknown): DistilledInsight[] {
  if (!Array.isArray(raw)) return [];
  const out: DistilledInsight[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.id !== 'string' || typeof obj.text !== 'string' || !obj.text.trim()) {
      continue;
    }
    out.push({
      id: obj.id.slice(0, 64),
      text: obj.text.trim().slice(0, 420),
      createdAt: Math.max(
        0,
        Math.floor(clampNum(obj.createdAt, 0, Number.MAX_SAFE_INTEGER, Date.now())),
      ),
      ...(typeof obj.tierLabel === 'string' && obj.tierLabel.trim()
        ? { tierLabel: obj.tierLabel.trim().slice(0, 32) }
        : {}),
    });
    if (out.length >= 15) break;
  }
  return out;
}

function sanitizeSavedAiQuestion(raw: unknown): PracticeQuestion | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.id !== 'string' ||
    !obj.id.trim() ||
    typeof obj.title !== 'string' ||
    !obj.title.trim() ||
    !VALID_CHAPTER_IDS.has(String(obj.chapter)) ||
    !Array.isArray(obj.promptSegments) ||
    !Array.isArray(obj.solutionSegments)
  ) {
    return null;
  }
  const type = obj.type;
  if (type !== 'choice' && type !== 'fill' && type !== 'written') return null;
  if (type === 'choice' && (!Array.isArray(obj.options) || obj.options.length !== 4)) return null;
  if (type === 'fill' && typeof obj.answerTex !== 'string') return null;
  if (type === 'written' && !Array.isArray(obj.rubric)) return null;
  return {
    ...(obj as unknown as PracticeQuestion),
    chapter: obj.chapter as PracticeChapterId,
    isAiGenerated: true,
  };
}

function sanitizePracticeRecord(raw: unknown): PracticeQuestionRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const attempts = Math.max(0, Math.floor(clampNum(obj.attempts, 0, 1_000_000, 0)));
  const correctCount = Math.min(
    attempts,
    Math.max(0, Math.floor(clampNum(obj.correctCount, 0, 1_000_000, 0))),
  );
  const lastStatus: PracticeLastStatus =
    obj.lastStatus === 'correct' ||
    obj.lastStatus === 'partial' ||
    obj.lastStatus === 'wrong' ||
    obj.lastStatus === 'unattempted'
      ? obj.lastStatus
      : 'unattempted';
  const maxScore =
    typeof obj.maxScore === 'number' && Number.isFinite(obj.maxScore)
      ? Math.max(1, Math.floor(clampNum(obj.maxScore, 1, 100, 10)))
      : undefined;
  const bestScore =
    typeof obj.bestScore === 'number' && Number.isFinite(obj.bestScore)
      ? Math.floor(clampNum(obj.bestScore, 0, maxScore ?? 100, 0))
      : undefined;
  const reasonTags: MistakeReasonTag[] = Array.isArray(obj.reasonTags)
    ? Array.from(
        new Set(
          obj.reasonTags.filter(
            (t): t is MistakeReasonTag =>
              typeof t === 'string' && VALID_REASON_TAGS.has(t),
          ),
        ),
      )
    : [];
  const inMistakeBook = Boolean(obj.inMistakeBook);
  const rawStage = obj.mistakeStage;
  const mistakeStage: MistakeMasteryStage =
    rawStage === 'pending' || rawStage === 'first_pass' || rawStage === 'mastered'
      ? rawStage
      : obj.mistakeResolved
        ? 'mastered'
        : 'pending';
  const mistakeResolved = mistakeStage === 'mastered';
  const firstPassedAt =
    typeof obj.firstPassedAt === 'number' && Number.isFinite(obj.firstPassedAt) && obj.firstPassedAt > 0
      ? Math.floor(obj.firstPassedAt)
      : undefined;
  const reviewDueAt =
    typeof obj.reviewDueAt === 'number' && Number.isFinite(obj.reviewDueAt) && obj.reviewDueAt > 0
      ? Math.floor(obj.reviewDueAt)
      : undefined;
  const masteredAt =
    typeof obj.masteredAt === 'number' && Number.isFinite(obj.masteredAt) && obj.masteredAt > 0
      ? Math.floor(obj.masteredAt)
      : undefined;
  const distilledInsights = sanitizeDistilledInsights(obj.distilledInsights);

  return {
    attempts,
    correctCount,
    lastStatus,
    ...(bestScore !== undefined ? { bestScore } : {}),
    ...(maxScore !== undefined ? { maxScore } : {}),
    ...(typeof obj.lastAnswerText === 'string' && obj.lastAnswerText.trim()
      ? { lastAnswerText: obj.lastAnswerText.slice(0, 1200) }
      : {}),
    ...(typeof obj.lastFeedback === 'string' && obj.lastFeedback.trim()
      ? { lastFeedback: obj.lastFeedback.slice(0, 800) }
      : {}),
    inMistakeBook,
    mistakeResolved,
    mistakeStage,
    ...(firstPassedAt ? { firstPassedAt } : {}),
    ...(reviewDueAt ? { reviewDueAt } : {}),
    ...(masteredAt ? { masteredAt } : {}),
    mistakeCount: Math.max(0, Math.floor(clampNum(obj.mistakeCount, 0, 100_000, 0))),
    ...(obj.manualBookmarked ? { manualBookmarked: true } : {}),
    reasonTags,
    note: typeof obj.note === 'string' ? obj.note.slice(0, 500) : '',
    ...(distilledInsights.length > 0 ? { distilledInsights } : {}),
    updatedAt: Math.max(0, Math.floor(clampNum(obj.updatedAt, 0, Number.MAX_SAFE_INTEGER, 0))),
  };
}

export function sanitizeStorageSnapshot(
  raw: unknown,
  fallbackTheme: ThemeMode = 'light',
): CalcCraftStorage | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion !== 1) return null;

  const theme: ThemeMode =
    obj.theme === 'dark' || obj.theme === 'light' ? obj.theme : fallbackTheme;

  const rawDrill =
    obj.drill && typeof obj.drill === 'object'
      ? (obj.drill as Record<string, unknown>)
      : {};
  const rawItems =
    rawDrill.items && typeof rawDrill.items === 'object'
      ? (rawDrill.items as Record<string, unknown>)
      : {};
  const items: Record<string, FormulaProgress> = {};
  for (const [id, entry] of Object.entries(rawItems)) {
    const clean = sanitizeFormulaProgress(entry);
    if (clean) items[id] = clean;
  }

  const totalAnswered = Math.max(
    0,
    Math.floor(clampNum(rawDrill.totalAnswered, 0, 10_000_000, 0)),
  );
  const totalCorrect = Math.min(
    totalAnswered,
    Math.max(0, Math.floor(clampNum(rawDrill.totalCorrect, 0, 10_000_000, 0))),
  );
  const currentCombo = Math.max(
    0,
    Math.floor(clampNum(rawDrill.currentCombo, 0, 1_000_000, 0)),
  );
  const bestCombo = Math.max(
    currentCombo,
    Math.floor(clampNum(rawDrill.bestCombo, 0, 1_000_000, 0)),
  );

  const rawConcepts =
    obj.concepts && typeof obj.concepts === 'object'
      ? (obj.concepts as Record<string, unknown>)
      : {};
  const rawConceptItems =
    rawConcepts.items && typeof rawConcepts.items === 'object'
      ? (rawConcepts.items as Record<string, unknown>)
      : {};
  const conceptItems: Record<string, FormulaProgress> = {};
  for (const [id, entry] of Object.entries(rawConceptItems)) {
    const clean = sanitizeFormulaProgress(entry);
    if (clean) conceptItems[id] = clean;
  }

  const rawTrigger =
    obj.trigger && typeof obj.trigger === 'object'
      ? (obj.trigger as Record<string, unknown>)
      : {};
  const rawRecords =
    rawTrigger.records && typeof rawTrigger.records === 'object'
      ? (rawTrigger.records as Record<string, unknown>)
      : {};
  const records: Record<string, TriggerRecord> = {};
  for (const [id, entry] of Object.entries(rawRecords)) {
    const clean = sanitizeTriggerRecord(entry);
    if (clean) records[id] = clean;
  }

  const rawTrickItems =
    rawTrigger.trickItems && typeof rawTrigger.trickItems === 'object'
      ? (rawTrigger.trickItems as Record<string, unknown>)
      : {};
  const trickItems: Record<string, FormulaProgress> = {};
  for (const [id, entry] of Object.entries(rawTrickItems)) {
    const clean = sanitizeFormulaProgress(entry);
    if (clean) trickItems[id] = clean;
  }

  const rawExam =
    obj.exam && typeof obj.exam === 'object'
      ? (obj.exam as Record<string, unknown>)
      : {};
  const rawExamRecords =
    rawExam.records && typeof rawExam.records === 'object'
      ? (rawExam.records as Record<string, unknown>)
      : {};
  const examRecords: Record<string, ExamProblemRecord> = {};
  for (const [id, entry] of Object.entries(rawExamRecords)) {
    const clean = sanitizeExamRecord(entry);
    if (clean) examRecords[id] = clean;
  }
  const mockHistory = (Array.isArray(rawExam.mockHistory) ? rawExam.mockHistory : [])
    .map(sanitizeMockSummary)
    .filter((entry): entry is MockExamSummary => entry !== null)
    .slice(0, MAX_MOCK_HISTORY);

  const rawPractice =
    obj.practice && typeof obj.practice === 'object'
      ? (obj.practice as Record<string, unknown>)
      : {};
  const rawPracticeRecords =
    rawPractice.records && typeof rawPractice.records === 'object'
      ? (rawPractice.records as Record<string, unknown>)
      : {};
  const practiceRecords: Record<string, PracticeQuestionRecord> = {};
  for (const [id, entry] of Object.entries(rawPracticeRecords)) {
    const clean = sanitizePracticeRecord(entry);
    if (clean) practiceRecords[id] = clean;
  }
  const savedAiQuestions = (
    Array.isArray(rawPractice.savedAiQuestions) ? rawPractice.savedAiQuestions : []
  )
    .map(sanitizeSavedAiQuestion)
    .filter((q): q is PracticeQuestion => q !== null)
    .slice(0, MAX_SAVED_AI_QUESTIONS);
  const reviewIntervalHours = sanitizeIntervalHours(rawPractice.reviewIntervalHours);

  return {
    schemaVersion: 1,
    theme,
    drill: {
      currentCombo,
      bestCombo,
      totalAnswered,
      totalCorrect,
      items,
    },
    concepts: {
      items: conceptItems,
    },
    trigger: {
      records,
      trickItems,
    },
    exam: {
      records: examRecords,
      mockHistory,
    },
    practice: {
      records: practiceRecords,
      savedAiQuestions,
      reviewIntervalHours,
    },
  };
}

export function sanitizeCustomCardsSnapshot(raw: unknown): CustomFormulaRecord[] {
  if (!Array.isArray(raw)) return [];
  const result: CustomFormulaRecord[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    if (
      typeof obj.id !== 'string' ||
      !obj.id.trim() ||
      typeof obj.title !== 'string' ||
      !obj.title.trim() ||
      typeof obj.promptRaw !== 'string' ||
      !obj.promptRaw.trim() ||
      typeof obj.answerRaw !== 'string' ||
      !obj.answerRaw.trim()
    ) {
      continue;
    }

    const category: FormulaCategory =
      typeof obj.category === 'string' && VALID_CATEGORIES.has(obj.category)
        ? (obj.category as FormulaCategory)
        : 'exam_tricks';

    const trickTopic: TrickTopicTag | undefined =
      category === 'exam_tricks'
        ? typeof obj.trickTopic === 'string' && VALID_TRICK_TOPICS.has(obj.trickTopic)
          ? (obj.trickTopic as TrickTopicTag)
          : '极限与连续'
        : undefined;

    const rawD = Array.isArray(obj.distractorsRaw) ? obj.distractorsRaw : [];
    result.push({
      id: obj.id,
      category,
      trickTopic,
      title: obj.title.trim(),
      promptRaw: obj.promptRaw.trim(),
      answerRaw: obj.answerRaw.trim(),
      distractorsRaw: [
        typeof rawD[0] === 'string' ? rawD[0].trim() : '',
        typeof rawD[1] === 'string' ? rawD[1].trim() : '',
        typeof rawD[2] === 'string' ? rawD[2].trim() : '',
      ],
      mnemonicRaw: typeof obj.mnemonicRaw === 'string' ? obj.mnemonicRaw.trim() : '',
      createdAt:
        typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt)
          ? Math.max(0, Math.floor(obj.createdAt))
          : Date.now(),
    });
  }
  return result;
}

export function sanitizeSyncMeta(raw: unknown, now = Date.now()): SyncMeta {
  if (!raw || typeof raw !== 'object') {
    return createEmptySyncMeta();
  }
  const obj = raw as Record<string, unknown>;
  const drillResetAt =
    typeof obj.drillResetAt === 'number' && Number.isFinite(obj.drillResetAt) && obj.drillResetAt > 0
      ? Math.floor(obj.drillResetAt)
      : undefined;
  const trickResetAt =
    typeof obj.trickResetAt === 'number' && Number.isFinite(obj.trickResetAt) && obj.trickResetAt > 0
      ? Math.floor(obj.trickResetAt)
      : undefined;
  const conceptsResetAt =
    typeof obj.conceptsResetAt === 'number' && Number.isFinite(obj.conceptsResetAt) && obj.conceptsResetAt > 0
      ? Math.floor(obj.conceptsResetAt)
      : undefined;

  const deletedCustomIds: Record<string, number> = {};
  if (obj.deletedCustomIds && typeof obj.deletedCustomIds === 'object') {
    for (const [id, ts] of Object.entries(obj.deletedCustomIds as Record<string, unknown>)) {
      if (
        typeof ts === 'number' &&
        Number.isFinite(ts) &&
        ts > 0 &&
        now - ts < TOMBSTONE_MAX_AGE_MS
      ) {
        deletedCustomIds[id] = Math.floor(ts);
      }
    }
  }

  const deletedAiQuestionIds: Record<string, number> = {};
  if (obj.deletedAiQuestionIds && typeof obj.deletedAiQuestionIds === 'object') {
    for (const [id, ts] of Object.entries(obj.deletedAiQuestionIds as Record<string, unknown>)) {
      if (
        typeof ts === 'number' &&
        Number.isFinite(ts) &&
        ts > 0 &&
        now - ts < TOMBSTONE_MAX_AGE_MS
      ) {
        deletedAiQuestionIds[id] = Math.floor(ts);
      }
    }
  }

  return {
    ...(drillResetAt ? { drillResetAt } : {}),
    ...(trickResetAt ? { trickResetAt } : {}),
    ...(conceptsResetAt ? { conceptsResetAt } : {}),
    deletedCustomIds,
    deletedAiQuestionIds,
  };
}

function mergeFormulaProgressEntry(
  a: FormulaProgress | undefined,
  b: FormulaProgress | undefined,
  resetAt = 0,
): FormulaProgress | undefined {
  const validA = a && a.lastReviewedAt >= resetAt ? a : undefined;
  const validB = b && b.lastReviewedAt >= resetAt ? b : undefined;
  if (!validA) return validB ? { ...validB } : undefined;
  if (!validB) return { ...validA };

  if (validA.attempts !== validB.attempts) {
    return validA.attempts > validB.attempts ? { ...validA } : { ...validB };
  }
  if (validA.lastReviewedAt !== validB.lastReviewedAt) {
    return validA.lastReviewedAt > validB.lastReviewedAt ? { ...validA } : { ...validB };
  }
  return validA.mastery >= validB.mastery ? { ...validA } : { ...validB };
}

function mergeProgressMap(
  localMap: Record<string, FormulaProgress>,
  remoteMap: Record<string, FormulaProgress>,
  resetAt = 0,
): Record<string, FormulaProgress> {
  const keys = new Set([...Object.keys(localMap), ...Object.keys(remoteMap)]);
  const merged: Record<string, FormulaProgress> = {};
  for (const key of keys) {
    const entry = mergeFormulaProgressEntry(localMap[key], remoteMap[key], resetAt);
    if (entry) {
      merged[key] = entry;
    }
  }
  return merged;
}

function latestReviewedAt(items: Record<string, FormulaProgress>): number {
  let maxTs = 0;
  for (const item of Object.values(items)) {
    if (item.lastReviewedAt > maxTs) maxTs = item.lastReviewedAt;
  }
  return maxTs;
}

export function mergeSyncMeta(local: SyncMeta, remote: SyncMeta, now = Date.now()): SyncMeta {
  const drillResetAt = Math.max(local.drillResetAt ?? 0, remote.drillResetAt ?? 0) || undefined;
  const trickResetAt = Math.max(local.trickResetAt ?? 0, remote.trickResetAt ?? 0) || undefined;
  const conceptsResetAt =
    Math.max(local.conceptsResetAt ?? 0, remote.conceptsResetAt ?? 0) || undefined;

  const deletedCustomIds: Record<string, number> = {};
  const allDeletedIds = new Set([
    ...Object.keys(local.deletedCustomIds),
    ...Object.keys(remote.deletedCustomIds),
  ]);
  for (const id of allDeletedIds) {
    const ts = Math.max(local.deletedCustomIds[id] ?? 0, remote.deletedCustomIds[id] ?? 0);
    if (ts > 0 && now - ts < TOMBSTONE_MAX_AGE_MS) {
      deletedCustomIds[id] = ts;
    }
  }

  const deletedAiQuestionIds: Record<string, number> = {};
  const allDeletedAiIds = new Set([
    ...Object.keys(local.deletedAiQuestionIds ?? {}),
    ...Object.keys(remote.deletedAiQuestionIds ?? {}),
  ]);
  for (const id of allDeletedAiIds) {
    const ts = Math.max(
      local.deletedAiQuestionIds?.[id] ?? 0,
      remote.deletedAiQuestionIds?.[id] ?? 0,
    );
    if (ts > 0 && now - ts < TOMBSTONE_MAX_AGE_MS) {
      deletedAiQuestionIds[id] = ts;
    }
  }

  return {
    ...(drillResetAt ? { drillResetAt } : {}),
    ...(trickResetAt ? { trickResetAt } : {}),
    ...(conceptsResetAt ? { conceptsResetAt } : {}),
    deletedCustomIds,
    deletedAiQuestionIds,
  };
}

export function mergeCalcCraftStorage(
  local: CalcCraftStorage,
  remote: CalcCraftStorage,
  mergedMeta: SyncMeta,
): CalcCraftStorage {
  const drillResetAt = mergedMeta.drillResetAt ?? 0;
  const trickResetAt = mergedMeta.trickResetAt ?? 0;
  const conceptsResetAt = mergedMeta.conceptsResetAt ?? 0;

  const mergedDrillItems = mergeProgressMap(
    local.drill.items,
    remote.drill.items,
    drillResetAt,
  );
  const mergedConceptItems = mergeProgressMap(
    local.concepts?.items ?? {},
    remote.concepts?.items ?? {},
    conceptsResetAt,
  );
  const mergedTrickItems = mergeProgressMap(
    local.trigger.trickItems,
    remote.trigger.trickItems,
    trickResetAt,
  );

  // Drill summary counters respect resetAt when a device intentionally cleared drill history
  const localLatest = latestReviewedAt(local.drill.items);
  const remoteLatest = latestReviewedAt(remote.drill.items);
  const localStaleFromReset = drillResetAt > 0 && localLatest < drillResetAt;
  const remoteStaleFromReset = drillResetAt > 0 && remoteLatest < drillResetAt;

  let totalAnswered = 0;
  let totalCorrect = 0;
  let currentCombo = 0;
  let bestCombo = 0;

  if (localStaleFromReset && remoteStaleFromReset) {
    totalAnswered = 0;
    totalCorrect = 0;
    currentCombo = 0;
    bestCombo = 0;
  } else if (localStaleFromReset) {
    totalAnswered = remote.drill.totalAnswered;
    totalCorrect = remote.drill.totalCorrect;
    currentCombo = remote.drill.currentCombo;
    bestCombo = remote.drill.bestCombo;
  } else if (remoteStaleFromReset) {
    totalAnswered = local.drill.totalAnswered;
    totalCorrect = local.drill.totalCorrect;
    currentCombo = local.drill.currentCombo;
    bestCombo = local.drill.bestCombo;
  } else {
    const preferLocal =
      local.drill.totalAnswered !== remote.drill.totalAnswered
        ? local.drill.totalAnswered > remote.drill.totalAnswered
        : localLatest >= remoteLatest;
    const primary = preferLocal ? local.drill : remote.drill;
    const sumItemAttempts = Object.entries(mergedDrillItems)
      .filter(([id]) => !id.startsWith('tk-'))
      .reduce((acc, [, v]) => acc + v.attempts, 0);
    const sumItemCorrect = Object.entries(mergedDrillItems)
      .filter(([id]) => !id.startsWith('tk-'))
      .reduce((acc, [, v]) => acc + v.correct, 0);

    totalAnswered = Math.max(primary.totalAnswered, sumItemAttempts);
    totalCorrect = Math.min(totalAnswered, Math.max(primary.totalCorrect, sumItemCorrect));
    currentCombo = primary.currentCombo;
    bestCombo = Math.max(local.drill.bestCombo, remote.drill.bestCombo, currentCombo);
  }

  // Trigger problem records
  const triggerIds = new Set([
    ...Object.keys(local.trigger.records),
    ...Object.keys(remote.trigger.records),
  ]);
  const triggerRecords: Record<string, TriggerRecord> = {};
  for (const id of triggerIds) {
    const a = local.trigger.records[id];
    const b = remote.trigger.records[id];
    if (a && b) {
      const completed = a.completed || b.completed;
      const bestMistakes =
        a.completed && b.completed
          ? Math.min(a.bestMistakes, b.bestMistakes)
          : a.completed
            ? a.bestMistakes
            : b.bestMistakes;
      const completedAt = Math.max(a.completedAt ?? 0, b.completedAt ?? 0) || undefined;
      triggerRecords[id] = { completed, bestMistakes, completedAt };
    } else if (a) {
      triggerRecords[id] = { ...a };
    } else if (b) {
      triggerRecords[id] = { ...b };
    }
  }

  // Final exam problem records
  const examIds = new Set([
    ...Object.keys(local.exam.records),
    ...Object.keys(remote.exam.records),
  ]);
  const examRecords: Record<string, ExamProblemRecord> = {};
  for (const id of examIds) {
    const a = local.exam.records[id];
    const b = remote.exam.records[id];
    if (a && b) {
      const completed = a.completed || b.completed;
      const maxScore = Math.max(a.maxScore, b.maxScore);
      const bestScore =
        a.completed && b.completed
          ? Math.max(a.bestScore, b.bestScore)
          : a.completed
            ? a.bestScore
            : b.bestScore;
      const bestMistakes =
        a.completed && b.completed
          ? Math.min(a.bestMistakes, b.bestMistakes)
          : a.completed
            ? a.bestMistakes
            : b.bestMistakes;
      const completedAt = Math.max(a.completedAt ?? 0, b.completedAt ?? 0) || undefined;
      examRecords[id] = {
        completed,
        bestScore: Math.min(maxScore, bestScore),
        maxScore,
        bestMistakes,
        completedAt,
      };
    } else if (a) {
      examRecords[id] = { ...a };
    } else if (b) {
      examRecords[id] = { ...b };
    }
  }

  // Mock exam history deduplicated by ID
  const mockById = new Map<string, MockExamSummary>();
  for (const entry of [...local.exam.mockHistory, ...remote.exam.mockHistory]) {
    const prev = mockById.get(entry.id);
    if (!prev || entry.completedAt > prev.completedAt) {
      mockById.set(entry.id, { ...entry });
    }
  }
  const mockHistory = [...mockById.values()]
    .sort((a, b) => b.completedAt - a.completedAt)
    .slice(0, MAX_MOCK_HISTORY);

  // Practice Arena records, distilled insights, 3-stage mastery & saved AI questions merge
  const deletedAiIds = mergedMeta.deletedAiQuestionIds ?? {};
  const localPracticeRecords = local.practice?.records ?? {};
  const remotePracticeRecords = remote.practice?.records ?? {};
  const practiceIds = new Set([
    ...Object.keys(localPracticeRecords),
    ...Object.keys(remotePracticeRecords),
  ]);
  const practiceRecords: Record<string, PracticeQuestionRecord> = {};
  for (const id of practiceIds) {
    const a = localPracticeRecords[id];
    const b = remotePracticeRecords[id];
    const deletedAt = deletedAiIds[id];
    const maxUpdated = Math.max(a?.updatedAt ?? 0, b?.updatedAt ?? 0);
    if (deletedAt && deletedAt >= maxUpdated) {
      continue;
    }
    if (a && b) {
      const newer = a.updatedAt >= b.updatedAt ? a : b;
      const older = a.updatedAt >= b.updatedAt ? b : a;
      const attempts = Math.max(a.attempts, b.attempts);
      const correctCount = Math.min(attempts, Math.max(a.correctCount, b.correctCount));
      const maxScore =
        a.maxScore !== undefined || b.maxScore !== undefined
          ? Math.max(a.maxScore ?? 0, b.maxScore ?? 0)
          : undefined;
      const bestScore =
        a.bestScore !== undefined || b.bestScore !== undefined
          ? Math.max(a.bestScore ?? 0, b.bestScore ?? 0)
          : undefined;

      // Union distilled insights deduplicated by text
      const insightByText = new Map<string, DistilledInsight>();
      for (const ins of [...(older.distilledInsights ?? []), ...(newer.distilledInsights ?? [])]) {
        insightByText.set(ins.text, { ...ins });
      }
      const mergedInsights = [...insightByText.values()]
        .sort((x, y) => y.createdAt - x.createdAt)
        .slice(0, 15);
      const stage = getEffectiveMistakeStage(newer);

      practiceRecords[id] = {
        attempts,
        correctCount,
        lastStatus: newer.lastStatus,
        ...(bestScore !== undefined ? { bestScore } : {}),
        ...(maxScore !== undefined ? { maxScore } : {}),
        ...(newer.lastAnswerText ?? older.lastAnswerText
          ? { lastAnswerText: newer.lastAnswerText ?? older.lastAnswerText }
          : {}),
        ...(newer.lastFeedback ?? older.lastFeedback
          ? { lastFeedback: newer.lastFeedback ?? older.lastFeedback }
          : {}),
        inMistakeBook: newer.inMistakeBook,
        mistakeResolved: stage === 'mastered',
        mistakeStage: stage,
        ...(newer.firstPassedAt ? { firstPassedAt: newer.firstPassedAt } : {}),
        ...(newer.reviewDueAt ? { reviewDueAt: newer.reviewDueAt } : {}),
        ...(newer.masteredAt ? { masteredAt: newer.masteredAt } : {}),
        mistakeCount: Math.max(a.mistakeCount, b.mistakeCount),
        ...(newer.manualBookmarked ? { manualBookmarked: true } : {}),
        reasonTags: newer.reasonTags.length > 0 ? [...newer.reasonTags] : [...older.reasonTags],
        note: newer.note || older.note,
        ...(mergedInsights.length > 0 ? { distilledInsights: mergedInsights } : {}),
        updatedAt: Math.max(a.updatedAt, b.updatedAt),
      };
    } else if (a) {
      practiceRecords[id] = {
        ...a,
        reasonTags: [...a.reasonTags],
        ...(a.distilledInsights ? { distilledInsights: a.distilledInsights.map((x) => ({ ...x })) } : {}),
      };
    } else if (b) {
      practiceRecords[id] = {
        ...b,
        reasonTags: [...b.reasonTags],
        ...(b.distilledInsights ? { distilledInsights: b.distilledInsights.map((x) => ({ ...x })) } : {}),
      };
    }
  }

  const aiById = new Map<string, PracticeQuestion>();
  for (const q of [
    ...(remote.practice?.savedAiQuestions ?? []),
    ...(local.practice?.savedAiQuestions ?? []),
  ]) {
    const deletedAt = deletedAiIds[q.id];
    if (deletedAt && deletedAt >= (q.createdAt ?? 0)) {
      continue;
    }
    const existing = aiById.get(q.id);
    if (!existing || (q.createdAt ?? 0) >= (existing.createdAt ?? 0)) {
      aiById.set(q.id, q);
    }
  }
  const savedAiQuestions = [...aiById.values()]
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
    .slice(0, MAX_SAVED_AI_QUESTIONS);

  return {
    schemaVersion: 1,
    // Keep current device's light/dark theme preference
    theme: local.theme,
    drill: {
      currentCombo,
      bestCombo,
      totalAnswered,
      totalCorrect,
      items: mergedDrillItems,
    },
    concepts: {
      items: mergedConceptItems,
    },
    trigger: {
      records: triggerRecords,
      trickItems: mergedTrickItems,
    },
    exam: {
      records: examRecords,
      mockHistory,
    },
    practice: {
      records: practiceRecords,
      savedAiQuestions,
      reviewIntervalHours: local.practice?.reviewIntervalHours ?? remote.practice?.reviewIntervalHours ?? 24,
    },
  };
}

export function mergeCustomCards(
  local: CustomFormulaRecord[],
  remote: CustomFormulaRecord[],
  mergedMeta: SyncMeta,
): CustomFormulaRecord[] {
  const byId = new Map<string, CustomFormulaRecord>();
  for (const card of [...local, ...remote]) {
    const deletedAt = mergedMeta.deletedCustomIds[card.id];
    if (deletedAt && deletedAt >= card.createdAt) {
      continue;
    }
    const existing = byId.get(card.id);
    if (!existing || card.createdAt > existing.createdAt) {
      byId.set(card.id, { ...card });
    }
  }
  return [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
}

export function mergeSyncPayloads(
  local: SyncPayload,
  remote: SyncPayload,
  now = Date.now(),
): SyncPayload {
  const mergedMeta = mergeSyncMeta(local.meta, remote.meta, now);
  return {
    schemaVersion: 1,
    state: mergeCalcCraftStorage(local.state, remote.state, mergedMeta),
    customCards: mergeCustomCards(local.customCards, remote.customCards, mergedMeta),
    meta: mergedMeta,
  };
}

function stableSortObject(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stableSortObject);
  }
  if (value && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[key];
      if (v !== undefined) {
        sorted[key] = stableSortObject(v);
      }
    }
    return sorted;
  }
  return value;
}

/**
 * Canonical fingerprint ignoring device-local `theme`, so pulling identical
 * content never triggers redundant push loops.
 */
export function computeSyncFingerprint(payload: SyncPayload): string {
  return JSON.stringify(
    stableSortObject({
      schemaVersion: payload.schemaVersion,
      drill: payload.state.drill,
      trigger: payload.state.trigger,
      exam: payload.state.exam,
      practice: payload.state.practice,
      customCards: payload.customCards,
      meta: payload.meta,
    }),
  );
}

export function buildBackupEnvelope(
  state: CalcCraftStorage,
  customCards: CustomFormulaRecord[],
  meta: SyncMeta,
): BackupEnvelope {
  return {
    app: 'CalcCraft',
    backupVersion: 1,
    exportedAt: Date.now(),
    state,
    customCards,
    meta,
  };
}

export function parseBackupEnvelope(
  rawText: string,
  fallbackTheme: ThemeMode,
): { payload: SyncPayload; exportedAt: number | null } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('文件不是有效的 JSON 格式。');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('备份文件结构无效。');
  }

  const obj = parsed as Record<string, unknown>;
  // Accept both our BackupEnvelope format and raw SyncPayload format
  const rawState = obj.state ?? (obj.schemaVersion === 1 ? obj : null);
  const cleanState = sanitizeStorageSnapshot(rawState, fallbackTheme);
  if (!cleanState) {
    throw new Error('未识别到有效的 CalcCraft 学习进度数据。');
  }

  const cleanCards = sanitizeCustomCardsSnapshot(obj.customCards);
  const cleanMeta = sanitizeSyncMeta(obj.meta);
  const exportedAt =
    typeof obj.exportedAt === 'number' && Number.isFinite(obj.exportedAt)
      ? obj.exportedAt
      : null;

  return {
    payload: {
      schemaVersion: 1,
      state: cleanState,
      customCards: cleanCards,
      meta: cleanMeta,
    },
    exportedAt,
  };
}
