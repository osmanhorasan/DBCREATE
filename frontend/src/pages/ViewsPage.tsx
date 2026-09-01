import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useApi } from "@/lib/api";
import { useT } from "@/i18n/useT";
import { useAskConfirm } from "@/components/ui/confirm-dialog";
import { toastApiError } from "@/lib/apiError";
import { toast } from "sonner";
import type { View } from "@dbcreate/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, Plus, Trash2, Play } from "lucide-react";

function ViewDialog({
  open,
  onClose,
  initial,
  projectId,
}: {
  open: boolean;
  onClose: () => void;
  initial?: View | null;
  projectId: string;
}) {
  const t = useT();
  const api = useApi();
  const queryClient = useQueryClient();
  const [name, setName] = useState(initial?.name ?? "");
  const [tableId, setTableId] = useState(initial?.tableId ?? "");
  const [filterJson, setFilterJson] = useState(initial?.filter ? JSON.stringify(initial.filter, null, 2) : "");
  const [sortJson, setSortJson] = useState(initial?.sort ? JSON.stringify(initial.sort, null, 2) : "");

  const { data: tables } = useQuery({
    queryKey: ["tables", projectId],
    queryFn: () => api.tables.list(projectId),
    enabled: open,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const filter = filterJson.trim() ? JSON.parse(filterJson) : undefined;
    const sort = sortJson.trim() ? JSON.parse(sortJson) : undefined;
    const input = { name, tableId: tableId || null, filter, sort };
    try {
      if (initial) {
        await api.views.update(projectId, initial.id, input);
        toast.success(t("views.toast.updated"));
      } else {
        await api.views.create(projectId, input);
        toast.success(t("views.toast.created"));
      }
      queryClient.invalidateQueries({ queryKey: ["views", projectId] });
      onClose();
    } catch (err) {
      toastApiError(err, t);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="w-full max-w-lg rounded-lg border bg-card p-6 shadow-lg" onClick={(e) => e.stopPropagation()}>
        <h2 className="mb-4 text-lg font-semibold">
          {initial ? t("views.dialog.editTitle") : t("views.dialog.title")}
        </h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="v-name">{t("views.dialog.name")}</Label>
            <Input id="v-name" value={name} onChange={(e) => setName(e.target.value)} required
              placeholder={t("views.dialog.namePlaceholder")} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="v-table">{t("views.dialog.table")}</Label>
            <Select id="v-table" value={tableId} onChange={(e) => setTableId(e.target.value)}>
              <option value="">{t("views.dialog.tableNone")}</option>
              {tables?.map((tbl) => (
                <option key={tbl.id} value={tbl.id}>{tbl.name}</option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="v-filter">{t("views.dialog.filter")}</Label>
            <textarea
              id="v-filter"
              value={filterJson}
              onChange={(e) => setFilterJson(e.target.value)}
              placeholder={t("views.dialog.filterPlaceholder")}
              className="min-h-[60px] w-full rounded border bg-background px-2 py-1 text-xs font-mono"
              rows={3}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="v-sort">{t("views.dialog.sort")}</Label>
            <textarea
              id="v-sort"
              value={sortJson}
              onChange={(e) => setSortJson(e.target.value)}
              placeholder={t("views.dialog.sortPlaceholder")}
              className="min-h-[40px] w-full rounded border bg-background px-2 py-1 text-xs font-mono"
              rows={2}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
            <Button type="submit">{t("common.save")}</Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ViewsPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const t = useT();
  const ask = useAskConfirm();
  const api = useApi();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<View | null>(null);
  const [executingView, setExecutingView] = useState<string | null>(null);

  const { data: views, isLoading } = useQuery({
    queryKey: ["views", projectId],
    queryFn: () => api.views.list(projectId!),
    enabled: !!projectId,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.views.delete(projectId!, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["views", projectId] });
      toast.success(t("views.toast.deleted"));
    },
    onError: (err) => toastApiError(err, t),
  });

  const { data: tables } = useQuery({
    queryKey: ["tables", projectId],
    queryFn: () => api.tables.list(projectId!),
    enabled: !!projectId,
  });

  const { data: results } = useQuery({
    queryKey: ["view-results", projectId, executingView],
    queryFn: () => api.views.rows(projectId!, executingView!, { limit: 20 }),
    enabled: !!projectId && !!executingView,
  });

  const tableMap = new Map(tables?.map((t) => [t.id, t.name]) ?? []);

  return (
    <div className="flex h-full flex-col p-6">
      <div className="mb-4 flex items-center gap-2">
        <Link to={`/projects/${projectId}`} className="text-xs text-muted-foreground hover:underline">
          <ArrowLeft className="mr-1 inline h-3 w-3" />
          {t("views.back")}
        </Link>
      </div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">{t("views.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("views.subtitle")}</p>
        </div>
        <Button onClick={() => { setEditing(null); setDialogOpen(true); }}>
          <Plus className="mr-1 h-4 w-4" /> {t("views.create")}
        </Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
      ) : !views?.length ? (
        <p className="text-sm text-muted-foreground">{t("views.empty")}</p>
      ) : (
        <div className="space-y-3">
          {views.map((view) => (
            <Card key={view.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{view.name}</CardTitle>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="sm" onClick={() => setExecutingView(executingView === view.id ? null : view.id)}>
                      <Play className="h-4 w-4" />
                    </Button>
                    {view.tableId && (
                      <Link
                        to={`/projects/${projectId}/tables/${view.tableId}/rows?view=${view.id}`}
                      >
                        <Button variant="ghost" size="sm">
                          {t("views.openInRows")}
                        </Button>
                      </Link>
                    )}
                    <Button variant="ghost" size="sm" onClick={() => {
                      setEditing(view);
                      setDialogOpen(true);
                    }}>
                      {t("views.edit")}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => {
                      ask({
                        title: t("common.delete"),
                        description: t("views.deleteConfirm", { name: view.name }),
                        onConfirm: () => deleteMutation.mutate(view.id),
                      });
                    }}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <CardDescription>
                  {view.tableId ? tableMap.get(view.tableId) ?? view.tableId : "—"}
                </CardDescription>
              </CardHeader>

              {executingView === view.id && results && (
                <CardContent className="border-t pt-3">
                  <h4 className="mb-2 text-sm font-medium">{t("views.results.title", { name: view.name })}</h4>
                  {results.data.length === 0 ? (
                    <p className="text-xs text-muted-foreground">{t("rows.noRows")}</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b text-left text-muted-foreground">
                            {Object.keys(results.data[0]).map((col) => (
                              <th key={col} className="px-2 py-1 font-medium">{col}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {results.data.map((row, i) => (
                            <tr key={i} className="border-b last:border-0">
                              {Object.values(row).map((val, j) => (
                                <td key={j} className="px-2 py-1">{val == null ? "NULL" : String(val)}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">{t("views.results.count", { total: results.meta.total })}</p>
                </CardContent>
              )}
            </Card>
          ))}
        </div>
      )}

      {dialogOpen && (
        <ViewDialog
          open={dialogOpen}
          onClose={() => { setDialogOpen(false); setEditing(null); }}
          initial={editing}
          projectId={projectId!}
        />
      )}
    </div>
  );
}
