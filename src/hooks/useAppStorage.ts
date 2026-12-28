import { useCallback, useEffect, useState } from 'react';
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
import {
  STORAGE_KEY,
  type CalcCraftStorage,
  type ExamProblemRecord,
  type FormulaProgress,
  type MockExamSummary,
  type ThemeMode,
  type TriggerRecord,
} from '../types/storage';
import {
  applyReviewOutcome,
  DEFAULT_WEIGHT,
  MAX_WEIGHT,
  MIN_WEIGHT,
  type ReviewOutcome,
} from '../utils/weightedPicker';
import { applyThemeToDocument, detectInitialTheme } from './useTheme';

function createEmptyDrillState(): CalcCraftStorage['drill'] {
  return {
    currentCombo: 0,
    bestCombo: 0,
    totalAnswered: 0,
    totalCorrect: 0,
    items: {},
  };
}

export function createDefaultStorage(theme: ThemeMode): CalcCraftStorage {
  return {
    schemaVersion: 1,
    theme,
    drill: createEmptyDrillState(),
    concepts: {
      items: {},
    },
    trigger: {
      records: {},
      trickItems: {},
    },
    exam: {
      records: {},
      mockHistory: [],
    },
    practice: {
      records: {},
      savedAiQuestions: [],
      reviewIntervalHours: 24,
    },
  };
}

const VALID_REASON_TAGS = new Set<string>(MISTAKE_REASON_OPTIONS.map((r) => r.id));
const VALID_CHAPTER_IDS = new Set<string>(PRACTICE_CHAPTERS.map((c) => c.id));
const MAX_SAVED_AI_QUESTIONS = 60;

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
        Math.floor(clampNumber(obj.createdAt, 0, Number.MAX_SAFE_INTEGER, Date.now())),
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
  if (type !== 'choice' && type !== 'fill' && type !== 'written') {
    return null;
  }
  if (type === 'choice' && (!Array.isArray(obj.options) || obj.options.length !== 4)) {
    return null;
  }
  if (type === 'fill' && typeof obj.answerTex !== 'string') {
    return null;
  }
  if (type === 'written' && !Array.isArray(obj.rubric)) {
    return null;
  }
  return {
    ...(obj as unknown as PracticeQuestion),
    chapter: obj.chapter as PracticeChapterId,
    isAiGenerated: true,
  };
}

function sanitizePracticeRecord(raw: unknown): PracticeQuestionRecord | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const attempts = Math.max(0, Math.floor(clampNumber(obj.attempts, 0, 1_000_000, 0)));
  const correctCount = Math.min(
    attempts,
    Math.max(0, Math.floor(clampNumber(obj.correctCount, 0, 1_000_000, 0))),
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
      ? Math.max(1, Math.floor(clampNumber(obj.maxScore, 1, 100, 10)))
      : undefined;
  const bestScore =
    typeof obj.bestScore === 'number' && Number.isFinite(obj.bestScore)
      ? Math.floor(clampNumber(obj.bestScore, 0, maxScore ?? 100, 0))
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
    mistakeCount: Math.max(
      0,
      Math.floor(clampNumber(obj.mistakeCount, 0, 100_000, 0)),
    ),
    ...(obj.manualBookmarked ? { manualBookmarked: true } : {}),
    reasonTags,
    note: typeof obj.note === 'string' ? obj.note.slice(0, 500) : '',
    ...(distilledInsights.length > 0 ? { distilledInsights } : {}),
    updatedAt: Math.max(
      0,
      Math.floor(clampNumber(obj.updatedAt, 0, Number.MAX_SAFE_INTEGER, 0)),
    ),
  };
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

