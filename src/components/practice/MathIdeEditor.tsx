import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Brackets, Code2, Sparkles } from 'lucide-react';
import katex from 'katex';
import {
  expandSnippetTemplate,
  extractTriggerToken,
  findEnclosingScope,
  getSnippetById,
  QUICK_MATH_SNIPPET_IDS,
  searchMathSnippets,
  type MathSnippet,
  type SnippetSlot,
} from '../../utils/mathSnippets';
import { AiMathText } from '../common/AiMathText';
import { MathFormula, scrollFormula } from '../common/MathFormula';

interface MathIdeEditorProps {
  /** 'formula' for Fill-in-the-blank pure expressions; 'mixed' for Written Chinese + LaTeX */
  mode: 'formula' | 'mixed';
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  disabled?: boolean;
  onSubmitShortcut?: () => void;
}

/**
 * IDE-style mathematical input with:
 * - Chinese / Pinyin / English / LaTeX autocomplete popup (`genhao`, `sqrt`, `squa`, `根号`, `fenshu`, `jifen`...)
 * - Live KaTeX previews inside every completion candidate
 * - Tab-stop slot navigation (e.g. `\sqrt[n]{x}` jumps from `n` -> `x` -> outside `{}`)
 * - Enclosing radical/fraction/exponent scope badge
 * - Quick-insert symbol toolbar tailored for mobile & desktop
 * - Real-time synchronized KaTeX preview pane
 */
