import type { ResourceField } from "@dbcreate/admin-core";
import { useCallback } from "react";
import { useParams } from "react-router-dom";
import { cn } from "@/lib/utils";
import { fetchFileBlob, uploadFile } from "@/lib/runtimeClient";
import { MediaField } from "./MediaField";
import { RichTextEditor } from "./RichTextEditor";

type Props = {
  field: ResourceField;
  value: unknown;
  onChange: (next: unknown) => void;
  options?: { value: string; label: string }[];
};

const fieldClass =
  "flex w-full rounded-md border border-border bg-card px-3 py-2 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

export const FieldInput = ({ field, value, onChange, options }: Props) => {
  const { slug = "" } = useParams<{ slug: string }>();
  const onUpload = useCallback((file: File) => uploadFile(slug, file), [slug]);
  const onFetchBlob = useCallback((fileId: string) => fetchFileBlob(slug, fileId), [slug]);

  if (field.inputType === "media") {
    return (
      <MediaField
        value={value == null ? "" : String(value)}
        onChange={(next) => onChange(next || null)}
        disabled={field.readonly}
        onUpload={onUpload}
        onFetchBlob={onFetchBlob}
      />
    );
  }

  if (field.inputType === "textarea") {
    return (
      <RichTextEditor
        value={value == null ? "" : String(value)}
        onChange={(next) => onChange(next || null)}
        disabled={field.readonly}
      />
    );
  }

  if (field.readonly) {
    return (
      <input
        type="text"
        value={value == null ? "" : String(value)}
        readOnly
        className={cn(fieldClass, "bg-muted text-muted-foreground")}
      />
    );
  }

  if (field.inputType === "boolean") {
    return (
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
          className="h-4 w-4 rounded border-border"
        />
        <span>{field.label}</span>
      </label>
    );
  }

  if (field.inputType === "json") {
    return (
      <textarea
        value={
          value == null
            ? ""
            : typeof value === "string"
              ? value
              : JSON.stringify(value, null, 2)
        }
        onChange={(e) => onChange(e.target.value)}
        rows={6}
        className={cn(fieldClass, "font-mono text-xs")}
        placeholder='{"key":"value"}'
      />
    );
  }

  if (field.inputType === "number") {
    return (
      <input
        type="number"
        value={value == null || value === "" ? "" : Number(value as number)}
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        className={cn(fieldClass, "h-9 py-1")}
      />
    );
  }

  if (field.inputType === "date" || field.inputType === "datetime") {
    return (
      <input
        type={field.inputType === "date" ? "date" : "datetime-local"}
        value={value == null ? "" : String(value).slice(0, field.inputType === "date" ? 10 : 16)}
        onChange={(e) => onChange(e.target.value || null)}
        className={cn(fieldClass, "h-9 py-1")}
      />
    );
  }

  if (field.inputType === "relation") {
    return (
      <select
        value={value == null ? "" : String(value)}
        onChange={(e) => onChange(e.target.value || null)}
        className={cn(fieldClass, "h-9 py-1")}
      >
        <option value="">— seç —</option>
        {(options ?? []).map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    );
  }

  if (field.inputType === "select" && field.optionsJson) {
    let parsed: { value: string; label?: string }[] = [];
    try {
      parsed = JSON.parse(field.optionsJson) as { value: string; label?: string }[];
    } catch {
      parsed = [];
    }
    return (
      <select
        value={value == null ? "" : String(value)}
        onChange={(e) => onChange(e.target.value || null)}
        className={cn(fieldClass, "h-9 py-1")}
      >
        <option value="">— seç —</option>
        {parsed.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label ?? opt.value}
          </option>
        ))}
      </select>
    );
  }

  return (
    <input
      type={
        field.inputType === "password"
          ? "password"
          : field.inputType === "email"
            ? "email"
            : field.inputType === "url"
              ? "url"
              : "text"
      }
      value={value == null ? "" : String(value)}
      onChange={(e) => onChange(e.target.value)}
      className={cn(fieldClass, "h-9 py-1")}
    />
  );
};
