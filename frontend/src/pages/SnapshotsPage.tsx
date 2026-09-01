import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  ArrowLeft,
  Camera,
  Copy,
  Download,
  GitCompareArrows,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type {
  Dialect,
  Snapshot,
  SnapshotDiffResult,
  SnapshotTableDiff,
} from "@dbcreate/client";
import { useT } from "@/i18n/useT";
import { useAskConfirm } from "@/components/ui/confirm-dialog";
import { useFormatDate } from "@/i18n/format";

export function SnapshotsPage() {
  const { projectId = "" } = useParams<{ projectId: string }>();
  const api = useApi();
  const qc = useQueryClient();
  const nav = useNavigate();
  const t = useT();
  const ask = useAskConfirm();
  const formatDate = useFormatDate();
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [restoreTarget, setRestoreTarget] = useState<Snapshot | null>(null);
  const [restoreNewName, setRestoreNewName] = useState("");
  const [diffTarget, setDiffTarget] = useState<Snapshot | null>(null);

  const snapsQ = useQuery({
    queryKey: ["snapshots", projectId],
    queryFn: () => api.snapshots.list(projectId),
  });

  const createMut = useMutation({
    mutationFn: (n: string) => api.snapshots.create(projectId, n),
    onSuccess: () => {
      setCreateOpen(false);
      setName("");
      qc.invalidateQueries({ queryKey: ["snapshots", projectId] });
      toast.success(t("snapshots.toast.created"));
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : t("snapshots.toast.createError")),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => api.snapshots.delete(projectId, id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["snapshots", projectId] });
      toast.success(t("snapshots.toast.deleted"));
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : t("snapshots.toast.deleteError")),
  });

  const restoreMut = useMutation({
    mutationFn: (input: { snapshotId: string; newName?: string }) =>
      api.snapshots.restore(projectId, input.snapshotId, input.newName),
    onSuccess: (data) => {
      setRestoreTarget(null);
      setRestoreNewName("");
      qc.invalidateQueries({ queryKey: ["projects"] });
      toast.success(t("snapshots.toast.restored", { name: data.name }));
      nav(`/projects/${data.projectId}`);
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : t("snapshots.toast.restoreError")),
  });

  return (
    <div className="p-6">
      <Link
        to={`/projects/${projectId}`}
        className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3 w-3" />
        {t("snapshots.back")}
      </Link>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">{t("snapshots.title")}</h2>
          <p className="text-xs text-muted-foreground">{t("snapshots.subtitle")}</p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Camera className="h-4 w-4" />
          {t("snapshots.take")}
        </Button>
      </div>

      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-muted/30 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-2 text-left">{t("snapshots.table.name")}</th>
              <th className="px-4 py-2 text-left">{t("snapshots.table.created")}</th>
              <th className="px-4 py-2 text-right"></th>
            </tr>
          </thead>
          <tbody>
            {snapsQ.data?.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-8 text-center text-muted-foreground">
                  {t("snapshots.table.empty")}
                </td>
              </tr>
            )}
            {snapsQ.data?.map((s) => (
              <tr key={s.id} className="border-b border-border last:border-0">
                <td className="px-4 py-2 font-medium">{s.name}</td>
                <td className="px-4 py-2 text-xs">{formatDate(s.createdAt)}</td>
                <td className="px-4 py-2 text-right">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDiffTarget(s)}
                  >
                    <GitCompareArrows className="h-3.5 w-3.5" />
                    {t("snapshots.row.diff")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setRestoreTarget(s);
                      setRestoreNewName("");
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t("snapshots.row.restore")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      ask({
                        title: t("common.delete"),
                        description: t("snapshots.row.deleteConfirm"),
                        onConfirm: () => delMut.mutate(s.id),
                      });
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen} title={t("snapshots.create.title")}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) createMut.mutate(name.trim());
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label>{t("snapshots.create.label")}</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("snapshots.create.placeholder")}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={createMut.isPending}>
              {t("snapshots.create.submit")}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={!!restoreTarget}
        onOpenChange={(open) => {
          if (!open) {
            setRestoreTarget(null);
            setRestoreNewName("");
          }
        }}
        title={t("snapshots.restore.title")}
        description={
          restoreTarget
            ? t("snapshots.restore.description", { name: restoreTarget.name })
            : undefined
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!restoreTarget) return;
            const trimmed = restoreNewName.trim();
            restoreMut.mutate({
              snapshotId: restoreTarget.id,
              newName: trimmed.length > 0 ? trimmed : undefined,
            });
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label>{t("snapshots.restore.newNameLabel")}</Label>
            <Input
              autoFocus
              value={restoreNewName}
              onChange={(e) => setRestoreNewName(e.target.value)}
              placeholder={t("snapshots.restore.newNamePlaceholder")}
            />
          </div>
          {restoreMut.error && (
            <div className="text-sm text-destructive">
              {(restoreMut.error as Error).message}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setRestoreTarget(null);
                setRestoreNewName("");
              }}
            >
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={restoreMut.isPending}>
              {restoreMut.isPending
                ? t("snapshots.restore.submitting")
                : t("snapshots.restore.submit")}
            </Button>
          </div>
        </form>
      </Dialog>

      <SnapshotDiffDialog
        open={!!diffTarget}
        snapshot={diffTarget}
        snapshots={snapsQ.data ?? []}
        onClose={() => setDiffTarget(null)}
      />
    </div>
  );
}

