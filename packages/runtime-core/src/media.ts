import type { MiniDb } from "./sqlStore";
import { physicalTableName, quoteIdent, userColumns } from "./sqliteDdl";
import type { TableSchema } from "./types";

export const MEDIA_PREFIX = "media://";
export const DEFAULT_MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type MediaRef =
  | { kind: "local"; fileId: string }
  | { kind: "url"; url: string };

export const toMediaHref = (fileId: string): string => `${MEDIA_PREFIX}${fileId}`;

export const parseMediaRef = (value: string): MediaRef | null => {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith(MEDIA_PREFIX)) {
    const fileId = trimmed.slice(MEDIA_PREFIX.length);
    if (UUID_RE.test(fileId)) return { kind: "local", fileId };
    return null;
  }
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    if (/^https?:\/\/[^\s]+$/i.test(trimmed)) {
      return { kind: "url", url: trimmed };
    }
  }
  return null;
};

export const isValidMediaValue = (value: unknown): boolean => {
  if (typeof value !== "string") return false;
  return parseMediaRef(value) !== null;
};

export const isAllowedUploadMime = (mime: string): boolean => {
  const m = mime.toLowerCase().trim();
  if (m.startsWith("image/")) return true;
  return m === "video/mp4" || m === "video/webm" || m === "application/pdf";
};

export const isImageMime = (mime: string): boolean =>
  mime.toLowerCase().startsWith("image/");

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp|svg|avif|ico)(\?.*)?$/i;

export const looksLikeImageUrl = (url: string): boolean => IMAGE_EXT.test(url);

export const resolveMaxUploadBytes = (raw?: string): number => {
  if (!raw) return DEFAULT_MAX_UPLOAD_BYTES;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_MAX_UPLOAD_BYTES;
};

/** Local `media://{uuid}` ids nested anywhere in a row payload (HTTP(S) URLs ignored). */
export const collectMediaFileIdsFromValue = (value: unknown): string[] => {
  const ids = new Set<string>();
  const walk = (v: unknown): void => {
    if (typeof v === "string") {
      const parsed = parseMediaRef(v);
      if (parsed?.kind === "local") ids.add(parsed.fileId);
      return;
    }
    if (Array.isArray(v)) {
      for (const item of v) walk(item);
      return;
    }
    if (v && typeof v === "object") {
      for (const item of Object.values(v as Record<string, unknown>)) walk(item);
    }
  };
  walk(value);
  return [...ids];
};

const exactHref = (fileId: string): string => `${MEDIA_PREFIX}${fileId}`;
const likeNeedle = (fileId: string): string => `%${MEDIA_PREFIX}${fileId}%`;

export const unpublishedMediaStillReferenced = async (
  db: MiniDb,
  projectId: string,
  fileId: string,
): Promise<boolean> => {
  const row = await db.get<{ one: number }>(
    `SELECT 1 AS one FROM rows_meta WHERE project_id = ? AND data_json LIKE ? LIMIT 1`,
    projectId,
    likeNeedle(fileId),
  );
  return Boolean(row);
};

export const publishedMediaStillReferenced = async (
  db: MiniDb,
  slug: string,
  tables: TableSchema[],
  fileId: string,
): Promise<boolean> => {
  const href = exactHref(fileId);
  const like = likeNeedle(fileId);
  for (const table of tables) {
    const cols = userColumns(table);
    const mediaCols = cols.filter((c) => c.type === "media");
    const jsonCols = cols.filter((c) => c.type === "json");
    if (mediaCols.length === 0 && jsonCols.length === 0) continue;
    const phys = quoteIdent(physicalTableName(slug, table.name));
    const parts: string[] = [];
    const params: unknown[] = [];
    for (const c of mediaCols) {
      parts.push(`${quoteIdent(c.name)} = ?`);
      params.push(href);
    }
    for (const c of jsonCols) {
      parts.push(`${quoteIdent(c.name)} LIKE ?`);
      params.push(like);
    }
    const row = await db.get<{ one: number }>(
      `SELECT 1 AS one FROM ${phys} WHERE ${parts.join(" OR ")} LIMIT 1`,
      ...params,
    );
    if (row) return true;
  }
  return false;
};
