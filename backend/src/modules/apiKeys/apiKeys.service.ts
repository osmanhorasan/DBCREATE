import { createHash, randomBytes, randomUUID } from "node:crypto";
import { getDb } from "../../db/sqlite";

const KEY_PREFIX = "dbc";
const PREFIX_VISIBLE_BYTES = 6;
const SECRET_BYTES = 24;

export type ApiKeyRow = {
  id: string;
  user_id: string | null;
  name: string;
  prefix: string;
  key_hash: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
};

export type ApiKeySummary = {
  id: string;
  userId: string | null;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
};

const mapRow = (row: ApiKeyRow): ApiKeySummary => ({
  id: row.id,
  userId: row.user_id,
  name: row.name,
  prefix: row.prefix,
  createdAt: row.created_at,
  lastUsedAt: row.last_used_at,
  revokedAt: row.revoked_at,
});

const hashKey = (raw: string): string => {
  return createHash("sha256").update(raw).digest("hex");
};

const generateRawKey = (): { raw: string; prefix: string } => {
  const prefixBytes = randomBytes(PREFIX_VISIBLE_BYTES).toString("hex");
  const secretBytes = randomBytes(SECRET_BYTES).toString("hex");
  const raw = `${KEY_PREFIX}_${prefixBytes}_${secretBytes}`;
  const prefix = `${KEY_PREFIX}_${prefixBytes}`;
  return { raw, prefix };
};

export const createApiKey = async (
  userId: string | null,
  name: string,
): Promise<{ key: ApiKeySummary; rawKey: string }> => {
  const db = await getDb();
  const id = randomUUID();
  const now = new Date().toISOString();
  const { raw, prefix } = generateRawKey();
  const hash = hashKey(raw);
  await db.run(
    `INSERT INTO api_keys (id, user_id, name, prefix, key_hash, created_at, last_used_at, revoked_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)`,
    id,
    userId,
    name,
    prefix,
    hash,
    now,
  );
  return {
    rawKey: raw,
    key: {
      id,
      userId,
      name,
      prefix,
      createdAt: now,
      lastUsedAt: null,
      revokedAt: null,
    },
  };
};

export const listApiKeys = async (userId: string | null): Promise<ApiKeySummary[]> => {
  const db = await getDb();
  const rows = userId === null
    ? await db.all<ApiKeyRow[]>("SELECT * FROM api_keys WHERE user_id IS NULL ORDER BY created_at DESC")
    : await db.all<ApiKeyRow[]>(
        "SELECT * FROM api_keys WHERE user_id = ? ORDER BY created_at DESC",
        userId,
      );
  return rows.map(mapRow);
};

export const revokeApiKey = async (
  userId: string | null,
  keyId: string,
): Promise<{ ok: boolean }> => {
  const db = await getDb();
  const now = new Date().toISOString();
  const result = userId === null
    ? await db.run(
        "UPDATE api_keys SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL AND user_id IS NULL",
        now,
        keyId,
      )
    : await db.run(
        "UPDATE api_keys SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL AND user_id = ?",
        now,
        keyId,
        userId,
      );
  return { ok: (result.changes ?? 0) > 0 };
};

export const findActiveByRawKey = async (
  raw: string,
): Promise<ApiKeyRow | null> => {
  if (!raw) return null;
  if (!raw.startsWith(`${KEY_PREFIX}_`)) return null;
  const parts = raw.split("_");
  if (parts.length < 3) return null;
  const prefix = `${parts[0]}_${parts[1]}`;
  const db = await getDb();
  const candidates = await db.all<ApiKeyRow[]>(
    "SELECT * FROM api_keys WHERE prefix = ? AND revoked_at IS NULL",
    prefix,
  );
  const hash = hashKey(raw);
  return candidates.find((row) => row.key_hash === hash) ?? null;
};

export const recordKeyUsage = async (keyId: string): Promise<void> => {
  try {
    const db = await getDb();
    await db.run(
      "UPDATE api_keys SET last_used_at = ? WHERE id = ?",
      new Date().toISOString(),
      keyId,
    );
  } catch {
    // last_used_at guncellemesi ana akisi bozmasin
  }
};
