const intFromEnv = (key: string, fallback: number): number => {
  const raw = process.env[key];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

export const env = {
  port: Number(process.env.PORT) || 3000,
  apiKey: process.env.API_KEY || "",
  sqlitePath: process.env.SQLITE_PATH || "./data/nocode.db",
  tokenTtlSeconds: intFromEnv("TOKEN_TTL_SECONDS", 60 * 60 * 24 * 30),
};
