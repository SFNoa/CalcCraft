import { useEffect, useState } from 'react';
import { Check, Pencil, Sparkles, X } from 'lucide-react';
import type { DistillCandidate } from '../../utils/sentenceDistill';
import { AiMathText } from '../common/AiMathText';

interface DistillModalProps {
  open: boolean;
  candidates: DistillCandidate[];
  onClose: () => void;
  onConfirm: (selected: { text: string; tierLabel?: string }[]) => void;
}

/**
 * Allows the learner to pick 1 or more inspiring sentences from an AI tutor response
 * (with optional quick text tweaking) and save them into the question's Mistake Notebook.
 */
export function DistillModal({
  open,
  candidates,
  onClose,
  onConfirm,
}: DistillModalProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [editedTexts, setEditedTexts] = useState<Record<string, string>>({});
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      // Pre-select the first candidate when there's only 1, else let user tap freely
      setSelectedIds(
        candidates.length === 1 ? new Set([candidates[0].id]) : new Set(),
      );
      setEditedTexts({});
      setEditingId(null);
    }
  }, [open, candidates]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const toggle = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSave = () => {
    const picked = candidates
      .filter((c) => selectedIds.has(c.id))
      .map((c) => ({
        text: (editedTexts[c.id] ?? c.text).trim(),
        tierLabel: c.tierLabel,
      }))
      .filter((c) => c.text.length > 0);
    if (picked.length === 0) return;
    onConfirm(picked);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="蒸馏 AI 启发金句至错题本"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-3 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                蒸馏启发金句进错题本
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                勾选 1 或多句最有启发的话（公式已完整保护，存入后自动云同步）
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto p-4">
          {candidates.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              当前回复暂无可拆分的句子。
            </p>
          ) : (
            candidates.map((cand) => {
              const checked = selectedIds.has(cand.id);
              const isEditing = editingId === cand.id;
              const displayVal = editedTexts[cand.id] ?? cand.text;

              return (
                <div
                  key={cand.id}
                  className={`rounded-xl border p-3 transition ${
                    checked
                      ? 'border-amber-500 bg-amber-500/10'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-amber-400/60'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => toggle(cand.id)}
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition cursor-pointer ${
                        checked
                          ? 'border-amber-600 bg-amber-600 text-white'
                          : 'border-slate-300 bg-[var(--bg-surface)] dark:border-slate-600'
                      }`}
                    >
                      {checked && <Check className="h-3.5 w-3.5" />}
                    </button>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        {cand.tierLabel ? (
                          <span className="rounded-md bg-indigo-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                            {cand.tierLabel}
                          </span>
                        ) : (
                          <span />
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (!checked) toggle(cand.id);
                            setEditingId(isEditing ? null : cand.id);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-indigo-600 dark:text-slate-400 cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>{isEditing ? '完成编辑' : '微调'}</span>
                        </button>
                      </div>

                      {isEditing ? (
                        <textarea
                          rows={2}
                          value={displayVal}
                          onChange={(e) =>
                            setEditedTexts((prev) => ({
                              ...prev,
                              [cand.id]: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-amber-500/50 bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs text-slate-900 outline-none dark:text-slate-100"
                        />
                      ) : (
                        <div
                          onClick={() => toggle(cand.id)}
                          className="cursor-pointer text-xs leading-relaxed text-slate-800 dark:text-slate-200"
                        >
                          <AiMathText text={displayVal} />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3">
          <button
            type="button"
            onClick={() => {
              if (selectedIds.size === candidates.length) {
                setSelectedIds(new Set());
              } else {
                setSelectedIds(new Set(candidates.map((c) => c.id)));
              }
            }}
            className="text-xs font-semibold text-slate-600 hover:text-indigo-600 dark:text-slate-300 cursor-pointer"
          >
            {selectedIds.size === candidates.length ? '取消全选' : '全选本条'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-amber-500 disabled:opacity-45 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>存入错题本（已选 {selectedIds.size} 句）</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
