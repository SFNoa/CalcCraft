import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FORMULA_CATEGORIES,
  TRICK_TOPICS,
  type FormulaCategory,
  type FormulaItem,
  type RichTextSegment,
  type TrickTopicTag,
} from '../types/math';
import { parseMixedMathToSegments } from '../utils/parseAiMath';

export interface CustomFormulaRecord {
  id: string;
  category: FormulaCategory;
  trickTopic?: TrickTopicTag;
  title: string;
  promptRaw: string;
  answerRaw: string;
  distractorsRaw: [string, string, string];
  mnemonicRaw: string;
  createdAt: number;
}

export interface CustomFormulaDraft {
  category: FormulaCategory;
  trickTopic?: TrickTopicTag;
  title: string;
  promptRaw: string;
  answerRaw: string;
  distractorsRaw: [string, string, string];
  mnemonicRaw: string;
}

const CUSTOM_CARDS_STORAGE_KEY = 'calccraft_custom_cards_v1';
const VALID_CATEGORIES = new Set<string>([
  ...FORMULA_CATEGORIES.map((c) => c.id),
  'exam_tricks',
]);
const VALID_TRICK_TOPICS = new Set<string>(TRICK_TOPICS);

function sanitizeCustomRecord(raw: unknown): CustomFormulaRecord | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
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
    return null;
  }

  const category: FormulaCategory =
    typeof obj.category === 'string' && VALID_CATEGORIES.has(obj.category)
      ? (obj.category as FormulaCategory)
      : 'exam_tricks';

  const trickTopic: TrickTopicTag | undefined =
    category === 'exam_tricks'
      ? typeof obj.trickTopic === 'string' &&
        VALID_TRICK_TOPICS.has(obj.trickTopic)
        ? (obj.trickTopic as TrickTopicTag)
        : '极限与连续'
      : undefined;

  const rawDistractors = Array.isArray(obj.distractorsRaw)
    ? obj.distractorsRaw
    : [];
  const distractorsRaw: [string, string, string] = [
    typeof rawDistractors[0] === 'string' ? rawDistractors[0] : '',
    typeof rawDistractors[1] === 'string' ? rawDistractors[1] : '',
    typeof rawDistractors[2] === 'string' ? rawDistractors[2] : '',
  ];

  return {
    id: obj.id,
    category,
    trickTopic,
    title: obj.title.trim(),
    promptRaw: obj.promptRaw.trim(),
    answerRaw: obj.answerRaw.trim(),
    distractorsRaw,
    mnemonicRaw: typeof obj.mnemonicRaw === 'string' ? obj.mnemonicRaw.trim() : '',
    createdAt:
      typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt)
        ? obj.createdAt
        : Date.now(),
  };
}

function loadCustomRecords(): CustomFormulaRecord[] {
  if (typeof window === 'undefined') {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(CUSTOM_CARDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitizeCustomRecord)
      .filter((item): item is CustomFormulaRecord => item !== null);
  } catch {
    return [];
  }
}

export function customRecordToFormulaItem(
  record: CustomFormulaRecord,
): FormulaItem {
  const promptSegs = parseMixedMathToSegments(record.promptRaw);
  const isPureTexPrompt =
    promptSegs.length === 1 && typeof promptSegs[0] !== 'string';

  const answerSegs = parseMixedMathToSegments(record.answerRaw);
  const isPureTexAnswer =
    answerSegs.length === 1 && typeof answerSegs[0] !== 'string';

  const nonEmptyDistractors = record.distractorsRaw
    .map((d) => d.trim())
    .filter((d) => d.length > 0);

  let distractorsSegments:
    | readonly [
        readonly RichTextSegment[],
        readonly RichTextSegment[],
        readonly RichTextSegment[],
      ]
    | undefined;

  if (nonEmptyDistractors.length === 3) {
    distractorsSegments = [
      parseMixedMathToSegments(nonEmptyDistractors[0]),
      parseMixedMathToSegments(nonEmptyDistractors[1]),
      parseMixedMathToSegments(nonEmptyDistractors[2]),
    ];
  }

  const mnemonicSegs: readonly RichTextSegment[] = record.mnemonicRaw
    ? parseMixedMathToSegments(record.mnemonicRaw)
    : ['这是你收藏的自定义卡片：对照标准答案再默念一遍关键结构！'];

  return {
    id: record.id,
    category: record.category,
    trickTopic:
      record.category === 'exam_tricks'
        ? (record.trickTopic ?? '极限与连续')
        : undefined,
    title: record.title,
    promptLead: isPureTexPrompt ? undefined : promptSegs,
    promptTex: isPureTexPrompt ? (promptSegs[0] as { tex: string }).tex : '',
    answerTex: isPureTexAnswer ? (answerSegs[0] as { tex: string }).tex : '',
    answerSegments: isPureTexAnswer ? undefined : answerSegs,
    distractorsTex: ['', '', ''],
    distractorsSegments,
    mnemonic: mnemonicSegs,
    isCustom: true,
  };
}

export function useCustomFormulas() {
  const [records, setRecords] = useState<CustomFormulaRecord[]>(loadCustomRecords);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        CUSTOM_CARDS_STORAGE_KEY,
        JSON.stringify(records),
      );
    } catch {
      // ignore quota/privacy errors
    }
  }, [records]);

  const customFormulas = useMemo<FormulaItem[]>(
    () => records.map(customRecordToFormulaItem),
    [records],
  );

  const customCoreFormulas = useMemo<FormulaItem[]>(
    () => customFormulas.filter((item) => item.category !== 'exam_tricks'),
    [customFormulas],
  );

  const customTricks = useMemo<FormulaItem[]>(
    () => customFormulas.filter((item) => item.category === 'exam_tricks'),
    [customFormulas],
  );

  const addCustomCard = useCallback((draft: CustomFormulaDraft): FormulaItem => {
    const id = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const record: CustomFormulaRecord = {
      id,
      category: draft.category,
      trickTopic:
        draft.category === 'exam_tricks'
          ? (draft.trickTopic ?? '极限与连续')
          : undefined,
      title: draft.title.trim(),
      promptRaw: draft.promptRaw.trim(),
      answerRaw: draft.answerRaw.trim(),
      distractorsRaw: [
        draft.distractorsRaw[0].trim(),
        draft.distractorsRaw[1].trim(),
        draft.distractorsRaw[2].trim(),
      ],
      mnemonicRaw: draft.mnemonicRaw.trim(),
      createdAt: Date.now(),
    };
    setRecords((prev) => [record, ...prev]);
    return customRecordToFormulaItem(record);
  }, []);

  const deleteCustomCard = useCallback((id: string) => {
    setRecords((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const replaceCustomRecords = useCallback((next: CustomFormulaRecord[]) => {
    setRecords(next);
  }, []);

  return {
    customRecords: records,
    customFormulas,
    customCoreFormulas,
    customTricks,
    addCustomCard,
    deleteCustomCard,
    replaceCustomRecords,
  };
}
