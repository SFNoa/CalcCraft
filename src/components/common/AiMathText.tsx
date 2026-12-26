import { useMemo } from 'react';
import { parseAiFeedbackTokens } from '../../utils/parseAiMath';
import { MathFormula } from './MathFormula';

interface AiMathTextProps {
  text: string;
  className?: string;
}

/**
 * Safely renders LLM natural-language feedback containing inline/block LaTeX
 * via <MathFormula />, ensuring zero raw `$` or unparsed TeX ever appears.
 */
export function AiMathText({ text, className = '' }: AiMathTextProps) {
  const tokens = useMemo(() => parseAiFeedbackTokens(text), [text]);

  return (
    <div className={`space-y-1.5 ${className}`.trim()}>
      <div className="leading-7">
        {tokens.map((token, idx) => {
          if (token.type === 'block_math') {
            return (
              <div
                key={idx}
                className="my-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5"
              >
                <MathFormula tex={token.tex} block />
              </div>
            );
          }
          if (token.type === 'inline_math') {
            return <MathFormula key={idx} tex={token.tex} className="mx-0.5" />;
          }
          if (token.type === 'bold') {
            return (
              <strong
                key={idx}
                className="font-semibold text-slate-900 dark:text-slate-100"
              >
                {token.content}
              </strong>
            );
          }
          return <span key={idx}>{token.content}</span>;
        })}
      </div>
    </div>
  );
}
