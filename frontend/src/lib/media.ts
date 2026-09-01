const MEDIA_PREFIX = "media://";
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp|svg|avif|ico)(\?.*)?$/i;

export type MediaRef =
  | { kind: "local"; fileId: string }
  | { kind: "url"; url: string };

export const parseMediaRef = (value: string): MediaRef | null => {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith(MEDIA_PREFIX)) {
    const fileId = trimmed.slice(MEDIA_PREFIX.length);
    if (UUID_RE.test(fileId)) return { kind: "local", fileId };
    return null;
  }
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return { kind: "url", url: trimmed };
      }
    } catch {
      return null;
    }
  }
  return null;
};

export const looksLikeImageUrl = (url: string): boolean => IMAGE_EXT.test(url);

export const isImageMime = (mime: string): boolean =>
  mime.toLowerCase().startsWith("image/");
