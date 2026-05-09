import { useEffect, useMemo, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { useT } from "@/i18n/useT";
import type { MessageKey } from "@/i18n/messages";

type ShortcutEntry = {
  keys: string[];
  labelKey: MessageKey;
};

type ShortcutGroup = {
  titleKey: MessageKey;
  items: ShortcutEntry[];
};

const GROUPS: ShortcutGroup[] = [
  {
    titleKey: "shortcuts.group.global",
    items: [
      { keys: ["Ctrl", "K"], labelKey: "shortcuts.openPalette" },
      { keys: ["?"], labelKey: "shortcuts.openShortcuts" },
      { keys: ["Esc"], labelKey: "shortcuts.closeDialog" },
    ],
  },
  {
    titleKey: "shortcuts.group.navigate",
    items: [
      { keys: ["G", "P"], labelKey: "shortcuts.goProjects" },
      { keys: ["G", "T"], labelKey: "shortcuts.goTemplates" },
      { keys: ["G", "A"], labelKey: "shortcuts.goAudit" },
      { keys: ["G", "S"], labelKey: "shortcuts.goSettings" },
    ],
  },
  {
    titleKey: "shortcuts.group.rows",
    items: [
      { keys: ["Enter"], labelKey: "shortcuts.cellEditCommit" },
      { keys: ["Esc"], labelKey: "shortcuts.cellEditCancel" },
      { keys: ["Click", "Shift+Click"], labelKey: "shortcuts.tableSort" },
      { keys: ["☐"], labelKey: "shortcuts.tableMultiSelect" },
    ],
  },
];

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function KeyboardShortcutsDialog({ open, onOpenChange }: Props) {
  const t = useT();
  const isMac = useMemo(
    () =>
      typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform),
    [],
  );

  const renderKey = (key: string) => {
    const k = key === "Ctrl" && isMac ? "⌘" : key;
    return (
      <kbd className="inline-flex min-w-[1.5rem] items-center justify-center rounded border border-border bg-muted/60 px-1.5 py-0.5 text-[11px] font-medium text-foreground">
        {k}
      </kbd>
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("shortcuts.title")}
      description={t("shortcuts.description", { key: "?" })}
      className="max-w-xl"
    >
      <div className="space-y-5">
        {GROUPS.map((group) => (
          <div key={group.titleKey}>
            <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {t(group.titleKey)}
            </div>
            <ul className="space-y-1.5">
              {group.items.map((entry, i) => (
                <li
                  key={i}
                  className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-accent/40"
                >
                  <span className="text-muted-foreground">{t(entry.labelKey)}</span>
                  <span className="flex flex-wrap items-center gap-1">
                    {entry.keys.map((k, idx) => (
                      <span key={idx} className="flex items-center gap-1">
                        {idx > 0 && (
                          <span className="text-[10px] text-muted-foreground">+</span>
                        )}
                        {renderKey(k)}
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Dialog>
  );
}

export function useKeyboardShortcutsDialog() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "?") return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        target?.isContentEditable
      ) {
        return;
      }
      e.preventDefault();
      setOpen((v) => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return { open, setOpen };
}
