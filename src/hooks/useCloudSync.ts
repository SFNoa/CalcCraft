import { useCallback, useEffect, useRef, useState } from 'react';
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

function createDefaultSyncConfig(): SyncConfig {
  return {
    syncKey: '',
    lastSyncedAt: null,
    lastRevision: 0,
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

    return {
      syncKey,
      lastSyncedAt,
      lastRevision,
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

  const configRef = useRef<SyncConfig>(config);
  const storageRef = useRef<CalcCraftStorage>(storage);
  const customRecordsRef = useRef<CustomFormulaRecord[]>(customRecords);
  const onApplyRemoteRef = useRef(onApplyRemote);

  const inFlightRef = useRef(false);
  const pendingModeRef = useRef<'push' | 'pull' | null>(null);
  const lastSyncedFingerprintRef = useRef<string | null>(null);
  const lastFocusPullAtRef = useRef<number>(0);

  configRef.current = config;
  storageRef.current = storage;
  customRecordsRef.current = customRecords;
  onApplyRemoteRef.current = onApplyRemote;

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
        const res = await fetch(SYNC_API_PATH, {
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
        setErrorMessage(null);
        return { ok: false, error: '当前处于离线状态，联网后将自动同步。' };
      }

      if (inFlightRef.current) {
        pendingModeRef.current =
          pendingModeRef.current === 'pull' || mode === 'pull' ? 'pull' : 'push';
        return { ok: true };
      }

      inFlightRef.current = true;
      setStatus('syncing');
      setErrorMessage(null);

      try {
        const localPayload = buildLocalPayload();
        const localFp = computeSyncFingerprint(localPayload);

        if (mode === 'push' && configRef.current.lastRevision > 0) {
          if (lastSyncedFingerprintRef.current === localFp) {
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
              meta: pushed.payload.meta,
            };
            configRef.current = next;
            return next;
          });
          setStatus('synced');
          return { ok: true };
        }

        // Pull-first flow (startup, focus/visibility, manual sync, or new pairing)
        const getRes = await fetch(SYNC_API_PATH, {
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
              meta: pushed.payload.meta,
            };
            configRef.current = next;
            return next;
          });
        } else {
          lastSyncedFingerprintRef.current = mergedFp;
          const syncedAt = Date.now();
          setConfig((prev) => {
            const next: SyncConfig = {
              ...prev,
              syncKey: activeKey,
              lastRevision: remoteRevision,
              lastSyncedAt: syncedAt,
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
          err instanceof TypeError ||
          (typeof navigator !== 'undefined' && !navigator.onLine);
        const msg = isNetworkError
          ? '暂时无法连接云端，进度已安全保存在本地，联网后将自动同步。'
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
    [buildLocalPayload, pushWithConflictRetry],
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

  // Debounced auto-push whenever local state, custom cards, or sync tombstones change
  useEffect(() => {
    if (!config.syncKey) return;
    const currentFp = computeSyncFingerprint({
      schemaVersion: 1,
      state: storage,
      customCards: customRecords,
      meta: config.meta,
    });
    if (lastSyncedFingerprintRef.current === currentFp) {
      return;
    }

    const timer = window.setTimeout(() => {
      void runSync('push');
    }, PUSH_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [config.syncKey, config.meta, storage, customRecords, runSync]);

  // Auto-pull when switching back to the tab/app or when coming back online
  useEffect(() => {
    if (!config.syncKey) return;

    const handleResume = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastFocusPullAtRef.current < FOCUS_PULL_MIN_INTERVAL_MS) {
        return;
      }
      lastFocusPullAtRef.current = now;
      void runSync('pull');
    };

    const handleOnline = () => {
      lastFocusPullAtRef.current = Date.now();
      void runSync('pull');
    };

    const handleOffline = () => {
      setStatus('offline');
    };

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [config.syncKey, runSync]);

  const enableNewSync = useCallback(async (): Promise<string> => {
    const freshKey = generateSyncKey();
    const next: SyncConfig = {
      ...configRef.current,
      syncKey: freshKey,
      lastRevision: 0,
      lastSyncedAt: null,
    };
    configRef.current = next;
    setConfig(next);
    lastSyncedFingerprintRef.current = null;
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
      };
      configRef.current = next;
      setConfig(next);
      lastSyncedFingerprintRef.current = null;
      setErrorMessage(null);
      return runSync('pull', normalized);
    },
    [runSync],
  );

  const unbindLocal = useCallback(() => {
    const next: SyncConfig = {
      syncKey: '',
      lastSyncedAt: null,
      lastRevision: 0,
      meta: configRef.current.meta,
    };
    configRef.current = next;
    setConfig(next);
    lastSyncedFingerprintRef.current = null;
    setStatus('disabled');
    setErrorMessage(null);
    setPairingNotice(null);
  }, []);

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
      const res = await fetch(SYNC_API_PATH, {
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
    exportBackupJson,
    importBackupJson,
  };
}
