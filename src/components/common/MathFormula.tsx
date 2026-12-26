import { useMemo } from 'react';
import katex from 'katex';
import {
  hasUnescapedDollar,
  stripOuterMathDelimiters,
} from '../../utils/validateTex';

export interface MathFormulaProps {
  /** Pure LaTeX expression (always author with String.raw, never wrap in $ or $$). */
  tex: string;
  /** true renders display-mode centered block math; false renders inline math. */
  block?: boolean;
  /** Extra Tailwind utility classes applied to the wrapper element. */
  className?: string;
  /** Optional accessible description for screen readers. */
  ariaLabel?: string;
}

interface RenderResult {
  html: string | null;
  error: string | null;
}

export function MathFormula({
  tex,
  block = false,
  className = '',
  ariaLabel,
}: MathFormulaProps) {
  const result = useMemo<RenderResult>(() => {
    const { cleaned, stripped } = stripOuterMathDelimiters(tex);

    if (import.meta.env.DEV && (stripped || hasUnescapedDollar(cleaned))) {
      console.error(
        `[MathFormula] Do not include raw "$" or TeX delimiters in "tex" prop. Received: ${tex}`,
      );
    }

    if (!cleaned) {
      return { html: '', error: null };
    }

    try {
      const html = katex.renderToString(cleaned, {
        displayMode: block,
        throwOnError: true,
        strict: 'ignore',
        trust: false,
        output: 'htmlAndMathml',
      });
      return { html, error: null };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'KaTeX render error';
      if (import.meta.env.DEV) {
        console.error(`[MathFormula] Failed to render "${cleaned}": ${message}`);
      }
      return { html: null, error: message };
    }
  }, [tex, block]);

  if (result.error !== null) {
    const FallbackTag = block ? 'div' : 'span';
    return (
      <FallbackTag
        role="alert"
        title={import.meta.env.DEV ? result.error : '公式排版异常'}
        className={`inline-flex items-center rounded bg-rose-500/10 px-1.5 py-0.5 text-xs font-medium text-rose-600 dark:text-rose-400 ${className}`.trim()}
      >
        公式渲染异常
      </FallbackTag>
    );
  }

  if (block) {
    return (
      <div
        role="math"
        aria-label={ariaLabel}
        className={`math-formula-block ${className}`.trim()}
        dangerouslySetInnerHTML={{ __html: result.html ?? '' }}
      />
    );
  }

  return (
    <span
      role="math"
      aria-label={ariaLabel}
      className={`math-formula-inline ${className}`.trim()}
      dangerouslySetInnerHTML={{ __html: result.html ?? '' }}
    />
  );
}
