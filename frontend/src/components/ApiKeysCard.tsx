import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Plus, Trash2, Copy, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { useApi } from "@/lib/api";
import { useT } from "@/i18n/useT";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog } from "@/components/ui/dialog";
import { useAskConfirm } from "@/components/ui/confirm-dialog";
import type { ApiKeySummary } from "@dbcreate/client";

export function ApiKeysCard() {
  const api = useApi();
  const t = useT();
  const ask = useAskConfirm();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [revealKey, setRevealKey] = useState<{ raw: string; name: string } | null>(null);

  const keysQ = useQuery({
    queryKey: ["api-keys"],
    queryFn: () => api.apiKeys.list(),
  });

  const createMut = useMutation({
    mutationFn: (input: string) => api.apiKeys.create(input),
    onSuccess: (data) => {
      setRevealKey({ raw: data.rawKey, name: data.name });
      setName("");
      qc.invalidateQueries({ queryKey: ["api-keys"] });
      toast.success(t("settings.apiKeys.successCreated"));
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t("settings.apiKeys.errorCreate"));
    },
  });

  const revokeMut = useMutation({
    mutationFn: (keyId: string) => api.apiKeys.revoke(keyId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["api-keys"] });
      toast.success(t("settings.apiKeys.successRevoked"));
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t("settings.apiKeys.errorRevoke"));
    },
  });

  const onCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("settings.apiKeys.copied"));
    } catch {
      toast.error(t("settings.docs.copyError"));
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length === 0) return;
    createMut.mutate(trimmed);
  };

  const onRevoke = (key: ApiKeySummary) => {
    if (key.revokedAt) return;
    ask({
      title: t("common.delete"),
      description: t("settings.apiKeys.confirmRevoke"),
      onConfirm: () => revokeMut.mutate(key.id),
    });
  };

  const keys = keysQ.data ?? [];

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="h-4 w-4" />
          {t("settings.apiKeys.title")}
        </CardTitle>
        <CardDescription>{t("settings.apiKeys.description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1">
            <Label>{t("settings.apiKeys.nameLabel")}</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("settings.apiKeys.namePlaceholder")}
              disabled={createMut.isPending}
              maxLength={64}
            />
          </div>
          <Button type="submit" disabled={createMut.isPending || name.trim().length === 0}>
            <Plus className="h-4 w-4" />
            {createMut.isPending ? t("settings.apiKeys.creating") : t("settings.apiKeys.create")}
          </Button>
        </form>

        <div className="rounded-md border">
          {keysQ.isLoading ? (
            <div className="p-4 text-sm text-muted-foreground">{t("common.loading")}</div>
          ) : keys.length === 0 ? (
            <div className="p-4 text-sm text-muted-foreground">
              {t("settings.apiKeys.empty")}
            </div>
          ) : (
            <ul className="divide-y">
              {keys.map((key) => (
                <ApiKeyRow
                  key={key.id}
                  apiKey={key}
                  isRevoking={revokeMut.isPending && revokeMut.variables === key.id}
                  onRevoke={() => onRevoke(key)}
                  onCopyPrefix={() => onCopy(key.prefix)}
                />
              ))}
            </ul>
          )}
        </div>
      </CardContent>

      <Dialog
        open={revealKey !== null}
        onOpenChange={(open) => {
          if (!open) setRevealKey(null);
        }}
        title={revealKey?.name}
      >
        {revealKey && (
          <div className="space-y-4">
            <div className="flex items-start gap-2 rounded-md border border-amber-500/50 bg-amber-500/10 p-3 text-sm">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{t("settings.apiKeys.warning")}</span>
            </div>
            <div className="space-y-2">
              <Label>{t("settings.api.apiKey")}</Label>
              <div className="flex gap-2">
                <Input
                  value={revealKey.raw}
                  readOnly
                  className="font-mono text-xs"
                  onFocus={(e) => e.currentTarget.select()}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onCopy(revealKey.raw)}
                  title={t("settings.apiKeys.copy")}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="flex justify-end">
              <Button onClick={() => setRevealKey(null)}>
                {t("settings.apiKeys.close")}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </Card>
  );
}

function ApiKeyRow({
  apiKey,
  isRevoking,
  onRevoke,
  onCopyPrefix,
}: {
  apiKey: ApiKeySummary;
  isRevoking: boolean;
  onRevoke: () => void;
  onCopyPrefix: () => void;
}) {
  const t = useT();
  const revoked = apiKey.revokedAt !== null;

  return (
    <li className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-medium">{apiKey.name}</span>
          <span
            className={
              revoked
                ? "rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground"
                : "rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-emerald-700 dark:text-emerald-300"
            }
          >
            {revoked ? t("settings.apiKeys.revoked") : t("settings.apiKeys.active")}
          </span>
        </div>
        <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
          <button
            type="button"
            className="font-mono hover:text-foreground"
            onClick={onCopyPrefix}
            title={t("settings.apiKeys.copy")}
          >
            {apiKey.prefix}_…
          </button>
          <span>•</span>
          <span>
            {t("settings.apiKeys.created")}: {formatDate(apiKey.createdAt)}
          </span>
          <span>•</span>
          <span>
            {t("settings.apiKeys.lastUsed")}:{" "}
            {apiKey.lastUsedAt ? formatDate(apiKey.lastUsedAt) : t("settings.apiKeys.never")}
          </span>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {!revoked && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRevoke}
            disabled={isRevoking}
            className="text-destructive hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" />
            {isRevoking ? t("settings.apiKeys.revoking") : t("settings.apiKeys.revoke")}
          </Button>
        )}
      </div>
    </li>
  );
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}
