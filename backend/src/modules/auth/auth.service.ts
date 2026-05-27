import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { authRepo, UserRow } from "./auth.repo";
import { env } from "../../config/env";

export type PublicUser = {
  id: string;
  email: string;
};

export type IssuedToken = {
  token: string;
  expiresAt: string;
};

const hashPassword = (password: string): string => {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
};

const verifyPassword = (password: string, stored: string): boolean => {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64).toString("hex");
  const a = Buffer.from(hash, "hex");
  const b = Buffer.from(candidate, "hex");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
};

const toPublic = (user: UserRow): PublicUser => ({ id: user.id, email: user.email });

export const issueToken = async (userId: string): Promise<IssuedToken> => {
  const token = randomBytes(32).toString("hex");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + env.tokenTtlSeconds * 1000).toISOString();
  await authRepo.insertToken({
    token,
    user_id: userId,
    created_at: now.toISOString(),
    expires_at: expiresAt,
    last_used_at: null,
  });
  return { token, expiresAt };
};

export const registerUser = async (email: string, password: string) => {
  const existing = await authRepo.findUserByEmail(email);
  if (existing) {
    return { ok: false as const, reason: "email_exists" as const };
  }

  const now = new Date().toISOString();
  const user: UserRow = {
    id: randomUUID(),
    email: email.toLowerCase(),
    password_hash: hashPassword(password),
    created_at: now,
    updated_at: now,
  };
  await authRepo.insertUser(user);
  const issued = await issueToken(user.id);

  return { ok: true as const, data: { user: toPublic(user), ...issued } };
};

export const loginUser = async (email: string, password: string) => {
  const user = await authRepo.findUserByEmail(email.toLowerCase());
  if (!user || !verifyPassword(password, user.password_hash)) {
    return { ok: false as const, reason: "invalid_credentials" as const };
  }
  const issued = await issueToken(user.id);
  return { ok: true as const, data: { user: toPublic(user), ...issued } };
};

export const logoutUser = async (token: string) => {
  await authRepo.deleteToken(token);
};

export const refreshToken = async (oldToken: string) => {
  const now = new Date().toISOString();
  const found = await authRepo.findValidToken(oldToken, now);
  if (!found) {
    return { ok: false as const, reason: "invalid_token" as const };
  }
  await authRepo.deleteToken(oldToken);
  const issued = await issueToken(found.user.id);
  return { ok: true as const, data: { user: toPublic(found.user), ...issued } };
};

export const getUserByToken = async (token: string): Promise<PublicUser | null> => {
  const now = new Date().toISOString();
  const found = await authRepo.findValidToken(token, now);
  if (!found) return null;
  await authRepo.touchToken(token, now);
  return toPublic(found.user);
};

export const getUserById = async (userId: string): Promise<PublicUser | null> => {
  const user = await authRepo.findUserById(userId);
  return user ? toPublic(user) : null;
};

export const cleanupExpiredTokens = async (): Promise<number> => {
  return authRepo.deleteExpiredTokens(new Date().toISOString());
};

export const changePassword = async (
  userId: string,
  currentPassword: string,
  newPassword: string,
  currentToken: string,
): Promise<
  | { ok: true; data: { user: PublicUser } & IssuedToken }
  | { ok: false; reason: "user_not_found" | "invalid_current_password" | "same_password" }
> => {
  const user = await authRepo.findUserById(userId);
  if (!user) return { ok: false, reason: "user_not_found" };
  if (!verifyPassword(currentPassword, user.password_hash)) {
    return { ok: false, reason: "invalid_current_password" };
  }
  if (verifyPassword(newPassword, user.password_hash)) {
    return { ok: false, reason: "same_password" };
  }
  await authRepo.updatePasswordHash(user.id, hashPassword(newPassword), new Date().toISOString());
  await authRepo.deleteAllTokensForUser(user.id);
  void currentToken;
  const issued = await issueToken(user.id);
  return { ok: true, data: { user: toPublic(user), ...issued } };
};
