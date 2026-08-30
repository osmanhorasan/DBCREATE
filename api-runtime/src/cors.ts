import type { CorsOptions } from "cors";

const isProd = () => (process.env.NODE_ENV ?? "development") === "production";

export const resolveCorsOrigin = (): CorsOptions["origin"] => {
  const raw = process.env.CORS_ORIGIN?.trim();
  if (!raw) {
    return isProd() ? false : true;
  }
  if (raw === "*") return true;
  const list = raw.split(",").map((s) => s.trim()).filter(Boolean);
  if (list.length === 0) return isProd() ? false : true;
  if (list.length === 1) return list[0];
  return list;
};

export const corsOptions = (): CorsOptions => ({
  origin: resolveCorsOrigin(),
  credentials: false,
  exposedHeaders: ["Content-Disposition", "x-request-id"],
});
