/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-explicit-any */
import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import { Strategy as GitHubStrategy } from "passport-github2";
import { randomUUID } from "node:crypto";
import { env } from "../../config/env";
import { authRepo } from "../auth/auth.repo";
import { issueToken } from "../auth/auth.service";
import { getDb } from "../../db/sqlite";

export type Profile = {
  id: string;
  provider: string;
  email: string;
  name: string;
  avatarUrl: string;
};

export type OAuthResult = {
  ok: true;
  data: {
    user: { id: string; email: string };
    token: string;
    expiresAt: string;
    isNew: boolean;
  };
};

export const oauthRepo = {
  async findLink(provider: string, providerAccountId: string) {
    const db = await getDb();
    return db.get<{ user_id: string; email: string; name: string; avatar_url: string }>(
      `SELECT uoa.user_id, uoa.email, uoa.name, uoa.avatar_url
       FROM user_oauth_accounts uoa
       WHERE uoa.provider = ? AND uoa.provider_account_id = ?`,
      provider,
      providerAccountId,
    );
  },
  async createLink(userId: string, profile: Profile) {
    const db = await getDb();
    await db.run(
      `INSERT INTO user_oauth_accounts (id, user_id, provider, provider_account_id, email, name, avatar_url, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      randomUUID(),
      userId,
      profile.provider,
      profile.id,
      profile.email,
      profile.name,
      profile.avatarUrl,
      new Date().toISOString(),
    );
  },
};

const findOrCreateUser = async (profile: Profile): Promise<{ id: string; email: string; isNew: boolean }> => {
  const link = await oauthRepo.findLink(profile.provider, profile.id);
  if (link) {
    return { id: link.user_id, email: link.email, isNew: false };
  }

  const existing = profile.email ? await authRepo.findUserByEmail(profile.email) : null;
  if (existing) {
    await oauthRepo.createLink(existing.id, profile);
    return { id: existing.id, email: existing.email, isNew: false };
  }

  const userId = randomUUID();
  const now = new Date().toISOString();
  await authRepo.insertUser({
    id: userId,
    email: profile.email || `${profile.provider}_${profile.id}@oauth.local`,
    password_hash: "",
    created_at: now,
    updated_at: now,
  });
  await oauthRepo.createLink(userId, profile);
  return { id: userId, email: profile.email, isNew: true };
};

export const handleOAuthCallback = async (profile: Profile): Promise<OAuthResult> => {
  const user = await findOrCreateUser(profile);
  const issued = await issueToken(user.id);
  return {
    ok: true,
    data: { user: { id: user.id, email: user.email }, ...issued, isNew: user.isNew },
  };
};

const setupGoogle = () => {
  if (!env.oauthGoogleClientId || !env.oauthGoogleClientSecret) return;
  const Strategy = GoogleStrategy as any;
  const strategy = new Strategy(
    {
      clientID: env.oauthGoogleClientId,
      clientSecret: env.oauthGoogleClientSecret,
      callbackURL: `${env.oauthRedirectBase}/api/oauth/google/callback`,
      scope: ["profile", "email"],
    },
    (_accessToken: string, _refreshToken: string, profile: Record<string, unknown>, done: (err: unknown, profile?: Profile) => void) => {
      const emails = profile.emails as Array<{ value: string }> | undefined;
      const email = emails?.[0]?.value ?? "";
      const photos = profile.photos as Array<{ value: string }> | undefined;
      const id = String(profile.id ?? "");
      done(null, {
        id,
        provider: "google",
        email,
        name: (profile.displayName as string) || email,
        avatarUrl: photos?.[0]?.value ?? "",
      } satisfies Profile);
    },
  );
  passport.use("google", strategy);
};

const setupGitHub = () => {
  if (!env.oauthGitHubClientId || !env.oauthGitHubClientSecret) return;
  const Strategy = GitHubStrategy as any;
  const strategy = new Strategy(
    {
      clientID: env.oauthGitHubClientId,
      clientSecret: env.oauthGitHubClientSecret,
      callbackURL: `${env.oauthRedirectBase}/api/oauth/github/callback`,
      scope: ["user:email"],
    },
    (_accessToken: string, _refreshToken: string, profile: Record<string, unknown>, done: (err: unknown, profile?: Profile) => void) => {
      const emails = profile.emails as Array<{ value: string }> | undefined;
      const email = emails?.[0]?.value ?? (profile.username as string) ?? "";
      const photos = profile.photos as Array<{ value: string }> | undefined;
      const id = String(profile.id ?? "");
      done(null, {
        id,
        provider: "github",
        email,
        name: (profile.displayName as string) || email,
        avatarUrl: photos?.[0]?.value ?? "",
      } satisfies Profile);
    },
  );
  passport.use("github", strategy);
};

export const setupOAuth = () => {
  setupGoogle();
  setupGitHub();
};

export const getEnabledProviders = (): string[] => {
  const providers: string[] = [];
  if (env.oauthGoogleClientId && env.oauthGoogleClientSecret) providers.push("google");
  if (env.oauthGitHubClientId && env.oauthGitHubClientSecret) providers.push("github");
  return providers;
};
