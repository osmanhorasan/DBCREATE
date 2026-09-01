import { Link, NavLink, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import {
  Database,
  Home,
  LogOut,
  Moon,
  Monitor,
  Sun,
  Table2,
} from "lucide-react";
import { fetchManifest } from "@/lib/studioClient";
import { clearAuthState, getAuthState } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useTheme, type ThemeMode } from "@/store/theme";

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
  light: "Açık",
  dark: "Koyu",
  system: "Sistem",
};

export const Shell = ({ children }: { children: ReactNode }) => {
  const { slug = "" } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const auth = getAuthState(slug);
  const themeMode = useTheme((s) => s.mode);
  const setThemeMode = useTheme((s) => s.setMode);
  const ThemeIcon = MODE_ICON[themeMode];

  const { data: manifest } = useQuery({
    queryKey: ["manifest", slug],
    queryFn: () => fetchManifest(slug),
    enabled: Boolean(slug),
  });

  const onLogout = () => {
    clearAuthState(slug);
    navigate(`/a/${slug}/login`, { replace: true });
  };

  const resources = (manifest?.resources ?? []).filter((r) => r.visible);

  return (
    <div className="flex h-full bg-background text-foreground">
      <aside className="flex w-60 flex-col border-r bg-card p-4">
        <Link to={`/a/${slug}`} className="mb-6 flex items-center gap-2 px-2">
          <Database className="h-5 w-5 text-primary" />
          <div className="min-w-0">
            <div className="truncate text-base font-semibold leading-tight">
              {manifest?.project.title ?? "Admin"}
            </div>
            <div className="text-[11px] text-muted-foreground">Admin paneli</div>
          </div>
        </Link>
        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto">
          <NavLink
            to={`/a/${slug}`}
            end
            className={({ isActive }) =>
              cn(
                "flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
                isActive
                  ? "bg-accent text-accent-foreground font-medium"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
              )
            }
          >
            <Home className="h-4 w-4" />
            Anasayfa
          </NavLink>
          <div className="px-3 pt-4 pb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Kaynaklar
          </div>
          {resources.map((r) => (
            <NavLink
              key={r.id}
              to={`/a/${slug}/resources/${r.tableName}`}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
                  isActive
                    ? "bg-accent text-accent-foreground font-medium"
                    : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                )
              }
            >
              <Table2 className="h-4 w-4 shrink-0" />
              <span className="truncate">{r.label}</span>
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
          <div className="truncate px-3 text-xs text-muted-foreground">{auth?.email ?? "—"}</div>
          <Button variant="ghost" size="sm" onClick={onLogout} className="justify-start">
            <LogOut className="h-4 w-4" />
            Çıkış yap
          </Button>
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl px-6 py-6">{children}</div>
      </main>
    </div>
  );
};
