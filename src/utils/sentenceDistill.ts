import type { ThreeTierHint } from '../types/practice';

export interface DistillCandidate {
  id: string;
  text: string;
  tierLabel?: string;
}

/**
 * Splits an AI reply (containing Chinese prose + inline/block LaTeX like `$...$` / `$$...$$` / `\(...\)`)
 * into clean, standalone sentence/bullet candidates WITHOUT EVER cutting through a LaTeX expression.
 */
export function splitIntoDistillCandidates(
  rawText: string,
  tierLabel?: string,
): DistillCandidate[] {
  const input = rawText.trim();
  if (!input) return [];

  const chunks: string[] = [];
  let current = '';
  let inInlineDollar = false;
  let inBlockDollar = false;
  let inParenMath = false;
  let inBracketMath = false;
  let parenDepth = 0;

  const pushCurrent = () => {
    const cleaned = current
      .replace(/^\s*(?:[-*•]|(?:\d+[.、)）]))\s*/, '')
      .trim();
    if (cleaned.length > 0) {
      chunks.push(cleaned);
    }
    current = '';
  };

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    const next = input[i + 1] ?? '';

    // Track LaTeX math delimiters carefully
    if (ch === '\\' && (next === '(' || next === ')' || next === '[' || next === ']' || next === '$')) {
      if (next === '(') inParenMath = true;
      else if (next === ')') inParenMath = false;
      else if (next === '[') inBracketMath = true;
      else if (next === ']') inBracketMath = false;
      current += ch + next;
      i += 1;
      continue;
    }

    if (ch === '$' && next === '$' && !inInlineDollar) {
      inBlockDollar = !inBlockDollar;
      current += '$$';
      i += 1;
      continue;
    }

    if (ch === '$' && !inBlockDollar) {
      inInlineDollar = !inInlineDollar;
      current += ch;
      continue;
    }

    const inMath = inInlineDollar || inBlockDollar || inParenMath || inBracketMath;
    if (!inMath) {
      if (ch === '(' || ch === '（') parenDepth += 1;
      else if ((ch === ')' || ch === '）') && parenDepth > 0) parenDepth -= 1;
    }

    // Split on newlines outside math blocks
    if (!inMath && ch === '\n') {
      pushCurrent();
      continue;
    }

    current += ch;

    // Split on sentence-ending Chinese punctuation outside math & parentheses
    if (!inMath && parenDepth === 0 && (ch === '。' || ch === '；' || ch === '！' || ch === '？')) {
      pushCurrent();
    }
  }
  pushCurrent();

  // Merge ultra-short orphan fragments (e.g. "因此" or "注意：") into adjacent sentences
  const merged: string[] = [];
  for (const seg of chunks) {
    if (seg.length < 8 && merged.length > 0) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${seg}`;
    } else if (merged.length > 0 && merged[merged.length - 1].length < 10) {
      merged[merged.length - 1] = `${merged[merged.length - 1]}${seg}`;
    } else {
      merged.push(seg);
    }
  }

  return merged
    .filter((text) => text.length >= 4)
    .slice(0, 20)
    .map((text, idx) => ({
      id: `cand-${tierLabel ?? 'reply'}-${idx}`,
      text,
      ...(tierLabel ? { tierLabel } : {}),
    }));
}

export function splitThreeTierIntoCandidates(
  hint: ThreeTierHint,
  unlockedTier: 1 | 2 | 3 = 3,
): DistillCandidate[] {
  const out: DistillCandidate[] = [
    ...splitIntoDistillCandidates(hint.tier1Idea, '一阶·思路'),
  ];
  if (unlockedTier >= 2 && hint.tier2KeySteps.trim()) {
    out.push(...splitIntoDistillCandidates(hint.tier2KeySteps, '二阶·关键步'));
  }
  if (unlockedTier >= 3 && hint.tier3FullAndCause.trim()) {
    out.push(...splitIntoDistillCandidates(hint.tier3FullAndCause, '三阶·展开归因'));
  }
  return out;
}
