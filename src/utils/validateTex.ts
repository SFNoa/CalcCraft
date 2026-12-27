import katex from 'katex';
import type { FormulaItem, RichTextSegment } from '../types/math';
import type { PracticeQuestion } from '../types/practice';
import type { RiemannFunctionPreset, TaylorPreset } from '../types/sandbox';
import type { TriggerProblem } from '../types/trigger';

export interface TexValidationEntry {
  label: string;
  tex: string;
  block?: boolean;
}

export interface TexValidationFailure {
  label: string;
  tex: string;
  reason: string;
}

/**
 * Checks whether a TeX string contains unescaped `$` characters.
 * Components must pass raw LaTeX expressions without `$` / `$$` delimiters.
 */
export function hasUnescapedDollar(tex: string): boolean {
  for (let i = 0; i < tex.length; i += 1) {
    if (tex[i] === '$') {
      let backslashes = 0;
      for (let j = i - 1; j >= 0 && tex[j] === '\\'; j -= 1) {
        backslashes += 1;
      }
      if (backslashes % 2 === 0) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Strips accidental outer math delimiters (`$...$`, `$$...$$`, `\(...\)`, `\[...\]`)
 * so raw delimiter characters never leak to the DOM.
 */
export function stripOuterMathDelimiters(raw: string): {
  cleaned: string;
  stripped: boolean;
} {
  const trimmed = raw.trim();
  const patterns: RegExp[] = [
    /^\$\$([\s\S]*)\$\$$/,
    /^\$([\s\S]*)\$$/,
    /^\\\[([\s\S]*)\\\]$/,
    /^\\\(([\s\S]*)\\\)$/,
  ];

  for (const pattern of patterns) {
    const match = trimmed.match(pattern);
    if (match) {
      return { cleaned: match[1].trim(), stripped: true };
    }
  }

  return { cleaned: trimmed, stripped: false };
}

/**
 * Validates a single LaTeX string against KaTeX in strict throwOnError mode.
 */
export function validateTexExpression(
  tex: string,
  block = false,
): { ok: true } | { ok: false; reason: string } {
  const trimmed = tex.trim();
  if (!trimmed) {
    return { ok: false, reason: 'Empty LaTeX expression' };
  }
  if (hasUnescapedDollar(trimmed)) {
    return {
      ok: false,
      reason: 'Contains unescaped `$` delimiter; pass pure LaTeX via String.raw instead',
    };
  }

  try {
    katex.renderToString(trimmed, {
      displayMode: block,
      throwOnError: true,
      strict: 'ignore',
      trust: false,
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Validates a batch of LaTeX expressions and returns all failures.
 */
export function validateTexBatch(
  entries: readonly TexValidationEntry[],
): TexValidationFailure[] {
  const failures: TexValidationFailure[] = [];

  for (const entry of entries) {
    const result = validateTexExpression(entry.tex, entry.block);
    if (!result.ok) {
      failures.push({
        label: entry.label,
        tex: entry.tex,
        reason: result.reason,
      });
    }
  }

  return failures;
}

/**
 * Extracts and validates every LaTeX field across the formula bank.
 */
export function validateFormulaBank(
  formulas: readonly FormulaItem[],
): { totalExpressions: number; failures: TexValidationFailure[] } {
  const entries: TexValidationEntry[] = [];

  for (const item of formulas) {
    collectRichSegments(entries, `${item.id}.promptLead`, item.promptLead);
    if (item.promptTex.trim()) {
      entries.push({
        label: `${item.id}.promptTex`,
        tex: item.promptTex,
        block: true,
      });
    }
    if (item.answerSegments) {
      collectRichSegments(entries, `${item.id}.answerSegments`, item.answerSegments);
    } else if (item.answerTex.trim()) {
      entries.push({
        label: `${item.id}.answerTex`,
        tex: item.answerTex,
        block: true,
      });
    }
    if (item.distractorsSegments) {
      item.distractorsSegments.forEach((segs, idx) => {
        collectRichSegments(entries, `${item.id}.distractorsSegments[${idx}]`, segs);
      });
    } else {
      item.distractorsTex.forEach((tex, idx) => {
        if (tex.trim()) {
          entries.push({
            label: `${item.id}.distractorsTex[${idx}]`,
            tex,
            block: false,
          });
        }
      });
    }
    if (item.conditionTex) {
      entries.push({
        label: `${item.id}.conditionTex`,
        tex: item.conditionTex,
        block: false,
      });
    }
    if (item.mnemonicFormulaTex) {
      entries.push({
        label: `${item.id}.mnemonicFormulaTex`,
        tex: item.mnemonicFormulaTex,
        block: true,
      });
    }
    item.mnemonic.forEach((seg, idx) => {
      if (typeof seg !== 'string') {
        entries.push({
          label: `${item.id}.mnemonic[${idx}]`,
          tex: seg.tex,
          block: false,
        });
      }
    });
    collectRichSegments(entries, `${item.id}.pitfall`, item.pitfall);
  }

  return {
    totalExpressions: entries.length,
    failures: validateTexBatch(entries),
  };
}

function collectRichSegments(
  entries: TexValidationEntry[],
  prefix: string,
  segments: readonly RichTextSegment[] | undefined,
): void {
  if (!segments) {
    return;
  }
  segments.forEach((seg, idx) => {
    if (typeof seg !== 'string') {
      entries.push({ label: `${prefix}[${idx}]`, tex: seg.tex, block: false });
    }
  });
}

/**
 * Extracts and validates every LaTeX field across the Trigger Battle bank.
 */
export function validateTriggerBank(
  problems: readonly TriggerProblem[],
): { totalExpressions: number; failures: TexValidationFailure[] } {
  const entries: TexValidationEntry[] = [];

  for (const problem of problems) {
    collectRichSegments(
      entries,
      `${problem.id}.problemStatement`,
      problem.problemStatement,
    );
    entries.push({
      label: `${problem.id}.problemTex`,
      tex: problem.problemTex,
      block: true,
    });
    collectRichSegments(
      entries,
      `${problem.id}.summaryTakeaway`,
      problem.summaryTakeaway,
    );
    if (problem.summaryFormulaTex) {
      entries.push({
        label: `${problem.id}.summaryFormulaTex`,
        tex: problem.summaryFormulaTex,
        block: true,
      });
    }

    for (const step of problem.steps) {
      collectRichSegments(entries, `${step.id}.prompt`, step.prompt);
      entries.push({
        label: `${step.id}.currentStateTex`,
        tex: step.currentStateTex,
        block: true,
      });
      step.signalKeywords.forEach((kw, kwIdx) => {
        collectRichSegments(entries, `${step.id}.signalKeywords[${kwIdx}]`, kw);
      });

      for (const opt of step.options) {
        collectRichSegments(entries, `${opt.id}.label`, opt.label);
        if (opt.formulaHintTex) {
          entries.push({
            label: `${opt.id}.formulaHintTex`,
            tex: opt.formulaHintTex,
            block: false,
          });
        }
        collectRichSegments(
          entries,
          `${opt.id}.pitfallFeedback`,
          opt.pitfallFeedback,
        );
        if (opt.stepResultTex) {
          entries.push({
            label: `${opt.id}.stepResultTex`,
            tex: opt.stepResultTex,
            block: true,
          });
        }
        collectRichSegments(
          entries,
          `${opt.id}.stepExplanation`,
          opt.stepExplanation,
        );
      }
    }
  }

  return {
    totalExpressions: entries.length,
    failures: validateTexBatch(entries),
  };
}

/**
 * Validates every preset formula and dynamically generated Taylor polynomial across all orders.
 */
export function validateSandboxBank(
  riemannPresets: readonly RiemannFunctionPreset[],
  taylorPresets: readonly TaylorPreset[],
): { totalExpressions: number; failures: TexValidationFailure[] } {
  const entries: TexValidationEntry[] = [];

  for (const r of riemannPresets) {
    entries.push({ label: `riemann:${r.id}.formulaTex`, tex: r.formulaTex, block: false });
  }
  for (const t of taylorPresets) {
    entries.push({ label: `taylor:${t.id}.formulaTex`, tex: t.formulaTex, block: false });
    for (let order = 0; order <= t.maxOrder; order += 1) {
      entries.push({
        label: `taylor:${t.id}.P_${order}`,
        tex: t.buildPolyTex(order),
        block: true,
      });
    }
  }

  return {
    totalExpressions: entries.length,
    failures: validateTexBatch(entries),
  };
}

/**
 * Extracts and validates every LaTeX field across the Practice Arena bank.
 */
export function validatePracticeBank(
  questions: readonly PracticeQuestion[],
): { totalExpressions: number; failures: TexValidationFailure[] } {
  const entries: TexValidationEntry[] = [];

  for (const q of questions) {
    collectRichSegments(entries, `${q.id}.promptSegments`, q.promptSegments);
    if (q.promptFormulaTex) {
      entries.push({
        label: `${q.id}.promptFormulaTex`,
        tex: q.promptFormulaTex,
        block: true,
      });
    }
    collectRichSegments(entries, `${q.id}.solutionSegments`, q.solutionSegments);
    if (q.solutionFormulaTex) {
      entries.push({
        label: `${q.id}.solutionFormulaTex`,
        tex: q.solutionFormulaTex,
        block: true,
      });
    }
    if (q.type === 'choice') {
      q.options.forEach((opt, idx) => {
        collectRichSegments(entries, `${q.id}.options[${idx}].segments`, opt.segments);
        if (opt.formulaTex) {
          entries.push({
            label: `${q.id}.options[${idx}].formulaTex`,
            tex: opt.formulaTex,
            block: false,
          });
        }
      });
    } else if (q.type === 'fill') {
      entries.push({
        label: `${q.id}.answerTex`,
        tex: q.answerTex,
        block: true,
      });
    } else if (q.type === 'written') {
      q.rubric.forEach((step, idx) => {
        collectRichSegments(entries, `${q.id}.rubric[${idx}].description`, step.description);
        if (step.keyFormulaTex) {
          entries.push({
            label: `${q.id}.rubric[${idx}].keyFormulaTex`,
            tex: step.keyFormulaTex,
            block: true,
          });
        }
      });
    }
  }

  return {
    totalExpressions: entries.length,
    failures: validateTexBatch(entries),
  };
}
