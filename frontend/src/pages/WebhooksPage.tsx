import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useApi } from "@/lib/api";
import { useT } from "@/i18n/useT";
import { useAskConfirm } from "@/components/ui/confirm-dialog";
import { toastApiError } from "@/lib/apiError";
import { toast } from "sonner";
import type { Webhook, WebhookEvent } from "@dbcreate/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Plus, Trash2, Eye } from "lucide-react";

const ALL_EVENTS: WebhookEvent[] = ["create", "update", "delete"];

function WebhookDialog({
  open,
  onClose,
  initial,
  projectId,
}: {
  open: boolean;
  onClose: () => void;
  initial?: Webhook | null;
  projectId: string;
}) {
  const t = useT();
  const api = useApi();
  const queryClient = useQueryClient();
  const [name, setName] = useState(initial?.name ?? "");
  const [url, setUrl] = useState(initial?.url ?? "");
  const [events, setEvents] = useState<WebhookEvent[]>(initial?.events ?? ["create"]);
  const [secret, setSecret] = useState(initial?.secret ?? "");
  const [active, setActive] = useState(initial?.active ?? true);

  const createMutation = useMutation({
    mutationFn: (input: Parameters<typeof api.webhooks.create>[1]) =>
      api.webhooks.create(projectId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["webhooks", projectId] });
      toast.success(initial ? t("webhooks.toast.updated") : t("webhooks.toast.created"));
      onClose();
    },
    onError: (err) => toastApiError(err, t),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const input = { name, url, events, secret: secret || undefined, active };
    if (initial) {
      api.webhooks.update(projectId, initial.id, input).then(() => {
        queryClient.invalidateQueries({ queryKey: ["webhooks", projectId] });
        toast.success(t("webhooks.toast.updated"));
        onClose();
      }).catch((err) => toastApiError(err, t));
    } else {
      createMutation.mutate(input);
    }
  };

  if (!open) return null;

  const toggleEvent = (ev: WebhookEvent) => {
    setEvents((prev) =>
      prev.includes(ev) ? prev.filter((e) => e !== ev) : [...prev, ev],
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="w-full max-w-lg rounded-lg border bg-card p-6 shadow-lg" onClick={(e) => e.stopPropagation()}>
        <h2 className="mb-4 text-lg font-semibold">
          {initial ? t("webhooks.dialog.editTitle") : t("webhooks.dialog.title")}
        </h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="wh-name">{t("webhooks.dialog.name")}</Label>
            <Input id="wh-name" value={name} onChange={(e) => setName(e.target.value)} required
              placeholder={t("webhooks.dialog.namePlaceholder")} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="wh-url">{t("webhooks.dialog.url")}</Label>
            <Input id="wh-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} required
              placeholder={t("webhooks.dialog.urlPlaceholder")} />
          </div>
          <div className="space-y-1">
            <Label>{t("webhooks.dialog.events")}</Label>
            <div className="flex gap-4">
              {ALL_EVENTS.map((ev) => (
                <label key={ev} className="flex items-center gap-1 text-sm">
                  <input type="checkbox" checked={events.includes(ev)} onChange={() => toggleEvent(ev)} className="h-4 w-4" />
                  {ev}
                </label>
              ))}
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="wh-secret">{t("webhooks.dialog.secret")}</Label>
            <Input id="wh-secret" value={secret} onChange={(e) => setSecret(e.target.value)} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-4 w-4" />
            {t("webhooks.dialog.active")}
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? t("common.saving") : t("common.save")}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function WebhooksPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const t = useT();
  const ask = useAskConfirm();
  const api = useApi();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Webhook | null>(null);
  const [logsWebhookId, setLogsWebhookId] = useState<string | null>(null);

  const { data: webhooks, isLoading } = useQuery({
    queryKey: ["webhooks", projectId],
    queryFn: () => api.webhooks.list(projectId!),
    enabled: !!projectId,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.webhooks.delete(projectId!, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["webhooks", projectId] });
      toast.success(t("webhooks.toast.deleted"));
    },
    onError: (err) => toastApiError(err, t),
  });

  const { data: logsData } = useQuery({
    queryKey: ["webhook-logs", projectId, logsWebhookId],
    queryFn: () => api.webhooks.logs(projectId!, logsWebhookId!, { limit: 20 }),
    enabled: !!projectId && !!logsWebhookId,
  });

  return (
    <div className="flex h-full flex-col p-6">
      <div className="mb-4 flex items-center gap-2">
        <Link to={`/projects/${projectId}`} className="text-xs text-muted-foreground hover:underline">
          <ArrowLeft className="mr-1 inline h-3 w-3" />
          {t("webhooks.back")}
        </Link>
      </div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">{t("webhooks.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("webhooks.subtitle")}</p>
        </div>
        <Button onClick={() => { setEditing(null); setDialogOpen(true); }}>
          <Plus className="mr-1 h-4 w-4" /> {t("webhooks.create")}
        </Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
      ) : !webhooks?.length ? (
        <p className="text-sm text-muted-foreground">{t("webhooks.empty")}</p>
      ) : (
        <div className="space-y-3">
          {webhooks.map((wh) => (
            <Card key={wh.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-base">{wh.name}</CardTitle>
                    <Badge variant={wh.active ? "default" : "secondary"}>
                      {wh.active ? t("webhooks.table.active") : t("common.no")}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="sm" onClick={() => {
                      setEditing(wh);
                      setDialogOpen(true);
                    }}>
                      {t("common.edit")}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setLogsWebhookId(logsWebhookId === wh.id ? null : wh.id)}>
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => {
                      ask({
                        title: t("common.delete"),
                        description: t("webhooks.deleteConfirm", { name: wh.name }),
                        onConfirm: () => deleteMutation.mutate(wh.id),
                      });
                    }}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <CardDescription className="truncate">{wh.url}</CardDescription>
              </CardHeader>
              <CardContent className="pb-3">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>{wh.events.join(", ")}</span>
                  {wh.tableId && <Badge variant="outline" className="text-xs">{wh.tableId}</Badge>}
                </div>
                <div className="mt-2 space-y-1 text-xs">
                  {wh.failedDeliveries > 0 ? (
                    <p className="text-destructive">
                      {t("webhooks.failedDeliveries", { count: wh.failedDeliveries })}
                      {wh.lastError ||
                      (wh.lastStatusCode != null && wh.lastStatusCode >= 400)
                        ? ` — ${t("webhooks.lastError")}: ${
                            wh.lastError ?? `HTTP ${wh.lastStatusCode}`
                          }`
                        : ""}
                    </p>
                  ) : (
                    <p className="text-muted-foreground">{t("webhooks.noDeliveries")}</p>
                  )}
                  {wh.lastAttemptAt && (
                    <p className="text-muted-foreground">
                      {t("webhooks.lastAttempt", {
                        time: new Date(wh.lastAttemptAt).toLocaleString(),
                      })}
                    </p>
                  )}
                </div>

                {logsWebhookId === wh.id && logsData && (
                  <div className="mt-3 border-t pt-3">
                    <h4 className="mb-2 text-sm font-medium">{t("webhooks.logs.title")}</h4>
                    {logsData.logs.length === 0 ? (
                      <p className="text-xs text-muted-foreground">{t("webhooks.logs.empty")}</p>
                    ) : (
                      <div className="space-y-1">
                        {logsData.logs.map((log) => (
                          <div key={log.id} className="flex items-center gap-2 rounded border p-2 text-xs">
                            <Badge variant={log.status_code && log.status_code < 300 ? "default" : "destructive"}>
                              {log.status_code ?? t("webhooks.logs.error")}
                            </Badge>
                            <span>{log.event}</span>
                            <span className="text-muted-foreground">{new Date(log.created_at).toLocaleString()}</span>
                            {log.error && <span className="text-destructive">{log.error}</span>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {dialogOpen && (
        <WebhookDialog
          open={dialogOpen}
          onClose={() => { setDialogOpen(false); setEditing(null); }}
          initial={editing}
          projectId={projectId!}
        />
      )}
    </div>
  );
}
