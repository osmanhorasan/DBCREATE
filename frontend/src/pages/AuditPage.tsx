import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/store/auth";
import type { AuditEntry } from "@dbcreate/client";
import { ChevronLeft, ChevronRight, Eye, Filter, X } from "lucide-react";

const PAGE_SIZE = 50;

type Filters = {
  action: string;
  resource: string;
  projectId: string;
};

const EMPTY_FILTERS: Filters = { action: "", resource: "", projectId: "" };

export function AuditPage() {
  const api = useApi();
  const user = useAuth((s) => s.user);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [draft, setDraft] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(0);
  const [detail, setDetail] = useState<AuditEntry | null>(null);

  const queryParams = useMemo(
    () => ({
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
      action: filters.action || undefined,
      resource: filters.resource || undefined,
      projectId: filters.projectId || undefined,
    }),
    [filters, page],
  );

  const auditQ = useQuery({
    queryKey: ["audit", queryParams],
    queryFn: () => api.audit.list(queryParams),
    enabled: !!user,
  });

  const total = auditQ.data?.meta.total ?? 0;
  const totalPages = total > 0 ? Math.ceil(total / PAGE_SIZE) : 1;
  const hasActiveFilters =
    filters.action.length > 0 || filters.resource.length > 0 || filters.projectId.length > 0;

  if (!user) {
    return (
      <div className="p-6">
        <Card className="p-6 text-sm text-muted-foreground">
          Audit log yalniz oturum acmis kullanicilar icin gosterilir.
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Audit log</h1>
          <p className="text-xs text-muted-foreground">
            {total} kayit, sayfa {page + 1} / {totalPages}
          </p>
        </div>
        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setFilters(EMPTY_FILTERS);
              setDraft(EMPTY_FILTERS);
              setPage(0);
            }}
          >
            <X className="h-4 w-4" />
            Filtreleri temizle
          </Button>
        )}
      </div>

      <Card className="mb-4 p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setFilters({
              action: draft.action.trim(),
              resource: draft.resource.trim(),
              projectId: draft.projectId.trim(),
            });
            setPage(0);
          }}
          className="grid grid-cols-1 gap-3 md:grid-cols-4"
        >
          <div className="space-y-1">
            <Label className="text-xs">Aksiyon</Label>
            <Input
              value={draft.action}
              onChange={(e) => setDraft((d) => ({ ...d, action: e.target.value }))}
              placeholder="ornek: row.create"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Kaynak</Label>
            <Input
              value={draft.resource}
              onChange={(e) => setDraft((d) => ({ ...d, resource: e.target.value }))}
              placeholder="ornek: rows / tables"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Proje ID</Label>
            <Input
              value={draft.projectId}
              onChange={(e) => setDraft((d) => ({ ...d, projectId: e.target.value }))}
              placeholder="UUID"
            />
          </div>
          <div className="flex items-end">
            <Button type="submit" className="w-full">
              <Filter className="h-4 w-4" />
              Filtrele
            </Button>
          </div>
        </form>
      </Card>

      {auditQ.error && (
        <Card className="mb-4 border-destructive p-4 text-sm text-destructive">
          {(auditQ.error as Error).message}
        </Card>
      )}

      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/30 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-2 text-left">Zaman</th>
              <th className="px-4 py-2 text-left">Aksiyon</th>
              <th className="px-4 py-2 text-left">Kaynak</th>
              <th className="px-4 py-2 text-left">Kaynak ID</th>
              <th className="px-4 py-2 text-left">Proje</th>
              <th className="px-4 py-2 text-left">IP</th>
              <th className="px-4 py-2 text-right"></th>
            </tr>
          </thead>
          <tbody>
            {auditQ.isLoading && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  Yukleniyor...
                </td>
              </tr>
            )}
            {!auditQ.isLoading && auditQ.data?.data.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  Kayit yok.
                </td>
              </tr>
            )}
            {auditQ.data?.data.map((a) => (
              <tr key={a.id} className="border-b last:border-0 hover:bg-muted/30">
                <td className="px-4 py-2 text-xs">{new Date(a.createdAt).toLocaleString()}</td>
                <td className="px-4 py-2">
                  <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{a.action}</code>
                </td>
                <td className="px-4 py-2 text-xs">{a.resource}</td>
                <td className="px-4 py-2 font-mono text-xs">{a.resourceId ?? "-"}</td>
                <td className="px-4 py-2 font-mono text-xs">{a.projectId ?? "-"}</td>
                <td className="px-4 py-2 text-xs">{a.ip ?? "-"}</td>
                <td className="px-4 py-2 text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setDetail(a)}
                    title="Detay"
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <div className="mt-4 flex items-center justify-end gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={page === 0 || auditQ.isLoading}
          onClick={() => setPage((p) => Math.max(0, p - 1))}
        >
          <ChevronLeft className="h-4 w-4" />
          Onceki
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={page + 1 >= totalPages || auditQ.isLoading}
          onClick={() => setPage((p) => p + 1)}
        >
          Sonraki
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      <Dialog
        open={!!detail}
        onOpenChange={(open) => !open && setDetail(null)}
        title={detail ? `${detail.action}` : ""}
        description={detail ? `${detail.resource} / ${new Date(detail.createdAt).toLocaleString()}` : undefined}
      >
        {detail && (
          <div className="space-y-3 text-sm">
            <DetailRow label="ID" value={detail.id} mono />
            <DetailRow label="Kullanici" value={detail.userId ?? "-"} mono />
            <DetailRow label="Proje" value={detail.projectId ?? "-"} mono />
            <DetailRow label="Kaynak ID" value={detail.resourceId ?? "-"} mono />
            <DetailRow label="IP" value={detail.ip ?? "-"} />
            <div>
              <div className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">
                Metadata
              </div>
              <pre className="max-h-72 overflow-auto rounded bg-muted/50 p-3 text-xs">
                {detail.metadata ? JSON.stringify(detail.metadata, null, 2) : "-"}
              </pre>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}

function DetailRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={`col-span-2 text-xs ${mono ? "font-mono break-all" : ""}`}>{value}</div>
    </div>
  );
}
