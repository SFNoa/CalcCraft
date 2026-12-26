import { useState } from 'react';
import { ChevronDown, Compass, Layers, Lightbulb, Sparkles } from 'lucide-react';
import type { ThreeTierHint } from '../../types/practice';
import {
  splitThreeTierIntoCandidates,
  type DistillCandidate,
} from '../../utils/sentenceDistill';
import { AiMathText } from '../common/AiMathText';

interface ThreeTierHintCardProps {
  hint: ThreeTierHint;
  title?: string;
  initialTier?: 1 | 2 | 3;
  onDistill?: (candidates: DistillCandidate[]) => void;
}

/**
 * Progressive 3-tier AI scaffolding card:
 * - Tier 1: Idea / entry signal only
 * - Tier 2: Key 1–2 transformation steps
 * - Tier 3: Full expansion & root-cause analysis
 * Includes a one-click "Distill to Mistake Notebook" button for unlocked tiers.
 */
export function ThreeTierHintCard({
  hint,
  title = 'AI 三段式提示阶梯',
  initialTier = 1,
  onDistill,
}: ThreeTierHintCardProps) {
  const [tier, setTier] = useState<1 | 2 | 3>(initialTier);

  return (
    <div className="space-y-2.5 rounded-2xl border border-indigo-500/25 bg-indigo-500/[0.04] p-3.5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-800 dark:text-indigo-300">
          <Layers className="h-3.5 w-3.5" />
          <span>{title}</span>
          <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 font-mono text-[10px]">
            已解锁 {tier}/3 阶
          </span>
        </div>

        {onDistill && (
          <button
            type="button"
            onClick={() => onDistill(splitThreeTierIntoCandidates(hint, tier))}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/12 px-2.5 py-1 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-500/22 dark:text-amber-200 cursor-pointer"
          >
            <Sparkles className="h-3 w-3" />
            <span>蒸馏进错题本</span>
          </button>
        )}
      </div>

      {/* Tier 1: Always visible */}
      <div className="rounded-xl border border-indigo-500/20 bg-[var(--bg-surface)] px-3 py-2.5">
        <div className="mb-1 flex items-center gap-1.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
          <Compass className="h-3.5 w-3.5" />
          <span>一阶 · 破题思路</span>
        </div>
        <div className="text-xs leading-relaxed text-slate-800 dark:text-slate-200">
          <AiMathText text={hint.tier1Idea} />
        </div>
      </div>

      {/* Tier 2 */}
      {tier >= 2 ? (
        <div className="rounded-xl border border-sky-500/25 bg-[var(--bg-surface)] px-3 py-2.5">
          <div className="mb-1 flex items-center gap-1.5 text-[11px] font-bold text-sky-700 dark:text-sky-300">
            <Lightbulb className="h-3.5 w-3.5" />
            <span>二阶 · 关键 1～2 步</span>
          </div>
          <div className="text-xs leading-relaxed text-slate-800 dark:text-slate-200">
            <AiMathText text={hint.tier2KeySteps} />
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setTier(2)}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-sky-500/40 bg-sky-500/[0.06] py-2 text-xs font-semibold text-sky-700 transition hover:bg-sky-500/14 dark:text-sky-300 cursor-pointer"
        >
          <span>还是卡住？展开二阶 · 关键 1～2 步</span>
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      )}

      {/* Tier 3 */}
      {tier >= 3 ? (
        <div className="rounded-xl border border-emerald-500/25 bg-[var(--bg-surface)] px-3 py-2.5">
          <div className="mb-1 flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>三阶 · 完整展开与错因归因</span>
          </div>
          <div className="text-xs leading-relaxed text-slate-800 dark:text-slate-200">
            <AiMathText text={hint.tier3FullAndCause} />
          </div>
        </div>
      ) : (
        tier >= 2 && (
          <button
            type="button"
            onClick={() => setTier(3)}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-emerald-500/40 bg-emerald-500/[0.06] py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/14 dark:text-emerald-300 cursor-pointer"
          >
            <span>展开三阶 · 完整展开与归因剖析</span>
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        )
      )}
    </div>
  );
}
