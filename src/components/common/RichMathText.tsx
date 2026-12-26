import type { RichTextSegment } from '../../types/math';
import { MathFormula } from './MathFormula';

interface RichMathTextProps {
  segments: readonly RichTextSegment[];
  className?: string;
}

export function RichMathText({ segments, className = '' }: RichMathTextProps) {
  return (
    <span className={className}>
      {segments.map((segment, index) =>
        typeof segment === 'string' ? (
          <span key={index}>{segment}</span>
        ) : (
          <MathFormula key={index} tex={segment.tex} className="mx-0.5" />
        ),
      )}
    </span>
  );
}
