import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { useApi } from "@/lib/api";
import { toastApiError } from "@/lib/apiError";
import { isFirstHourRowsDone } from "@/lib/firstHour";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog, useAskConfirm } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Plus,
  Table2,
  Trash2,
  Columns3,
  ArrowLeft,
  Camera,
  Download,
  Database,
  Gauge,
  Link2,
  Pencil,
  GripVertical,
  Search,
  X,
  BookmarkPlus,
  LibraryBig,
  Globe2,
  Braces,
  LayoutDashboard,
  Webhook,
  Eye,
  Plug,
  Users,
  Puzzle,
  ChevronDown,
  ChevronRight,
  Check,
} from "lucide-react";
import { toast } from "sonner";
import { useT } from "@/i18n/useT";
import type { MessageKey } from "@/i18n/messages";
import { TableListSkeleton, DataTableSkeleton } from "@/components/skeletons";
import { Textarea } from "@/components/ui/textarea";
import type {
  CanonicalType,
  Column,
  Index,
  Table,
} from "@dbcreate/client";

const COLUMN_TYPES: CanonicalType[] = [
  "string",
  "text",
  "uuid",
  "int",
  "bigint",
  "decimal",
  "bool",
  "date",
  "datetime",
  "json",
  "media",
];

export function ProjectDetailPage() {
  const { projectId = "" } = useParams<{ projectId: string }>();
  const api = useApi();
  const qc = useQueryClient();
  const t = useT();
  const [createTblOpen, setCreateTblOpen] = useState(false);
  const [newTableName, setNewTableName] = useState("");
  const [renameProjectOpen, setRenameProjectOpen] = useState(false);
  const [projectNameDraft, setProjectNameDraft] = useState("");
  const [activeTableId, setActiveTableId] = useState<string | null>(null);
  const [tableSearch, setTableSearch] = useState("");
  const [userTemplatesOpen, setUserTemplatesOpen] = useState(false);
  const [openAddColOnce, setOpenAddColOnce] = useState(false);
  const [advancedNavOpen, setAdvancedNavOpen] = useState(false);
  const [pendingDeleteTable, setPendingDeleteTable] = useState<Table | null>(null);
  const [firstHourDismissed, setFirstHourDismissed] = useState(
    () =>
      typeof localStorage !== "undefined" &&
      localStorage.getItem(`dbcreate.firstHour.dismissed.${projectId}`) === "1",
  );
  const [dismissedForProject, setDismissedForProject] = useState(projectId);
  if (dismissedForProject !== projectId) {
    setDismissedForProject(projectId);
    setFirstHourDismissed(
      typeof localStorage !== "undefined" &&
        localStorage.getItem(`dbcreate.firstHour.dismissed.${projectId}`) === "1",
    );
  }

  const projectQ = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => api.projects.get(projectId),
    enabled: !!projectId,
  });

  const tablesQ = useQuery({
    queryKey: ["tables", projectId],
    queryFn: () => api.tables.list(projectId),
    enabled: !!projectId,
  });

  const fallbackTableId = tablesQ.data?.[0]?.id ?? null;
  const resolvedTableId = activeTableId ?? fallbackTableId;

  const columnsQ = useQuery({
    queryKey: ["columns", projectId, resolvedTableId],
    queryFn: () => api.columns.list(projectId, resolvedTableId!),
    enabled: !!resolvedTableId,
  });

  const restQ = useQuery({
    queryKey: ["rest-api", projectId],
    queryFn: () => api.restApi.get(projectId),
    enabled: !!projectId,
  });

  const adminQ = useQuery({
    queryKey: ["adminPanel", projectId, "config"],
    queryFn: () => api.adminPanel.get(projectId),
    enabled: !!projectId,
  });

  const rowsVisited = isFirstHourRowsDone(projectId);

  const firstHourSteps = [
    {
      id: "table",
      done: (tablesQ.data?.length ?? 0) > 0,
      labelKey: "projectDetail.firstHour.table" as const,
    },
    {
      id: "column",
      done: (columnsQ.data?.length ?? 0) > 0,
      labelKey: "projectDetail.firstHour.column" as const,
    },
    { id: "rows", done: rowsVisited, labelKey: "projectDetail.firstHour.rows" as const },
    { id: "rest", done: Boolean(restQ.data?.enabled), labelKey: "projectDetail.firstHour.rest" as const },
  ];
  const firstHourComplete = firstHourSteps.every((s) => s.done);
  const showFirstHour = !firstHourDismissed && !firstHourComplete;

  const dismissFirstHour = () => {
    try {
      localStorage.setItem(`dbcreate.firstHour.dismissed.${projectId}`, "1");
    } catch {
      // ignore
    }
    setFirstHourDismissed(true);
  };

  const navLinkClass =
    "flex items-center gap-2 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground";

  const filteredTables = useMemo(() => {
    if (!tablesQ.data) return [] as Table[];
    const q = tableSearch.trim().toLowerCase();
    if (!q) return tablesQ.data;
    return tablesQ.data.filter((t) => t.name.toLowerCase().includes(q));
  }, [tablesQ.data, tableSearch]);

  const createTable = useMutation({
    mutationFn: (name: string) => api.tables.create(projectId, { name }),
    onSuccess: (table) => {
      setCreateTblOpen(false);
      setNewTableName("");
      setActiveTableId(table.id);
      setOpenAddColOnce(true);
      qc.invalidateQueries({ queryKey: ["tables", projectId] });
    },
  });

  const deleteTable = useMutation({
    mutationFn: (id: string) => api.tables.delete(projectId, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tables", projectId] }),
  });

  const renameProject = useMutation({
    mutationFn: (name: string) => api.projects.rename(projectId, name),
    onSuccess: () => {
      setRenameProjectOpen(false);
      qc.invalidateQueries({ queryKey: ["project", projectId] });
      qc.invalidateQueries({ queryKey: ["projects"] });
      toast.success(t("projects.rename.success"));
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : t("projects.rename.error")),
  });

  return (
    <div className="flex h-full">
      <div className="w-72 border-r border-border bg-card p-4">
        <Link
          to="/projects"
          className="mb-4 flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {t("projectDetail.back")}
        </Link>
        <div className="mb-2 flex items-center gap-2 px-1 text-base font-semibold">
          <Database className="h-4 w-4 text-primary" />
          <span className="min-w-0 flex-1 truncate">{projectQ.data?.name ?? "..."}</span>
          <Button
            size="icon"
            variant="ghost"
            onClick={() => {
              setProjectNameDraft(projectQ.data?.name ?? "");
              setRenameProjectOpen(true);
            }}
            title={t("projectDetail.editProject")}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
        </div>
        <div className="mb-3 flex flex-col gap-2 px-1">
          <div>
            <div className="mb-0.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {t("projectDetail.nav.group.schema")}
            </div>
            <Link to={`/projects/${projectId}/snapshots`} className={navLinkClass}>
              <Camera className="h-3.5 w-3.5" />
              {t("projectDetail.nav.snapshots")}
            </Link>
            <Link to={`/projects/${projectId}/relations`} className={navLinkClass}>
              <Link2 className="h-3.5 w-3.5" />
              {t("projectDetail.nav.relations")}
            </Link>
            <Link to={`/projects/${projectId}/export`} className={navLinkClass}>
              <Download className="h-3.5 w-3.5" />
              {t("projectDetail.nav.export")}
            </Link>
          </div>
          <div>
            <div className="mb-0.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {t("projectDetail.nav.group.publish")}
            </div>
            <Link to={`/projects/${projectId}/rest-api`} className={navLinkClass}>
              <Globe2 className="h-3.5 w-3.5" />
              <span className="flex-1">{t("restApi.nav")}</span>
              {restQ.data && (
                <span className="text-[10px] text-muted-foreground">
                  {restQ.data.enabled
                    ? t("restApi.status.enabled")
                    : t("restApi.status.disabled")}
                </span>
              )}
            </Link>
            <Link to={`/projects/${projectId}/graphql`} className={navLinkClass}>
              <Braces className="h-3.5 w-3.5" />
              <span className="flex-1">{t("graphql.nav")}</span>
            </Link>
            <Link to={`/projects/${projectId}/admin-panel`} className={navLinkClass}>
              <LayoutDashboard className="h-3.5 w-3.5" />
              <span className="flex-1">{t("adminPanel.nav")}</span>
              {adminQ.data && (
                <span className="text-[10px] text-muted-foreground">
                  {adminQ.data.enabled
                    ? t("adminPanel.status.enabled")
                    : t("adminPanel.status.disabled")}
                </span>
              )}
            </Link>
          </div>
          <div>
            <button
              type="button"
              onClick={() => setAdvancedNavOpen((v) => !v)}
              className={`${navLinkClass} w-full`}
            >
              {advancedNavOpen ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              {t("projectDetail.nav.group.advanced")}
            </button>
            {advancedNavOpen && (
              <div className="ml-1">
                <Link to={`/projects/${projectId}/webhooks`} className={navLinkClass}>
                  <Webhook className="h-3.5 w-3.5" />
                  {t("webhooks.nav")}
                </Link>
                <Link to={`/projects/${projectId}/views`} className={navLinkClass}>
                  <Eye className="h-3.5 w-3.5" />
                  {t("views.nav")}
                </Link>
                <Link to={`/projects/${projectId}/external`} className={navLinkClass}>
                  <Plug className="h-3.5 w-3.5" />
                  {t("external.nav")}
                </Link>
                <Link to={`/projects/${projectId}/members`} className={navLinkClass}>
                  <Users className="h-3.5 w-3.5" />
                  {t("members.nav")}
                </Link>
                <Link to={`/projects/${projectId}/plugins`} className={navLinkClass}>
                  <Puzzle className="h-3.5 w-3.5" />
                  {t("plugins.nav")}
                </Link>
              </div>
            )}
          </div>
        </div>
        <div className="mb-2 flex items-center justify-between px-1">
          <span className="text-xs uppercase tracking-wide text-muted-foreground">
            {t("projectDetail.tablesHeading")}
            {tablesQ.data && tablesQ.data.length > 0 && (
              <span className="ml-1 normal-case tracking-normal">
                ({tableSearch.trim()
                  ? `${filteredTables.length}/${tablesQ.data.length}`
                  : tablesQ.data.length})
              </span>
            )}
          </span>
          <div className="flex items-center gap-1">
            <Button
              size="icon"
              variant="ghost"
              onClick={() => setUserTemplatesOpen(true)}
              title={t("projectDetail.tablesHeading.fromTemplate")}
            >
              <LibraryBig className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              onClick={() => setCreateTblOpen(true)}
              title={t("projectDetail.createTable.title")}
              aria-label={t("projectDetail.createTable.title")}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {tablesQ.data && tablesQ.data.length > 0 && (
          <div className="relative mb-2 px-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              placeholder={t("projectDetail.search.placeholder")}
              className="h-8 pl-8 pr-8 text-sm"
            />
            {tableSearch.length > 0 && (
              <button
                type="button"
                onClick={() => setTableSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:bg-accent"
                title={t("projectDetail.search.clear")}
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        )}

        <div className="flex flex-col gap-1">
          {tablesQ.isLoading && (
            <div className="px-1">
              <TableListSkeleton count={5} />
            </div>
          )}
          {tablesQ.data && tablesQ.data.length > 0 && filteredTables.length === 0 && (
            <div className="rounded-md border border-dashed border-border px-2 py-3 text-center text-xs text-muted-foreground">
              {t("projectDetail.search.empty")}
            </div>
          )}
          {filteredTables.map((tbl: Table) => (
            <button
              key={tbl.id}
              onClick={() => setActiveTableId(tbl.id)}
              className={`group flex items-center justify-between rounded-md px-2 py-1.5 text-left text-sm transition ${
                resolvedTableId === tbl.id
                  ? "bg-accent font-medium"
                  : "hover:bg-accent"
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Table2 className="h-3.5 w-3.5" />
                {tbl.name}
              </span>
              <span
                role="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPendingDeleteTable(tbl);
                }}
                className="rounded p-1 opacity-0 transition group-hover:opacity-100 hover:bg-destructive/20"
              >
                <Trash2 className="h-3 w-3 text-muted-foreground" />
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-auto p-6">
        {showFirstHour && (
          <Card className="mb-4 p-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-medium">{t("projectDetail.firstHour.title")}</p>
              <Button variant="ghost" size="sm" onClick={dismissFirstHour}>
                {t("projectDetail.firstHour.dismiss")}
              </Button>
            </div>
            <ul className="space-y-1.5">
              {firstHourSteps.map((step) => {
                const label = (
                  <span className={step.done ? "text-muted-foreground line-through" : ""}>
                    {t(step.labelKey)}
                  </span>
                );
                let action: ReactNode = label;
                if (!step.done) {
                  if (step.id === "table") {
                    action = (
                      <button type="button" className="text-left hover:underline" onClick={() => setCreateTblOpen(true)}>
                        {label}
                      </button>
                    );
                  } else if (step.id === "column" && resolvedTableId) {
                    action = (
                      <button type="button" className="text-left hover:underline" onClick={() => setOpenAddColOnce(true)}>
                        {label}
                      </button>
                    );
                  } else if (step.id === "rows" && resolvedTableId) {
                    action = (
                      <Link
                        to={`/projects/${projectId}/tables/${resolvedTableId}/rows`}
                        className="hover:underline"
                      >
                        {label}
                      </Link>
                    );
                  } else if (step.id === "rest") {
                    action = (
                      <Link to={`/projects/${projectId}/rest-api`} className="hover:underline">
                        {label}
                      </Link>
                    );
                  }
                }
                return (
                  <li key={step.id} className="flex items-center gap-2 text-sm">
                    <Check
                      className={
                        step.done
                          ? "h-3.5 w-3.5 text-primary"
                          : "h-3.5 w-3.5 text-muted-foreground/40"
                      }
                    />
                    {action}
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
        {!resolvedTableId && (
          <Card className="flex flex-col items-center gap-3 p-12 text-center">
            <Table2 className="h-10 w-10 text-muted-foreground" />
            <p className="font-medium">{t("projectDetail.emptyState")}</p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => setCreateTblOpen(true)}>
                <Plus className="h-4 w-4" />
                {t("projectDetail.emptyCreateTable")}
              </Button>
              <Button variant="outline" onClick={() => setUserTemplatesOpen(true)}>
                <LibraryBig className="h-4 w-4" />
                {t("projectDetail.emptyFromTemplate")}
              </Button>
            </div>
          </Card>
        )}

        {resolvedTableId && (
          <TableEditor
            projectId={projectId}
            tableId={resolvedTableId}
            openAddColumn={openAddColOnce}
            onAddColumnConsumed={() => setOpenAddColOnce(false)}
          />
        )}
      </div>

      <Dialog
        open={createTblOpen}
        onOpenChange={setCreateTblOpen}
        title={t("projectDetail.createTable.title")}
        description={t("projectDetail.createTable.description")}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (newTableName.trim()) createTable.mutate(newTableName.trim());
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label>{t("projectDetail.createTable.label")}</Label>
            <Input
              autoFocus
              value={newTableName}
              onChange={(e) => setNewTableName(e.target.value)}
              placeholder={t("projectDetail.createTable.placeholder")}
            />
          </div>
          {createTable.error && (
            <div className="text-sm text-destructive">
              {(createTable.error as Error).message}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setCreateTblOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={createTable.isPending}>
              {t("common.create")}
            </Button>
          </div>
        </form>
      </Dialog>

      <RenameDialog
        open={renameProjectOpen}
        title={t("projectDetail.renameProject.title")}
        label={t("projects.create.nameLabel")}
        value={projectNameDraft}
        onValueChange={setProjectNameDraft}
        submitting={renameProject.isPending}
        error={renameProject.error instanceof Error ? renameProject.error.message : null}
        onClose={() => setRenameProjectOpen(false)}
        onSubmit={() => {
          const nextName = projectNameDraft.trim();
          if (nextName && nextName !== projectQ.data?.name) renameProject.mutate(nextName);
          else setRenameProjectOpen(false);
        }}
      />

      <ApplyUserTemplateDialog
        key={String(userTemplatesOpen)}
        open={userTemplatesOpen}
        projectId={projectId}
        onClose={() => setUserTemplatesOpen(false)}
        onApplied={(tableId) => {
          setUserTemplatesOpen(false);
          setActiveTableId(tableId);
        }}
      />

      <ConfirmDialog
        open={!!pendingDeleteTable}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteTable(null);
        }}
        title={t("projectDetail.tablesHeading")}
        description={
          pendingDeleteTable
            ? t("projectDetail.deleteTableConfirm", { name: pendingDeleteTable.name })
            : undefined
        }
        onConfirm={() => {
          if (pendingDeleteTable) deleteTable.mutate(pendingDeleteTable.id);
          setPendingDeleteTable(null);
        }}
      />
    </div>
  );
}

function ApplyUserTemplateDialog({
  open,
  projectId,
  onClose,
  onApplied,
}: {
  open: boolean;
  projectId: string;
  onClose: () => void;
  onApplied: (tableId: string) => void;
}) {
  const t = useT();
  const ask = useAskConfirm();
  const api = useApi();
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState("");

  const templatesQ = useQuery({
    queryKey: ["userTemplates"],
    queryFn: () => api.userTemplates.list(),
    enabled: open,
  });

  const firstTemplateId = templatesQ.data?.[0]?.id ?? null;
  const resolvedId = selectedId ?? firstTemplateId;

  const selected = templatesQ.data?.find((t) => t.id === resolvedId) ?? null;

  const applyMut = useMutation({
    mutationFn: (input: { templateId: string; name: string }) =>
      api.userTemplates.applyToProject(projectId, input.templateId, input.name),
    onSuccess: (data, vars) => {
      qc.invalidateQueries({ queryKey: ["tables", projectId] });
      const template = templatesQ.data?.find((t) => t.id === vars.templateId);
      toast.success(
        t("projectDetail.userTemplates.applySuccess", {
          name: data.name,
          template: template?.name ?? "",
        }),
      );
      onApplied(data.tableId);
    },
    onError: (err) =>
      toast.error(
        err instanceof Error
          ? err.message
          : t("projectDetail.userTemplates.applyError"),
      ),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => api.userTemplates.delete(id),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ["userTemplates"] });
      if (selectedId === id) setSelectedId(null);
      toast.success(t("projectDetail.userTemplates.deleted"));
    },
    onError: (err) =>
      toast.error(
        err instanceof Error
          ? err.message
          : t("projectDetail.userTemplates.deleteError"),
      ),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={t("projectDetail.userTemplates.applyTitle")}
      description={t("projectDetail.userTemplates.applyDescription")}
      className="max-w-2xl"
    >
      <div className="space-y-4">
        {templatesQ.data && templatesQ.data.length === 0 && (
          <div className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            {t("projectDetail.userTemplates.applyEmpty")}
          </div>
        )}

        {templatesQ.data && templatesQ.data.length > 0 && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {templatesQ.data.map((tpl) => {
              const active = tpl.id === resolvedId;
              return (
                <div
                  key={tpl.id}
                  className={`group flex items-start justify-between rounded-md border p-3 text-left text-sm transition ${
                    active
                      ? "border-primary bg-accent"
                      : "hover:bg-accent"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(tpl.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-2 font-medium">
                      <LibraryBig className="h-3.5 w-3.5" />
                      <span className="truncate">{tpl.name}</span>
                    </div>
                    {tpl.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        {tpl.description}
                      </p>
                    )}
                    <div className="mt-2 flex gap-3 text-[11px] text-muted-foreground">
                      <span>
                        {t("projectDetail.userTemplates.columnCount", {
                          count: tpl.schema.columns.length,
                        })}
                      </span>
                      <span>
                        {t("projectDetail.userTemplates.indexCount", {
                          count: tpl.schema.indexes.length,
                        })}
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      ask({
                        title: t("common.delete"),
                        description: t("projectDetail.userTemplates.deleteConfirm", {
                          name: tpl.name,
                        }),
                        onConfirm: () => deleteMut.mutate(tpl.id),
                      });
                    }}
                    className="rounded p-1 opacity-0 transition group-hover:opacity-100 hover:bg-destructive/20"
                    title={t("common.delete")}
                  >
                    <Trash2 className="h-3 w-3 text-muted-foreground" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {selected && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = name.trim();
              if (trimmed) applyMut.mutate({ templateId: selected.id, name: trimmed });
            }}
            className="space-y-3 rounded-md border p-3"
          >
            <div className="space-y-2">
              <Label>{t("projectDetail.userTemplates.applyTableName")}</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={selected.name.toLowerCase()}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>
                {t("common.cancel")}
              </Button>
              <Button
                type="submit"
                disabled={applyMut.isPending || name.trim().length === 0}
              >
                {t("projectDetail.userTemplates.applySubmit")}
              </Button>
            </div>
          </form>
        )}
      </div>
    </Dialog>
  );
}

function TableEditor({
  projectId,
  tableId,
  openAddColumn,
  onAddColumnConsumed,
}: {
  projectId: string;
  tableId: string;
  openAddColumn?: boolean;
  onAddColumnConsumed?: () => void;
}) {
  const api = useApi();
  const qc = useQueryClient();
  const t = useT();
  const ask = useAskConfirm();
  const [addColOpen, setAddColOpen] = useState(false);
  const [addIndexOpen, setAddIndexOpen] = useState(false);
  const [editingColumn, setEditingColumn] = useState<Column | null>(null);
  const [renameTableOpen, setRenameTableOpen] = useState(false);
  const [tableNameDraft, setTableNameDraft] = useState("");
  const [draggedColumnId, setDraggedColumnId] = useState<string | null>(null);
  const [saveTplOpen, setSaveTplOpen] = useState(false);
  const [colForm, setColForm] = useState({
    name: "",
    type: "string" as CanonicalType,
    nullable: true,
    isPrimary: false,
    isUnique: false,
  });
  const [indexForm, setIndexForm] = useState({
    name: "",
    columnIds: [] as string[],
    isUnique: false,
  });

  const tableQ = useQuery({
    queryKey: ["table", projectId, tableId],
    queryFn: () => api.tables.get(projectId, tableId),
  });
  const columnsQ = useQuery({
    queryKey: ["columns", projectId, tableId],
    queryFn: () => api.columns.list(projectId, tableId),
  });
  const indexesQ = useQuery({
    queryKey: ["indexes", projectId, tableId],
    queryFn: () => api.indexes.list(projectId, tableId),
  });

  const renameTable = useMutation({
    mutationFn: (name: string) => api.tables.rename(projectId, tableId, name),
    onSuccess: () => {
      setRenameTableOpen(false);
      qc.invalidateQueries({ queryKey: ["table", projectId, tableId] });
      qc.invalidateQueries({ queryKey: ["tables", projectId] });
      toast.success(t("projectDetail.renameTable.success"));
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : t("projectDetail.renameTable.error"),
      ),
  });

  const addCol = useMutation({
    mutationFn: () =>
      api.columns.create(projectId, tableId, {
        name: colForm.name,
        type: colForm.type,
        nullable: colForm.nullable,
        isPrimary: colForm.isPrimary,
        isUnique: colForm.isUnique,
      }),
    onSuccess: () => {
      setAddColOpen(false);
      onAddColumnConsumed?.();
      setColForm({ name: "", type: "string", nullable: true, isPrimary: false, isUnique: false });
      qc.invalidateQueries({ queryKey: ["columns", projectId, tableId] });
      toast.success(t("projectDetail.columns.toast.added"));
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : t("projectDetail.columns.toast.addError"),
      ),
  });

  const delCol = useMutation({
    mutationFn: (columnId: string) => api.columns.delete(projectId, tableId, columnId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["columns", projectId, tableId] });
      qc.invalidateQueries({ queryKey: ["indexes", projectId, tableId] });
      toast.success(t("projectDetail.columns.toast.deleted"));
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : t("projectDetail.columns.toast.deleteError"),
      ),
  });

  const updateCol = useMutation({
    mutationFn: (input: {
      columnId: string;
      patch: Partial<{
        name: string;
        type: string;
        nullable: boolean;
        isPrimary: boolean;
        isUnique: boolean;
        defaultValue: string | null;
        sortOrder: number;
      }>;
    }) => api.columns.update(projectId, tableId, input.columnId, input.patch),
    onSuccess: async (_data, input) => {
      setEditingColumn(null);
      qc.invalidateQueries({ queryKey: ["columns", projectId, tableId] });
      toast.success(t("projectDetail.columns.toast.updated"));
      if (input.patch.type || typeof input.patch.nullable === "boolean") {
        try {
          const cfg = await api.restApi.get(projectId);
          if (cfg.published && (cfg.schemaWarnings ?? []).length > 0) {
            toast.warning(t("projectDetail.columns.toast.sqliteRecreate"));
          }
        } catch {
          // rest-api config is optional here
        }
      }
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : t("projectDetail.columns.toast.updateError"),
      ),
  });

  const addIndex = useMutation({
    mutationFn: () =>
      api.indexes.create(projectId, tableId, {
        name: indexForm.name,
        columnIds: indexForm.columnIds,
        isUnique: indexForm.isUnique,
      }),
    onSuccess: () => {
      setAddIndexOpen(false);
      setIndexForm({ name: "", columnIds: [], isUnique: false });
      qc.invalidateQueries({ queryKey: ["indexes", projectId, tableId] });
      toast.success(t("projectDetail.indexes.toast.added"));
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : t("projectDetail.indexes.toast.addError"),
      ),
  });

  const delIndex = useMutation({
    mutationFn: (indexId: string) => api.indexes.delete(projectId, tableId, indexId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["indexes", projectId, tableId] });
      toast.success(t("projectDetail.indexes.toast.deleted"));
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : t("projectDetail.indexes.toast.deleteError"),
      ),
  });

  const columnNameById = new Map((columnsQ.data ?? []).map((column) => [column.id, column.name]));
  const sortedColumns = useMemo(
    () =>
      [...(columnsQ.data ?? [])].sort(
        (a, b) =>
          a.sortOrder - b.sortOrder ||
          a.name.localeCompare(b.name, "tr", { sensitivity: "base" }),
      ),
    [columnsQ.data],
  );

  const reorderColumns = useMutation({
    mutationFn: async (input: { draggedId: string; targetId: string }) => {
      if (input.draggedId === input.targetId) return;
      const from = sortedColumns.findIndex((column) => column.id === input.draggedId);
      const to = sortedColumns.findIndex((column) => column.id === input.targetId);
      if (from < 0 || to < 0) return;

      const next = [...sortedColumns];
      const [moved] = next.splice(from, 1);
      if (!moved) return;
      next.splice(to, 0, moved);

      await Promise.all(
        next.map((column, sortOrder) =>
          column.sortOrder === sortOrder
            ? Promise.resolve(column)
            : api.columns.update(projectId, tableId, column.id, { sortOrder }),
        ),
      );
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["columns", projectId, tableId] });
      toast.success(t("projectDetail.columns.toast.reordered"));
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : t("projectDetail.columns.toast.reorderError"),
      ),
    onSettled: () => setDraggedColumnId(null),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-semibold">{tableQ.data?.name}</h2>
            <Button
              size="icon"
              variant="ghost"
              onClick={() => {
                setTableNameDraft(tableQ.data?.name ?? "");
                setRenameTableOpen(true);
              }}
              title={t("projectDetail.editor.editTable")}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{t("projectDetail.editor.subtitle")}</p>
        </div>
        <div className="flex gap-2">
          <Link to={`/projects/${projectId}/tables/${tableId}/rows`}>
            <Button variant="outline">
              <Table2 className="h-4 w-4" />
              {t("projectDetail.editor.openRows")}
            </Button>
          </Link>
          <Button onClick={() => setAddColOpen(true)}>
            <Plus className="h-4 w-4" />
            {t("projectDetail.editor.addColumn")}
          </Button>
          <Button variant="outline" onClick={() => setAddIndexOpen(true)}>
            <Gauge className="h-4 w-4" />
            {t("projectDetail.editor.addIndex")}
          </Button>
          <Button
            variant="outline"
            onClick={() => setSaveTplOpen(true)}
            disabled={(columnsQ.data?.length ?? 0) === 0}
            title={t("projectDetail.editor.saveAsTemplate")}
          >
            <BookmarkPlus className="h-4 w-4" />
            {t("projectDetail.editor.saveAsTemplate")}
          </Button>
        </div>
      </div>

      {columnsQ.isLoading && <DataTableSkeleton rows={4} columns={6} />}

      {!columnsQ.isLoading && (
      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-muted/30 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="w-10 px-2 py-2 text-left"></th>
              <th className="px-4 py-2 text-left">{t("projectDetail.columns.headerName")}</th>
              <th className="px-4 py-2 text-left">{t("projectDetail.columns.headerType")}</th>
              <th className="px-4 py-2 text-left">
                {t("projectDetail.columns.headerNullable")}
              </th>
              <th className="px-4 py-2 text-left">{t("projectDetail.columns.headerPk")}</th>
              <th className="px-4 py-2 text-left">
                {t("projectDetail.columns.headerUnique")}
              </th>
              <th className="px-4 py-2 text-right"></th>
            </tr>
          </thead>
          <tbody>
            {columnsQ.data?.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  <Columns3 className="mx-auto mb-2 h-6 w-6" />
                  {t("projectDetail.columns.empty")}
                </td>
              </tr>
            )}
            {sortedColumns.map((c: Column) => (
              <tr
                key={c.id}
                draggable={!reorderColumns.isPending}
                onDragStart={(e) => {
                  setDraggedColumnId(c.id);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", c.id);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const draggedId = draggedColumnId ?? e.dataTransfer.getData("text/plain");
                  if (draggedId && draggedId !== c.id) {
                    reorderColumns.mutate({ draggedId, targetId: c.id });
                  }
                }}
                onDragEnd={() => setDraggedColumnId(null)}
                className={`border-b border-border transition-colors last:border-0 ${
                  draggedColumnId === c.id ? "bg-accent/50" : "hover:bg-muted/30"
                }`}
              >
                <td className="px-2 py-2 text-muted-foreground">
                  <GripVertical className="h-4 w-4 cursor-grab active:cursor-grabbing" />
                </td>
                <td className="px-4 py-2 font-medium">{c.name}</td>
                <td className="px-4 py-2">
                  <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                    {c.type}
                  </code>
                </td>
                <td className="px-4 py-2">{c.nullable ? t("common.yes") : t("common.no")}</td>
                <td className="px-4 py-2">{c.isPrimary ? t("common.yes") : t("common.no")}</td>
                <td className="px-4 py-2">{c.isUnique ? t("common.yes") : t("common.no")}</td>
                <td className="px-4 py-2 text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setEditingColumn(c)}
                    title={t("common.edit")}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      ask({
                        title: t("common.delete"),
                        description: t("projectDetail.columns.deleteConfirm", {
                          name: c.name,
                        }),
                        onConfirm: () => delCol.mutate(c.id),
                      });
                    }}
                    title={t("common.delete")}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      )}

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold">{t("projectDetail.indexes.heading")}</h3>
            <p className="text-xs text-muted-foreground">
              {t("projectDetail.indexes.description")}
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => setAddIndexOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            {t("projectDetail.editor.addIndex")}
          </Button>
        </div>
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-muted/30 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-2 text-left">{t("projectDetail.indexes.headerName")}</th>
              <th className="px-4 py-2 text-left">
                {t("projectDetail.indexes.headerColumns")}
              </th>
              <th className="px-4 py-2 text-left">
                {t("projectDetail.indexes.headerUnique")}
              </th>
              <th className="px-4 py-2 text-right"></th>
            </tr>
          </thead>
          <tbody>
            {indexesQ.data?.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                  {t("projectDetail.indexes.empty")}
                </td>
              </tr>
            )}
            {indexesQ.data?.map((idx: Index) => (
              <tr key={idx.id} className="border-b border-border last:border-0">
                <td className="px-4 py-2 font-medium">{idx.name}</td>
                <td className="px-4 py-2 text-xs">
                  {idx.columnIds.map((id) => columnNameById.get(id) ?? id).join(", ")}
                </td>
                <td className="px-4 py-2">{idx.isUnique ? t("common.yes") : t("common.no")}</td>
                <td className="px-4 py-2 text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      ask({
                        title: t("common.delete"),
                        description: t("projectDetail.indexes.deleteConfirm", {
                          name: idx.name,
                        }),
                        onConfirm: () => delIndex.mutate(idx.id),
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

      <Dialog
        open={addColOpen || Boolean(openAddColumn)}
        onOpenChange={(next) => {
          setAddColOpen(next);
          if (!next) onAddColumnConsumed?.();
        }}
        title={t("projectDetail.dialog.column.add")}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (colForm.name.trim()) addCol.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>{t("projectDetail.dialog.column.fields.name")}</Label>
              <Input
                autoFocus
                value={colForm.name}
                onChange={(e) => setColForm({ ...colForm, name: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("projectDetail.dialog.column.fields.type")}</Label>
              <Select
                value={colForm.type}
                onChange={(e) =>
                  setColForm({ ...colForm, type: e.target.value as CanonicalType })
                }
              >
                {COLUMN_TYPES.map((tp) => (
                  <option key={tp} value={tp}>
                    {tp}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="flex items-center justify-between gap-2 text-sm">
              <span>{t("projectDetail.dialog.column.fields.nullable")}</span>
              <Switch
                checked={colForm.nullable}
                onCheckedChange={(v) => setColForm({ ...colForm, nullable: v })}
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-sm">
              <span>{t("projectDetail.dialog.column.fields.primary")}</span>
              <Switch
                checked={colForm.isPrimary}
                onCheckedChange={(v) => setColForm({ ...colForm, isPrimary: v })}
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-sm">
              <span>{t("projectDetail.dialog.column.fields.unique")}</span>
              <Switch
                checked={colForm.isUnique}
                onCheckedChange={(v) => setColForm({ ...colForm, isUnique: v })}
              />
            </label>
          </div>
          {addCol.error && (
            <div className="text-sm text-destructive">
              {(addCol.error as Error).message}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setAddColOpen(false);
                onAddColumnConsumed?.();
              }}
            >
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={addCol.isPending}>
              {addCol.isPending ? t("common.adding") : t("common.add")}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={addIndexOpen}
        onOpenChange={setAddIndexOpen}
        title={t("projectDetail.dialog.index.add")}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (indexForm.name.trim() && indexForm.columnIds.length > 0) addIndex.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label>{t("projectDetail.dialog.index.fields.name")}</Label>
            <Input
              autoFocus
              value={indexForm.name}
              onChange={(e) => setIndexForm({ ...indexForm, name: e.target.value })}
              placeholder={t("projectDetail.dialog.index.fields.namePlaceholder")}
            />
          </div>
          <div className="space-y-2">
            <Label>{t("projectDetail.dialog.index.fields.columns")}</Label>
            <div className="grid max-h-48 grid-cols-2 gap-2 overflow-auto rounded-md border border-border p-3">
              {(columnsQ.data ?? []).map((column) => (
                <label key={column.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={indexForm.columnIds.includes(column.id)}
                    onChange={(e) => {
                      const columnIds = e.target.checked
                        ? [...indexForm.columnIds, column.id]
                        : indexForm.columnIds.filter((id) => id !== column.id);
                      setIndexForm({ ...indexForm, columnIds });
                    }}
                  />
                  {column.name}
                </label>
              ))}
            </div>
          </div>
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>{t("projectDetail.dialog.index.fields.unique")}</span>
            <Switch
              checked={indexForm.isUnique}
              onCheckedChange={(v) => setIndexForm({ ...indexForm, isUnique: v })}
            />
          </label>
          {addIndex.error && (
            <div className="text-sm text-destructive">
              {(addIndex.error as Error).message}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setAddIndexOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={
                addIndex.isPending ||
                !indexForm.name.trim() ||
                indexForm.columnIds.length === 0
              }
            >
              {addIndex.isPending ? t("common.adding") : t("common.add")}
            </Button>
          </div>
        </form>
      </Dialog>

      {editingColumn && (
        <EditColumnDialog
          column={editingColumn}
          projectId={projectId}
          tableId={tableId}
          onClose={() => setEditingColumn(null)}
          onSave={(patch) =>
            updateCol.mutateAsync({ columnId: editingColumn.id, patch })
          }
          submitting={updateCol.isPending}
          error={updateCol.error instanceof Error ? updateCol.error.message : null}
        />
      )}

      <RenameDialog
        open={renameTableOpen}
        title={t("projectDetail.renameTable.title")}
        label={t("projectDetail.renameTable.label")}
        value={tableNameDraft}
        onValueChange={setTableNameDraft}
        submitting={renameTable.isPending}
        error={renameTable.error instanceof Error ? renameTable.error.message : null}
        onClose={() => setRenameTableOpen(false)}
        onSubmit={() => {
          const nextName = tableNameDraft.trim();
          if (nextName && nextName !== tableQ.data?.name) renameTable.mutate(nextName);
          else setRenameTableOpen(false);
        }}
      />

      <SaveAsTemplateDialog
        key={String(saveTplOpen)}
        open={saveTplOpen}
        projectId={projectId}
        tableId={tableId}
        tableName={tableQ.data?.name ?? ""}
        onClose={() => setSaveTplOpen(false)}
      />
    </div>
  );
}

function SaveAsTemplateDialog({
  open,
  projectId,
  tableId,
  tableName,
  onClose,
}: {
  open: boolean;
  projectId: string;
  tableId: string;
  tableName: string;
  onClose: () => void;
}) {
  const t = useT();
  const api = useApi();
  const qc = useQueryClient();
  const [name, setName] = useState(() => tableName);
  const [description, setDescription] = useState("");

  const saveMut = useMutation({
    mutationFn: () =>
      api.userTemplates.create({
        name: name.trim(),
        description: description.trim() || null,
        sourceProjectId: projectId,
        sourceTableId: tableId,
      }),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["userTemplates"] });
      toast.success(
        t("projectDetail.userTemplates.saveSuccess", { name: data.name }),
      );
      onClose();
    },
    onError: (err) =>
      toast.error(
        err instanceof Error
          ? err.message
          : t("projectDetail.userTemplates.saveError"),
      ),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={t("projectDetail.userTemplates.saveTitle")}
      description={t("projectDetail.userTemplates.saveDescription", {
        name: tableName,
      })}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim().length > 0) saveMut.mutate();
        }}
        className="space-y-3"
      >
        <div className="space-y-2">
          <Label>{t("projectDetail.userTemplates.nameLabel")}</Label>
          <Input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label>{t("projectDetail.userTemplates.descriptionLabel")}</Label>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t(
              "projectDetail.userTemplates.descriptionPlaceholder",
            )}
            rows={3}
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            type="submit"
            disabled={saveMut.isPending || name.trim().length === 0}
          >
            <BookmarkPlus className="h-4 w-4" />
            {t("projectDetail.userTemplates.saveSubmit")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function RenameDialog({
  open,
  title,
  label,
  value,
  onValueChange,
  submitting,
  error,
  onClose,
  onSubmit,
}: {
  open: boolean;
  title: string;
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const t = useT();
  return (
    <Dialog open={open} onOpenChange={onClose} title={title}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="space-y-4"
      >
        <div className="space-y-2">
          <Label>{label}</Label>
          <Input
            autoFocus
            value={value}
            onChange={(e) => onValueChange(e.target.value)}
          />
        </div>
        {error && <div className="text-sm text-destructive">{error}</div>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={submitting || value.trim().length === 0}>
            {submitting ? t("common.saving") : t("common.save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function EditColumnDialog({
  column,
  onClose,
  onSave,
  submitting,
  error,
  projectId,
  tableId,
}: {
  column: Column;
  onClose: () => void;
  onSave: (patch: Partial<{
    name: string;
    type: string;
    nullable: boolean;
    isPrimary: boolean;
    isUnique: boolean;
    defaultValue: string | null;
    sortOrder: number;
  }>) => Promise<unknown>;
  submitting: boolean;
  error: string | null;
  projectId: string;
  tableId: string;
}) {
  const t = useT();
  const ask = useAskConfirm();
  const api = useApi();
  const qc = useQueryClient();
  const [form, setForm] = useState({
    name: column.name,
    type: column.type as CanonicalType | string,
    nullable: column.nullable,
    isPrimary: column.isPrimary,
    isUnique: column.isUnique,
    defaultValue: column.defaultValue ?? "",
    sortOrder: column.sortOrder,
  });

  const { data: validations } = useQuery({
    queryKey: ["validations", projectId, tableId, column.id],
    queryFn: () => api.validations.list(projectId, tableId, column.id),
  });
  const restQ = useQuery({
    queryKey: ["restApi", projectId, "config"],
    queryFn: () => api.restApi.get(projectId),
  });

  const addValidation = useMutation({
    mutationFn: (input: { ruleType: string; ruleValue: string; errorMessage?: string }) =>
      api.validations.create(projectId, tableId, column.id, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["validations", projectId, tableId, column.id] });
      toast.success(t("projectDetail.validation.toast.added"));
    },
    onError: (err) => toastApiError(err, t),
  });

  const deleteValidation = useMutation({
    mutationFn: (validationId: string) =>
      api.validations.delete(projectId, tableId, column.id, validationId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["validations", projectId, tableId, column.id] });
      toast.success(t("projectDetail.validation.toast.deleted"));
    },
    onError: (err) => toastApiError(err, t),
  });

  const [newRuleType, setNewRuleType] = useState("regex");
  const [newRuleValue, setNewRuleValue] = useState("");
  const [newRuleMessage, setNewRuleMessage] = useState("");

  const handleAddRule = () => {
    if (!newRuleValue.trim()) return;
    addValidation.mutate({
      ruleType: newRuleType,
      ruleValue: newRuleValue.trim(),
      errorMessage: newRuleMessage.trim() || undefined,
    });
    setNewRuleValue("");
    setNewRuleMessage("");
  };

  const RULE_TYPES = ["regex", "min", "max", "enum", "email", "url"];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const patch: Parameters<typeof onSave>[0] = {};
    if (form.name.trim() && form.name !== column.name) patch.name = form.name.trim();
    if (form.type !== column.type) patch.type = form.type;
    if (form.nullable !== column.nullable) patch.nullable = form.nullable;
    if (form.isPrimary !== column.isPrimary) patch.isPrimary = form.isPrimary;
    if (form.isUnique !== column.isUnique) patch.isUnique = form.isUnique;
    const trimmedDefault = form.defaultValue.trim();
    const initialDefault = column.defaultValue ?? "";
    if (trimmedDefault !== initialDefault) {
      patch.defaultValue = trimmedDefault === "" ? null : trimmedDefault;
    }
    if (form.sortOrder !== column.sortOrder) patch.sortOrder = form.sortOrder;
    if (Object.keys(patch).length === 0) {
      onClose();
      return;
    }
    await onSave(patch);
  };

  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={t("projectDetail.dialog.column.edit", { name: column.name })}
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label>{t("projectDetail.dialog.column.fields.name")}</Label>
            <Input
              autoFocus
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label>{t("projectDetail.dialog.column.fields.type")}</Label>
            <Select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
            >
              {COLUMN_TYPES.map((tp) => (
                <option key={tp} value={tp}>
                  {tp}
                </option>
              ))}
            </Select>
            {restQ.data?.published && (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                {t("projectDetail.dialog.column.sqliteRecreateHint")}
              </p>
            )}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>{t("projectDetail.dialog.column.fields.nullable")}</span>
            <Switch
              checked={form.nullable}
              onCheckedChange={(v) => setForm({ ...form, nullable: v })}
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>{t("projectDetail.dialog.column.fields.primary")}</span>
            <Switch
              checked={form.isPrimary}
              onCheckedChange={(v) => setForm({ ...form, isPrimary: v })}
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>{t("projectDetail.dialog.column.fields.unique")}</span>
            <Switch
              checked={form.isUnique}
              onCheckedChange={(v) => setForm({ ...form, isUnique: v })}
            />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label>{t("projectDetail.dialog.column.fields.default")}</Label>
            <Input
              value={form.defaultValue}
              onChange={(e) => setForm({ ...form, defaultValue: e.target.value })}
              placeholder={t("projectDetail.dialog.column.fields.defaultPlaceholder")}
            />
          </div>
          <div className="space-y-2">
            <Label>{t("projectDetail.dialog.column.fields.sortOrder")}</Label>
            <Input
              type="number"
              value={form.sortOrder}
              onChange={(e) =>
                setForm({ ...form, sortOrder: Number(e.target.value) || 0 })
              }
            />
          </div>
        </div>
        {error && <div className="text-sm text-destructive">{error}</div>}

        <details className="mt-4 border-t pt-3">
          <summary className="cursor-pointer text-sm font-medium">
            {t("projectDetail.validationRules")}
          </summary>
          <div className="mt-2 space-y-2">
            {!validations || validations.length === 0 ? (
              <p className="text-xs text-muted-foreground">{t("projectDetail.validation.empty")}</p>
            ) : (
              validations.map((v) => (
                <div key={v.id} className="flex items-center justify-between rounded border p-2 text-xs">
                  <span>
                    <strong>{v.ruleType}:</strong> {v.ruleValue}
                    {v.errorMessage && <span className="ml-1 text-muted-foreground">({v.errorMessage})</span>}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    disabled={deleteValidation.isPending}
                    onClick={() => {
                      ask({
                        title: t("common.delete"),
                        description: t("projectDetail.validation.deleteConfirm"),
                        onConfirm: () => deleteValidation.mutate(v.id),
                      });
                    }}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              ))
            )}
            <div className="flex flex-col gap-1.5 border-t pt-2">
              <div className="flex gap-1">
                <select
                  value={newRuleType}
                  onChange={(e) => setNewRuleType(e.target.value)}
                  className="rounded border bg-background px-1.5 py-1 text-xs"
                >
                  {RULE_TYPES.map((rt) => (
                    <option key={rt} value={rt}>
                      {t(`projectDetail.validation.ruleType.${rt}` as MessageKey)}
                    </option>
                  ))}
                </select>
                <input
                  value={newRuleValue}
                  onChange={(e) => setNewRuleValue(e.target.value)}
                  placeholder={t("projectDetail.validation.ruleValue")}
                  className="min-w-0 flex-1 rounded border bg-background px-1.5 py-1 text-xs"
                />
              </div>
              <div className="flex gap-1">
                <input
                  value={newRuleMessage}
                  onChange={(e) => setNewRuleMessage(e.target.value)}
                  placeholder={t("projectDetail.validation.errorMessage")}
                  className="min-w-0 flex-1 rounded border bg-background px-1.5 py-1 text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!newRuleValue.trim() || addValidation.isPending}
                  onClick={handleAddRule}
                >
                  {t("projectDetail.validation.add")}
                </Button>
              </div>
            </div>
          </div>
        </details>

        <div className="flex justify-end gap-2 pt-3">
          <Button type="button" variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? t("common.saving") : t("common.save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