function sanitizeFormulaProgress(raw: unknown): FormulaProgress | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const attempts = Math.max(0, Math.floor(clampNumber(obj.attempts, 0, 1_000_000, 0)));
  const correct = Math.min(
    attempts,
    Math.max(0, Math.floor(clampNumber(obj.correct, 0, 1_000_000, 0))),
  );
  const wrongStreak = Math.max(0, Math.floor(clampNumber(obj.wrongStreak, 0, 10_000, 0)));
  const mastery = Math.round(clampNumber(obj.mastery, 0, 100, 0));
  const weight =
    Math.round(clampNumber(obj.weight, MIN_WEIGHT, MAX_WEIGHT, DEFAULT_WEIGHT) * 100) /
    100;
  const lastReviewedAt = Math.max(
    0,
    Math.floor(clampNumber(obj.lastReviewedAt, 0, Number.MAX_SAFE_INTEGER, 0)),
  );
  const nextReviewAt =
    typeof obj.nextReviewAt === 'number' && Number.isFinite(obj.nextReviewAt) && obj.nextReviewAt > 0
      ? Math.floor(clampNumber(obj.nextReviewAt, 0, Number.MAX_SAFE_INTEGER, 0))
      : undefined;
  const intervalHours =
    typeof obj.intervalHours === 'number' && Number.isFinite(obj.intervalHours) && obj.intervalHours >= 0
      ? Math.round(clampNumber(obj.intervalHours, 0, 720, 0) * 100) / 100
      : undefined;
  const easeFactor =
    typeof obj.easeFactor === 'number' && Number.isFinite(obj.easeFactor)
      ? Math.round(clampNumber(obj.easeFactor, 1.3, 2.8, 2.3) * 100) / 100
      : undefined;
  const reps =
    typeof obj.reps === 'number' && Number.isFinite(obj.reps)
      ? Math.max(0, Math.floor(clampNumber(obj.reps, 0, 10_000, 0)))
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
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const completed = Boolean(obj.completed);
  const bestMistakes = Math.max(
    0,
    Math.floor(clampNumber(obj.bestMistakes, 0, 10_000, 0)),
  );
  const completedAt =
    typeof obj.completedAt === 'number' && Number.isFinite(obj.completedAt)
      ? Math.max(0, Math.floor(obj.completedAt))
      : undefined;

  return { completed, bestMistakes, completedAt };
}

function sanitizeExamProblemRecord(raw: unknown): ExamProblemRecord | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const maxScore = Math.max(1, Math.floor(clampNumber(obj.maxScore, 1, 100, 10)));
  const bestScore = Math.floor(clampNumber(obj.bestScore, 0, maxScore, 0));
  const bestMistakes = Math.max(
    0,
    Math.floor(clampNumber(obj.bestMistakes, 0, 10_000, 0)),
  );
  const completedAt =
    typeof obj.completedAt === 'number' && Number.isFinite(obj.completedAt)
      ? Math.max(0, Math.floor(obj.completedAt))
      : undefined;

  return {
    completed: Boolean(obj.completed),
    bestScore,
    maxScore,
    bestMistakes,
    completedAt,
  };
}

function sanitizeMockExamSummary(raw: unknown): MockExamSummary | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || typeof obj.presetTitle !== 'string') {
    return null;
  }
  const maxScore = Math.max(1, Math.floor(clampNumber(obj.maxScore, 1, 500, 50)));
  const score = Math.floor(clampNumber(obj.score, 0, maxScore, 0));
  const problemCount = Math.max(
    1,
    Math.floor(clampNumber(obj.problemCount, 1, 50, 5)),
  );
  return {
    id: obj.id,
    presetTitle: obj.presetTitle,
    score,
    maxScore,
    elapsedSeconds: Math.max(
      0,
      Math.floor(clampNumber(obj.elapsedSeconds, 0, 86_400, 0)),
    ),
    problemCount,
    perfectCount: Math.floor(clampNumber(obj.perfectCount, 0, problemCount, 0)),
    completedAt: Math.max(
      0,
      Math.floor(clampNumber(obj.completedAt, 0, Number.MAX_SAFE_INTEGER, Date.now())),
    ),
  };
}

