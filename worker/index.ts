/// <reference types="@cloudflare/workers-types" />

export interface WorkerEnv {
  DB: D1Database;
}

const SYNC_KEY_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;
const MAX_PAYLOAD_BYTES = 512 * 1024; // 512 KB cap per sync vault

const ENSURE_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS sync_vaults (
  key_hash TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
`;

let schemaEnsured = false;

interface VaultRow {
  payload_json: string;
  updated_at: number;
  revision: number;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function logEvent(
  level: 'info' | 'warn' | 'error',
  payload: Record<string, unknown>,
): void {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    service: 'calccraft-sync',
    ...payload,
  });
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

async function ensureSchema(db: D1Database): Promise<void> {
  if (schemaEnsured) return;
  await db.prepare(ENSURE_SCHEMA_SQL).run();
  schemaEnsured = true;
}

async function hashSyncKey(rawKey: string): Promise<string> {
  const data = new TextEncoder().encode(`calccraft-sync-v1:${rawKey}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function extractValidatedSyncKey(request: Request): string | null {
  const raw = request.headers.get('X-Sync-Key')?.trim() ?? '';
  if (!SYNC_KEY_PATTERN.test(raw)) {
    return null;
  }
  return raw;
}

/**
 * Stream-read request body with a strict byte ceiling so oversized bodies
 * never exhaust Worker memory.
 */
async function readBoundedText(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; text: string } | { ok: false; status: number; error: string }> {
  const contentLengthHeader = request.headers.get('Content-Length');
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return {
        ok: false,
        status: 413,
        error: '同步数据超过单用户 512 KB 限制，请清理冗余自定义卡片后重试。',
      };
    }
  }

  if (!request.body) {
    return { ok: false, status: 400, error: '请求体不能为空。' };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return {
          ok: false,
          status: 413,
          error: '同步数据超过单用户 512 KB 限制，请清理冗余自定义卡片后重试。',
        };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: new TextDecoder().decode(merged) };
}

function validateSyncPayloadShape(raw: unknown): raw is Record<string, unknown> {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion !== 1) return false;
  if (!obj.state || typeof obj.state !== 'object') return false;
  if (!Array.isArray(obj.customCards)) return false;
  if (obj.meta !== undefined && (typeof obj.meta !== 'object' || obj.meta === null)) {
    return false;
  }
  return true;
}

async function fetchVaultRow(
  db: D1Database,
  keyHash: string,
): Promise<VaultRow | null> {
  return db
    .prepare(
      'SELECT payload_json, updated_at, revision FROM sync_vaults WHERE key_hash = ?',
    )
    .bind(keyHash)
    .first<VaultRow>();
}

function parseStoredPayload(row: VaultRow): unknown | null {
  try {
    return JSON.parse(row.payload_json) as unknown;
  } catch {
    return null;
  }
}

async function handleGetSync(
  db: D1Database,
  keyHash: string,
): Promise<Response> {
  const row = await fetchVaultRow(db, keyHash);
  if (!row) {
    logEvent('info', {
      event: 'sync_get_empty',
      vault: keyHash.slice(0, 10),
    });
    return jsonResponse({ exists: false }, 200);
  }

  const payload = parseStoredPayload(row);
  if (!payload) {
    logEvent('warn', {
      event: 'sync_corrupt_row',
      vault: keyHash.slice(0, 10),
    });
    return jsonResponse({ exists: false }, 200);
  }

  logEvent('info', {
    event: 'sync_get_ok',
    vault: keyHash.slice(0, 10),
    revision: row.revision,
  });

  return jsonResponse(
    {
      exists: true,
      updatedAt: row.updated_at,
      revision: row.revision,
      payload,
    },
    200,
  );
}

