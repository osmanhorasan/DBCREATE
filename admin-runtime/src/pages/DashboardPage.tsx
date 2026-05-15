import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { fetchManifest } from "../lib/studioClient";
import { Shell } from "../components/Shell";
import { RequireAuth } from "../components/RequireAuth";

const DashboardInner = () => {
  const { slug = "" } = useParams<{ slug: string }>();
  const { data: manifest, isLoading, error } = useQuery({
    queryKey: ["manifest", slug],
    queryFn: () => fetchManifest(slug),
    enabled: Boolean(slug),
  });

  if (isLoading) return <div className="text-sm text-slate-500">Yukleniyor…</div>;
  if (error)
    return (
      <div className="text-sm rounded-md bg-red-50 border border-red-200 text-red-700 px-3 py-2">
        {error instanceof Error ? error.message : String(error)}
      </div>
    );
  if (!manifest) return null;

  const visibleResources = manifest.resources.filter((r) => r.visible);

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">{manifest.project.title}</h1>
        {manifest.project.description && (
          <p className="text-sm text-slate-600">{manifest.project.description}</p>
        )}
      </header>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleResources.map((r) => (
          <Link
            key={r.id}
            to={`/a/${slug}/resources/${r.tableName}`}
            className="block rounded-lg border border-slate-200 bg-white p-4 hover:shadow-sm hover:border-slate-300 transition"
          >
            <div className="text-sm font-medium text-slate-700">{r.label}</div>
            <div className="text-xs text-slate-500">
              {r.columns.length} kolon · {r.fieldOverrides.length} ozellestirme
            </div>
          </Link>
        ))}
        {visibleResources.length === 0 && (
          <div className="text-sm text-slate-500">
            Henuz gorunur kaynak yok. Studio'dan admin paneline kaynak ekleyin
            veya gorunur isaretleyin.
          </div>
        )}
      </section>
    </div>
  );
};

export const DashboardPage = () => (
  <RequireAuth>
    <Shell>
      <DashboardInner />
    </Shell>
  </RequireAuth>
);