export function MathIdeEditor({
  mode,
  value,
  onChange,
  placeholder,
  disabled = false,
  onSubmitShortcut,
}: MathIdeEditorProps) {
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const [cursor, setCursor] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [popupDismissedAt, setPopupDismissedAt] = useState<string | null>(null);
  const [activeSlots, setActiveSlots] = useState<SnippetSlot[]>([]);
  const [slotIndex, setSlotIndex] = useState(0);
  const lastValueRef = useRef(value);

  // Sync slot offsets when the user types inside an active slot
  const shiftSlotsForEdit = useCallback(
    (prevVal: string, nextVal: string, editPos: number) => {
      const delta = nextVal.length - prevVal.length;
      if (delta === 0) return;
      setActiveSlots((prev) => {
        if (prev.length === 0) return prev;
        return prev.map((slot) => {
          if (slot.start >= editPos) {
            return {
              ...slot,
              start: Math.max(0, slot.start + delta),
              end: Math.max(0, slot.end + delta),
            };
          }
          if (slot.end >= editPos) {
            return {
              ...slot,
              end: Math.max(slot.start, slot.end + delta),
            };
          }
          return slot;
        });
      });
    },
    [],
  );

  useEffect(() => {
    lastValueRef.current = value;
  }, [value]);

  const trigger = useMemo(() => {
    if (disabled) return null;
    return extractTriggerToken(value, cursor);
  }, [value, cursor, disabled]);

  const suggestions = useMemo(() => {
    if (!trigger) return [];
    const key = `${trigger.start}:${trigger.query}`;
    if (popupDismissedAt === key) return [];
    return searchMathSnippets(trigger.query, 7);
  }, [trigger, popupDismissedAt]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [trigger?.query, trigger?.start]);

  const scopeHint = useMemo(() => findEnclosingScope(value, cursor), [value, cursor]);

  const quickSnippets = useMemo(
    () =>
      QUICK_MATH_SNIPPET_IDS.map((id) => getSnippetById(id)).filter(
        (item): item is MathSnippet => Boolean(item),
      ),
    [],
  );

  const focusRange = useCallback((start: number, end: number) => {
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(start, end);
      setCursor(end);
    });
  }, []);

  const applySnippet = useCallback(
    (snippet: MathSnippet, replaceStart?: number, replaceEnd?: number) => {
      const el = inputRef.current;
      const selStart = el?.selectionStart ?? cursor;
      const selEnd = el?.selectionEnd ?? cursor;
      const rStart = replaceStart ?? selStart;
      const rEnd = replaceEnd ?? selEnd;
      const selectedText =
        replaceStart === undefined && selEnd > selStart
          ? value.slice(selStart, selEnd)
          : undefined;

      // In mixed Chinese+LaTeX mode, wrap inserted standalone snippet in `$...$` if not already inside `$...$`
      let template = snippet.template;
      if (mode === 'mixed') {
        const before = value.slice(0, rStart);
        const dollarCount = (before.match(/(?<!\\)\$/g) ?? []).length;
        const alreadyInMath = dollarCount % 2 === 1;
        if (!alreadyInMath && !template.includes('$ ')) {
          // Wrap cleanly: `$<template-without-$0>$$0`
          const stripped = template.replace(/\$0$/, '');
          template = `$${stripped}$$0`;
        }
      }

      const expanded = expandSnippetTemplate(
        template,
        rStart,
        rEnd,
        value,
        selectedText,
      );

      setPopupDismissedAt(null);
      onChange(expanded.nextValue);
      lastValueRef.current = expanded.nextValue;

      if (expanded.slots.length > 1) {
        setActiveSlots(expanded.slots);
        setSlotIndex(0);
      } else {
        setActiveSlots([]);
        setSlotIndex(0);
      }

      focusRange(expanded.selectionStart, expanded.selectionEnd);
    },
    [cursor, focusRange, mode, onChange, value],
  );

  const jumpToNextSlot = useCallback((): boolean => {
    if (activeSlots.length <= 1) return false;
    const nextIdx = slotIndex + 1;
    if (nextIdx >= activeSlots.length) {
      setActiveSlots([]);
      setSlotIndex(0);
      return false;
    }
    const target = activeSlots[nextIdx];
    const safeStart = Math.min(target.start, value.length);
    const safeEnd = Math.min(target.end, value.length);
    if (nextIdx === activeSlots.length - 1) {
      // Final exit slot ($0)
      setActiveSlots([]);
      setSlotIndex(0);
    } else {
      setSlotIndex(nextIdx);
    }
    focusRange(safeStart, safeEnd);
    return true;
  }, [activeSlots, focusRange, slotIndex, value.length]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (suggestions.length > 0 && trigger) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setSelectedIdx((i) => (i + 1) % suggestions.length);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setSelectedIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        const chosen = suggestions[selectedIdx] ?? suggestions[0];
        if (chosen) {
          applySnippet(chosen, trigger.start, trigger.end);
        }
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setPopupDismissedAt(`${trigger.start}:${trigger.query}`);
        return;
      }
    }

    if (event.key === 'Tab' && !event.shiftKey) {
      if (jumpToNextSlot()) {
        event.preventDefault();
        return;
      }
      // If inside `{...}` or `[...]`, let Tab cleanly jump right past the closing brace!
      const nextChar = value[cursor];
      if (nextChar === '}' || nextChar === ']' || nextChar === ')' || nextChar === '$') {
        event.preventDefault();
        focusRange(cursor + 1, cursor + 1);
        return;
      }
    }

    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && onSubmitShortcut) {
      event.preventDefault();
      onSubmitShortcut();
      return;
    }

    if (mode === 'formula' && event.key === 'Enter' && !event.shiftKey && onSubmitShortcut) {
      event.preventDefault();
      onSubmitShortcut();
    }
  };

  // Live preview validation for pure formula mode
  const formulaPreviewState = useMemo(() => {
    if (mode !== 'formula') return null;
    const trimmed = value.trim();
    if (!trimmed) return { kind: 'empty' as const };
    const clean = trimmed.replace(/^\$+|\$+$/g, '');
    try {
      katex.renderToString(clean, {
        displayMode: true,
        throwOnError: true,
        strict: 'ignore',
      });
      return { kind: 'valid' as const, tex: clean };
    } catch {
      return { kind: 'incomplete' as const, tex: clean };
    }
  }, [mode, value]);

  const hasNextSlot = activeSlots.length > 1 && slotIndex < activeSlots.length - 1;

  return (
    <div className="space-y-2.5">
      {/* Quick-insert Math Symbol Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-indigo-500/10 px-2 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
          <Sparkles className="h-3 w-3" />
          <span>符号模板</span>
        </span>
        {quickSnippets.map((item) => (
          <button
            key={item.id}
            type="button"
            onKeyDown={scrollFormula}
            disabled={disabled}
            onMouseDown={(e) => {
              // Keep textarea focus & selection intact on desktop click
              e.preventDefault();
            }}
            onClick={() => applySnippet(item)}
            title={`${item.label}（${item.hint}）`}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-xs font-medium text-slate-700 transition hover:border-indigo-400 hover:bg-indigo-500/10 hover:text-indigo-700 disabled:opacity-50 dark:text-slate-200 dark:hover:text-indigo-300 cursor-pointer"
          >
            <MathFormula tex={item.previewTex} className="text-xs" />
          </button>
        ))}
      </div>

      {/* Main Code/Math Textarea + Floating IDE Autocomplete */}
      <div className="relative">
        <textarea
          ref={inputRef}
          rows={mode === 'formula' ? 2 : 5}
          disabled={disabled}
          value={value}
          onChange={(e) => {
            const nextVal = e.target.value;
            const pos = e.target.selectionStart ?? nextVal.length;
            shiftSlotsForEdit(lastValueRef.current, nextVal, pos);
            setPopupDismissedAt(null);
            onChange(nextVal);
            setCursor(pos);
          }}
          onClick={(e) => {
            setCursor(e.currentTarget.selectionStart ?? 0);
          }}
          onKeyUp={(e) => {
            setCursor(e.currentTarget.selectionStart ?? 0);
          }}
          onKeyDown={handleKeyDown}
          placeholder={
            placeholder ??
            (mode === 'formula'
              ? '直接输入数学答案，试试打 genhao / sqrt / 根号 / fenshu / pi 触发补全…'
              : '输入中文解题步骤与公式，试试打 genhao / 根号 / fenshu / jifen / lim 触发 IDE 补全…')
          }
          className="w-full resize-y rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-mono text-sm leading-relaxed text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60 dark:text-slate-100"
        />

        {/* IDE Autocomplete Popup */}
        {suggestions.length > 0 && trigger && (
          <div
            role="listbox"
            aria-label="数学符号智能补全"
            className="mt-1.5 overflow-hidden rounded-xl border border-indigo-500/35 bg-[var(--bg-surface)] shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-indigo-500/[0.06] px-3 py-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                IDE 补全候选（匹配{' '}
                <code className="rounded bg-indigo-500/15 px-1 py-0.5 font-mono font-semibold text-indigo-700 dark:text-indigo-300">
                  {trigger.query}
                </code>
                ）
              </span>
              <span className="desktop-only-hint">↑↓ 切换 · Enter/Tab 插入 · Esc 关闭</span>
            </div>
            <div className="max-h-56 divide-y divide-[var(--border-subtle)] overflow-y-auto">
              {suggestions.map((item, idx) => {
                const active = idx === selectedIdx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onKeyDown={scrollFormula}
                    role="option"
                    aria-selected={active}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setSelectedIdx(idx)}
                    onClick={() => applySnippet(item, trigger.start, trigger.end)}
                    className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition cursor-pointer ${
                      active
                        ? 'bg-indigo-600/12 text-indigo-900 dark:bg-indigo-500/20 dark:text-indigo-100'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex min-w-[3.2rem] items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-sm">
                        <MathFormula tex={item.previewTex} />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">{item.label}</p>
                        <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {item.template.replace(/\$\d/g, '□')}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {item.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Status Bar: Enclosing Scope + Slot Tab Jump Button */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-2">
          {scopeHint ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-indigo-500/25 bg-indigo-500/10 px-2 py-0.5 font-medium text-indigo-700 dark:text-indigo-300">
              <Brackets className="h-3 w-3" />
              <span>{scopeHint.label}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1">
              <Code2 className="h-3 w-3 text-slate-400" />
              <span>输入拼音/英文/中文（如 genhao、n次根、fenshu、jifen）触发补全</span>
            </span>
          )}
        </div>

        {hasNextSlot && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => jumpToNextSlot()}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300 cursor-pointer"
          >
            <span>
              下一槽位（{slotIndex + 1}/{activeSlots.length - 1}）
            </span>
            <ArrowRight className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Synchronized Live KaTeX Preview */}
      {value.trim().length > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5">
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>实时公式排版预览（核对根号/分式范围）</span>
            {mode === 'formula' && formulaPreviewState?.kind === 'incomplete' && (
              <span className="text-amber-600 dark:text-amber-400">
                括号或公式尚未补全…
              </span>
            )}
          </div>

          {mode === 'formula' ? (
            formulaPreviewState?.kind === 'valid' ? (
              <div className="py-1 text-slate-900 dark:text-slate-100">
                <MathFormula tex={formulaPreviewState.tex} block fit />
              </div>
            ) : (
              <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {value}
              </p>
            )
          ) : (
            <div className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
              <AiMathText text={value} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
