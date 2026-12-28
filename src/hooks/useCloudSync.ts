import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CalcCraftStorage } from '../types/storage';
import {
  SYNC_CONFIG_STORAGE_KEY,
  type RemoteSyncGetResponse,
  type RemoteSyncPutResponse,
  type SyncConfig,
  type SyncMeta,
  type SyncPayload,
  type SyncStatus,
} from '../types/sync';
import {
  buildBackupEnvelope,
  computeSyncFingerprint,
  createEmptySyncMeta,
  generateSyncKey,
  isValidSyncKey,
  mergeSyncPayloads,
  normalizeSyncKey,
  parseBackupEnvelope,
  sanitizeCustomCardsSnapshot,
  sanitizeStorageSnapshot,
  sanitizeSyncMeta,
} from '../utils/syncMerge';
import type { CustomFormulaRecord } from './useCustomFormulas';

const SYNC_API_PATH = '/api/sync';
const PUSH_DEBOUNCE_MS = 1600;
const FOCUS_PULL_MIN_INTERVAL_MS = 15_000;
const SYNC_REQUEST_TIMEOUT_MS = 8_000;
const RETRY_BACKOFF_STEPS_MS = [20_000, 40_000, 60_000, 120_000] as const;

class SyncTimeoutError extends Error {
  constructor() {
    super('SYNC_REQUEST_TIMEOUT');
    this.name = 'SyncTimeoutError';
  }
}

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs = SYNC_REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new SyncTimeoutError();
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

function createDefaultSyncConfig(): SyncConfig {
  return {
    syncKey: '',
    lastSyncedAt: null,
    lastRevision: 0,
    lastSyncedFingerprint: null,
    meta: createEmptySyncMeta(),
  };
}

function loadSyncConfig(): SyncConfig {
  if (typeof window === 'undefined') {
    return createDefaultSyncConfig();
  }
  try {
    const raw = window.localStorage.getItem(SYNC_CONFIG_STORAGE_KEY);
    if (!raw) return createDefaultSyncConfig();
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return createDefaultSyncConfig();

    const syncKey =
      typeof parsed.syncKey === 'string' && isValidSyncKey(parsed.syncKey)
        ? normalizeSyncKey(parsed.syncKey)
        : '';
    const lastSyncedAt =
      typeof parsed.lastSyncedAt === 'number' && Number.isFinite(parsed.lastSyncedAt)
        ? parsed.lastSyncedAt
        : null;
    const lastRevision =
      typeof parsed.lastRevision === 'number' &&
      Number.isInteger(parsed.lastRevision) &&
      parsed.lastRevision >= 0
        ? parsed.lastRevision
        : 0;
    const lastSyncedFingerprint =
      typeof parsed.lastSyncedFingerprint === 'string' &&
      parsed.lastSyncedFingerprint.length > 0
        ? parsed.lastSyncedFingerprint
        : null;

    return {
      syncKey,
      lastSyncedAt,
      lastRevision,
      lastSyncedFingerprint,
      meta: sanitizeSyncMeta(parsed.meta),
    };
  } catch {
    return createDefaultSyncConfig();
  }
}

