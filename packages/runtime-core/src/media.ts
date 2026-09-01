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
