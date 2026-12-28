import type { CustomFormulaRecord } from '../hooks/useCustomFormulas';
import type { CalcCraftStorage } from './storage';

export const SYNC_CONFIG_STORAGE_KEY = 'calccraft_sync_config_v1';

export type SyncStatus =
  | 'disabled'
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'error';

export interface SyncMeta {
  drillResetAt?: number;
  trickResetAt?: number;
  conceptsResetAt?: number;
  deletedCustomIds: Record<string, number>;
  deletedAiQuestionIds?: Record<string, number>;
}

export interface SyncConfig {
  syncKey: string;
  lastSyncedAt: number | null;
  lastRevision: number;
  lastSyncedFingerprint?: string | null;
  meta: SyncMeta;
}

export interface SyncPayload {
  schemaVersion: 1;
  state: CalcCraftStorage;
  customCards: CustomFormulaRecord[];
  meta: SyncMeta;
}

export interface RemoteSyncGetResponse {
  exists: boolean;
  updatedAt?: number;
  revision?: number;
  payload?: SyncPayload;
}

export interface RemoteSyncPutResponse {
  ok: boolean;
  updatedAt: number;
  revision: number;
}

export interface BackupEnvelope {
  app: 'CalcCraft';
  backupVersion: 1;
  exportedAt: number;
  state: CalcCraftStorage;
  customCards: CustomFormulaRecord[];
  meta?: SyncMeta;
}
