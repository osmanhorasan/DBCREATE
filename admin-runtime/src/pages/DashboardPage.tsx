import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Table2 } from "lucide-react";
import { fetchManifest } from "@/lib/studioClient";
import { Shell } from "@/components/Shell";
import { RequireAuth } from "@/components/RequireAuth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const DashboardInner = () => {
  const { slug = "" } = useParams<{ slug: string }>();
  const { data: manifest, isLoading, error } = useQuery({
    queryKey: ["manifest", slug],
    queryFn: () => fetchManifest(slug),
    enabled: Boolean(slug),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Yükleniyor…</p>;
  if (error) {
    return (
      <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
        {error instanceof Error ? error.message : String(error)}
      </div>
    );
  }
  if (!manifest) return null;

  const visibleResources = manifest.resources.filter((r) => r.visible);

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{manifest.project.title}</h1>
        <p className="text-sm text-muted-foreground">
          {manifest.project.description || "Kayıtları yönetmek için bir kaynak seçin."}
        </p>
      </header>

      {visibleResources.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Henüz kaynak yok</CardTitle>
            <CardDescription>
              Bu panelde görünecek tablo yok. Studio’dan Admin Paneli kaynaklarını görünür yapın.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleResources.map((r) => (
            <Link key={r.id} to={`/a/${slug}/resources/${r.tableName}`} className="group">
              <Card className="h-full transition-colors group-hover:border-primary/40">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Table2 className="h-4 w-4 text-muted-foreground" />
                    {r.label}
                  </CardTitle>
                  <CardDescription>Kayıtları görüntüle ve düzenle</CardDescription>
                </CardHeader>
                <CardContent>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                    Aç
                    <ArrowRight className="h-3 w-3" />
                  </span>
                </CardContent>
              </Card>
            </Link>
          ))}
        </section>
      )}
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
