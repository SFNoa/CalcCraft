# CalcCraft Project Engineering & Agent Guidelines

This file defines mandatory project conventions for any AI coding agent or contributor working in `CalcCraft`.

## 1. Documentation Sync Rule (Mandatory)
- Whenever you make a **structural or user-facing change** — adding/moving modules or views, modifying TypeScript data models or `localStorage` schemas, expanding question banks, adding scripts/launchers, or changing build/dependencies — you **MUST update [architecture.md](./architecture.md) and [todo.md](./todo.md)** (and [README.md](./README.md) when user-facing workflows change) in the same turn or before committing.
- Never leave `architecture.md` describing an outdated directory tree, outdated card counts, or obsolete storage keys.

## 2. Strict KaTeX & Zero-Leak Math Rules
- Every mathematical expression in the UI MUST render through `<MathFormula />`, `<RichMathText />`, or `<AiMathText />`.
- All static LaTeX strings in `src/data/` MUST use `String.raw` with **no** outer `$` or `$$` delimiters.
- Plain-text segments in `RichTextSegment[]` MUST NOT contain raw `$` characters or unrendered Markdown asterisks (`**`).
- Dynamic AI responses and user-created custom cards MUST pass through `parseAiMath.ts` (validated via `katex.renderToString(..., { throwOnError: true })`) so malformed LaTeX never leaks raw `$` or `\` into the DOM.

## 3. Mathematical Rigor
- Independently verify every formula, derivative, integral, limit, sign, domain condition, and proof step before committing new content (never copy web snippets without verifying endpoints and edge cases).

## 4. Non-Destructive Persistence & Stable IDs
- Preserve all existing stable card/problem IDs (`td-*`, `ei-*`, `mc-*`, `bi-*`, `tk-*`, `tb-*`, `fe-*`).
- Maintain strict four-key `localStorage` isolation:
  - `calccraft_state_v1` (theme + drill progress + trigger/trick progress + exam records)
  - `calccraft_ai_config_v1` (BYOK API key / base URL / model — strictly local, NEVER synced to cloud or exported in JSON backups, never wiped by progress resets)
  - `calccraft_custom_cards_v1` (user custom formulas & custom tricks — never wiped by progress resets)
  - `calccraft_sync_config_v1` (cloud sync key, revision, last synced timestamp, reset/deletion tombstones)
- Any new fields added to `CalcCraftStorage` MUST have backward-compatible defaults and defensive sanitization in `src/hooks/useAppStorage.ts` and `src/utils/syncMerge.ts`.

## 5. Pre-Commit Verification
- Before committing or pushing, always verify:
  1. `npm run typecheck` (`tsc --noEmit` + `tsc -p tsconfig.worker.json --noEmit`) passes with 0 errors.
  2. `npm run build` succeeds cleanly.
  3. All KaTeX expressions across `FORMULAS`, `EXAM_TRICKS`, `TRIGGER_PROBLEMS`, `FINAL_EXAM_PROBLEMS`, and Sandbox presets validate with 0 failures under `validateTex.ts`.
- Never run `git push --force` on `main`; always append clean commits.
