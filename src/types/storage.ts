import type {
  MistakeReviewIntervalHours,
  PracticeQuestion,
  PracticeQuestionRecord,
} from './practice';

export type ThemeMode = 'light' | 'dark';

export type AppWorkspace = 'lab' | 'practice' | 'exam';

export type AppTab = 'concepts' | 'drill' | 'trigger' | 'sandbox';

export type PracticeSubTab = 'bank' | 'mistakes';

export type ExamSubTab = 'bank' | 'mock';

export interface FormulaProgress {
  attempts: number;
  correct: number;
  wrongStreak: number;
  mastery: number;
  weight: number;
  lastReviewedAt: number;
  /** Lightweight SM-2 spaced repetition scheduling fields (optional for backward compatibility) */
  nextReviewAt?: number;
  intervalHours?: number;
  easeFactor?: number;
  reps?: number;
}

export interface TriggerRecord {
  completed: boolean;
  bestMistakes: number;
  completedAt?: number;
}

export interface ExamProblemRecord {
  completed: boolean;
  bestScore: number;
  maxScore: number;
  bestMistakes: number;
  completedAt?: number;
}

export interface MockExamSummary {
  id: string;
  presetTitle: string;
  score: number;
  maxScore: number;
  elapsedSeconds: number;
  problemCount: number;
  perfectCount: number;
  completedAt: number;
}

export interface CalcCraftStorage {
  schemaVersion: 1;
  theme: ThemeMode;
  drill: {
    currentCombo: number;
    bestCombo: number;
    totalAnswered: number;
    totalCorrect: number;
    items: Record<string, FormulaProgress>;
  };
  /** Foundational concept definition cards SM-2 mastery (isolated from pure-formula drill) */
  concepts: {
    items: Record<string, FormulaProgress>;
  };
  trigger: {
    records: Record<string, TriggerRecord>;
    /** Per-trick reflex mastery & error weights (isolated from pure-formula drill) */
    trickItems: Record<string, FormulaProgress>;
  };
  exam: {
    records: Record<string, ExamProblemRecord>;
    mockHistory: MockExamSummary[];
  };
  practice: {
    records: Record<string, PracticeQuestionRecord>;
    /** Persisted AI-generated / variant questions (saved on wrong or manual bookmark) */
    savedAiQuestions: PracticeQuestion[];
    /** Preferred spaced review cooldown interval in hours (default 24) */
    reviewIntervalHours: MistakeReviewIntervalHours;
  };
}

export const STORAGE_KEY = 'calccraft_state_v1';
