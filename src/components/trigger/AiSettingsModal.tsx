import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  PlugZap,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  AI_PROVIDER_PRESETS,
  getEffectiveVisionConfig,
  getPresetById,
  isAiConfigReady,
  isVisionConfigReady,
  type AiConfig,
  type AiProviderPresetId,
} from '../../types/ai';
import { testAiConnection, testVisionConnection } from '../../utils/aiJudge';

interface AiSettingsModalProps {
  open: boolean;
  config: AiConfig;
  onClose: () => void;
  onSave: (next: AiConfig) => void;
  onClear: () => void;
}

type TestState =
  | { status: 'idle' }
  | { status: 'testing' }
  | { status: 'success'; latencyMs: number }
  | { status: 'error'; message: string };

export function AiSettingsModal({
  open,
  config,
  onClose,
  onSave,
  onClear,
}: AiSettingsModalProps) {
  const [draft, setDraft] = useState<AiConfig>(config);
  const [showKey, setShowKey] = useState(false);
  const [showVisionKey, setShowVisionKey] = useState(false);
  const [showVisionOverride, setShowVisionOverride] = useState(
    Boolean(config.visionBaseUrl || config.visionApiKey),
  );
  const [testState, setTestState] = useState<TestState>({ status: 'idle' });
  const [visionTestState, setVisionTestState] = useState<TestState>({ status: 'idle' });
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(config);
      setShowKey(false);
      setShowVisionKey(false);
      setShowVisionOverride(Boolean(config.visionBaseUrl || config.visionApiKey));
      setTestState({ status: 'idle' });
      setVisionTestState({ status: 'idle' });
    } else if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, [open, config]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const activePreset = getPresetById(draft.presetId);
  const canSubmit = isAiConfigReady(draft);
  const effectiveVision = getEffectiveVisionConfig(draft);
  const canTestVision = isVisionConfigReady(draft);

  const handleSelectPreset = (presetId: AiProviderPresetId) => {
    const preset = getPresetById(presetId);
    setTestState({ status: 'idle' });
    setVisionTestState({ status: 'idle' });
    setDraft((prev) => ({
      ...prev,
      presetId,
      baseUrl: preset.id === 'custom' ? prev.baseUrl : preset.baseUrl,
      model: preset.id === 'custom' ? prev.model : preset.defaultModel,
      visionModel: preset.id === 'custom' ? prev.visionModel : (preset.defaultVisionModel ?? ''),
    }));
  };

  const handleTestVision = async () => {
    if (!canTestVision || visionTestState.status === 'testing') return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setVisionTestState({ status: 'testing' });

    try {
      const res = await testVisionConnection(draft, controller.signal);
      setVisionTestState({ status: 'success', latencyMs: res.latencyMs });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setVisionTestState({
        status: 'error',
        message: err instanceof Error ? err.message : '识图模型连接测试失败',
      });
    } finally {
      abortRef.current = null;
    }
  };

  const handleTest = async () => {
    if (!canSubmit || testState.status === 'testing') return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setTestState({ status: 'testing' });

    try {
      const res = await testAiConnection(draft, controller.signal);
      setTestState({ status: 'success', latencyMs: res.latencyMs });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setTestState({
        status: 'error',
        message: err instanceof Error ? err.message : '连接测试失败',
      });
    } finally {
      abortRef.current = null;
    }
  };

  const handleSave = () => {
    onSave(draft);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="AI 判题模型配置"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600/12 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300">
              <KeyRound className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                AI 判题模型配置（OpenAI 兼容协议）
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                配置后即可在解题触发器中使用自然语言自由作答
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Provider Presets */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              1. 选择服务商快捷预设
            </label>
            <div className="flex flex-wrap gap-2">
              {AI_PROVIDER_PRESETS.map((preset) => {
                const active = preset.id === draft.presetId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.id)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'border-indigo-500 bg-indigo-600 text-white shadow-2xs'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-600 hover:border-indigo-400 hover:text-indigo-700 dark:text-slate-300'
                    }`}
                  >
                    {preset.name}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {activePreset.note}
            </p>
          </div>

          {/* Base URL */}
          <div className="space-y-1.5">
            <label
              htmlFor="ai-base-url"
              className="text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              2. 接口地址（Base URL）
            </label>
            <input
              id="ai-base-url"
              type="url"
              value={draft.baseUrl}
              onChange={(e) => {
                setTestState({ status: 'idle' });
                setDraft((prev) => ({ ...prev, baseUrl: e.target.value }));
              }}
              placeholder="https://api.deepseek.com/v1"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono text-xs text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:text-slate-100"
            />
          </div>

          {/* Model Name */}
          <div className="space-y-1.5">
            <label
              htmlFor="ai-model-name"
              className="text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              3. 模型名称（Model）
            </label>
            <input
              id="ai-model-name"
              type="text"
              value={draft.model}
              onChange={(e) => {
                setTestState({ status: 'idle' });
                setDraft((prev) => ({ ...prev, model: e.target.value }));
              }}
              placeholder="deepseek-chat / qwen-plus / gemini-2.5-flash"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono text-xs text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:text-slate-100"
            />
          </div>

          {/* API Key */}
          <div className="space-y-1.5">
            <label
              htmlFor="ai-api-key"
              className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              <span>
                4. API Key{activePreset.keyOptional ? '（本地模型可留空）' : ''}
              </span>
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
              >
                {showKey ? (
                  <>
                    <EyeOff className="h-3 w-3" />
                    <span>隐藏</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3 w-3" />
                    <span>显示</span>
                  </>
                )}
              </button>
            </label>
            <input
              id="ai-api-key"
              type={showKey ? 'text' : 'password'}
              autoComplete="off"
              spellCheck={false}
              value={draft.apiKey}
              onChange={(e) => {
                setTestState({ status: 'idle' });
                setDraft((prev) => ({ ...prev, apiKey: e.target.value }));
              }}
              placeholder={activePreset.keyOptional ? '可留空' : 'sk-...'}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono text-xs text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:text-slate-100"
            />
          </div>

          {/* Vision / Handwriting Model Section */}
          <div className="space-y-2.5 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.04] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  5. 拍照识图 / 视觉模型（手写解答题专用）
                </span>
              </div>
              <button
                type="button"
                disabled={!canTestVision || visionTestState.status === 'testing'}
                onClick={handleTestVision}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/30 bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-500/10 disabled:cursor-not-allowed disabled:opacity-50 dark:text-indigo-300 cursor-pointer"
              >
                {visionTestState.status === 'testing' ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <PlugZap className="h-3 w-3" />
                )}
                <span>测试识图</span>
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ai-vision-model"
                className="text-[11px] font-semibold text-slate-600 dark:text-slate-300"
              >
                视觉模型名（留空将自动使用预设默认：{activePreset.defaultVisionModel || '无'}）
              </label>
              <input
                id="ai-vision-model"
                type="text"
                value={draft.visionModel ?? ''}
                onChange={(e) => {
                  setVisionTestState({ status: 'idle' });
                  setDraft((prev) => ({ ...prev, visionModel: e.target.value }));
                }}
                placeholder={
                  activePreset.defaultVisionModel || 'qwen-vl-max / gemini-2.5-flash / gpt-4o-mini'
                }
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:text-slate-100"
              />
              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                {activePreset.visionNote ??
                  '默认复用上方 Base URL 与 API Key；如需拍照批改请填写支持多模态识图的模型。'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowVisionOverride((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
            >
              {showVisionOverride ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              <span>
                {showVisionOverride
                  ? '收起独立识图端点配置'
                  : '单独指定识图接口与 Key（如主模型用 DeepSeek 时）'}
              </span>
            </button>

            {showVisionOverride && (
              <div className="space-y-2.5 border-t border-indigo-500/15 pt-2.5">
                <div className="space-y-1">
                  <label
                    htmlFor="ai-vision-url"
                    className="text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                  >
                    独立识图 Base URL（可选）
                  </label>
                  <input
                    id="ai-vision-url"
                    type="url"
                    value={draft.visionBaseUrl ?? ''}
                    onChange={(e) => {
                      setVisionTestState({ status: 'idle' });
                      setDraft((prev) => ({ ...prev, visionBaseUrl: e.target.value }));
                    }}
                    placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="ai-vision-key"
                      className="text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                    >
                      独立识图 API Key（可选，仅存本地）
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowVisionKey((v) => !v)}
                      className="text-[11px] text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                    >
                      {showVisionKey ? '隐藏' : '显示'}
                    </button>
                  </div>
                  <input
                    id="ai-vision-key"
                    type={showVisionKey ? 'text' : 'password'}
                    autoComplete="off"
                    spellCheck={false}
                    value={draft.visionApiKey ?? ''}
                    onChange={(e) => {
                      setVisionTestState({ status: 'idle' });
                      setDraft((prev) => ({ ...prev, visionApiKey: e.target.value }));
                    }}
                    placeholder="留空则复用上方主 API Key"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:text-slate-100"
                  />
                </div>
              </div>
            )}

            {visionTestState.status === 'success' && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>
                  识图模型 <code className="font-mono">{effectiveVision.model}</code> 联通成功（
                  {visionTestState.latencyMs} ms）
                </span>
              </div>
            )}

            {visionTestState.status === 'error' && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] leading-relaxed text-rose-700 dark:text-rose-300">
                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{visionTestState.message}</span>
              </div>
            )}
          </div>

          {/* Connection Test Feedback */}
          {testState.status === 'success' && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>连接成功！模型响应正常（耗时 {testState.latencyMs} ms）</span>
            </div>
          )}

          {testState.status === 'error' && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-rose-700 dark:text-rose-300">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{testState.message}</span>
            </div>
          )}

          {/* Security Notice */}
          <div className="flex items-start gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            <span>
              隐私说明：你的主 API Key 与独立识图 Key 均仅保存在当前浏览器的{' '}
              <code className="font-mono">localStorage</code>{' '}
              中，绝不会随云同步上传或导出到 JSON 备份。请勿在公共设备上保存。
            </span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!canSubmit || testState.status === 'testing'}
              onClick={handleTest}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-50 dark:text-indigo-300 cursor-pointer"
            >
              {testState.status === 'testing' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <PlugZap className="h-3.5 w-3.5" />
              )}
              <span>{testState.status === 'testing' ? '测试中…' : '测试连接'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClear();
                onClose();
              }}
              className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-400 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>清除</span>
            </button>
          </div>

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
              disabled={!canSubmit}
              onClick={handleSave}
              className="rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              保存配置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