async function handlePutSync(
  request: Request,
  db: D1Database,
  keyHash: string,
): Promise<Response> {
  const bodyResult = await readBoundedText(request, MAX_PAYLOAD_BYTES);
  if (!bodyResult.ok) {
    return jsonResponse({ error: bodyResult.error }, bodyResult.status);
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(bodyResult.text);
  } catch {
    return jsonResponse({ error: '请求体 JSON 格式无效。' }, 400);
  }

  if (!parsedBody || typeof parsedBody !== 'object') {
    return jsonResponse({ error: '同步请求体格式无效。' }, 400);
  }

  const bodyObj = parsedBody as Record<string, unknown>;
  if (!validateSyncPayloadShape(bodyObj.payload)) {
    return jsonResponse({ error: '同步数据结构校验失败。' }, 400);
  }

  const expectedRevision =
    typeof bodyObj.expectedRevision === 'number' &&
    Number.isInteger(bodyObj.expectedRevision) &&
    bodyObj.expectedRevision >= 0
      ? bodyObj.expectedRevision
      : null;

  const serializedPayload = JSON.stringify(bodyObj.payload);
  const existing = await fetchVaultRow(db, keyHash);
  const now = Date.now();

  if (!existing) {
    if (expectedRevision !== null && expectedRevision > 0) {
      // Client expected an older revision that was deleted; allow clean re-create at rev 1
    }
    const insertRes = await db
      .prepare(
        `INSERT INTO sync_vaults (key_hash, payload_json, updated_at, revision, created_at)
         VALUES (?, ?, ?, 1, ?)
         ON CONFLICT(key_hash) DO NOTHING`,
      )
      .bind(keyHash, serializedPayload, now, now)
      .run();

    if ((insertRes.meta.changes ?? 0) === 0) {
      const latest = await fetchVaultRow(db, keyHash);
      if (latest) {
        return jsonResponse(
          {
            conflict: true,
            exists: true,
            updatedAt: latest.updated_at,
            revision: latest.revision,
            payload: parseStoredPayload(latest),
          },
          409,
        );
      }
    }

    logEvent('info', {
      event: 'sync_put_created',
      vault: keyHash.slice(0, 10),
      revision: 1,
    });
    return jsonResponse({ ok: true, updatedAt: now, revision: 1 }, 200);
  }

  // Optimistic concurrency check: if remote moved ahead, return 409 with latest data so client merges cleanly
  if (expectedRevision !== null && existing.revision !== expectedRevision) {
    logEvent('info', {
      event: 'sync_put_conflict',
      vault: keyHash.slice(0, 10),
      expectedRevision,
      currentRevision: existing.revision,
    });
    return jsonResponse(
      {
        conflict: true,
        exists: true,
        updatedAt: existing.updated_at,
        revision: existing.revision,
        payload: parseStoredPayload(existing),
      },
      409,
    );
  }

  const nextRevision = existing.revision + 1;
  const updateRes = await db
    .prepare(
      `UPDATE sync_vaults
       SET payload_json = ?, updated_at = ?, revision = ?
       WHERE key_hash = ? AND revision = ?`,
    )
    .bind(serializedPayload, now, nextRevision, keyHash, existing.revision)
    .run();

  if ((updateRes.meta.changes ?? 0) === 0) {
    const latest = await fetchVaultRow(db, keyHash);
    return jsonResponse(
      {
        conflict: true,
        exists: Boolean(latest),
        updatedAt: latest?.updated_at,
        revision: latest?.revision,
        payload: latest ? parseStoredPayload(latest) : undefined,
      },
      409,
    );
  }

  logEvent('info', {
    event: 'sync_put_updated',
    vault: keyHash.slice(0, 10),
    revision: nextRevision,
  });
  return jsonResponse({ ok: true, updatedAt: now, revision: nextRevision }, 200);
}

async function handleDeleteSync(
  db: D1Database,
  keyHash: string,
): Promise<Response> {
  const res = await db
    .prepare('DELETE FROM sync_vaults WHERE key_hash = ?')
    .bind(keyHash)
    .run();

  logEvent('info', {
    event: 'sync_delete',
    vault: keyHash.slice(0, 10),
    deleted: (res.meta.changes ?? 0) > 0,
  });

  return jsonResponse(
    { ok: true, deleted: (res.meta.changes ?? 0) > 0 },
    200,
  );
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      if (request.method !== 'GET') {
        return jsonResponse({ error: 'Method Not Allowed' }, 405);
      }
      return jsonResponse({
        ok: true,
        service: 'calccraft',
        database: Boolean(env.DB),
      });
    }

    if (url.pathname === '/api/sync') {
      if (!env.DB) {
        logEvent('error', { event: 'db_binding_missing' });
        return jsonResponse(
          { error: '云同步数据库尚未绑定，请稍后重试。' },
          503,
        );
      }

      const syncKey = extractValidatedSyncKey(request);
      if (!syncKey) {
        return jsonResponse(
          { error: '同步码无效（需 16～128 位字母、数字、- 或 _）。' },
          401,
        );
      }

      try {
        await ensureSchema(env.DB);
        const keyHash = await hashSyncKey(syncKey);

        if (request.method === 'GET') {
          return await handleGetSync(env.DB, keyHash);
        }
        if (request.method === 'PUT') {
          return await handlePutSync(request, env.DB, keyHash);
        }
        if (request.method === 'DELETE') {
          return await handleDeleteSync(env.DB, keyHash);
        }

        return jsonResponse({ error: 'Method Not Allowed' }, 405);
      } catch (err) {
        logEvent('error', {
          event: 'sync_handler_exception',
          method: request.method,
          message: err instanceof Error ? err.message : String(err),
        });
        return jsonResponse(
          { error: '云同步服务处理失败，请稍后重试。' },
          500,
        );
      }
    }

    return jsonResponse({ error: 'Not Found' }, 404);
  },
} satisfies ExportedHandler<WorkerEnv>;