function saveSyncConfig(config: SyncConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SYNC_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

function extractUrlPairingKey(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    let candidate: string | null = null;
    const hash = window.location.hash;
    if (hash && hash.includes('sync=')) {
      const params = new URLSearchParams(hash.replace(/^#/, ''));
      candidate = params.get('sync');
    }
    if (!candidate && window.location.search.includes('sync=')) {
      const params = new URLSearchParams(window.location.search);
      candidate = params.get('sync');
    }
    if (!candidate) return null;

    // Immediately strip token from URL bar & browser history so it never leaks on share
    const cleanUrl = `${window.location.origin}${window.location.pathname}`;
    window.history.replaceState(null, '', cleanUrl);

    const normalized = normalizeSyncKey(candidate);
    return isValidSyncKey(normalized) ? normalized : null;
  } catch {
    return null;
  }
}

function parseRemotePayload(
  raw: unknown,
  fallbackTheme: CalcCraftStorage['theme'],
): SyncPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const cleanState = sanitizeStorageSnapshot(obj.state, fallbackTheme);
  if (!cleanState) return null;
  return {
    schemaVersion: 1,
    state: cleanState,
    customCards: sanitizeCustomCardsSnapshot(obj.customCards),
    meta: sanitizeSyncMeta(obj.meta),
  };
}

interface ConflictBody {
  conflict?: boolean;
  exists?: boolean;
  updatedAt?: number;
  revision?: number;
  payload?: unknown;
  error?: string;
}

interface UseCloudSyncOptions {
  storage: CalcCraftStorage;
  customRecords: CustomFormulaRecord[];
  onApplyRemote: (
    nextState: CalcCraftStorage,
    nextCards: CustomFormulaRecord[],
  ) => void;
}

export function useCloudSync({
  storage,
  customRecords,
  onApplyRemote,
}: UseCloudSyncOptions) {
  const [config, setConfig] = useState<SyncConfig>(loadSyncConfig);
  const [status, setStatus] = useState<SyncStatus>(() =>
    loadSyncConfig().syncKey ? 'idle' : 'disabled',
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pairingNotice, setPairingNotice] = useState<string | null>(null);
  const [nextRetryAt, setNextRetryAt] = useState<number | null>(null);

  const configRef = useRef<SyncConfig>(config);
  const storageRef = useRef<CalcCraftStorage>(storage);
  const customRecordsRef = useRef<CustomFormulaRecord[]>(customRecords);
  const onApplyRemoteRef = useRef(onApplyRemote);

  const inFlightRef = useRef(false);
  const pendingModeRef = useRef<'push' | 'pull' | null>(null);
  const lastSyncedFingerprintRef = useRef<string | null>(
    config.lastSyncedFingerprint ?? null,
  );
  const lastFocusPullAtRef = useRef<number>(0);
  const retryAttemptRef = useRef<number>(0);
  const retryTimerRef = useRef<number | null>(null);

  configRef.current = config;
  storageRef.current = storage;
  customRecordsRef.current = customRecords;
  onApplyRemoteRef.current = onApplyRemote;

  const currentFingerprint = useMemo(
    () =>
      computeSyncFingerprint({
        schemaVersion: 1,
        state: storage,
        customCards: customRecords,
        meta: config.meta,
      }),
    [storage, customRecords, config.meta],
  );

  const hasPendingChanges = Boolean(
    config.syncKey &&
      (!config.lastSyncedFingerprint ||
        config.lastSyncedFingerprint !== currentFingerprint),
  );

  const clearScheduledRetry = useCallback(() => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    setNextRetryAt(null);
  }, []);

  useEffect(() => {
    saveSyncConfig(config);
  }, [config]);

  const updateConfigMeta = useCallback((updater: (prev: SyncMeta) => SyncMeta) => {
    setConfig((prev) => {
      const next: SyncConfig = {
        ...prev,
        meta: updater(prev.meta),
      };
      configRef.current = next;
      return next;
    });
  }, []);

  const buildLocalPayload = useCallback((): SyncPayload => {
    return {
      schemaVersion: 1,
      state: storageRef.current,
      customCards: customRecordsRef.current,
      meta: configRef.current.meta,
    };
  }, []);

  const pushWithConflictRetry = useCallback(
    async (
      syncKey: string,
      initialPayload: SyncPayload,
      initialExpectedRevision: number,
    ): Promise<{
      payload: SyncPayload;
      revision: number;
      updatedAt: number;
      changedLocal: boolean;
    }> => {
      let candidatePayload = initialPayload;
      let expectedRevision = initialExpectedRevision;
      let changedLocal = false;

      for (let attempt = 0; attempt < 3; attempt += 1) {
        const res = await fetchWithTimeout(SYNC_API_PATH, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-Sync-Key': syncKey,
          },
          body: JSON.stringify({
            payload: candidatePayload,
            expectedRevision,
          }),
        });

        if (res.status === 409) {
          const conflictData = (await res.json().catch(() => ({}))) as ConflictBody;
          const remoteParsed = parseRemotePayload(
            conflictData.payload,
            storageRef.current.theme,
          );
          if (!remoteParsed || typeof conflictData.revision !== 'number') {
            throw new Error('云端版本冲突且无法解析远端数据，请点击立即同步重试。');
          }
          const merged = mergeSyncPayloads(candidatePayload, remoteParsed);
          if (
            computeSyncFingerprint(merged) !==
            computeSyncFingerprint(candidatePayload)
          ) {
            changedLocal = true;
          }
          candidatePayload = merged;
          expectedRevision = conflictData.revision;
          continue;
        }

        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(
            errBody.error || `云同步上传失败（HTTP ${res.status}）。`,
          );
        }

        const data = (await res.json()) as RemoteSyncPutResponse;
        return {
          payload: candidatePayload,
          revision: data.revision,
          updatedAt: data.updatedAt,
          changedLocal,
        };
      }

      throw new Error('多设备同时写入冲突次数过多，请稍后重试。');
    },
    [],
  );

  const runSync = useCallback(
    async (
      mode: 'pull' | 'push',
      overrideKey?: string,
    ): Promise<{ ok: boolean; error?: string }> => {
      const activeKey = overrideKey ?? configRef.current.syncKey;
      if (!activeKey) {
        setStatus('disabled');
        return { ok: false, error: '未开启云同步。' };
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setStatus('offline');
        setErrorMessage(
          '当前处于离线模式，所有刷题进度与错题记录均保存在本机，重新联网后将自动同步。',
        );
        return { ok: false, error: '当前处于离线状态，联网后将自动同步。' };
      }

      if (inFlightRef.current) {
        pendingModeRef.current =
          pendingModeRef.current === 'pull' || mode === 'pull' ? 'pull' : 'push';
        return { ok: true };
      }

      clearScheduledRetry();
      inFlightRef.current = true;
      setStatus('syncing');
      setErrorMessage(null);

      try {
        const localPayload = buildLocalPayload();
        const localFp = computeSyncFingerprint(localPayload);

        if (mode === 'push' && configRef.current.lastRevision > 0) {
          if (lastSyncedFingerprintRef.current === localFp) {
            retryAttemptRef.current = 0;
            setStatus('synced');
            return { ok: true };
          }

          const pushed = await pushWithConflictRetry(
            activeKey,
            localPayload,
            configRef.current.lastRevision,
          );

          const finalFp = computeSyncFingerprint(pushed.payload);
          lastSyncedFingerprintRef.current = finalFp;
          retryAttemptRef.current = 0;

          if (pushed.changedLocal) {
            onApplyRemoteRef.current(
              pushed.payload.state,
              pushed.payload.customCards,
            );
          }

          setConfig((prev) => {
            const next: SyncConfig = {
              ...prev,
              syncKey: activeKey,
              lastRevision: pushed.revision,
              lastSyncedAt: pushed.updatedAt,
              lastSyncedFingerprint: finalFp,
              meta: pushed.payload.meta,
            };
            configRef.current = next;
            return next;
          });
          setStatus('synced');
          return { ok: true };
        }

        // Pull-first flow (startup, focus/visibility, online reconnect, manual sync, or new pairing)
        const getRes = await fetchWithTimeout(SYNC_API_PATH, {
          method: 'GET',
          headers: { 'X-Sync-Key': activeKey },
        });

        if (!getRes.ok) {
          const contentType = getRes.headers.get('content-type') ?? '';
          if (getRes.status === 404 || !contentType.includes('application/json')) {
            const msg = '当前预览环境未启用云同步后端，进度仍保存在本地浏览器。';
            setStatus('offline');
            setErrorMessage(msg);
            return { ok: false, error: msg };
          }
          const errBody = (await getRes.json().catch(() => ({}))) as { error?: string };
          throw new Error(errBody.error || `拉取云端数据失败（HTTP ${getRes.status}）。`);
        }

        const remoteResp = (await getRes.json()) as RemoteSyncGetResponse;
        if (!remoteResp.exists || !remoteResp.payload) {
          // Initialize new cloud vault with local progress
          const pushed = await pushWithConflictRetry(activeKey, localPayload, 0);
          const finalFp = computeSyncFingerprint(pushed.payload);
          lastSyncedFingerprintRef.current = finalFp;
          retryAttemptRef.current = 0;

          if (pushed.changedLocal) {
            onApplyRemoteRef.current(
              pushed.payload.state,
              pushed.payload.customCards,
            );
          }

          setConfig((prev) => {
            const next: SyncConfig = {
              ...prev,
              syncKey: activeKey,
              lastRevision: pushed.revision,
              lastSyncedAt: pushed.updatedAt,
              lastSyncedFingerprint: finalFp,
              meta: pushed.payload.meta,
            };
            configRef.current = next;
            return next;
          });
          setStatus('synced');
          return { ok: true };
        }

        const remoteParsed = parseRemotePayload(
          remoteResp.payload,
          storageRef.current.theme,
        );
        if (!remoteParsed) {
          throw new Error('云端备份结构损坏，请点击本地导出后重新同步。');
        }

        const remoteFp = computeSyncFingerprint(remoteParsed);
        const merged = mergeSyncPayloads(localPayload, remoteParsed);
        const mergedFp = computeSyncFingerprint(merged);
        const remoteRevision = remoteResp.revision ?? 1;

        if (mergedFp !== localFp) {
          lastSyncedFingerprintRef.current = mergedFp;
          onApplyRemoteRef.current(merged.state, merged.customCards);
        }

        if (mergedFp !== remoteFp) {
          // Local had progress/cards not yet in cloud — push merged result
          const pushed = await pushWithConflictRetry(
            activeKey,
            merged,
            remoteRevision,
          );
          const finalFp = computeSyncFingerprint(pushed.payload);
          lastSyncedFingerprintRef.current = finalFp;
          retryAttemptRef.current = 0;

          if (pushed.changedLocal) {
            onApplyRemoteRef.current(
              pushed.payload.state,
              pushed.payload.customCards,
            );
          }

          setConfig((prev) => {
            const next: SyncConfig = {
              ...prev,
              syncKey: activeKey,
              lastRevision: pushed.revision,
              lastSyncedAt: pushed.updatedAt,
              lastSyncedFingerprint: finalFp,
              meta: pushed.payload.meta,
            };
            configRef.current = next;
            return next;
          });
        } else {
          lastSyncedFingerprintRef.current = mergedFp;
          retryAttemptRef.current = 0;
          const syncedAt = Date.now();
          setConfig((prev) => {
            const next: SyncConfig = {
              ...prev,
              syncKey: activeKey,
              lastRevision: remoteRevision,
              lastSyncedAt: syncedAt,
              lastSyncedFingerprint: mergedFp,
              meta: merged.meta,
            };
            configRef.current = next;
            return next;
          });
        }

        setStatus('synced');
        return { ok: true };
      } catch (err) {
        const isNetworkError =
          err instanceof SyncTimeoutError ||
          err instanceof TypeError ||
          (err instanceof DOMException && err.name === 'AbortError') ||
          (typeof navigator !== 'undefined' && !navigator.onLine);
        const msg = isNetworkError
          ? '暂未连上同步服务器，所有学习进度已安全保存在本机；重新连上服务器后将自动合并同步。'
          : err instanceof Error
            ? err.message
            : '云同步失败，请稍后重试。';
        setStatus(isNetworkError ? 'offline' : 'error');
        setErrorMessage(msg);
        return { ok: false, error: msg };
      } finally {
        inFlightRef.current = false;
        const queued = pendingModeRef.current;
        pendingModeRef.current = null;
        if (queued && configRef.current.syncKey) {
          void runSync(queued);
        }
      }
    },
    [buildLocalPayload, clearScheduledRetry, pushWithConflictRetry],
  );

  // Check for QR pairing token in URL on initial mount, else run startup pull if already bound
  useEffect(() => {
    const urlKey = extractUrlPairingKey();
    if (urlKey) {
      const next: SyncConfig = {
        ...configRef.current,
        syncKey: urlKey,
        lastRevision: 0,
      };
      configRef.current = next;
      setConfig(next);
      lastSyncedFingerprintRef.current = null;
      setPairingNotice('已通过扫码自动绑定同步码，正在与云端合并数据…');
      void runSync('pull', urlKey).then((res) => {
        if (res.ok) {
          setPairingNotice('扫码配对成功！手机与电脑学习进度已自动打通。');
        }
      });
      return;
    }

    if (configRef.current.syncKey) {
      void runSync('pull');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced auto-push whenever local state, custom cards, or sync tombstones change.
  // When offline or previously failed, skip spamming push on every click and let reconnect/backoff pull+merge handle it.
  useEffect(() => {
    if (!config.syncKey) return;
    if (lastSyncedFingerprintRef.current === currentFingerprint) {
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setStatus('offline');
      return;
    }
    if (status === 'offline') {
      // Already in offline backoff mode — keep progress safely local until background retry or focus/online fires
      return;
    }

    const timer = window.setTimeout(() => {
      void runSync('push');
    }, PUSH_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [config.syncKey, currentFingerprint, status, runSync]);

  // Background exponential-backoff reconnect when offline (handles switching networks/proxies without an OS `online` event)
  useEffect(() => {
    if (!config.syncKey || status !== 'offline') {
      clearScheduledRetry();
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      clearScheduledRetry();
      return;
    }

    const stepIdx = Math.min(
      retryAttemptRef.current,
      RETRY_BACKOFF_STEPS_MS.length - 1,
    );
    const delayMs = RETRY_BACKOFF_STEPS_MS[stepIdx];
    const targetAt = Date.now() + delayMs;
    setNextRetryAt(targetAt);

    retryTimerRef.current = window.setTimeout(() => {
      retryTimerRef.current = null;
      setNextRetryAt(null);
      if (
        !configRef.current.syncKey ||
        document.visibilityState !== 'visible' ||
        (typeof navigator !== 'undefined' && !navigator.onLine)
      ) {
        return;
      }
      retryAttemptRef.current = Math.min(
        retryAttemptRef.current + 1,
        RETRY_BACKOFF_STEPS_MS.length - 1,
      );
      void runSync('pull');
    }, delayMs);

    return () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, [config.syncKey, status, clearScheduledRetry, runSync]);

  // Auto-pull when switching back to the tab/window or when coming back online
  useEffect(() => {
    if (!config.syncKey) return;

    const handleResume = () => {
      if (document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const now = Date.now();
      if (now - lastFocusPullAtRef.current < FOCUS_PULL_MIN_INTERVAL_MS) {
        return;
      }
      lastFocusPullAtRef.current = now;
      retryAttemptRef.current = 0;
      void runSync('pull');
    };

    const handleOnline = () => {
      lastFocusPullAtRef.current = Date.now();
      retryAttemptRef.current = 0;
      void runSync('pull');
    };

    const handleOffline = () => {
      clearScheduledRetry();
      setStatus('offline');
      setErrorMessage(
        '当前处于离线模式，所有刷题进度与错题记录均保存在本机，重新联网后将自动同步。',
      );
    };

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', handleResume);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [config.syncKey, clearScheduledRetry, runSync]);

  const enableNewSync = useCallback(async (): Promise<string> => {
    const freshKey = generateSyncKey();
    const next: SyncConfig = {
      ...configRef.current,
      syncKey: freshKey,
      lastRevision: 0,
      lastSyncedAt: null,
      lastSyncedFingerprint: null,
    };
    configRef.current = next;
    setConfig(next);
    lastSyncedFingerprintRef.current = null;
    retryAttemptRef.current = 0;
    setErrorMessage(null);
    await runSync('pull', freshKey);
    return freshKey;
  }, [runSync]);

  const bindExistingSyncKey = useCallback(
    async (rawInput: string): Promise<{ ok: boolean; error?: string }> => {
      const normalized = normalizeSyncKey(rawInput);
      if (!isValidSyncKey(normalized)) {
        return {
          ok: false,
          error: '同步码格式不对（需 16～128 位字母、数字、短横线或下划线）。',
        };
      }
      const next: SyncConfig = {
        ...configRef.current,
        syncKey: normalized,
        lastRevision: 0,
        lastSyncedAt: null,
        lastSyncedFingerprint: null,
      };
      configRef.current = next;
      setConfig(next);
      lastSyncedFingerprintRef.current = null;
      retryAttemptRef.current = 0;
      setErrorMessage(null);
      return runSync('pull', normalized);
    },
    [runSync],
  );

  const unbindLocal = useCallback(() => {
    clearScheduledRetry();
    const next: SyncConfig = {
      syncKey: '',
      lastSyncedAt: null,
      lastRevision: 0,
      lastSyncedFingerprint: null,
      meta: configRef.current.meta,
    };
    configRef.current = next;
    setConfig(next);
    lastSyncedFingerprintRef.current = null;
    retryAttemptRef.current = 0;
    setStatus('disabled');
    setErrorMessage(null);
    setPairingNotice(null);
  }, [clearScheduledRetry]);

  const deleteCloudAndUnbind = useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    const activeKey = configRef.current.syncKey;
    if (!activeKey) {
      unbindLocal();
      return { ok: true };
    }

    try {
      const res = await fetchWithTimeout(SYNC_API_PATH, {
        method: 'DELETE',
        headers: { 'X-Sync-Key': activeKey },
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        return { ok: false, error: body.error || `删除失败（HTTP ${res.status}）` };
      }
      unbindLocal();
      return { ok: true };
    } catch {
      return { ok: false, error: '无法连接云端服务器，请联网后重试。' };
    }
  }, [unbindLocal]);

  const syncNow = useCallback(async (): Promise<boolean> => {
    lastFocusPullAtRef.current = Date.now();
    retryAttemptRef.current = 0;
    const res = await runSync('pull');
    return res.ok;
  }, [runSync]);

  const markCustomCardDeleted = useCallback(
    (cardId: string) => {
      const now = Date.now();
      updateConfigMeta((prev) => ({
        ...prev,
        deletedCustomIds: {
          ...prev.deletedCustomIds,
          [cardId]: now,
        },
      }));
    },
    [updateConfigMeta],
  );

  const markAiQuestionDeleted = useCallback(
    (questionId: string) => {
      const now = Date.now();
      updateConfigMeta((prev) => ({
        ...prev,
        deletedAiQuestionIds: {
          ...(prev.deletedAiQuestionIds ?? {}),
          [questionId]: now,
        },
      }));
    },
    [updateConfigMeta],
  );

  const markDrillReset = useCallback(() => {
    const now = Date.now();
    updateConfigMeta((prev) => ({
      ...prev,
      drillResetAt: now,
    }));
  }, [updateConfigMeta]);

  const markTrickReset = useCallback(() => {
    const now = Date.now();
    updateConfigMeta((prev) => ({
      ...prev,
      trickResetAt: now,
    }));
  }, [updateConfigMeta]);

  const markConceptReset = useCallback(() => {
    const now = Date.now();
    updateConfigMeta((prev) => ({
      ...prev,
      conceptsResetAt: now,
    }));
  }, [updateConfigMeta]);

  const exportBackupJson = useCallback((): string => {
    const envelope = buildBackupEnvelope(
      storageRef.current,
      customRecordsRef.current,
      configRef.current.meta,
    );
    return JSON.stringify(envelope, null, 2);
  }, []);

  const importBackupJson = useCallback(
    (
      rawText: string,
      mode: 'merge' | 'replace',
    ): { ok: boolean; error?: string; importedCards: number } => {
      try {
        const { payload: incoming } = parseBackupEnvelope(
          rawText,
          storageRef.current.theme,
        );
        if (mode === 'replace') {
          onApplyRemoteRef.current(
            { ...incoming.state, theme: storageRef.current.theme },
            incoming.customCards,
          );
          updateConfigMeta(() => incoming.meta);
          return { ok: true, importedCards: incoming.customCards.length };
        }

        const merged = mergeSyncPayloads(buildLocalPayload(), incoming);
        onApplyRemoteRef.current(merged.state, merged.customCards);
        updateConfigMeta(() => merged.meta);
        return { ok: true, importedCards: incoming.customCards.length };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : '导入失败。',
          importedCards: 0,
        };
      }
    },
    [buildLocalPayload, updateConfigMeta],
  );

  const dismissPairingNotice = useCallback(() => {
    setPairingNotice(null);
  }, []);

  return {
    syncKey: config.syncKey,
    isEnabled: Boolean(config.syncKey),
    lastSyncedAt: config.lastSyncedAt,
    lastRevision: config.lastRevision,
    status,
    hasPendingChanges,
    nextRetryAt,
    errorMessage,
    pairingNotice,
    dismissPairingNotice,
    enableNewSync,
    bindExistingSyncKey,
    unbindLocal,
    deleteCloudAndUnbind,
    syncNow,
    markCustomCardDeleted,
    markAiQuestionDeleted,
    markDrillReset,
    markTrickReset,
    markConceptReset,
    exportBackupJson,
    importBackupJson,
  };
}
