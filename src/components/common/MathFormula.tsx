import { type KeyboardEvent, useLayoutEffect, useMemo, useRef } from 'react';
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

export function scrollFormula(event: KeyboardEvent<HTMLElement>) {
  const owner = event.currentTarget;
  const box = owner.dataset.overflow ? owner : owner.querySelector<HTMLElement>('[role="math"][data-overflow]');
  if (!box) return;
  if (!box.dataset.overflow || event.altKey || event.ctrlKey || event.metaKey) return;
  const step = Math.max(32, Math.floor(box.clientWidth / 3));
  switch (event.key) {
    case 'Home': box.scrollLeft = 0; break;
    case 'End': box.scrollLeft = box.scrollWidth; break;
    case 'ArrowLeft': box.scrollLeft -= step; break;
    case 'ArrowRight': box.scrollLeft += step; break;
    default: return;
  }
  event.preventDefault();
  event.stopPropagation();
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
  const inlineRef = useRef<HTMLSpanElement | null>(null);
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
    if (result.error !== null) return;
    const container = shouldFit ? containerRef.current : inlineRef.current;
    const content = shouldFit ? contentRef.current : inlineRef.current;

    if (!container || !content) return;

    const fitFormula = () => {
      if (shouldFit) content.style.fontSize = '';
      const available = container.clientWidth;
      const natural = content.scrollWidth;
      if (shouldFit && available > 2 && natural > available - 2) {
        const scale = Math.max(minScale, Math.floor(((available - 2) / natural) * 100) / 100);
        content.style.fontSize = `${(scale * 100).toFixed(1)}%`;
      }
      if (available > 0 && container.scrollWidth > available) {
        if (container.dataset.overflow) return;
        container.dataset.overflow = 'true';
        if (!container.closest('button, [role=button]')) container.tabIndex = 0;
        container.setAttribute('aria-description', '公式可横向滚动，用左右方向键查看');
      } else {
        container.removeAttribute('data-overflow');
        container.removeAttribute('tabindex');
        container.removeAttribute('aria-description');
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
        onKeyDown={scrollFormula}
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
      ref={inlineRef}
      onKeyDown={scrollFormula}
      role="math"
      aria-label={ariaLabel}
      className={`math-formula-inline ${className}`.trim()}
      dangerouslySetInnerHTML={{ __html: result.html ?? '' }}
    />
  );
}
