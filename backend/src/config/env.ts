const intFromEnv = (key: string, fallback: number): number => {
  const raw = process.env[key];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const isValidLogLevel = (value: string | undefined): value is LogLevel => {
  return value === "fatal" || value === "error" || value === "warn" || value === "info" || value === "debug" || value === "trace" || value === "silent";
};

export type LogLevel = "fatal" | "error" | "warn" | "info" | "debug" | "trace" | "silent";

const resolveLogLevel = (): LogLevel => {
  const raw = process.env.LOG_LEVEL?.toLowerCase();
  if (isValidLogLevel(raw)) return raw;
  if (process.env.NODE_ENV === "test") return "silent";
  return process.env.NODE_ENV === "production" ? "info" : "debug";
};

export const env = {
  port: Number(process.env.PORT) || 3000,
  apiKey: process.env.API_KEY || "",
  sqlitePath: process.env.SQLITE_PATH || "./data/nocode.db",
  tokenTtlSeconds: intFromEnv("TOKEN_TTL_SECONDS", 60 * 60 * 24 * 30),
  nodeEnv: process.env.NODE_ENV ?? "development",
  logLevel: resolveLogLevel(),
  // OAuth
  oauthGoogleClientId: process.env.OAUTH_GOOGLE_CLIENT_ID || "",
  oauthGoogleClientSecret: process.env.OAUTH_GOOGLE_CLIENT_SECRET || "",
  oauthGitHubClientId: process.env.OAUTH_GITHUB_CLIENT_ID || "",
  oauthGitHubClientSecret: process.env.OAUTH_GITHUB_CLIENT_SECRET || "",
  oauthRedirectBase: process.env.OAUTH_REDIRECT_BASE || "http://127.0.0.1:3000",
  oauthFrontendRedirect: process.env.OAUTH_FRONTEND_REDIRECT || "",
};
