import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useApi } from "@/lib/api";
import { useAuth } from "@/store/auth";
import { useTheme, type ThemeMode } from "@/store/theme";
import {
  Database,
  FolderOpen,
  LayoutDashboard,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  PackageSearch,
  Plus,
  ScrollText,
  Search,
  Settings,
  Sun,
  Table as TableIcon,
} from "lucide-react";

type CommandItem = {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: typeof Search;
  keywords?: string[];
  action: () => void;
};

type CommandPaletteProps = {
  open: boolean;
  onClose: () => void;
};

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const api = useApi();
  const navigate = useNavigate();
  const user = useAuth((s) => s.user);
  const clearAuth = useAuth((s) => s.clear);
  const setThemeMode = useTheme((s) => s.setMode);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const projectsQ = useQuery({
    queryKey: ["projects"],
    queryFn: () => api.projects.list(),
    enabled: open,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (open) {
      setQuery("");
      setActive(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const base: CommandItem[] = [
      {
        id: "nav.projects",
        group: "Gezin",
        label: "Projeler",
        icon: LayoutDashboard,
        keywords: ["projects", "anasayfa", "home"],
        action: () => navigate("/projects"),
      },
      {
        id: "nav.templates",
        group: "Gezin",
        label: "Sablonlar",
        icon: PackageSearch,
        keywords: ["templates", "marketplace"],
        action: () => navigate("/templates"),
      },
      {
        id: "nav.audit",
        group: "Gezin",
        label: "Audit log",
        icon: ScrollText,
        keywords: ["log", "loglar", "activity"],
        action: () => navigate("/audit"),
      },
      {
        id: "nav.settings",
        group: "Gezin",
        label: "Ayarlar",
        icon: Settings,
        keywords: ["settings", "preferences"],
        action: () => navigate("/settings"),
      },
      {
        id: "action.newProject",
        group: "Aksiyon",
        label: "Yeni proje olustur",
        icon: Plus,
        keywords: ["new", "create", "olustur"],
        action: () => navigate("/projects?new=1"),
      },
      {
        id: "theme.light",
        group: "Tema",
        label: "Tema: Acik",
        icon: Sun,
        keywords: ["light", "white", "tema"],
        action: () => setThemeMode("light" satisfies ThemeMode),
      },
      {
        id: "theme.dark",
        group: "Tema",
        label: "Tema: Koyu",
        icon: Moon,
        keywords: ["dark", "siyah", "tema"],
        action: () => setThemeMode("dark" satisfies ThemeMode),
      },
      {
        id: "theme.system",
        group: "Tema",
        label: "Tema: Sistem",
        icon: Monitor,
        keywords: ["system", "auto", "tema"],
        action: () => setThemeMode("system" satisfies ThemeMode),
      },
    ];
    if (user) {
      base.push({
        id: "auth.logout",
        group: "Hesap",
        label: `Cikis (${user.email})`,
        icon: LogOut,
        keywords: ["logout", "signout"],
        action: () => {
          clearAuth();
          navigate("/login");
        },
      });
    } else {
      base.push({
        id: "auth.login",
        group: "Hesap",
        label: "Giris yap",
        icon: LogIn,
        keywords: ["login", "signin"],
        action: () => navigate("/login"),
      });
    }
    if (projectsQ.data) {
      for (const p of projectsQ.data) {
        base.push({
          id: `project.${p.id}`,
          group: "Projeler",
          label: p.name,
          icon: FolderOpen,
          hint: "Projeyi ac",
          keywords: ["proje", "project"],
          action: () => navigate(`/projects/${p.id}`),
        });
      }
    }
    return base;
  }, [navigate, setThemeMode, user, clearAuth, projectsQ.data]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const hay = [item.label, item.group, ...(item.keywords ?? [])]
        .join(" ")
        .toLowerCase();
      return q
        .split(/\s+/)
        .filter(Boolean)
        .every((token) => hay.includes(token));
    });
  }, [items, query]);

  useEffect(() => {
    if (active >= filtered.length) setActive(Math.max(0, filtered.length - 1));
  }, [filtered.length, active]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActive((a) => Math.min(filtered.length - 1, a + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActive((a) => Math.max(0, a - 1));
      } else if (e.key === "Enter") {
        e.preventDefault();
        const item = filtered[active];
        if (item) {
          item.action();
          onClose();
        }
      } else if (e.key === "Home") {
        setActive(0);
      } else if (e.key === "End") {
        setActive(filtered.length - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, filtered, active, onClose]);

  useEffect(() => {
    if (!listRef.current) return;
    const node = listRef.current.querySelector<HTMLElement>(`[data-idx="${active}"]`);
    node?.scrollIntoView({ block: "nearest" });
  }, [active]);

  if (!open) return null;

  const grouped: Array<{ group: string; items: Array<{ item: CommandItem; idx: number }> }> = [];
  filtered.forEach((item, idx) => {
    const last = grouped[grouped.length - 1];
    if (last && last.group === item.group) last.items.push({ item, idx });
    else grouped.push({ group: item.group, items: [{ item, idx }] });
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-24"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-lg border bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b px-3 py-2">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            placeholder="Komut, sayfa veya proje ara..."
            className="flex-1 bg-transparent text-sm outline-none"
          />
          <kbd className="rounded border bg-muted/60 px-1.5 py-0.5 text-[10px] text-muted-foreground">
            Esc
          </kbd>
        </div>
        <div ref={listRef} className="max-h-96 overflow-y-auto py-1">
          {filtered.length === 0 && (
            <div className="px-4 py-6 text-center text-sm text-muted-foreground">
              Sonuc yok
            </div>
          )}
          {grouped.map(({ group, items: groupItems }) => (
            <div key={group}>
              <div className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group}
              </div>
              {groupItems.map(({ item, idx }) => {
                const Icon = item.icon;
                const isActive = idx === active;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-idx={idx}
                    className={
                      "flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors " +
                      (isActive ? "bg-accent text-accent-foreground" : "hover:bg-accent/50")
                    }
                    onMouseEnter={() => setActive(idx)}
                    onClick={() => {
                      item.action();
                      onClose();
                    }}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.hint && (
                      <span className="text-xs text-muted-foreground">{item.hint}</span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between border-t px-3 py-1.5 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-2">
            <Database className="h-3 w-3" />
            DBCreate Studio
          </div>
          <div className="flex items-center gap-2">
            <kbd className="rounded border bg-muted/60 px-1 py-0.5">↑↓</kbd>
            <kbd className="rounded border bg-muted/60 px-1 py-0.5">Enter</kbd>
            {projectsQ.isLoading && <TableIcon className="h-3 w-3 animate-pulse" />}
          </div>
        </div>
      </div>
    </div>
  );
}

export function useCommandPalette() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey;
      if (isMod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return { open, setOpen };
}