function loadStorage(): CalcCraftStorage {
  const fallbackTheme = detectInitialTheme();
  const defaults = createDefaultStorage(fallbackTheme);

  if (typeof window === 'undefined') {
    return defaults;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return defaults;
    }

    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || parsed.schemaVersion !== 1) {
      return defaults;
    }

    const theme: ThemeMode =
      parsed.theme === 'dark' || parsed.theme === 'light'
        ? parsed.theme
        : fallbackTheme;

    const rawDrill =
      parsed.drill && typeof parsed.drill === 'object'
        ? (parsed.drill as Record<string, unknown>)
        : {};
    const rawItems =
      rawDrill.items && typeof rawDrill.items === 'object'
        ? (rawDrill.items as Record<string, unknown>)
        : {};

    const items: Record<string, FormulaProgress> = {};
    for (const [id, entry] of Object.entries(rawItems)) {
      const clean = sanitizeFormulaProgress(entry);
      if (clean) {
        items[id] = clean;
      }
    }

    const totalAnswered = Math.max(
      0,
      Math.floor(clampNumber(rawDrill.totalAnswered, 0, 10_000_000, 0)),
    );
    const totalCorrect = Math.min(
      totalAnswered,
      Math.max(0, Math.floor(clampNumber(rawDrill.totalCorrect, 0, 10_000_000, 0))),
    );
    const currentCombo = Math.max(
      0,
      Math.floor(clampNumber(rawDrill.currentCombo, 0, 1_000_000, 0)),
    );
    const bestCombo = Math.max(
      currentCombo,
      Math.floor(clampNumber(rawDrill.bestCombo, 0, 1_000_000, 0)),
    );

    const rawConcepts =
      parsed.concepts && typeof parsed.concepts === 'object'
        ? (parsed.concepts as Record<string, unknown>)
        : {};
    const rawConceptItems =
      rawConcepts.items && typeof rawConcepts.items === 'object'
        ? (rawConcepts.items as Record<string, unknown>)
        : {};
    const conceptItems: Record<string, FormulaProgress> = {};
    for (const [id, entry] of Object.entries(rawConceptItems)) {
      const clean = sanitizeFormulaProgress(entry);
      if (clean) {
        conceptItems[id] = clean;
      }
    }

    const rawTrigger =
      parsed.trigger && typeof parsed.trigger === 'object'
        ? (parsed.trigger as Record<string, unknown>)
        : {};
    const rawRecords =
      rawTrigger.records && typeof rawTrigger.records === 'object'
        ? (rawTrigger.records as Record<string, unknown>)
        : {};

    const records: Record<string, TriggerRecord> = {};
    for (const [id, entry] of Object.entries(rawRecords)) {
      const clean = sanitizeTriggerRecord(entry);
      if (clean) {
        records[id] = clean;
      }
    }

    const rawTrickItems =
      rawTrigger.trickItems && typeof rawTrigger.trickItems === 'object'
        ? (rawTrigger.trickItems as Record<string, unknown>)
        : {};
    const trickItems: Record<string, FormulaProgress> = {};
    for (const [id, entry] of Object.entries(rawTrickItems)) {
      const clean = sanitizeFormulaProgress(entry);
      if (clean) {
        trickItems[id] = clean;
      }
    }
    // Seamless migration: carry over any built-in `tk-*` progress saved earlier in drill.items
    for (const [id, entry] of Object.entries(items)) {
      if (id.startsWith('tk-') && !trickItems[id]) {
        trickItems[id] = entry;
      }
    }

    const rawExam =
      parsed.exam && typeof parsed.exam === 'object'
        ? (parsed.exam as Record<string, unknown>)
        : {};
    const rawExamRecords =
      rawExam.records && typeof rawExam.records === 'object'
        ? (rawExam.records as Record<string, unknown>)
        : {};
    const examRecords: Record<string, ExamProblemRecord> = {};
    for (const [id, entry] of Object.entries(rawExamRecords)) {
      const clean = sanitizeExamProblemRecord(entry);
      if (clean) {
        examRecords[id] = clean;
      }
    }
    const rawMockHistory = Array.isArray(rawExam.mockHistory)
      ? rawExam.mockHistory
      : [];
    const mockHistory = rawMockHistory
      .map(sanitizeMockExamSummary)
      .filter((entry): entry is MockExamSummary => entry !== null)
      .slice(0, 20);

    const rawPractice =
      parsed.practice && typeof parsed.practice === 'object'
        ? (parsed.practice as Record<string, unknown>)
        : {};
    const rawPracticeRecords =
      rawPractice.records && typeof rawPractice.records === 'object'
        ? (rawPractice.records as Record<string, unknown>)
        : {};
    const practiceRecords: Record<string, PracticeQuestionRecord> = {};
    for (const [id, entry] of Object.entries(rawPracticeRecords)) {
      const clean = sanitizePracticeRecord(entry);
      if (clean) {
        practiceRecords[id] = clean;
      }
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
  } catch {
    return defaults;
  }
}

