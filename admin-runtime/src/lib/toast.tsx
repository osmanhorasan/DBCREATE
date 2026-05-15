import { useEffect, useState } from "react";

export type ToastKind = "info" | "success" | "warning" | "error";

export type ToastItem = {
  id: string;
  kind: ToastKind;
  title: string;
  description?: string;
  duration: number;
};

type Subscriber = (toasts: ToastItem[]) => void;

let nextId = 1;
let items: ToastItem[] = [];
const subscribers = new Set<Subscriber>();

const emit = () => {
  for (const cb of subscribers) cb(items);
};

const dismiss = (id: string) => {
  items = items.filter((t) => t.id !== id);
  emit();
};

const push = (
  kind: ToastKind,
  title: string,
  description?: string,
  duration = 4000,
) => {
  const id = `t${nextId++}`;
  items = [...items, { id, kind, title, description, duration }];
  emit();
  if (duration > 0) {
    setTimeout(() => dismiss(id), duration);
  }
  return id;
};

export const toast = {
  info: (title: string, description?: string) => push("info", title, description),
  success: (title: string, description?: string) =>
    push("success", title, description),
  warning: (title: string, description?: string) =>
    push("warning", title, description),
  error: (title: string, description?: string) =>
    push("error", title, description, 5000),
  dismiss,
};

const KIND_STYLES: Record<ToastKind, string> = {
  info: "border-slate-200 bg-white text-slate-800",
  success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  error: "border-red-200 bg-red-50 text-red-900",
};

const KIND_DOT: Record<ToastKind, string> = {
  info: "bg-slate-400",
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  error: "bg-red-500",
};

export const Toaster = () => {
  const [list, setList] = useState<ToastItem[]>(items);

  useEffect(() => {
    const sub: Subscriber = (next) => setList(next);
    subscribers.add(sub);
    sub(items);
    return () => {
      subscribers.delete(sub);
    };
  }, []);

  if (list.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2">
      {list.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`pointer-events-auto flex items-start gap-3 rounded-md border px-3 py-2 shadow-sm ${KIND_STYLES[t.kind]}`}
        >
          <span
            className={`mt-1.5 inline-block h-2 w-2 shrink-0 rounded-full ${KIND_DOT[t.kind]}`}
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium leading-tight">{t.title}</p>
            {t.description && (
              <p className="mt-0.5 text-xs text-slate-600 wrap-break-word">
                {t.description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            className="-mr-1 text-slate-400 hover:text-slate-700 text-lg leading-none"
            aria-label="Kapat"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
};
