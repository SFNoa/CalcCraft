import { useCallback, useEffect, useState } from 'react';
import {
  MISTAKE_REASON_OPTIONS,
  type MistakeReasonTag,
  type PracticeLastStatus,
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
    },
  };
}

const VALID_REASON_TAGS = new Set<string>(MISTAKE_REASON_OPTIONS.map((r) => r.id));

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
    inMistakeBook: Boolean(obj.inMistakeBook),
    mistakeResolved: Boolean(obj.mistakeResolved),
    mistakeCount: Math.max(
      0,
      Math.floor(clampNumber(obj.mistakeCount, 0, 100_000, 0)),
    ),
    ...(obj.manualBookmarked ? { manualBookmarked: true } : {}),
    reasonTags,
    note: typeof obj.note === 'string' ? obj.note.slice(0, 500) : '',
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

  return {
    attempts,
    correct,
    wrongStreak,
    mastery,
    weight,
    lastReviewedAt,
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
      },
    ) => {
      const now = Date.now();
      setStorage((prev) => {
        const existing = prev.practice.records[questionId];
        const isCorrect = outcome.status === 'correct';
        const prevAttempts = existing?.attempts ?? 0;
        const prevCorrect = existing?.correctCount ?? 0;
        const prevMistakes = existing?.mistakeCount ?? 0;

        let inMistakeBook = existing?.inMistakeBook ?? false;
        let mistakeResolved = existing?.mistakeResolved ?? false;

        if (!isCorrect) {
          inMistakeBook = true;
          mistakeResolved = false;
        } else if (inMistakeBook && !mistakeResolved) {
          // Mastered on retry -> archive as resolved inside Mistake Notebook
          mistakeResolved = true;
        }

        const nextMaxScore = outcome.maxScore ?? existing?.maxScore;
        const nextBestScore =
          outcome.score !== undefined
            ? existing?.bestScore !== undefined
              ? Math.max(existing.bestScore, outcome.score)
              : outcome.score
            : existing?.bestScore;

        return {
          ...prev,
          practice: {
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
                mistakeCount: prevMistakes + (isCorrect ? 0 : 1),
                ...(existing?.manualBookmarked ? { manualBookmarked: true } : {}),
                reasonTags: existing?.reasonTags ?? [],
                note: existing?.note ?? '',
                updatedAt: now,
              },
            },
          },
        };
      });
    },
    [],
  );

  const togglePracticeMistakeBookmark = useCallback((questionId: string) => {
    const now = Date.now();
    setStorage((prev) => {
      const existing = prev.practice.records[questionId];
      const nextInBook = !(existing?.inMistakeBook && !existing?.mistakeResolved);
      return {
        ...prev,
        practice: {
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
              mistakeCount: existing?.mistakeCount ?? 0,
              ...(nextInBook ? { manualBookmarked: true } : {}),
              reasonTags: existing?.reasonTags ?? [],
              note: existing?.note ?? '',
              updatedAt: now,
            },
          },
        },
      };
    });
  }, []);

  const updatePracticeMistakeMeta = useCallback(
    (
      questionId: string,
      patch: {
        reasonTags?: MistakeReasonTag[];
        note?: string;
        inMistakeBook?: boolean;
        mistakeResolved?: boolean;
      },
    ) => {
      const now = Date.now();
      setStorage((prev) => {
        const existing = prev.practice.records[questionId];
        return {
          ...prev,
          practice: {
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
                mistakeResolved: patch.mistakeResolved ?? existing?.mistakeResolved ?? false,
                mistakeCount: existing?.mistakeCount ?? 0,
                ...(existing?.manualBookmarked ? { manualBookmarked: true } : {}),
                reasonTags: patch.reasonTags ?? existing?.reasonTags ?? [],
                note:
                  patch.note !== undefined
                    ? patch.note.slice(0, 500)
                    : existing?.note ?? '',
                updatedAt: now,
              },
            },
          },
        };
      });
    },
    [],
  );

  const resetDrillProgress = useCallback(() => {
    setStorage((prev) => ({
      ...prev,
      drill: createEmptyDrillState(),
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
    recordTriggerResult,
    recordTrickOutcome,
    resetTrickProgress,
    recordExamProblemResult,
    recordMockExamSummary,
    recordPracticeAttempt,
    togglePracticeMistakeBookmark,
    updatePracticeMistakeMeta,
    resetDrillProgress,
    resetAllProgress,
    replaceStorage,
  };
}
