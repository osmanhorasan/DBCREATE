import "dotenv/config";

const intFromEnv = (key: string, fallback: number): number => {
  const raw = process.env[key];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

export type LogLevel = "fatal" | "error" | "warn" | "info" | "debug" | "trace" | "silent";

const isValidLogLevel = (value: string | undefined): value is LogLevel => {
  return value === "fatal" || value === "error" || value === "warn" || value === "info" || value === "debug" || value === "trace" || value === "silent";
};

const resolveLogLevel = (): LogLevel => {
  const raw = process.env.LOG_LEVEL?.toLowerCase();
  if (isValidLogLevel(raw)) return raw;
  if (process.env.NODE_ENV === "test") return "silent";
  return process.env.NODE_ENV === "production" ? "info" : "debug";
};

/**
 * Default SQLite path: Studio backend ile aynı dosyayı paylaşır
 * (monorepo dev modunda iki ayrı process aynı veritabanını okur/yazar).
 * Override: SQLITE_PATH env değişkeni.
 *
 * Migration dosyaları Studio backend'in kaynak dizininden okunur.
 * Override: MIGRATIONS_DIR env değişkeni.
 */
export const env = {
  port: intFromEnv("API_RUNTIME_PORT", 3100),
  host: process.env.API_RUNTIME_HOST ?? "127.0.0.1",
  sqlitePath: process.env.SQLITE_PATH || "../backend/data/nocode.db",
  databaseUrl: (process.env.DATABASE_URL || "").trim(),
  migrationsDir: process.env.MIGRATIONS_DIR || "",
  jwtTtlSeconds: intFromEnv("API_RUNTIME_TOKEN_TTL", 60 * 60),
  jwtRefreshTtlSeconds: intFromEnv(
    "API_RUNTIME_REFRESH_TTL",
    60 * 60 * 24 * 30,
  ),
  nodeEnv: process.env.NODE_ENV ?? "development",
  logLevel: resolveLogLevel(),
  metricsToken: process.env.METRICS_TOKEN || "",
};
