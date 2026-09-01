import { useEffect, useRef } from "react";
import {
  Bold,
  Heading2,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Underline,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  placeholder?: string;
};

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export const toEditorHtml = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/<[a-z][\s\S]*>/i.test(trimmed)) return value;
  return `<p>${escapeHtml(value).replace(/\n/g, "<br>")}</p>`;
};

export const stripHtml = (value: string): string =>
  value
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

const normalizeHtml = (html: string): string => (stripHtml(html) ? html : "");

const run = (command: string, arg?: string) => {
  document.execCommand(command, false, arg);
};

export function RichTextEditor({
  value,
  onChange,
  disabled,
  placeholder = "Metin yazın…",
}: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const next = toEditorHtml(value);
    if (document.activeElement === el) return;
    if (el.innerHTML !== next) el.innerHTML = next;
  }, [value]);

  const apply = (command: string, arg?: string) => {
    if (disabled) return;
    ref.current?.focus();
    run(command, arg);
    onChange(normalizeHtml(ref.current?.innerHTML ?? ""));
  };

  const addLink = () => {
    if (disabled) return;
    const url = window.prompt("Bağlantı URL", "https://");
    if (!url) return;
    apply("createLink", url);
  };

  return (
    <div
      className={cn(
        "overflow-hidden rounded-md border border-border bg-card shadow-sm",
        disabled && "opacity-60",
      )}
    >
      <div className="flex flex-wrap gap-0.5 border-b border-border bg-muted/40 px-1 py-1">
        {(
          [
            { cmd: "bold", icon: Bold, label: "Kalın" },
            { cmd: "italic", icon: Italic, label: "İtalik" },
            { cmd: "underline", icon: Underline, label: "Altı çizili" },
            { cmd: "insertUnorderedList", icon: List, label: "Liste" },
            { cmd: "insertOrderedList", icon: ListOrdered, label: "Numaralı liste" },
            { cmd: "formatBlock", arg: "h2", icon: Heading2, label: "Başlık" },
          ] as { cmd: string; arg?: string; icon: typeof Bold; label: string }[]
        ).map((btn) => (
          <button
            key={btn.cmd + (btn.arg ?? "")}
            type="button"
            title={btn.label}
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => apply(btn.cmd, btn.arg)}
            className="inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50"
          >
            <btn.icon className="h-3.5 w-3.5" />
          </button>
        ))}
        <button
          type="button"
          title="Bağlantı"
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={addLink}
          className="inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50"
        >
          <LinkIcon className="h-3.5 w-3.5" />
        </button>
      </div>
      <div
        ref={ref}
        contentEditable={!disabled}
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onInput={() => onChange(normalizeHtml(ref.current?.innerHTML ?? ""))}
        className={cn(
          "min-h-[160px] px-3 py-2 text-sm leading-relaxed outline-none",
          "[&:empty]:before:pointer-events-none [&:empty]:before:text-muted-foreground [&:empty]:before:content-[attr(data-placeholder)]",
          "[&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5",
          "[&_a]:underline [&_h2]:mb-1 [&_h2]:text-base [&_h2]:font-semibold",
          "[&_p]:my-1",
        )}
      />
    </div>
  );
}
