import type { RichTextSegment } from '../types/math';
import { validateTexExpression } from './validateTex';

export type AiTextToken =
  | { type: 'text'; content: string }
  | { type: 'bold'; content: string }
  | { type: 'inline_math'; tex: string }
  | { type: 'block_math'; tex: string };

/**
 * Strips raw math delimiters or LaTeX backslashes into safe readable plain text
 * ONLY when an LLM outputs malformed LaTeX that fails strict KaTeX validation.
 */
function sanitizeBrokenTex(raw: string): string {
  return raw
    .replace(/\$/g, '')
    .replace(/\\(?:left|right|text|mathrm|operatorname)/g, '')
    .replace(/\\/g, ' ')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function pushTextWithBold(tokens: AiTextToken[], plain: string): void {
  if (!plain) return;
  const boldRegex = /\*\*([^*]+)\*\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = boldRegex.exec(plain)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({
        type: 'text',
        content: plain.slice(lastIndex, match.index).replace(/\$/g, ''),
      });
    }
    tokens.push({
      type: 'bold',
      content: match[1].replace(/\$/g, ''),
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < plain.length) {
    tokens.push({
      type: 'text',
      content: plain.slice(lastIndex).replace(/\$/g, ''),
    });
  }
}

/**
 * Parses LLM feedback containing `$$...$$`, `\[...\]`, `$...$`, `\(...\)`, and `**bold**`
 * into verified KaTeX math tokens and plain text tokens, guaranteeing raw `$` never leaks.
 */
export function parseAiFeedbackTokens(input: string): AiTextToken[] {
  const normalized = input.trim();
  if (!normalized) return [];

  const tokens: AiTextToken[] = [];
  // Match block math ($$...$$ or \[...\]) and inline math ($...$ or \(...\))
  const mathRegex =
    /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^$\n]+?)\$/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = mathRegex.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      pushTextWithBold(tokens, normalized.slice(lastIndex, match.index));
    }

    const blockCandidate = match[1] ?? match[2];
    const inlineCandidate = match[3] ?? match[4];

    if (blockCandidate !== undefined) {
      const tex = blockCandidate.trim();
      if (validateTexExpression(tex, true).ok) {
        tokens.push({ type: 'block_math', tex });
      } else {
        tokens.push({ type: 'text', content: sanitizeBrokenTex(tex) });
      }
    } else if (inlineCandidate !== undefined) {
      const tex = inlineCandidate.trim();
      if (validateTexExpression(tex, false).ok) {
        tokens.push({ type: 'inline_math', tex });
      } else {
        tokens.push({ type: 'text', content: sanitizeBrokenTex(tex) });
      }
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < normalized.length) {
    pushTextWithBold(tokens, normalized.slice(lastIndex));
  }

  return tokens;
}

const CJK_REGEX = /[\u4e00-\u9fff]/;
const LATEX_SIGNAL_REGEX = /[\\^_{}]/;

/**
 * Converts a user-authored input string (either mixed Chinese + `$...$` math,
 * or bare LaTeX like `\frac{d}{dx}(\sinh x)`) into verified RichTextSegment[]
 * so custom cards never render raw `$` or broken backslashes.
 */
export function parseMixedMathToSegments(raw: string): RichTextSegment[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const hasExplicitDelimiters =
    trimmed.includes('$') ||
    trimmed.includes('\\(') ||
    trimmed.includes('\\[');

  if (
    !hasExplicitDelimiters &&
    !CJK_REGEX.test(trimmed) &&
    LATEX_SIGNAL_REGEX.test(trimmed) &&
    validateTexExpression(trimmed, false).ok
  ) {
    return [{ tex: trimmed }];
  }

  const tokens = parseAiFeedbackTokens(trimmed);
  const segments: RichTextSegment[] = [];

  for (const token of tokens) {
    if (token.type === 'inline_math' || token.type === 'block_math') {
      segments.push({ tex: token.tex });
    } else if (token.content) {
      segments.push(token.content);
    }
  }

  return segments.length > 0 ? segments : [trimmed.replace(/\$/g, '')];
}
