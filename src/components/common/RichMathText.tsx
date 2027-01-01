import type { RichTextSegment } from '../../types/math';
import { MathFormula } from './MathFormula';

interface RichMathTextProps {
  segments: readonly RichTextSegment[];
  className?: string;
  bindPunctuation?: boolean;
}

// Only the formula and its adjacent punctuation share a line box.
function promptParts(segments: readonly RichTextSegment[]) {
  const parts: RichTextSegment[] = [];
  for (const part of segments) {
    const last = parts.length - 1;
    if (typeof part === 'string' && typeof parts[last] === 'string') {
      parts[last] += part;
    } else {
      parts.push(part);
    }
  }

  const open = /[（「『【《“‘(]+[ \t]*$/u;
  const close = /^[ \t]*[，。、；：！？）》」』】”’),.!?;:]+/u;
  return parts.map((part, i) => {
    const prev = parts[i - 1];
    const next = parts[i + 1];
    if (typeof part === 'string') {
      const text = i > 0 ? part.replace(close, '') : part;
      return i + 1 < parts.length ? text.replace(open, '') : text;
    }
    const left = typeof prev === 'string' ? prev.match(open)?.[0] : undefined;
    const right = typeof next === 'string' ? next.match(close)?.[0] : undefined;
    const math = <MathFormula key={i} tex={part.tex} className="mx-0.5" />;
    if (!left && !right) return math;
    return (
      <span key={i} className="cc-math-phrase">
        {left && <span>{left}</span>}
        {math}
        {right && <span>{right}</span>}
      </span>
    );
  });
}

export function RichMathText({ segments, className = '', bindPunctuation }: RichMathTextProps) {
  return (
    <span className={className}>
      {bindPunctuation ? promptParts(segments) : segments.map((segment, index) =>
        typeof segment === 'string' ? (
          <span key={index}>{segment}</span>
        ) : (
          <MathFormula key={index} tex={segment.tex} className="mx-0.5" />
        ),
      )}
    </span>
  );
}
