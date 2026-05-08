import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "@/store/auth";
import { useTheme, type ThemeMode } from "@/store/theme";
import { Button } from "@/components/ui/button";
import { CommandPalette, useCommandPalette } from "@/components/CommandPalette";
import {
  Database,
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

const navLinks = [
  { to: "/projects", label: "Projeler", icon: LayoutDashboard },
  { to: "/templates", label: "Sablonlar", icon: PackageSearch },
  { to: "/audit", label: "Audit Log", icon: ScrollText },
  { to: "/settings", label: "Ayarlar", icon: Settings },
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

const MODE_LABEL: Record<ThemeMode, string> = {
  light: "Acik",
  dark: "Koyu",
  system: "Sistem",
};

export function AppShell() {
  const user = useAuth((s) => s.user);
  const clear = useAuth((s) => s.clear);
  const themeMode = useTheme((s) => s.mode);
  const setThemeMode = useTheme((s) => s.setMode);
  const navigate = useNavigate();
  const ThemeIcon = MODE_ICON[themeMode];
  const palette = useCommandPalette();
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform);

  return (
    <div className="flex h-full">
      <aside className="flex w-60 flex-col border-r bg-card p-4">
        <Link to="/projects" className="mb-6 flex items-center gap-2 px-2">
          <Database className="h-5 w-5 text-primary" />
          <span className="text-base font-semibold">DBCreate Studio</span>
        </Link>
        <button
          type="button"
          onClick={() => palette.setOpen(true)}
          className="mb-3 flex items-center gap-2 rounded-md border bg-muted/30 px-3 py-2 text-left text-xs text-muted-foreground transition-colors hover:bg-muted/60"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="flex-1">Komut paleti...</span>
          <kbd className="rounded border bg-background px-1 py-0.5 text-[10px]">
            {isMac ? "⌘K" : "Ctrl K"}
          </kbd>
        </button>
        <nav className="flex flex-1 flex-col gap-1">
          {navLinks.map(({ to, label, icon: Icon }) => (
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
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-4 flex flex-col gap-2 border-t pt-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setThemeMode(NEXT_MODE[themeMode])}
            title={`Tema: ${MODE_LABEL[themeMode]}`}
            className="justify-start"
          >
            <ThemeIcon className="h-4 w-4" />
            Tema: {MODE_LABEL[themeMode]}
          </Button>
          <div className="px-2 text-xs text-muted-foreground">
            {user ? user.email : "Anonim mod"}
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
              Cikis
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => navigate("/login")}>
              Giris yap
            </Button>
          )}
        </div>
      </aside>
      <main className="flex-1 overflow-auto bg-background">
        <Outlet />
      </main>
      <CommandPalette open={palette.open} onClose={() => palette.setOpen(false)} />
    </div>
  );
}
