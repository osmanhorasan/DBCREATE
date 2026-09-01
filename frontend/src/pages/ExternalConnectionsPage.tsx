import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useApi } from "@/lib/api";
import { useT } from "@/i18n/useT";
import { useAskConfirm } from "@/components/ui/confirm-dialog";
import { toastApiError } from "@/lib/apiError";
import { toast } from "sonner";
import type { ExternalConnection } from "@dbcreate/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Plus, Trash2, Wifi, Database, Import } from "lucide-react";

const DB_TYPE_NAMES: Record<string, string> = {
  postgresql: "PostgreSQL",
  mysql: "MySQL",
  sqlite: "SQLite",
};

function ConnectionDialog({
  open,
  onClose,
  initial,
  projectId,
}: {
  open: boolean;
  onClose: () => void;
  initial?: ExternalConnection | null;
  projectId: string;
}) {
  const t = useT();
  const api = useApi();
  const queryClient = useQueryClient();
  const [name, setName] = useState(initial?.name ?? "");
  const [dbType, setDbType] = useState(initial?.dbType ?? "postgresql");
  const [host, setHost] = useState(initial?.host ?? "");
  const [port, setPort] = useState(String(initial?.port ?? ""));
  const [database, setDatabase] = useState(initial?.database ?? "");
  const [username, setUsername] = useState(initial?.username ?? "");
  const [password, setPassword] = useState("");
  const [sslEnabled, setSslEnabled] = useState(initial?.sslEnabled ?? false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const input = {
      name,
      dbType,
      database,
      sslEnabled,
      ...(host.trim() ? { host: host.trim() } : {}),
      ...(port.trim() ? { port: Number(port) } : {}),
      ...(username.trim() ? { username: username.trim() } : {}),
      ...(password.trim() ? { password: password.trim() } : {}),
    };
    try {
      if (initial) {
        await api.external.update(projectId, initial.id, input);
        toast.success(t("external.toast.updated"));
      } else {
        await api.external.create(projectId, input);
        toast.success(t("external.toast.created"));
      }
      queryClient.invalidateQueries({ queryKey: ["external", projectId] });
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
          {initial ? t("external.dialog.editTitle") : t("external.dialog.title")}
        </h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="ec-name">{t("external.dialog.name")}</Label>
            <Input id="ec-name" value={name} onChange={(e) => setName(e.target.value)} required
              placeholder={t("external.dialog.namePlaceholder")} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="ec-dbtype">{t("external.dialog.dbType")}</Label>
            <select
              id="ec-dbtype"
              value={dbType}
              onChange={(e) => setDbType(e.target.value)}
              className="w-full rounded border bg-background px-2 py-1.5 text-sm"
            >
              {Object.entries(DB_TYPE_NAMES).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2 space-y-1">
              <Label htmlFor="ec-host">{t("external.dialog.host")}</Label>
              <Input id="ec-host" value={host} onChange={(e) => setHost(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ec-port">{t("external.dialog.port")}</Label>
              <Input id="ec-port" type="number" value={port} onChange={(e) => setPort(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="ec-db">{t("external.dialog.database")}</Label>
            <Input id="ec-db" value={database} onChange={(e) => setDatabase(e.target.value)} required />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="ec-user">{t("external.dialog.username")}</Label>
              <Input id="ec-user" value={username} onChange={(e) => setUsername(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ec-pass">{t("external.dialog.password")}</Label>
              <Input id="ec-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={sslEnabled} onChange={(e) => setSslEnabled(e.target.checked)} className="h-4 w-4" />
            {t("external.dialog.ssl")}
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
            <Button type="submit">{t("common.save")}</Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ExternalConnectionsPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const t = useT();
  const ask = useAskConfirm();
  const api = useApi();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ExternalConnection | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [introspectingId, setIntrospectingId] = useState<string | null>(null);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [selectedOverride, setSelectedOverride] = useState<string[] | null>(null);

  const { data: connections, isLoading } = useQuery({
    queryKey: ["external", projectId],
    queryFn: () => api.external.list(projectId!),
    enabled: !!projectId,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.external.delete(projectId!, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["external", projectId] });
      toast.success(t("external.toast.deleted"));
    },
    onError: (err) => toastApiError(err, t),
  });

  const { data: introspectData } = useQuery({
    queryKey: ["external-introspect", projectId, introspectingId],
    queryFn: () => api.external.introspect(projectId!, introspectingId!),
    enabled: !!projectId && !!introspectingId,
  });

  const selectedTables =
    selectedOverride ?? introspectData?.map((tbl) => tbl.name) ?? [];

  return (
    <div className="flex h-full flex-col p-6">
      <div className="mb-4 flex items-center gap-2">
        <Link to={`/projects/${projectId}`} className="text-xs text-muted-foreground hover:underline">
          <ArrowLeft className="mr-1 inline h-3 w-3" />
          {t("external.back")}
        </Link>
      </div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">{t("external.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("external.subtitle")}</p>
        </div>
        <Button onClick={() => { setEditing(null); setDialogOpen(true); }}>
          <Plus className="mr-1 h-4 w-4" /> {t("external.create")}
        </Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
      ) : !connections?.length ? (
        <p className="text-sm text-muted-foreground">{t("external.empty")}</p>
      ) : (
        <div className="space-y-3">
          {connections.map((conn) => (
            <Card key={conn.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Database className="h-4 w-4 text-muted-foreground" />
                    <CardTitle className="text-base">{conn.name}</CardTitle>
                    <Badge variant="outline">{DB_TYPE_NAMES[conn.dbType] ?? conn.dbType}</Badge>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={testingId === conn.id}
                      onClick={async () => {
                        setTestingId(conn.id);
                        try {
                          const res = await api.external.test(projectId!, conn.id);
                          toast.success(res.connected ? t("external.testSuccess") : t("external.testFail"));
                        } catch (err) { toastApiError(err, t); }
                        setTestingId(null);
                      }}
                    >
                      {testingId === conn.id ? t("external.testing") : <Wifi className="h-4 w-4" />}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => {
                      setSelectedOverride(null);
                      setIntrospectingId(introspectingId === conn.id ? null : conn.id);
                    }}>
                      <Database className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => {
                      setEditing(conn);
                      setDialogOpen(true);
                    }}>
                      {t("external.edit")}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => {
                      ask({
                        title: t("common.delete"),
                        description: t("external.deleteConfirm", { name: conn.name }),
                        onConfirm: () => deleteMutation.mutate(conn.id),
                      });
                    }}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <CardDescription>
                  {conn.host ? `${conn.host}:${conn.port ?? ""} / ` : ""}{conn.database}
                  {conn.username && ` (${conn.username})`}
                </CardDescription>
              </CardHeader>

              {introspectingId === conn.id && introspectData && (
                <CardContent className="border-t pt-3">
                  <h4 className="mb-2 text-sm font-medium">{t("external.introspect.title", { count: introspectData.length })}</h4>
                  <p className="mb-2 text-xs text-muted-foreground">{t("external.importHint")}</p>
                  <div className="mb-2 flex gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedOverride(null)}
                    >
                      {t("external.selectAll")}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedOverride([])}
                    >
                      {t("external.selectNone")}
                    </Button>
                  </div>
                  <div className="space-y-1">
                    {introspectData.map((tbl) => (
                      <label
                        key={tbl.name}
                        className="flex items-center justify-between gap-2 rounded border p-2 text-xs"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            className="h-4 w-4"
                            checked={selectedTables.includes(tbl.name)}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...selectedTables, tbl.name]
                                : selectedTables.filter((name) => name !== tbl.name);
                              setSelectedOverride(next);
                            }}
                          />
                          <span className="font-medium">{tbl.name}</span>
                        </span>
                        <span className="text-muted-foreground">{tbl.columns.length} kolon</span>
                      </label>
                    ))}
                  </div>
                  <Button
                    className="mt-2"
                    size="sm"
                    disabled={importingId === conn.id || selectedTables.length === 0}
                    onClick={async () => {
                      if (selectedTables.length === 0) {
                        toast.warning(t("external.importNoneSelected"));
                        return;
                      }
                      setImportingId(conn.id);
                      try {
                        const res = await api.external.importTables(
                          projectId!,
                          conn.id,
                          selectedTables,
                        );
                        if (res.ok) {
                          if (res.rowsImported > 0) {
                            toast.success(t("external.import.success", { tables: res.tablesImported, rows: res.rowsImported }));
                          } else if (res.tablesImported > 0) {
                            toast.warning(t("external.import.noRows", { tables: res.tablesImported }));
                          }
                          if (res.errors.length > 0) {
                            toast.error(t("external.import.partialErrors"), {
                              description: res.errors.slice(0, 8).join("\n"),
                              duration: 12_000,
                            });
                          }
                        } else {
                          toast.error(t("external.import.error"));
                          res.errors.forEach((e) => toast.error(e));
                        }
                        queryClient.invalidateQueries({ queryKey: ["tables", projectId] });
                      } catch (err) { toastApiError(err, t); }
                      setImportingId(null);
                    }}
                  >
                    <Import className="mr-1 h-4 w-4" />
                    {importingId === conn.id
                      ? t("external.importing")
                      : t("external.importSelectedCount", { count: selectedTables.length })}
                  </Button>
                </CardContent>
              )}
            </Card>
          ))}
        </div>
      )}

      {dialogOpen && (
        <ConnectionDialog
          open={dialogOpen}
          onClose={() => { setDialogOpen(false); setEditing(null); }}
          initial={editing}
          projectId={projectId!}
        />
      )}
    </div>
  );
}
