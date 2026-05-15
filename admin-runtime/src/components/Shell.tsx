import { Link, NavLink, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { fetchManifest } from "../lib/studioClient";
import { clearAuthState, getAuthState } from "../lib/auth";

export const Shell = ({ children }: { children: ReactNode }) => {
  const { slug = "" } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const auth = getAuthState(slug);

  const { data: manifest } = useQuery({
    queryKey: ["manifest", slug],
    queryFn: () => fetchManifest(slug),
    enabled: Boolean(slug),
  });

  const onLogout = () => {
    clearAuthState(slug);
    navigate(`/a/${slug}/login`, { replace: true });
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <aside className="w-64 border-r border-slate-200 bg-white flex flex-col">
        <div className="px-4 py-4 border-b border-slate-200">
          <Link to={`/a/${slug}`} className="block">
            <div className="text-base font-semibold leading-tight">
              {manifest?.project.title ?? "Admin"}
            </div>
            <div className="text-xs text-slate-500">/a/{slug}</div>
          </Link>
        </div>
        <nav className="flex-1 overflow-y-auto py-2">
          <NavLink
            to={`/a/${slug}`}
            end
            className={({ isActive }) =>
              `block px-4 py-2 text-sm ${
                isActive
                  ? "bg-slate-100 font-semibold text-slate-900"
                  : "text-slate-700 hover:bg-slate-50"
              }`
            }
          >
            Anasayfa
          </NavLink>
          <div className="px-4 pt-4 pb-1 text-xs font-medium uppercase text-slate-400">
            Kaynaklar
          </div>
          {manifest?.resources
            .filter((r) => r.visible)
            .map((r) => (
              <NavLink
                key={r.id}
                to={`/a/${slug}/resources/${r.tableName}`}
                className={({ isActive }) =>
                  `block px-4 py-2 text-sm ${
                    isActive
                      ? "bg-slate-100 font-semibold text-slate-900"
                      : "text-slate-700 hover:bg-slate-50"
                  }`
                }
              >
                {r.label}
              </NavLink>
            ))}
        </nav>
        <div className="border-t border-slate-200 p-4 text-sm">
          <div className="truncate text-slate-700">{auth?.email ?? "—"}</div>
          <button
            type="button"
            onClick={onLogout}
            className="mt-2 text-xs text-slate-500 hover:text-slate-900"
          >
            Cikis yap
          </button>
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl px-6 py-6">{children}</div>
      </main>
    </div>
  );
};