function SnapshotDiffDialog({
  open,
  snapshot,
  snapshots,
  onClose,
}: {
  open: boolean;
  snapshot: Snapshot | null;
  snapshots: Snapshot[];
  onClose: () => void;
}) {
  const t = useT();
  const api = useApi();
  const [compareTo, setCompareTo] = useState<string>("current");
  const [dialect, setDialect] = useState<Dialect>("sqlite");

  const otherSnapshots = snapshots.filter((s) => s.id !== snapshot?.id);

  const diffQ = useQuery({
    queryKey: [
      "snapshot-diff",
      snapshot?.id,
      compareTo,
      dialect,
    ],
    queryFn: () =>
      api.snapshots.diff(snapshot!.projectId, snapshot!.id, {
        compareTo,
        dialect,
      }),
    enabled: open && !!snapshot,
  });

  const data = diffQ.data;
  const sql = data?.migration.sql ?? "";

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(sql);
      toast.success(t("snapshots.diff.copied"));
    } catch {
      toast.error(t("snapshots.diff.copyError"));
    }
  };

  const onDownload = () => {
    const blob = new Blob([sql], { type: "text/sql" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `migration_${snapshot?.name ?? "snapshot"}_${dialect}.sql`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={t("snapshots.diff.title")}
      description={
        snapshot
          ? t("snapshots.diff.description", { name: snapshot.name })
          : undefined
      }
      className="max-w-4xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="flex items-center gap-2">
            <Label className="text-xs">{t("snapshots.diff.compareTo")}</Label>
            <Select
              value={compareTo}
              onChange={(e) => setCompareTo(e.target.value)}
              className="h-8 w-auto text-xs"
            >
              <option value="current">
                {t("snapshots.diff.compareTo.current")}
              </option>
              {otherSnapshots.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </span>
          <span className="flex items-center gap-2">
            <Label className="text-xs">{t("snapshots.diff.dialect")}</Label>
            <Select
              value={dialect}
              onChange={(e) => setDialect(e.target.value as Dialect)}
              className="h-8 w-auto text-xs"
            >
              <option value="sqlite">SQLite</option>
              <option value="postgres">PostgreSQL</option>
              <option value="mysql">MySQL</option>
            </Select>
          </span>
        </div>

        {diffQ.isLoading && (
          <div className="text-sm text-muted-foreground">
            {t("snapshots.diff.loading")}
          </div>
        )}
        {diffQ.error && (
          <div className="rounded-md border border-destructive bg-destructive/10 p-3 text-sm text-destructive">
            {(diffQ.error as Error).message ?? t("snapshots.diff.error")}
          </div>
        )}

        {data && (
          <DiffContents data={data} onCopy={onCopy} onDownload={onDownload} />
        )}
      </div>
    </Dialog>
  );
}

function DiffContents({
  data,
  onCopy,
  onDownload,
}: {
  data: SnapshotDiffResult;
  onCopy: () => void;
  onDownload: () => void;
}) {
  const t = useT();
  const formatDate = useFormatDate();
  const tableDiffs = data.diff.tables;
  const relationDiffs = data.diff.relations;
  const isEmpty = tableDiffs.length === 0 && relationDiffs.length === 0;

  const sourceLabel = (
    src: SnapshotDiffResult["from"] | SnapshotDiffResult["to"],
  ) =>
    src.kind === "current"
      ? t("snapshots.diff.compareTo.current")
      : `${src.name} (${formatDate(src.createdAt)})`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>
          <strong className="font-medium text-foreground">
            {t("snapshots.diff.from")}
          </strong>{" "}
          {sourceLabel(data.from)}
        </span>
        <span>
          <strong className="font-medium text-foreground">
            {t("snapshots.diff.to")}
          </strong>{" "}
          {sourceLabel(data.to)}
        </span>
      </div>

      {isEmpty && (
        <div className="rounded-md border border-border bg-muted/20 p-4 text-sm text-muted-foreground">
          {t("snapshots.diff.empty")}
        </div>
      )}

      {tableDiffs.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-sm font-semibold">
            {t("snapshots.diff.section.tables")}
          </h4>
          <ul className="space-y-2 text-sm">
            {tableDiffs.map((td, i) => (
              <TableDiffItem key={i} diff={td} />
            ))}
          </ul>
        </section>
      )}

      {relationDiffs.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-sm font-semibold">
            {t("snapshots.diff.section.relations")}
          </h4>
          <ul className="space-y-1 text-sm">
            {relationDiffs.map((rd, i) => (
              <li key={i} className="flex items-center gap-2 font-mono text-xs">
                <KindBadge kind={rd.kind} />
                {rd.relation.sourceTable}.{rd.relation.sourceColumn}
                {" → "}
                {rd.relation.targetTable}.{rd.relation.targetColumn}
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.migration.warnings.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-sm font-semibold">
            {t("snapshots.diff.warnings")}
          </h4>
          <ul className="space-y-1 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
            {data.migration.warnings.map((w, i) => (
              <li key={i}>• {w}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold">
            {t("snapshots.diff.section.migration")}
          </h4>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onCopy}>
              <Copy className="h-3.5 w-3.5" />
              {t("snapshots.diff.copy")}
            </Button>
            <Button type="button" size="sm" onClick={onDownload}>
              <Download className="h-3.5 w-3.5" />
              {t("snapshots.diff.download")}
            </Button>
          </div>
        </div>
        <pre className="max-h-72 overflow-auto rounded-md border border-border bg-muted/20 p-3 font-mono text-xs">
          {data.migration.sql}
        </pre>
      </section>
    </div>
  );
}

function TableDiffItem({ diff }: { diff: SnapshotTableDiff }) {
  const t = useT();
  if (diff.kind === "added" || diff.kind === "removed") {
    return (
      <li className="flex items-center gap-2 font-mono text-xs">
        <KindBadge kind={diff.kind} />
        {diff.table.name}
      </li>
    );
  }
  return (
    <li className="rounded-md border border-border p-3">
      <div className="flex items-center gap-2 font-mono text-xs">
        <KindBadge kind="changed" />
        {diff.table.name}
      </div>
      {diff.columns.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs">
          {diff.columns.map((c, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2">
              <KindBadge kind={c.kind} />
              <span className="font-mono">{c.column.name}</span>
              <span className="text-muted-foreground">
                {c.kind === "added" || c.kind === "removed"
                  ? `(${c.column.type}${c.column.nullable ? "?" : ""})`
                  : c.changes
                      .map(
                        (ch) =>
                          `${ch.field}: ${formatVal(ch.before)} → ${formatVal(ch.after)}`,
                      )
                      .join(", ")}
              </span>
            </li>
          ))}
        </ul>
      )}
      {diff.indexes.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs">
          {diff.indexes.map((idx, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2">
              <KindBadge kind={idx.kind} />
              <span className="font-mono">{idx.index.name}</span>
              <span className="text-muted-foreground">
                {idx.kind === "changed"
                  ? `(${idx.previousColumnNames.join(", ")}) → (${idx.columnNames.join(", ")})`
                  : `(${idx.columnNames.join(", ")})`}
                {idx.index.isUnique ? " UNIQUE" : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
      {diff.columns.length === 0 && diff.indexes.length === 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          {t("snapshots.diff.empty")}
        </p>
      )}
    </li>
  );
}

function KindBadge({ kind }: { kind: "added" | "removed" | "changed" }) {
  const t = useT();
  const cls =
    kind === "added"
      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
      : kind === "removed"
        ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
        : "bg-amber-500/15 text-amber-700 dark:text-amber-300";
  const label =
    kind === "added"
      ? t("snapshots.diff.kind.added")
      : kind === "removed"
        ? t("snapshots.diff.kind.removed")
        : t("snapshots.diff.kind.changed");
  return (
    <span className={`rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wide ${cls}`}>
      {label}
    </span>
  );
}

function formatVal(v: unknown): string {
  if (v === null) return "NULL";
  if (v === undefined) return "—";
  if (typeof v === "boolean") return v ? "true" : "false";
  return String(v);
}
