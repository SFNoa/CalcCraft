import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Check,
  Cloud,
  CloudOff,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Loader2,
  QrCode,
  RefreshCw,
  Share2,
  ShieldCheck,
  Smartphone,
  Trash2,
  Unlink,
  Upload,
  X,
} from 'lucide-react';
import type { SyncStatus } from '../../types/sync';

interface SyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  syncKey: string;
  isEnabled: boolean;
  status: SyncStatus;
  hasPendingChanges?: boolean;
  nextRetryAt?: number | null;
  lastSyncedAt: number | null;
  lastRevision: number;
  errorMessage: string | null;
  onEnableNewSync: () => Promise<string>;
  onBindSyncKey: (rawKey: string) => Promise<{ ok: boolean; error?: string }>;
  onSyncNow: () => Promise<boolean>;
  onUnbindLocal: () => void;
  onDeleteCloudAndUnbind: () => Promise<{ ok: boolean; error?: string }>;
  onExportBackupJson: () => string;
  onImportBackupJson: (
    rawText: string,
    mode: 'merge' | 'replace',
  ) => { ok: boolean; error?: string; importedCards: number };
}

type ModalTab = 'cloud' | 'backup';

function maskSyncKey(key: string): string {
  if (key.length <= 12) return '••••••••••••';
  return `${key.slice(0, 7)}-••••-••••-••••-${key.slice(-4)}`;
}

