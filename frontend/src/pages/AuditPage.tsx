import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/store/auth";
import type { AuditEntry } from "@dbcreate/client";
import { ChevronLeft, ChevronRight, Download, Eye, Filter, X } from "lucide-react";
import { toast } from "sonner";
import { useT } from "@/i18n/useT";
import { useFormatDate, useFormatNumber } from "@/i18n/format";
import { AuditStatsPanel } from "@/components/AuditStatsPanel";

const PAGE_SIZE = 50;
const CSV_EXPORT_PAGE_SIZE = 500;

type Filters = {
  action: string;
  resource: string;
  projectId: string;
};

const EMPTY_FILTERS: Filters = { action: "", resource: "", projectId: "" };

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text =
    typeof value === "object" ? JSON.stringify(value) : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

function downloadText(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function auditRowsToCsv(rows: AuditEntry[]): string {
  const headers = [
    "createdAt",
    "action",
    "resource",
    "resourceId",
    "projectId",
    "userId",
    "ip",
    "metadata",
  ];
  const lines = rows.map((row) =>
    [
      row.createdAt,
      row.action,
      row.resource,
      row.resourceId,
      row.projectId,
      row.userId,
      row.ip,
      row.metadata,
    ]
      .map(csvCell)
      .join(","),
  );
  return [`\uFEFF${headers.join(",")}`, ...lines].join("\r\n");
}

export function AuditPage() {
  const api = useApi();
  const user = useAuth((s) => s.user);
  const t = useT();
  const navigate = useNavigate();
  const formatDate = useFormatDate();
  const formatNumber = useFormatNumber();
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [draft, setDraft] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(0);
  const [detail, setDetail] = useState<AuditEntry | null>(null);
  const [exporting, setExporting] = useState(false);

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

  const exportCsv = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const allRows: AuditEntry[] = [];
      let offset = 0;
      let hasNext = true;
      while (hasNext) {
        const result = await api.audit.list({
          limit: CSV_EXPORT_PAGE_SIZE,
          offset,
          action: filters.action || undefined,
          resource: filters.resource || undefined,
          projectId: filters.projectId || undefined,
        });
        allRows.push(...result.data);
        hasNext = result.meta.hasNext;
        offset += CSV_EXPORT_PAGE_SIZE;
      }

      if (allRows.length === 0) {
        toast.info(t("audit.export.empty"));
        return;
      }

      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      downloadText(
        `audit-log-${stamp}.csv`,
        auditRowsToCsv(allRows),
        "text/csv;charset=utf-8",
      );
      toast.success(t("audit.export.success", { count: allRows.length }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("audit.export.error"));
    } finally {
      setExporting(false);
    }
  };

  if (!user) {
    return (
      <div className="p-6">
        <Card className="space-y-4 p-6">
          <p className="text-sm text-muted-foreground">{t("audit.requireAuth")}</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => navigate("/login")}>
              {t("audit.requireAuth.login")}
            </Button>
            <Button variant="outline" onClick={() => navigate("/register")}>
              {t("audit.requireAuth.register")}
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{t("audit.title")}</h1>
          <p className="text-xs text-muted-foreground">
            {t("audit.subtitle", {
              total: formatNumber(total),
              page: formatNumber(page + 1),
              totalPages: formatNumber(totalPages),
            })}
          </p>
        </div>
        <div className="flex items-center gap-2">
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
              {t("audit.filters.clear")}
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            disabled={auditQ.isLoading || exporting || total === 0}
            onClick={exportCsv}
            title={t("audit.export.title")}
          >
            <Download className="h-4 w-4" />
            {exporting ? t("audit.export.preparing") : t("audit.export.button")}
          </Button>
        </div>
      </div>

      <AuditStatsPanel windowDays={7} />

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
            <Label className="text-xs">{t("audit.filter.action")}</Label>
            <Input
              value={draft.action}
              onChange={(e) => setDraft((d) => ({ ...d, action: e.target.value }))}
              placeholder={t("audit.filter.actionPlaceholder")}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">{t("audit.filter.resource")}</Label>
            <Input
              value={draft.resource}
              onChange={(e) => setDraft((d) => ({ ...d, resource: e.target.value }))}
              placeholder={t("audit.filter.resourcePlaceholder")}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">{t("audit.filter.projectId")}</Label>
            <Input
              value={draft.projectId}
              onChange={(e) => setDraft((d) => ({ ...d, projectId: e.target.value }))}
              placeholder={t("audit.filter.projectIdPlaceholder")}
            />
          </div>
          <div className="flex items-end">
            <Button type="submit" className="w-full">
              <Filter className="h-4 w-4" />
              {t("audit.filter.submit")}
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
              <th className="px-4 py-2 text-left">{t("audit.table.time")}</th>
              <th className="px-4 py-2 text-left">{t("audit.table.action")}</th>
              <th className="px-4 py-2 text-left">{t("audit.table.resource")}</th>
              <th className="px-4 py-2 text-left">{t("audit.table.resourceId")}</th>
              <th className="px-4 py-2 text-left">{t("audit.table.project")}</th>
              <th className="px-4 py-2 text-left">{t("audit.table.ip")}</th>
              <th className="px-4 py-2 text-right"></th>
            </tr>
          </thead>
          <tbody>
            {auditQ.isLoading && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  {t("common.loading")}
                </td>
              </tr>
            )}
            {!auditQ.isLoading && auditQ.data?.data.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  {t("audit.table.empty")}
                </td>
              </tr>
            )}
            {auditQ.data?.data.map((a) => (
              <tr key={a.id} className="border-b last:border-0 hover:bg-muted/30">
                <td className="px-4 py-2 text-xs">{formatDate(a.createdAt)}</td>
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
                    title={t("audit.detail.title")}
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
          {t("common.previous")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={page + 1 >= totalPages || auditQ.isLoading}
          onClick={() => setPage((p) => p + 1)}
        >
          {t("common.next")}
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      <Dialog
        open={!!detail}
        onOpenChange={(open) => !open && setDetail(null)}
        title={detail ? `${detail.action}` : ""}
        description={detail ? `${detail.resource} / ${formatDate(detail.createdAt)}` : undefined}
      >
        {detail && (
          <div className="space-y-3 text-sm">
            <DetailRow label={t("audit.detail.id")} value={detail.id} mono />
            <DetailRow label={t("audit.detail.user")} value={detail.userId ?? "-"} mono />
            <DetailRow label={t("audit.detail.project")} value={detail.projectId ?? "-"} mono />
            <DetailRow
              label={t("audit.detail.resourceId")}
              value={detail.resourceId ?? "-"}
              mono
            />
            <DetailRow label={t("audit.detail.ip")} value={detail.ip ?? "-"} />
            <div>
              <div className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">
                {t("audit.detail.metadata")}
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
