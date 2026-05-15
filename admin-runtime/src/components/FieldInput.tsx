import type { ResourceField } from "@dbcreate/admin-core";

type Props = {
  field: ResourceField;
  value: unknown;
  onChange: (next: unknown) => void;
  /** Relation icin secenek listesi. {id, label} */
  options?: { value: string; label: string }[];
};

const baseClass =
  "w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10";

export const FieldInput = ({ field, value, onChange, options }: Props) => {
  if (field.readonly && field.isPrimary) {
    return (
      <input
        type="text"
        value={value == null ? "" : String(value)}
        readOnly
        className={`${baseClass} bg-slate-100 text-slate-500`}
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
        />
        <span>{field.label}</span>
      </label>
    );
  }

  if (field.inputType === "textarea") {
    return (
      <textarea
        value={value == null ? "" : String(value)}
        onChange={(e) => onChange(e.target.value)}
        rows={5}
        className={baseClass}
      />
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
        className={`${baseClass} font-mono text-xs`}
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
        className={baseClass}
      />
    );
  }

  if (field.inputType === "date" || field.inputType === "datetime") {
    return (
      <input
        type={field.inputType === "date" ? "date" : "datetime-local"}
        value={value == null ? "" : String(value).slice(0, field.inputType === "date" ? 10 : 16)}
        onChange={(e) => onChange(e.target.value || null)}
        className={baseClass}
      />
    );
  }

  if (field.inputType === "relation") {
    return (
      <select
        value={value == null ? "" : String(value)}
        onChange={(e) => onChange(e.target.value || null)}
        className={baseClass}
      >
        <option value="">— sec —</option>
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
        className={baseClass}
      >
        <option value="">— sec —</option>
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
      className={baseClass}
    />
  );
};