function formatSyncTime(ts: number | null): string {
  if (!ts) return '尚未同步';
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function SyncModal({
  isOpen,
  onClose,
  syncKey,
  isEnabled,
  status,
  hasPendingChanges = false,
  nextRetryAt = null,
  lastSyncedAt,
  lastRevision,
  errorMessage,
  onEnableNewSync,
  onBindSyncKey,
  onSyncNow,
  onUnbindLocal,
  onDeleteCloudAndUnbind,
  onExportBackupJson,
  onImportBackupJson,
}: SyncModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('cloud');
  const [revealKey, setRevealKey] = useState(false);
  const [inputKey, setInputKey] = useState('');
  const [bindError, setBindError] = useState<string | null>(null);
  const [isWorking, setIsWorking] = useState(false);
  const [confirmDeleteCloud, setConfirmDeleteCloud] = useState(false);
  const [copiedTarget, setCopiedTarget] = useState<'key' | 'share' | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [backupNotice, setBackupNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : '';
  const isLocalhost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1');
  const cleanShareUrl = origin ? `${origin}/` : '';
  const pairingUrl =
    isEnabled && origin ? `${origin}/#sync=${encodeURIComponent(syncKey)}` : '';

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    let cancelled = false;
    if (!isOpen || !pairingUrl) {
      setQrDataUrl(null);
      return;
    }
    QRCode.toDataURL(pairingUrl, {
      width: 220,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, pairingUrl]);

  useEffect(() => {
    if (!isOpen) {
      setConfirmDeleteCloud(false);
      setBindError(null);
      setBackupNotice(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const copyText = async (text: string, target: 'key' | 'share') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      window.setTimeout(() => {
        setCopiedTarget((prev) => (prev === target ? null : prev));
      }, 2000);
    } catch {
      // fallback ignored
    }
  };

  const handleEnableNew = async () => {
    setIsWorking(true);
    setBindError(null);
    try {
      await onEnableNewSync();
    } finally {
      setIsWorking(false);
    }
  };

  const handleBindSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBindError(null);
    setIsWorking(true);
    try {
      const res = await onBindSyncKey(inputKey);
      if (!res.ok) {
        setBindError(res.error ?? '绑定失败，请检查同步码后重试。');
      } else {
        setInputKey('');
      }
    } finally {
      setIsWorking(false);
    }
  };

  const handleDeleteCloud = async () => {
    if (!confirmDeleteCloud) {
      setConfirmDeleteCloud(true);
      return;
    }
    setIsWorking(true);
    try {
      const res = await onDeleteCloudAndUnbind();
      if (!res.ok) {
        setBindError(res.error ?? '清空云端失败。');
      } else {
        setConfirmDeleteCloud(false);
      }
    } finally {
      setIsWorking(false);
    }
  };

  const handleExportDownload = () => {
    try {
      const json = onExportBackupJson();
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
      const a = document.createElement('a');
      a.href = url;
      a.download = `calccraft-backup-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBackupNotice({
        type: 'ok',
        text: '备份文件已导出（不含 AI API Key，可安全留存或换机导入）。',
      });
    } catch {
      setBackupNotice({ type: 'err', text: '导出失败，请重试。' });
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = onImportBackupJson(text, importMode);
      if (res.ok) {
        setBackupNotice({
          type: 'ok',
          text:
            importMode === 'merge'
              ? `导入并智能合并成功（含 ${res.importedCards} 张自定义卡片）！`
              : `已使用备份文件覆盖本机进度（含 ${res.importedCards} 张自定义卡片）！`,
        });
      } else {
        setBackupNotice({ type: 'err', text: res.error ?? '导入失败。' });
      }
    } catch {
      setBackupNotice({ type: 'err', text: '无法读取所选文件。' });
    }
  };

  const statusMeta = (() => {
    switch (status) {
      case 'synced':
        return {
          badge:
            'bg-emerald-500/12 text-emerald-700 ring-emerald-500/25 dark:text-emerald-300',
          label: `已同步 · ${formatSyncTime(lastSyncedAt)}${lastRevision > 0 ? ` · v${lastRevision}` : ''}`,
          icon: <Check className="h-3.5 w-3.5" />,
        };
      case 'syncing':
        return {
          badge:
            'bg-indigo-500/12 text-indigo-700 ring-indigo-500/25 dark:text-indigo-300',
          label: '正在同步云端数据…',
          icon: <Loader2 className="h-3.5 w-3.5 animate-spin" />,
        };
      case 'offline':
        return {
          badge:
            'bg-amber-500/12 text-amber-700 ring-amber-500/25 dark:text-amber-300',
          label: hasPendingChanges
            ? '离线模式 · 本地有待同步改动'
            : '离线模式 · 本地进度已保存',
          icon: <CloudOff className="h-3.5 w-3.5" />,
        };
      case 'error':
        return {
          badge:
            'bg-rose-500/12 text-rose-700 ring-rose-500/25 dark:text-rose-300',
          label: '同步异常，请重试',
          icon: <AlertCircle className="h-3.5 w-3.5" />,
        };
      default:
        return {
          badge:
            'bg-slate-500/10 text-slate-600 ring-slate-500/20 dark:text-slate-300',
          label: '未开启云同步（仅保存在本机浏览器）',
          icon: <Cloud className="h-3.5 w-3.5" />,
        };
    }
  })();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sync-modal-title"
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600/12 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300">
              <Cloud className="h-5 w-5" />
            </span>
            <div>
              <h2
                id="sync-modal-title"
                className="text-base font-bold text-slate-900 dark:text-slate-100"
              >
                多端云同步与备份
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                手机 ↔ 电脑自动互通 · 零门槛分享给同学
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="border-b border-[var(--border-subtle)] px-5 pt-3">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--bg-canvas)] p-1 ring-1 ring-inset ring-[var(--border-subtle)] mb-3">
            <button
              type="button"
              onClick={() => setActiveTab('cloud')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                activeTab === 'cloud'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
              }`}
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>云端自动同步</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('backup')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                activeTab === 'backup'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
              }`}
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>分享与 JSON 备份</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {activeTab === 'cloud' ? (
            <>
              {/* Live status bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusMeta.badge}`}
                >
                  {statusMeta.icon}
                  <span>{statusMeta.label}</span>
                </span>
                {isEnabled && (
                  <button
                    type="button"
                    disabled={status === 'syncing'}
                    onClick={() => void onSyncNow()}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 disabled:opacity-50 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${status === 'syncing' ? 'animate-spin' : ''}`}
                    />
                    <span>立即同步</span>
                  </button>
                )}
              </div>

              {errorMessage && (
                <div className="space-y-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                  {status === 'offline' && (
                    <p className="pl-6 text-[11px] leading-relaxed text-amber-700/90 dark:text-amber-300/90">
                      离线期间全站题库、错题本、沙盒及国内直连 AI 助教均可正常使用；
                      {nextRetryAt
                        ? '后台将在网络/代理恢复后自动重连合并（切回本页或点右上角「立即同步」亦可即时重试）。'
                        : '重新联网后将自动合并同步。'}
                    </p>
                  )}
                </div>
              )}

              {!isEnabled ? (
                <div className="space-y-4">
                  {/* New Vault Card */}
                  <div className="rounded-2xl border border-indigo-500/25 bg-indigo-500/[0.06] p-4 space-y-3">
                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        免注册，扫码即打通手机和电脑
                      </h3>
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        一键生成专属高强度同步码与配对二维码。手机扫码绑定后，公式熟练度、错题权重、真题通关、模拟小卷与自定义卡片都会自动双向合并，互不覆盖。
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isWorking}
                      onClick={() => void handleEnableNew()}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
                    >
                      {isWorking ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Cloud className="h-4 w-4" />
                      )}
                      <span>一键开启云同步（生成我的同步码）</span>
                    </button>
                  </div>

                  {/* Bind existing key */}
                  <form
                    onSubmit={(e) => void handleBindSubmit(e)}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-3"
                  >
                    <label
                      htmlFor="existing-sync-key"
                      className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-indigo-500" />
                      <span>已有同步码？绑定到当前设备</span>
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="existing-sync-key"
                        type="text"
                        value={inputKey}
                        onChange={(e) => {
                          setInputKey(e.target.value);
                          if (bindError) setBindError(null);
                        }}
                        placeholder="粘贴 cc-xxxx-xxxx-..."
                        className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:text-slate-100"
                      />
                      <button
                        type="submit"
                        disabled={isWorking || !inputKey.trim()}
                        className="shrink-0 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white cursor-pointer"
                      >
                        绑定同步
                      </button>
                    </div>
                    {bindError && (
                      <p className="text-xs text-rose-600 dark:text-rose-400">
                        {bindError}
                      </p>
                    )}
                  </form>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* QR Pairing Section */}
                  <div className="flex flex-col items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 text-center sm:flex-row sm:text-left">
                    <div className="shrink-0 rounded-2xl bg-white p-2.5 shadow-sm ring-1 ring-slate-200">
                      {qrDataUrl ? (
                        <img
                          src={qrDataUrl}
                          alt="手机扫码配对二维码"
                          className="h-36 w-36 rounded-lg"
                        />
                      ) : (
                        <div className="flex h-36 w-36 items-center justify-center text-slate-400">
                          <Loader2 className="h-6 w-6 animate-spin" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                        <Smartphone className="h-3 w-3" />
                        <span>手机相机扫码即绑定</span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        用手机相机或微信扫描左侧二维码，打开即自动绑定你的专属同步码，并在进入页面后自动隐藏网址中的凭证。
                      </p>
                      {isLocalhost && (
                        <p className="rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                          当前是本机 localhost 地址，手机无法直连扫码；请访问已部署的公网链接后再扫码，或直接复制下方同步码到手机粘贴绑定。
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Sync Key Copy Box */}
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        我的专属同步码（仅限本人设备）
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setRevealKey((v) => !v)}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-200/60 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                        >
                          {revealKey ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" />
                              <span>隐藏</span>
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" />
                              <span>显示</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void copyText(syncKey, 'key')}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600/12 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-600/20 dark:text-indigo-300 cursor-pointer"
                        >
                          {copiedTarget === 'key' ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              <span>已复制</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>复制同步码</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                    <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs text-slate-800 dark:text-slate-200">
                      {revealKey ? syncKey : maskSyncKey(syncKey)}
                    </div>
                  </div>

                  {/* Unbind / Delete */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={onUnbindLocal}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Unlink className="h-3.5 w-3.5" />
                      <span>解绑本机（保留本地进度）</span>
                    </button>

                    <button
                      type="button"
                      disabled={isWorking}
                      onClick={() => void handleDeleteCloud()}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                        confirmDeleteCloud
                          ? 'bg-rose-600 text-white hover:bg-rose-500'
                          : 'text-rose-600 hover:bg-rose-500/10 dark:text-rose-400'
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>
                        {confirmDeleteCloud ? '再次点击确认清空云端' : '清空云端并解绑'}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* Privacy Guarantee */}
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] px-3.5 py-2.5 text-[11px] leading-relaxed text-emerald-800 dark:text-emerald-200">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <strong>隐私与安全边界：</strong>
                  云端仅存储「学习熟练度、解题/真题进度、模拟小卷、自定义卡片」，且同步码仅存 SHA-256 哈希。你的{' '}
                  <code className="font-mono">AI API Key</code> 与深浅色主题永远只保存在各自浏览器本地，绝不上传。
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              {/* Share clean link with friends */}
              <div className="rounded-2xl border border-indigo-500/25 bg-indigo-500/[0.06] p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                  <Link2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <span>分享给同学（纯净链接，不含你的同步码）</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  直接把这个链接发给朋友即可：对方打开默认纯本地刷题，也可自己开启独立云同步，完全看不到你的进度或 AI Key。
                </p>
                <div className="flex gap-2">
                  <div className="min-w-0 flex-1 truncate rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs text-slate-700 dark:text-slate-200">
                    {cleanShareUrl || '/'}
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText(cleanShareUrl, 'share')}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 cursor-pointer"
                  >
                    {copiedTarget === 'share' ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>已复制</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>复制链接</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Offline JSON Export / Import */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-3">
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  离线进度备份（JSON 文件）
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  随时把学习记录和自定义公式/技巧导出到本地文件，换浏览器或无网环境下也能导入恢复。
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    导入方式：
                  </span>
                  <div className="inline-flex rounded-lg bg-[var(--bg-surface)] p-0.5 ring-1 ring-inset ring-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={() => setImportMode('merge')}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                        importMode === 'merge'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      智能合并（推荐）
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportMode('replace')}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                        importMode === 'replace'
                          ? 'bg-amber-600 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      覆盖本机
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleExportDownload}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-500/40 hover:text-indigo-600 dark:text-slate-200 dark:hover:text-indigo-300 cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    <span>导出 JSON 备份</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-500/40 hover:text-indigo-600 dark:text-slate-200 dark:hover:text-indigo-300 cursor-pointer"
                  >
                    <Upload className="h-4 w-4" />
                    <span>选择文件导入</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={(e) => void handleImportFile(e)}
                    className="hidden"
                  />
                </div>

                {backupNotice && (
                  <div
                    className={`rounded-xl px-3 py-2 text-xs font-medium ${
                      backupNotice.type === 'ok'
                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {backupNotice.text}
                  </div>
                )}
              </div>

              {/* PWA install tip */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <Smartphone className="h-3.5 w-3.5 text-indigo-500" />
                  <span>安装到手机主屏幕（支持离线刷题）</span>
                </div>
                <ul className="space-y-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  <li>
                    • <strong>iPhone Safari</strong>：点底部「分享」图标 → 选择「添加到主屏幕」
                  </li>
                  <li>
                    • <strong>Android Chrome / Edge</strong>：点右上角菜单 →「安装应用」或「添加到主屏幕」
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
