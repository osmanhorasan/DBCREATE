import { getDb } from "../../db/sqlite";

export type UserRow = {
  id: string;
  email: string;
  password_hash: string;
  created_at: string;
  updated_at: string;
};

export type TokenRow = {
  token: string;
  user_id: string;
  created_at: string;
  expires_at: string | null;
  last_used_at: string | null;
};

export const authRepo = {
  async findUserByEmail(email: string): Promise<UserRow | null> {
    const db = await getDb();
    const row = await db.get<UserRow>("SELECT * FROM users WHERE email = ?", email);
    return row ?? null;
  },
  async findUserById(id: string): Promise<UserRow | null> {
    const db = await getDb();
    const row = await db.get<UserRow>("SELECT * FROM users WHERE id = ?", id);
    return row ?? null;
  },
  async insertUser(user: UserRow): Promise<void> {
    const db = await getDb();
    await db.run(
      "INSERT INTO users (id, email, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
      user.id,
      user.email,
      user.password_hash,
      user.created_at,
      user.updated_at,
    );
  },
  async updatePasswordHash(userId: string, passwordHash: string, updatedAt: string): Promise<void> {
    const db = await getDb();
    await db.run(
      "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
      passwordHash,
      updatedAt,
      userId,
    );
  },
  async deleteAllTokensForUser(userId: string): Promise<number> {
    const db = await getDb();
    const result = await db.run("DELETE FROM user_tokens WHERE user_id = ?", userId);
    return result.changes ?? 0;
  },
  async insertToken(row: TokenRow): Promise<void> {
    const db = await getDb();
    await db.run(
      "INSERT INTO user_tokens (token, user_id, created_at, expires_at, last_used_at) VALUES (?, ?, ?, ?, ?)",
      row.token,
      row.user_id,
      row.created_at,
      row.expires_at,
      row.last_used_at,
    );
  },
  async findValidToken(token: string, now: string): Promise<{ user: UserRow; tokenRow: TokenRow } | null> {
    const db = await getDb();
    const row = await db.get<UserRow & TokenRow & { token: string; user_id: string }>(
      `SELECT u.id AS id,
              u.email AS email,
              u.password_hash AS password_hash,
              u.created_at AS created_at,
              u.updated_at AS updated_at,
              t.token AS token,
              t.user_id AS user_id,
              t.created_at AS t_created_at,
              t.expires_at AS expires_at,
              t.last_used_at AS last_used_at
       FROM users u
       INNER JOIN user_tokens t ON t.user_id = u.id
       WHERE t.token = ? AND (t.expires_at IS NULL OR t.expires_at > ?)`,
      token,
      now,
    );
    if (!row) return null;
    const user: UserRow = {
      id: row.id,
      email: row.email,
      password_hash: row.password_hash,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
    const tokenRow: TokenRow = {
      token: row.token,
      user_id: row.user_id,
      created_at: (row as unknown as { t_created_at: string }).t_created_at,
      expires_at: row.expires_at,
      last_used_at: row.last_used_at,
    };
    return { user, tokenRow };
  },
  async touchToken(token: string, now: string): Promise<void> {
    const db = await getDb();
    await db.run("UPDATE user_tokens SET last_used_at = ? WHERE token = ?", now, token);
  },
  async deleteToken(token: string): Promise<number> {
    const db = await getDb();
    const result = await db.run("DELETE FROM user_tokens WHERE token = ?", token);
    return result.changes ?? 0;
  },
  async deleteExpiredTokens(now: string): Promise<number> {
    const db = await getDb();
    const result = await db.run(
      "DELETE FROM user_tokens WHERE expires_at IS NOT NULL AND expires_at <= ?",
      now,
    );
    return result.changes ?? 0;
  },
};
