import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "@/store/auth";
import { useTheme, type ThemeMode } from "@/store/theme";
import { Button } from "@/components/ui/button";
import { CommandPalette } from "@/components/CommandPalette";
import { useCommandPalette } from "@/components/useCommandPalette";
import { KeyboardShortcutsDialog } from "@/components/KeyboardShortcutsDialog";
import { useKeyboardShortcutsDialog } from "@/components/useKeyboardShortcutsDialog";
import { useGoShortcuts } from "@/components/useGoShortcuts";
import { useT } from "@/i18n/useT";
import type { MessageKey } from "@/i18n/messages";
import {
  Database,
  Keyboard,
  LayoutDashboard,
  LogOut,
  Settings,
  ScrollText,
  PackageSearch,
  Sun,
  Moon,
  Monitor,
  Search,
} from "lucide-react";
import { cn } from "@/lib/utils";

const navLinks: Array<{
  to: string;
  labelKey: MessageKey;
  icon: typeof LayoutDashboard;
}> = [
  { to: "/projects", labelKey: "shell.nav.projects", icon: LayoutDashboard },
  { to: "/templates", labelKey: "shell.nav.templates", icon: PackageSearch },
  { to: "/audit", labelKey: "shell.nav.audit", icon: ScrollText },
  { to: "/settings", labelKey: "shell.nav.settings", icon: Settings },
];

const NEXT_MODE: Record<ThemeMode, ThemeMode> = {
  light: "dark",
  dark: "system",
  system: "light",
};

const MODE_ICON: Record<ThemeMode, typeof Sun> = {
  light: Sun,
  dark: Moon,
  system: Monitor,
};

const MODE_LABEL_KEY: Record<ThemeMode, MessageKey> = {
  light: "shell.theme.label.light",
  dark: "shell.theme.label.dark",
  system: "shell.theme.label.system",
};

export function AppShell() {
  const user = useAuth((s) => s.user);
  const clear = useAuth((s) => s.clear);
  const themeMode = useTheme((s) => s.mode);
  const setThemeMode = useTheme((s) => s.setMode);
  const navigate = useNavigate();
  const ThemeIcon = MODE_ICON[themeMode];
  const palette = useCommandPalette();
  const shortcuts = useKeyboardShortcutsDialog();
  useGoShortcuts();
  const t = useT();
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform);
  const themeLabel = t(MODE_LABEL_KEY[themeMode]);

  return (
    <div className="flex h-full">
      <aside className="flex w-60 flex-col border-r bg-card p-4">
        <Link to="/projects" className="mb-6 flex items-center gap-2 px-2">
          <Database className="h-5 w-5 text-primary" />
          <span className="text-base font-semibold">{t("shell.brand")}</span>
        </Link>
        <button
          type="button"
          onClick={() => palette.setOpen(true)}
          className="mb-3 flex items-center gap-2 rounded-md border bg-muted/30 px-3 py-2 text-left text-xs text-muted-foreground transition-colors hover:bg-muted/60"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="flex-1">{t("shell.commandPalettePlaceholder")}</span>
          <kbd className="rounded border bg-background px-1 py-0.5 text-[10px]">
            {isMac ? "⌘K" : "Ctrl K"}
          </kbd>
        </button>
        <nav className="flex flex-1 flex-col gap-1">
          {navLinks
            .filter(({ to }) => to !== "/audit" || Boolean(user))
            .map(({ to, labelKey, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
                  isActive
                    ? "bg-accent text-accent-foreground font-medium"
                    : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                )
              }
            >
              <Icon className="h-4 w-4" />
              {t(labelKey)}
            </NavLink>
          ))}
        </nav>
        <div className="mt-4 flex flex-col gap-2 border-t pt-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setThemeMode(NEXT_MODE[themeMode])}
            title={`${t("shell.theme.button")}: ${themeLabel}`}
            className="justify-start"
          >
            <ThemeIcon className="h-4 w-4" />
            {t("shell.theme.button")}: {themeLabel}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => shortcuts.setOpen(true)}
            title={t("shortcuts.title")}
            className="justify-start"
          >
            <Keyboard className="h-4 w-4" />
            <span className="flex-1 text-left">{t("shortcuts.title")}</span>
            <kbd className="rounded border bg-muted/60 px-1 py-0.5 text-[10px] text-muted-foreground">
              ?
            </kbd>
          </Button>
          <div className="px-2 text-xs text-muted-foreground">
            {user ? user.email : t("shell.user.anonymous")}
          </div>
          {user ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                clear();
                navigate("/login");
              }}
            >
              <LogOut className="h-4 w-4" />
              {t("shell.auth.logout")}
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => navigate("/login")}>
              {t("shell.auth.login")}
            </Button>
          )}
        </div>
      </aside>
      <main className="flex-1 overflow-auto bg-background">
        <Outlet />
      </main>
      <CommandPalette key={String(palette.open)} open={palette.open} onClose={() => palette.setOpen(false)} />
      <KeyboardShortcutsDialog
        open={shortcuts.open}
        onOpenChange={shortcuts.setOpen}
      />
    </div>
  );
}