export function useAppStorage() {
  const [storage, setStorage] = useState<CalcCraftStorage>(loadStorage);

  useEffect(() => {
    applyThemeToDocument(storage.theme);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(storage));
    } catch {
      // ignore localStorage quota or private browsing errors
    }
  }, [storage]);

  const toggleTheme = useCallback(() => {
    setStorage((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  const recordDrillOutcome = useCallback(
    (formulaId: string, outcome: ReviewOutcome) => {
      const now = Date.now();
      setStorage((prev) => {
        const updatedItem = applyReviewOutcome(
          prev.drill.items[formulaId],
          outcome,
          now,
        );
        const isCorrect = outcome === 'mastered';
        const nextCombo = isCorrect ? prev.drill.currentCombo + 1 : 0;

        return {
          ...prev,
          drill: {
            currentCombo: nextCombo,
            bestCombo: Math.max(prev.drill.bestCombo, nextCombo),
            totalAnswered: prev.drill.totalAnswered + 1,
            totalCorrect: prev.drill.totalCorrect + (isCorrect ? 1 : 0),
            items: {
              ...prev.drill.items,
              [formulaId]: updatedItem,
            },
          },
        };
      });
    },
    [],
  );

  const recordTriggerResult = useCallback(
    (problemId: string, mistakes: number) => {
      const now = Date.now();
      setStorage((prev) => {
        const existing = prev.trigger.records[problemId];
        const bestMistakes = existing?.completed
          ? Math.min(existing.bestMistakes, mistakes)
          : mistakes;

        return {
          ...prev,
          trigger: {
            ...prev.trigger,
            records: {
              ...prev.trigger.records,
              [problemId]: {
                completed: true,
                bestMistakes,
                completedAt: now,
              },
            },
          },
        };
      });
    },
    [],
  );

  const recordTrickOutcome = useCallback(
    (trickId: string, outcome: ReviewOutcome) => {
      const now = Date.now();
      setStorage((prev) => {
        const updatedItem = applyReviewOutcome(
          prev.trigger.trickItems[trickId],
          outcome,
          now,
        );
        return {
          ...prev,
          trigger: {
            ...prev.trigger,
            trickItems: {
              ...prev.trigger.trickItems,
              [trickId]: updatedItem,
            },
          },
        };
      });
    },
    [],
  );

  const resetTrickProgress = useCallback(() => {
    setStorage((prev) => ({
      ...prev,
      trigger: {
        ...prev.trigger,
        trickItems: {},
      },
    }));
  }, []);

  const recordExamProblemResult = useCallback(
    (problemId: string, score: number, maxScore: number, mistakes: number) => {
      const now = Date.now();
      setStorage((prev) => {
        const existing = prev.exam.records[problemId];
        const bestScore = existing?.completed
          ? Math.max(existing.bestScore, score)
          : score;
        const bestMistakes = existing?.completed
          ? Math.min(existing.bestMistakes, mistakes)
          : mistakes;
        return {
          ...prev,
          exam: {
            ...prev.exam,
            records: {
              ...prev.exam.records,
              [problemId]: {
                completed: true,
                bestScore,
                maxScore,
                bestMistakes,
                completedAt: now,
              },
            },
          },
        };
      });
    },
    [],
  );

  const recordMockExamSummary = useCallback((summary: MockExamSummary) => {
    setStorage((prev) => ({
      ...prev,
      exam: {
        ...prev.exam,
        mockHistory: [summary, ...prev.exam.mockHistory].slice(0, 20),
      },
    }));
  }, []);

  const recordPracticeAttempt = useCallback(
    (
      questionId: string,
      outcome: {
        status: 'correct' | 'partial' | 'wrong';
        score?: number;
        maxScore?: number;
        answerText?: string;
        feedback?: string;
        aiQuestion?: PracticeQuestion;
      },
    ) => {
      const now = Date.now();
      setStorage((prev) => {
        const existing = prev.practice.records[questionId];
        const isCorrect = outcome.status === 'correct';
        const prevAttempts = existing?.attempts ?? 0;
        const prevCorrect = existing?.correctCount ?? 0;
        const prevMistakes = existing?.mistakeCount ?? 0;
        const intervalMs = (prev.practice.reviewIntervalHours ?? 24) * 3_600_000;

        let inMistakeBook = existing?.inMistakeBook ?? false;
        let mistakeStage: MistakeMasteryStage = getEffectiveMistakeStage(existing);
        let firstPassedAt = existing?.firstPassedAt;
        let reviewDueAt = existing?.reviewDueAt;
        let masteredAt = existing?.masteredAt;

        if (!isCorrect) {
          // Wrong or partial -> enters/resets to 'pending'
          inMistakeBook = true;
          mistakeStage = 'pending';
          firstPassedAt = undefined;
          reviewDueAt = undefined;
          masteredAt = undefined;
        } else if (inMistakeBook) {
          if (mistakeStage === 'pending') {
            // 1st correct pass -> enters spaced cooldown ('first_pass')
            mistakeStage = 'first_pass';
            firstPassedAt = now;
            reviewDueAt = now + intervalMs;
            masteredAt = undefined;
          } else if (mistakeStage === 'first_pass') {
            // Spaced re-test passed -> 'mastered'
            mistakeStage = 'mastered';
            masteredAt = now;
          }
        }

        const mistakeResolved = mistakeStage === 'mastered';
        const nextMaxScore = outcome.maxScore ?? existing?.maxScore;
        const nextBestScore =
          outcome.score !== undefined
            ? existing?.bestScore !== undefined
              ? Math.max(existing.bestScore, outcome.score)
              : outcome.score
            : existing?.bestScore;

        // Auto-persist ephemeral AI-generated question if wrong/partial or already saved
        let savedAiQuestions = prev.practice.savedAiQuestions;
        if (
          outcome.aiQuestion &&
          (!isCorrect || inMistakeBook) &&
          !savedAiQuestions.some((q) => q.id === outcome.aiQuestion!.id)
        ) {
          savedAiQuestions = [
            { ...outcome.aiQuestion, isAiGenerated: true, createdAt: outcome.aiQuestion.createdAt ?? now },
            ...savedAiQuestions,
          ].slice(0, MAX_SAVED_AI_QUESTIONS);
        }

        return {
          ...prev,
          practice: {
            ...prev.practice,
            savedAiQuestions,
            records: {
              ...prev.practice.records,
              [questionId]: {
                attempts: prevAttempts + 1,
                correctCount: prevCorrect + (isCorrect ? 1 : 0),
                lastStatus: outcome.status,
                ...(nextBestScore !== undefined ? { bestScore: nextBestScore } : {}),
                ...(nextMaxScore !== undefined ? { maxScore: nextMaxScore } : {}),
                ...(outcome.answerText !== undefined
                  ? { lastAnswerText: outcome.answerText.slice(0, 1200) }
                  : existing?.lastAnswerText
                    ? { lastAnswerText: existing.lastAnswerText }
                    : {}),
                ...(outcome.feedback !== undefined
                  ? { lastFeedback: outcome.feedback.slice(0, 800) }
                  : existing?.lastFeedback
                    ? { lastFeedback: existing.lastFeedback }
                    : {}),
                inMistakeBook,
                mistakeResolved,
                mistakeStage,
                ...(firstPassedAt ? { firstPassedAt } : {}),
                ...(reviewDueAt ? { reviewDueAt } : {}),
                ...(masteredAt ? { masteredAt } : {}),
                mistakeCount: prevMistakes + (isCorrect ? 0 : 1),
                ...(existing?.manualBookmarked ? { manualBookmarked: true } : {}),
                reasonTags: existing?.reasonTags ?? [],
                note: existing?.note ?? '',
                ...(existing?.distilledInsights?.length
                  ? { distilledInsights: existing.distilledInsights }
                  : {}),
                updatedAt: now,
              },
            },
          },
        };
      });
    },
    [],
  );

  const togglePracticeMistakeBookmark = useCallback(
    (questionId: string, aiQuestion?: PracticeQuestion) => {
      const now = Date.now();
      setStorage((prev) => {
        const existing = prev.practice.records[questionId];
        const stage = getEffectiveMistakeStage(existing);
        const currentlyActive = Boolean(existing?.inMistakeBook && stage !== 'mastered');
        const nextInBook = !currentlyActive;

        let savedAiQuestions = prev.practice.savedAiQuestions;
        if (
          nextInBook &&
          aiQuestion &&
          !savedAiQuestions.some((q) => q.id === aiQuestion.id)
        ) {
          savedAiQuestions = [
            { ...aiQuestion, isAiGenerated: true, createdAt: aiQuestion.createdAt ?? now },
            ...savedAiQuestions,
          ].slice(0, MAX_SAVED_AI_QUESTIONS);
        }

        return {
          ...prev,
          practice: {
            ...prev.practice,
            savedAiQuestions,
            records: {
              ...prev.practice.records,
              [questionId]: {
                attempts: existing?.attempts ?? 0,
                correctCount: existing?.correctCount ?? 0,
                lastStatus: existing?.lastStatus ?? 'unattempted',
                ...(existing?.bestScore !== undefined ? { bestScore: existing.bestScore } : {}),
                ...(existing?.maxScore !== undefined ? { maxScore: existing.maxScore } : {}),
                ...(existing?.lastAnswerText ? { lastAnswerText: existing.lastAnswerText } : {}),
                ...(existing?.lastFeedback ? { lastFeedback: existing.lastFeedback } : {}),
                inMistakeBook: nextInBook,
                mistakeResolved: false,
                mistakeStage: 'pending',
                mistakeCount: existing?.mistakeCount ?? 0,
                ...(nextInBook ? { manualBookmarked: true } : {}),
                reasonTags: existing?.reasonTags ?? [],
                note: existing?.note ?? '',
                ...(existing?.distilledInsights?.length
                  ? { distilledInsights: existing.distilledInsights }
                  : {}),
                updatedAt: now,
              },
            },
          },
        };
      });
    },
    [],
  );

  const updatePracticeMistakeMeta = useCallback(
    (
      questionId: string,
      patch: {
        reasonTags?: MistakeReasonTag[];
        note?: string;
        inMistakeBook?: boolean;
        mistakeResolved?: boolean;
        mistakeStage?: MistakeMasteryStage;
      },
    ) => {
      const now = Date.now();
      setStorage((prev) => {
        const existing = prev.practice.records[questionId];
        const intervalMs = (prev.practice.reviewIntervalHours ?? 24) * 3_600_000;
        let nextStage: MistakeMasteryStage = getEffectiveMistakeStage(existing);
        if (patch.mistakeStage) {
          nextStage = patch.mistakeStage;
        } else if (patch.mistakeResolved !== undefined) {
          nextStage = patch.mistakeResolved ? 'mastered' : 'pending';
        }
        const nextResolved = nextStage === 'mastered';
        const firstPassedAt =
          nextStage === 'first_pass'
            ? existing?.firstPassedAt ?? now
            : nextStage === 'mastered'
              ? existing?.firstPassedAt
              : undefined;
        const reviewDueAt =
          nextStage === 'first_pass'
            ? existing?.reviewDueAt ?? now + intervalMs
            : undefined;
        const masteredAt =
          nextStage === 'mastered' ? existing?.masteredAt ?? now : undefined;

        return {
          ...prev,
          practice: {
            ...prev.practice,
            records: {
              ...prev.practice.records,
              [questionId]: {
                attempts: existing?.attempts ?? 0,
                correctCount: existing?.correctCount ?? 0,
                lastStatus: existing?.lastStatus ?? 'unattempted',
                ...(existing?.bestScore !== undefined ? { bestScore: existing.bestScore } : {}),
                ...(existing?.maxScore !== undefined ? { maxScore: existing.maxScore } : {}),
                ...(existing?.lastAnswerText ? { lastAnswerText: existing.lastAnswerText } : {}),
                ...(existing?.lastFeedback ? { lastFeedback: existing.lastFeedback } : {}),
                inMistakeBook: patch.inMistakeBook ?? existing?.inMistakeBook ?? true,
                mistakeResolved: nextResolved,
                mistakeStage: nextStage,
                ...(firstPassedAt ? { firstPassedAt } : {}),
                ...(reviewDueAt ? { reviewDueAt } : {}),
                ...(masteredAt ? { masteredAt } : {}),
                mistakeCount: existing?.mistakeCount ?? 0,
                ...(existing?.manualBookmarked ? { manualBookmarked: true } : {}),
                reasonTags: patch.reasonTags ?? existing?.reasonTags ?? [],
                note:
                  patch.note !== undefined
                    ? patch.note.slice(0, 500)
                    : existing?.note ?? '',
                ...(existing?.distilledInsights?.length
                  ? { distilledInsights: existing.distilledInsights }
                  : {}),
                updatedAt: now,
              },
            },
          },
        };
      });
    },
    [],
  );

  const saveAiPracticeQuestion = useCallback((question: PracticeQuestion) => {
    const now = Date.now();
    setStorage((prev) => {
      if (prev.practice.savedAiQuestions.some((q) => q.id === question.id)) {
        return prev;
      }
      return {
        ...prev,
        practice: {
          ...prev.practice,
          savedAiQuestions: [
            { ...question, isAiGenerated: true, createdAt: question.createdAt ?? now },
            ...prev.practice.savedAiQuestions,
          ].slice(0, MAX_SAVED_AI_QUESTIONS),
        },
      };
    });
  }, []);

  const deleteAiPracticeQuestion = useCallback((questionId: string) => {
    setStorage((prev) => {
      const nextRecords = { ...prev.practice.records };
      delete nextRecords[questionId];
      return {
        ...prev,
        practice: {
          ...prev.practice,
          savedAiQuestions: prev.practice.savedAiQuestions.filter((q) => q.id !== questionId),
          records: nextRecords,
        },
      };
    });
  }, []);

  const addPracticeDistilledInsights = useCallback(
    (
      questionId: string,
      items: readonly { text: string; tierLabel?: string }[],
      aiQuestion?: PracticeQuestion,
    ) => {
      const cleaned = items
        .map((it) => ({ text: it.text.trim().slice(0, 420), tierLabel: it.tierLabel }))
        .filter((it) => it.text.length > 0);
      if (cleaned.length === 0) return;

      const now = Date.now();
      setStorage((prev) => {
        const existing = prev.practice.records[questionId];
        const prevInsights = existing?.distilledInsights ?? [];
        const existingTexts = new Set(prevInsights.map((i) => i.text));
        const newEntries: DistilledInsight[] = [];
        cleaned.forEach((item, idx) => {
          if (!existingTexts.has(item.text)) {
            existingTexts.add(item.text);
            newEntries.push({
              id: `ins-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
              text: item.text,
              createdAt: now + idx,
              ...(item.tierLabel ? { tierLabel: item.tierLabel } : {}),
            });
          }
        });
        if (newEntries.length === 0) return prev;

        const mergedInsights = [...newEntries, ...prevInsights].slice(0, 15);
        const stage = existing?.inMistakeBook ? getEffectiveMistakeStage(existing) : 'pending';

        let savedAiQuestions = prev.practice.savedAiQuestions;
        if (aiQuestion && !savedAiQuestions.some((q) => q.id === aiQuestion.id)) {
          savedAiQuestions = [
            { ...aiQuestion, isAiGenerated: true, createdAt: aiQuestion.createdAt ?? now },
            ...savedAiQuestions,
          ].slice(0, MAX_SAVED_AI_QUESTIONS);
        }

        return {
          ...prev,
          practice: {
            ...prev.practice,
            savedAiQuestions,
            records: {
              ...prev.practice.records,
              [questionId]: {
                attempts: existing?.attempts ?? 0,
                correctCount: existing?.correctCount ?? 0,
                lastStatus: existing?.lastStatus ?? 'unattempted',
                ...(existing?.bestScore !== undefined ? { bestScore: existing.bestScore } : {}),
                ...(existing?.maxScore !== undefined ? { maxScore: existing.maxScore } : {}),
                ...(existing?.lastAnswerText ? { lastAnswerText: existing.lastAnswerText } : {}),
                ...(existing?.lastFeedback ? { lastFeedback: existing.lastFeedback } : {}),
                inMistakeBook: true,
                mistakeResolved: stage === 'mastered',
                mistakeStage: stage,
                ...(existing?.firstPassedAt ? { firstPassedAt: existing.firstPassedAt } : {}),
                ...(existing?.reviewDueAt ? { reviewDueAt: existing.reviewDueAt } : {}),
                ...(existing?.masteredAt ? { masteredAt: existing.masteredAt } : {}),
                mistakeCount: existing?.mistakeCount ?? 0,
                ...(existing?.manualBookmarked ? { manualBookmarked: true } : {}),
                reasonTags: existing?.reasonTags ?? [],
                note: existing?.note ?? '',
                distilledInsights: mergedInsights,
                updatedAt: now,
              },
            },
          },
        };
      });
    },
    [],
  );

  const removePracticeDistilledInsight = useCallback(
    (questionId: string, insightId: string) => {
      const now = Date.now();
      setStorage((prev) => {
        const existing = prev.practice.records[questionId];
        if (!existing?.distilledInsights) return prev;
        const nextInsights = existing.distilledInsights.filter((i) => i.id !== insightId);
        return {
          ...prev,
          practice: {
            ...prev.practice,
            records: {
              ...prev.practice.records,
              [questionId]: {
                ...existing,
                distilledInsights: nextInsights.length > 0 ? nextInsights : undefined,
                updatedAt: now,
              },
            },
          },
        };
      });
    },
    [],
  );

  const setPracticeReviewInterval = useCallback((hours: MistakeReviewIntervalHours) => {
    const intervalMs = hours * 3_600_000;
    setStorage((prev) => {
      const nextRecords: Record<string, PracticeQuestionRecord> = {};
      for (const [id, rec] of Object.entries(prev.practice.records)) {
        if (rec.inMistakeBook && getEffectiveMistakeStage(rec) === 'first_pass' && rec.firstPassedAt) {
          nextRecords[id] = {
            ...rec,
            reviewDueAt: rec.firstPassedAt + intervalMs,
          };
        } else {
          nextRecords[id] = rec;
        }
      }
      return {
        ...prev,
        practice: {
          ...prev.practice,
          reviewIntervalHours: hours,
          records: nextRecords,
        },
      };
    });
  }, []);

  const resetDrillProgress = useCallback(() => {
    setStorage((prev) => ({
      ...prev,
      drill: createEmptyDrillState(),
    }));
  }, []);

  const recordConceptOutcome = useCallback(
    (conceptId: string, outcome: ReviewOutcome) => {
      const now = Date.now();
      setStorage((prev) => {
        const updatedItem = applyReviewOutcome(
          prev.concepts.items[conceptId],
          outcome,
          now,
        );
        return {
          ...prev,
          concepts: {
            items: {
              ...prev.concepts.items,
              [conceptId]: updatedItem,
            },
          },
        };
      });
    },
    [],
  );

  const resetConceptProgress = useCallback(() => {
    setStorage((prev) => ({
      ...prev,
      concepts: { items: {} },
    }));
  }, []);

  const resetAllProgress = useCallback(() => {
    setStorage((prev) => createDefaultStorage(prev.theme));
  }, []);

  const replaceStorage = useCallback((next: CalcCraftStorage) => {
    setStorage(next);
  }, []);

  return {
    storage,
    theme: storage.theme,
    toggleTheme,
    recordDrillOutcome,
    recordConceptOutcome,
    resetConceptProgress,
    recordTriggerResult,
    recordTrickOutcome,
    resetTrickProgress,
    recordExamProblemResult,
    recordMockExamSummary,
    recordPracticeAttempt,
    togglePracticeMistakeBookmark,
    updatePracticeMistakeMeta,
    saveAiPracticeQuestion,
    deleteAiPracticeQuestion,
    addPracticeDistilledInsights,
    removePracticeDistilledInsight,
    setPracticeReviewInterval,
    resetDrillProgress,
    resetAllProgress,
    replaceStorage,
  };
}
