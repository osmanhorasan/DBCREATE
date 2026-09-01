import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { FileIcon, ImageIcon, Loader2, Upload, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { isImageMime, looksLikeImageUrl, parseMediaRef } from "@/lib/media";

type Props = {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  compact?: boolean;
  onUpload: (file: File) => Promise<{ url: string; originalName?: string; mime?: string }>;
  onFetchBlob: (fileId: string) => Promise<Blob>;
  pickLabel?: string;
  urlLabel?: string;
  clearLabel?: string;
};

const useObjectUrl = (blob: Blob | null): string | null => {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]);
  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);
  return url;
};

export function MediaField({
  value,
  onChange,
  disabled,
  compact,
  onUpload,
  onFetchBlob,
  pickLabel = "Dosya seç",
  urlLabel = "veya URL yapıştır",
  clearLabel = "Temizle",
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [urlDraft, setUrlDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const parsed = parseMediaRef(value);
  const localFileId = parsed?.kind === "local" ? parsed.fileId : "";
  const [cached, setCached] = useState<{ fileId: string; blob: Blob } | null>(null);
  const blob = cached && cached.fileId === localFileId ? cached.blob : null;
  const objectUrl = useObjectUrl(blob);

  useEffect(() => {
    if (!localFileId) return;
    let cancelled = false;
    void onFetchBlob(localFileId)
      .then((next) => {
        if (!cancelled) setCached({ fileId: localFileId, blob: next });
      })
      .catch(() => {
        /* keep previous cache; derived blob is null when ids mismatch */
      });
    return () => {
      cancelled = true;
    };
  }, [localFileId, onFetchBlob]);

  const isImage =
    (parsed?.kind === "url" && looksLikeImageUrl(parsed.url)) ||
    (blob !== null && isImageMime(blob.type));
  const previewSrc = parsed?.kind === "url" ? parsed.url : objectUrl;
  const label =
    parsed?.kind === "url"
      ? parsed.url.replace(/^https?:\/\//, "").slice(0, 48)
      : blob
        ? blob.type.split("/")[1] ?? "dosya"
        : parsed
          ? "Dosya"
          : "";

  const handleFile = async (file: File) => {
    setError(null);
    setBusy(true);
    try {
      const result = await onUpload(file);
      onChange(result.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Yükleme başarısız.");
    } finally {
      setBusy(false);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    if (disabled || busy) return;
    const file = e.dataTransfer.files[0];
    if (file) void handleFile(file);
  };

  if (compact) {
    if (!parsed) return <span className="text-muted-foreground">—</span>;
    if (isImage && previewSrc) {
      return (
        <img
          src={previewSrc}
          alt=""
          className="h-8 w-8 rounded object-cover border border-border"
        />
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <FileIcon className="h-3.5 w-3.5" />
        {label || "Dosya"}
      </span>
    );
  }

  return (
    <div className="space-y-2">
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDrop}
        className={cn(
          "flex items-center gap-3 rounded-md border border-dashed border-border bg-card px-3 py-2",
          disabled && "opacity-60",
        )}
      >
        {isImage && previewSrc ? (
          <img
            src={previewSrc}
            alt=""
            className="h-12 w-12 rounded object-cover border border-border"
          />
        ) : parsed ? (
          <div className="flex h-12 w-12 items-center justify-center rounded border border-border bg-muted">
            <FileIcon className="h-5 w-5 text-muted-foreground" />
          </div>
        ) : (
          <div className="flex h-12 w-12 items-center justify-center rounded border border-border bg-muted">
            <ImageIcon className="h-5 w-5 text-muted-foreground" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm">
            {parsed ? label || "Dosya" : "Dosya seçin veya sürükleyin"}
          </p>
          <div className="mt-1 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={disabled || busy}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
              {pickLabel}
            </button>
            {parsed && (
              <button
                type="button"
                disabled={disabled || busy}
                onClick={() => onChange("")}
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive disabled:opacity-50"
              >
                <X className="h-3 w-3" />
                {clearLabel}
              </button>
            )}
          </div>
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*,video/mp4,video/webm,application/pdf"
        className="hidden"
        disabled={disabled || busy}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void handleFile(file);
        }}
      />
      <input
        type="url"
        placeholder={urlLabel}
        value={urlDraft}
        disabled={disabled || busy}
        onChange={(e) => setUrlDraft(e.target.value)}
        onBlur={() => {
          const next = urlDraft.trim();
          if (!next) return;
          onChange(next);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            const next = urlDraft.trim();
            if (next) onChange(next);
          }
        }}
        className="flex h-9 w-full rounded-md border border-border bg-card px-3 py-1 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
      />
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
