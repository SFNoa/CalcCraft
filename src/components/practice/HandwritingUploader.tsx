import { useRef, useState } from 'react';
import {
  Camera,
  FileScan,
  ImagePlus,
  Loader2,
  Settings2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { getEffectiveVisionConfig, isVisionConfigReady, type AiConfig } from '../../types/ai';
import { compressHandwritingImage, type CompressedImageResult } from '../../utils/imageCompress';

interface HandwritingUploaderProps {
  aiConfig: AiConfig;
  mode: 'fill' | 'written';
  busy: boolean;
  onOpenAiSettings: () => void;
  onOcrToEditor: (imageDataUrl: string) => Promise<void>;
  onDirectGrade?: (imageDataUrl: string) => Promise<void>;
}

/**
 * Supports mobile camera capture, gallery upload, and desktop Ctrl+V paste for handwritten math.
 * Compresses images in-browser via Canvas and never persists raw image bytes to localStorage/D1.
 */
export function HandwritingUploader({
  aiConfig,
  mode,
  busy,
  onOpenAiSettings,
  onOcrToEditor,
  onDirectGrade,
}: HandwritingUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const [image, setImage] = useState<CompressedImageResult | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const visionReady = isVisionConfigReady(aiConfig);
  const effectiveVision = getEffectiveVisionConfig(aiConfig);

  const handleBlob = async (blob: Blob) => {
    setLocalError(null);
    setCompressing(true);
    try {
      const compressed = await compressHandwritingImage(blob);
      setImage(compressed);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : '图片处理失败，请重试。');
    } finally {
      setCompressing(false);
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    await handleBlob(file);
  };

  const handlePaste = async (event: React.ClipboardEvent<HTMLDivElement>) => {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          event.preventDefault();
          await handleBlob(file);
          return;
        }
      }
    }
  };

  return (
    <div
      onPaste={handlePaste}
      className="rounded-xl border border-dashed border-indigo-500/30 bg-indigo-500/[0.03] p-3.5 transition focus-within:border-indigo-500/60"
    >
      {/* Hidden File Inputs */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Camera className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
            拍照 / 上传手写草稿
          </span>
          {visionReady ? (
            <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
              {effectiveVision.model}
            </span>
          ) : (
            <button
              type="button"
              onClick={onOpenAiSettings}
              className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 hover:bg-amber-500/25 dark:text-amber-300 cursor-pointer"
            >
              <Settings2 className="h-3 w-3" />
              <span>需配置识图模型</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={busy || compressing}
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:border-indigo-400 hover:text-indigo-600 disabled:opacity-50 dark:text-slate-200 dark:hover:text-indigo-300 cursor-pointer"
          >
            <Camera className="h-3.5 w-3.5" />
            <span>拍照</span>
          </button>
          <button
            type="button"
            disabled={busy || compressing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:border-indigo-400 hover:text-indigo-600 disabled:opacity-50 dark:text-slate-200 dark:hover:text-indigo-300 cursor-pointer"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            <span>选图</span>
          </button>
        </div>
      </div>

      {!image && !compressing && (
        <p className="mt-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          支持手机拍照、相册选图或直接在此处 <span className="font-mono">Ctrl+V</span> 粘贴截图。照片自动压缩且仅用于本次识图批改，绝不占用云同步空间。
        </p>
      )}

      {compressing && (
        <div className="mt-2.5 flex items-center gap-2 text-xs text-indigo-600 dark:text-indigo-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>正在优化压缩手写照片…</span>
        </div>
      )}

      {localError && (
        <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
          {localError}
        </p>
      )}

      {image && (
        <div className="mt-3 space-y-2.5">
          <div className="relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
            <img
              src={image.dataUrl}
              alt="手写解答预览"
              className="mx-auto max-h-56 rounded-lg object-contain"
            />
            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                已压缩：{image.width}×{image.height} · 约 {image.sizeKb} KB
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => setImage(null)}
                className="inline-flex items-center gap-1 text-rose-600 hover:underline dark:text-rose-400 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                <span>移除照片</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === 'written' && onDirectGrade && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (!visionReady) {
                    onOpenAiSettings();
                    return;
                  }
                  void onDirectGrade(image.dataUrl);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>{visionReady ? '拍照直接 AI 批改打分' : '先配置识图模型再批改'}</span>
              </button>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (!visionReady) {
                  onOpenAiSettings();
                  return;
                }
                void onOcrToEditor(image.dataUrl);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-500/10 disabled:cursor-not-allowed disabled:opacity-50 dark:text-indigo-300 cursor-pointer"
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileScan className="h-3.5 w-3.5" />
              )}
              <span>识别手写公式填入编辑器</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
