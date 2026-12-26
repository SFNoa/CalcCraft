import { useLayoutEffect, useMemo, useRef } from 'react';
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
  /**
   * Auto-scale formula font-size down proportionally when it overflows its
   * container width (defaults to `true` for block formulas, `false` for prose inline math).
   * Pass `fit` on standalone option/hint formulas so narrow phones never clip or scroll unnecessarily.
   */
  fit?: boolean;
  /** Minimum proportional scale floor before falling back to smooth horizontal pan. */
  minScale?: number;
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
  fit,
  minScale = 0.72,
  className = '',
  ariaLabel,
}: MathFormulaProps) {
  const shouldFit = fit ?? block;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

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

  useLayoutEffect(() => {
    if (!shouldFit || result.error !== null) return;
    const container = containerRef.current;
    const content = contentRef.current;
    if (!container || !content) return;

    const fitFormula = () => {
      // Reset to 100% synchronously to measure true unscaled width before paint
      content.style.fontSize = '';
      const available = container.clientWidth - 2;
      const natural = content.scrollWidth;

      if (available <= 0 || natural <= 0) {
        container.removeAttribute('data-overflow');
        return;
      }

      if (natural > available) {
        const rawRatio = available / natural;
        const clamped = Math.max(
          minScale,
          Math.floor(rawRatio * 100) / 100,
        );
        content.style.fontSize = `${(clamped * 100).toFixed(1)}%`;

        // After scaling to floor, check if genuinely still wider than container
        const scaledWidth = content.scrollWidth;
        if (scaledWidth > available + 2) {
          container.setAttribute('data-overflow', 'true');
        } else {
          container.removeAttribute('data-overflow');
        }
      } else {
        container.removeAttribute('data-overflow');
      }
    };

    fitFormula();

    // Re-measure once KaTeX web fonts finish loading so metrics are exact
    let cancelled = false;
    if (typeof document !== 'undefined' && 'fonts' in document) {
      void document.fonts.ready.then(() => {
        if (!cancelled) fitFormula();
      });
    }

    if (typeof ResizeObserver === 'undefined') {
      return () => {
        cancelled = true;
      };
    }

    const observer = new ResizeObserver(() => {
      fitFormula();
    });
    observer.observe(container);

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [shouldFit, result.html, result.error, minScale]);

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

  if (shouldFit) {
    return (
      <div
        ref={containerRef}
        role="math"
        aria-label={ariaLabel}
        className={`${block ? 'math-autofit-block' : 'math-autofit-inline'} ${className}`.trim()}
      >
        <div
          ref={contentRef}
          className="math-autofit-inner"
          dangerouslySetInnerHTML={{ __html: result.html ?? '' }}
        />
      </div>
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
