import { useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Folder,
  Hammer,
  Power,
  PowerOff,
  RefreshCw,
  Save,
  Trash2,
} from "lucide-react";
import type {
  AdminFieldOverride,
  AdminFieldOverrideInputType,
  AdminResource,
} from "@dbcreate/client";
import { useApi } from "@/lib/api";
import { useSettings } from "@/store/settings";
import { cn } from "@/lib/utils";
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
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { useT } from "@/i18n/useT";
import { RuntimeHealthBanner } from "@/components/RuntimeHealthBanner";
import { useAskConfirm } from "@/components/ui/confirm-dialog";

const INPUT_TYPES: AdminFieldOverrideInputType[] = [
  "text",
  "textarea",
  "number",
  "boolean",
  "date",
  "datetime",
  "select",
  "relation",
  "json",
  "password",
  "email",
  "url",
  "media",
];

const deriveAdminBase = (studioBaseUrl: string): string => {
  const fallback = "http://127.0.0.1:3200";
  try {
    const u = new URL(studioBaseUrl);
    u.port = "3200";
    return u.toString().replace(/\/$/, "");
  } catch {
    return fallback;
  }
};

function FieldMessage({
  tone = "hint",
  children,
}: {
  tone?: "hint" | "error";
  children: ReactNode;
}) {
  return (
    <p
      className={cn(
        "mt-1 text-xs",
        tone === "error" ? "text-destructive" : "text-muted-foreground",
      )}
    >
      {children}
    </p>
  );
}

export function AdminPanelPage() {
  const { projectId = "" } = useParams<{ projectId: string }>();
  const api = useApi();
  const qc = useQueryClient();
  const t = useT();
  const ask = useAskConfirm();
  const baseUrl = useSettings((s) => s.baseUrl);
  const adminBase = useMemo(() => deriveAdminBase(baseUrl), [baseUrl]);

  const configQ = useQuery({
    queryKey: ["adminPanel", projectId, "config"],
    queryFn: () => api.adminPanel.get(projectId),
  });

  const resourcesQ = useQuery({
    queryKey: ["adminPanel", projectId, "resources"],
    queryFn: () => api.adminPanel.listResources(projectId),
    enabled: !!configQ.data,
  });

  const tablesQ = useQuery({
    queryKey: ["tables", projectId],
    queryFn: () => api.tables.list(projectId),
    enabled: !!configQ.data,
  });

  const [configDirty, setConfigDirty] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [slugDraft, setSlugDraft] = useState("");
  const [descDraft, setDescDraft] = useState("");
  const title = configDirty ? titleDraft : configQ.data?.title ?? "";
  const slug = configDirty ? slugDraft : configQ.data?.slug ?? "";
  const description = configDirty ? descDraft : configQ.data?.description ?? "";

  const handleConfigChange = (field: "title" | "slug" | "description", value: string) => {
    if (!configDirty) setConfigDirty(true);
    if (field === "title") setTitleDraft(value);
    else if (field === "slug") setSlugDraft(value);
    else setDescDraft(value);
  };

  const saveConfig = useMutation({
    mutationFn: (patch: {
      enabled?: boolean;
      title?: string;
      slug?: string;
      description?: string | null;
    }) => api.adminPanel.update(projectId, patch),
    onSuccess: (data) => {
      qc.setQueryData(["adminPanel", projectId, "config"], data);
      setConfigDirty(false);
      toast.success(t("adminPanel.toast.configSaved"));
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : String(err));
    },
  });

  const bootstrap = useMutation({
    mutationFn: () => api.adminPanel.bootstrap(projectId),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: ["adminPanel", projectId, "resources"],
      });
      toast.success(t("adminPanel.toast.bootstrapped"));
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : String(err));
    },
  });

  const updateResource = useMutation({
    mutationFn: ({
      resourceId,
      patch,
    }: {
      resourceId: string;
      patch: {
        label?: string;
        icon?: string | null;
        visible?: boolean;
        sortOrder?: number;
      };
    }) => api.adminPanel.updateResource(projectId, resourceId, patch),
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({
        queryKey: ["adminPanel", projectId, "resources"],
      });
      if (vars.patch.label !== undefined) {
        toast.success(t("adminPanel.resource.saved"));
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : String(err));
    },
  });

  const deleteResource = useMutation({
    mutationFn: (resourceId: string) =>
      api.adminPanel.deleteResource(projectId, resourceId),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: ["adminPanel", projectId, "resources"],
      });
      toast.success(t("adminPanel.toast.resourceDeleted"));
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : String(err));
    },
  });

  const config = configQ.data;
  const resources = resourcesQ.data ?? [];
  const tables = tablesQ.data ?? [];

  if (configQ.isLoading) {
    return (
      <div className="p-6 text-sm text-muted-foreground">{t("common.loading")}</div>
    );
  }

  const previewUrl = config
    ? `${adminBase}/a/${encodeURIComponent(config.slug)}`
    : null;
  const titleOk = title.trim().length > 0;
  const slugOk = slug.trim().length >= 2;
  const canSaveConfig = titleOk && slugOk;

  return (
    <div className="space-y-6 p-6">
      <Link
        to={`/projects/${projectId}`}
        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3 w-3" />
        {t("snapshots.back")}
      </Link>

      <RuntimeHealthBanner url={`${adminBase}/`} />

      <div>
        <h1 className="text-2xl font-semibold">{t("adminPanel.page.title")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("adminPanel.page.subtitle")}
        </p>
        <nav className="mt-3 flex flex-wrap gap-2 text-xs">
          {(
            [
              ["admin-status", "adminPanel.jump.status"],
              ["admin-resources", "adminPanel.jump.resources"],
              ["admin-codegen", "adminPanel.jump.codegen"],
            ] as const
          ).map(([id, key]) => (
            <a
              key={id}
              href={`#${id}`}
              className="rounded-full border border-border px-2.5 py-1 text-muted-foreground hover:border-primary hover:text-foreground"
            >
              {t(key)}
            </a>
          ))}
        </nav>
      </div>

      <Card id="admin-status" className="scroll-mt-6">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center justify-between gap-3">
            <span>{t("adminPanel.status.title")}</span>
            {config && (
              <div className="flex items-center gap-2 text-sm">
                <Switch
                  checked={config.enabled}
                  onCheckedChange={(checked) => {
                    if (!checked) {
                      ask({
                        title: t("adminPanel.status.disabled"),
                        description: t("adminPanel.status.disableConfirm"),
                        onConfirm: () => saveConfig.mutate({ enabled: false }),
                      });
                      return;
                    }
                    saveConfig.mutate({ enabled: true });
                  }}
                  disabled={saveConfig.isPending}
                />
                <span>
                  {config.enabled
                    ? t("adminPanel.status.enabled")
                    : t("adminPanel.status.disabled")}
                </span>
              </div>
            )}
          </CardTitle>
          <CardDescription>{t("adminPanel.status.description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {previewUrl ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <a
                className="inline-flex items-center gap-1 text-primary hover:underline"
                href={previewUrl}
                target="_blank"
                rel="noreferrer"
              >
                {previewUrl}
                <ExternalLink className="h-3 w-3" />
              </a>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2"
                onClick={() => {
                  void navigator.clipboard.writeText(previewUrl);
                  toast.success(t("adminPanel.status.urlCopied"));
                }}
              >
                <Copy className="h-3 w-3" />
                {t("adminPanel.status.copyUrl")}
              </Button>
            </div>
          ) : null}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="admin-title">{t("adminPanel.fields.title")}</Label>
              <Input
                id="admin-title"
                value={title}
                onChange={(e) => handleConfigChange("title", e.target.value)}
                aria-invalid={!titleOk}
                className={!titleOk ? "border-destructive" : undefined}
              />
              {!titleOk ? (
                <FieldMessage tone="error">{t("adminPanel.fields.titleRequired")}</FieldMessage>
              ) : (
                <FieldMessage>{t("adminPanel.fields.titleHint")}</FieldMessage>
              )}
            </div>
            <div>
              <Label htmlFor="admin-slug">{t("adminPanel.fields.slug")}</Label>
              <Input
                id="admin-slug"
                value={slug}
                onChange={(e) => handleConfigChange("slug", e.target.value)}
                aria-invalid={!slugOk}
                className={!slugOk ? "border-destructive" : undefined}
              />
              {!slugOk ? (
                <FieldMessage tone="error">{t("adminPanel.fields.slugRequired")}</FieldMessage>
              ) : (
                <FieldMessage>{t("adminPanel.fields.slugHint")}</FieldMessage>
              )}
            </div>
          </div>
          <div>
            <Label htmlFor="admin-description">{t("adminPanel.fields.description")}</Label>
            <Textarea
              id="admin-description"
              value={description}
              onChange={(e) => handleConfigChange("description", e.target.value)}
              rows={3}
              placeholder={t("adminPanel.fields.descriptionPlaceholder")}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={() =>
                saveConfig.mutate({
                  title: title.trim(),
                  slug: slug.trim(),
                  description: description.trim() || null,
                })
              }
              disabled={saveConfig.isPending || !canSaveConfig}
            >
              <Save className="size-4" /> {t("common.save")}
            </Button>
            {previewUrl && (
              <a
                href={previewUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-input bg-background px-3 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground"
              >
                <ExternalLink className="size-4" />
                {t("adminPanel.actions.openPreview")}
              </a>
            )}
            {!config?.enabled ? (
              <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-xs text-amber-700 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-400">
                <PowerOff className="size-3" />
                {t("adminPanel.status.publicOff")}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-400">
                <Power className="size-3" />
                {t("adminPanel.status.publicOn")}
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      <Card id="admin-resources" className="scroll-mt-6">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center justify-between gap-3">
            <span>{t("adminPanel.resources.title")}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => bootstrap.mutate()}
              disabled={bootstrap.isPending}
            >
              <Hammer className="size-4" />
              {t("adminPanel.resources.bootstrap")}
            </Button>
          </CardTitle>
          <CardDescription>
            {t("adminPanel.resources.description")}{" "}
            {t("adminPanel.resources.count", {
              ready: resources.length,
              total: tables.length,
            })}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {resourcesQ.isLoading ? (
            <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
          ) : resources.length === 0 ? (
            <div className="space-y-3 rounded-md border border-dashed border-primary/40 bg-primary/5 px-4 py-6 text-center">
              <p className="text-sm">{t("adminPanel.resources.empty")}</p>
              <Button
                type="button"
                disabled={bootstrap.isPending || tables.length === 0}
                onClick={() => bootstrap.mutate()}
              >
                <Hammer className="size-4" />
                {t("adminPanel.resources.bootstrap")}
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              {resources.map((r) => (
                <ResourceRow
                  key={r.id}
                  projectId={projectId}
                  resource={r}
                  onPatch={(patch) =>
                    updateResource.mutate({ resourceId: r.id, patch })
                  }
                  onDelete={() => {
                    ask({
                      title: t("common.delete"),
                      description: t("adminPanel.resources.deleteConfirm", {
                        name: r.label,
                      }),
                      onConfirm: () => deleteResource.mutate(r.id),
                    });
                  }}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <AdminCodegenCard projectId={projectId} />
    </div>
  );
}

function CodegenFileTree({
  files,
}: {
  files: Array<{ path: string; content: string }>;
}) {
  const t = useT();
  const groups = useMemo(() => {
    const map = new Map<string, Array<{ path: string; name: string; bytes: number }>>();
    for (const f of files) {
      const slash = f.path.lastIndexOf("/");
      const dir = slash === -1 ? "." : f.path.slice(0, slash);
      const name = slash === -1 ? f.path : f.path.slice(slash + 1);
      const list = map.get(dir) ?? [];
      list.push({ path: f.path, name, bytes: f.content.length });
      map.set(dir, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [files]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="font-medium">{t("adminPanel.codegen.preview")}</span>
        <span>{t("adminPanel.codegen.fileCount", { count: files.length })}</span>
      </div>
      <div className="max-h-80 overflow-auto rounded-md border bg-muted/30 p-2 text-xs">
        <ul className="space-y-2">
          {groups.map(([dir, items]) => (
            <li key={dir}>
              <div className="mb-1 flex items-center gap-1 font-medium text-foreground">
                <Folder className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="font-mono">{dir}</span>
              </div>
              <ul className="ml-5 space-y-0.5 font-mono text-muted-foreground">
                {items.map((item) => (
                  <li key={item.path} className="flex items-center gap-2">
                    <FileCode2 className="size-3.5 shrink-0" />
                    <span className="truncate">{item.name}</span>
                    <span className="ml-auto shrink-0 tabular-nums">
                      {item.bytes} B
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function AdminCodegenCard({ projectId }: { projectId: string }) {
  const t = useT();
  const api = useApi();
  const [stack, setStack] = useState<"react-vite">("react-vite");
  const [downloading, setDownloading] = useState(false);

  const previewQ = useQuery({
    queryKey: ["adminPanel", projectId, "codegen", stack],
    queryFn: () => api.adminPanel.codegen.result(projectId, { stack }),
    enabled: true,
  });

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const blob = await api.adminPanel.codegen.downloadZip(projectId, {
        stack,
      });
      const url = URL.createObjectURL(blob);
      const slug = previewQ.data?.slug ?? projectId;
      const a = document.createElement("a");
      a.href = url;
      a.download = `${slug}-admin-${stack}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(t("adminPanel.codegen.downloadStarted"));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("adminPanel.codegen.error"),
      );
    } finally {
      setDownloading(false);
    }
  };

  const files = previewQ.data?.files ?? [];

  return (
    <Card id="admin-codegen" className="scroll-mt-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Hammer className="size-4" />
          {t("adminPanel.codegen.heading")}
        </CardTitle>
        <CardDescription>
          {t("adminPanel.codegen.subtitle")}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-xs text-muted-foreground">
          {t("adminPanel.codegen.includes")}
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label className="text-xs">
              {t("adminPanel.codegen.stack")}
            </Label>
            <Select
              value={stack}
              onChange={(e) => setStack(e.target.value as "react-vite")}
              className="w-[260px]"
            >
              <option value="react-vite">
                {t("adminPanel.codegen.stack.reactVite")}
              </option>
            </Select>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => previewQ.refetch()}
            disabled={previewQ.isFetching}
          >
            <RefreshCw className="mr-2 size-4" />
            {previewQ.isFetching
              ? t("adminPanel.codegen.previewLoading")
              : t("adminPanel.codegen.refresh")}
          </Button>
          <Button type="button" onClick={handleDownload} disabled={downloading}>
            <Download className="mr-2 size-4" />
            {t("adminPanel.codegen.download")}
          </Button>
        </div>
        {files.length > 0 ? (
          <CodegenFileTree files={files} />
        ) : previewQ.isFetching ? (
          <p className="text-xs text-muted-foreground">
            {t("adminPanel.codegen.previewLoading")}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            {t("adminPanel.codegen.empty")}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function ResourceRow({
  projectId,
  resource,
  onPatch,
  onDelete,
}: {
  projectId: string;
  resource: AdminResource;
  onPatch: (patch: {
    label?: string;
    icon?: string | null;
    visible?: boolean;
    sortOrder?: number;
  }) => void;
  onDelete: () => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState(resource.label);
  const [icon, setIcon] = useState(resource.icon ?? "");
  const [sortOrder, setSortOrder] = useState(resource.sortOrder);

  return (
    <div className="rounded-md border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
          title={t("adminPanel.resources.expandHint")}
        >
          {open ? (
            <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
          )}
          <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
            {resource.tableName}
          </code>
          <span className="truncate text-sm font-medium">{resource.label}</span>
        </button>
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "hidden text-xs sm:inline",
              resource.visible ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {resource.visible
              ? t("adminPanel.resources.visibleOn")
              : t("adminPanel.resources.visibleOff")}
          </span>
          <Switch
            checked={resource.visible}
            onCheckedChange={(v) => onPatch({ visible: v })}
          />
          <Button
            variant="ghost"
            size="icon"
            onClick={onDelete}
            aria-label={t("common.delete")}
          >
            <Trash2 className="size-4 text-destructive" />
          </Button>
        </div>
      </div>
      {open && (
        <div className="space-y-4 border-t border-border bg-muted/20 px-3 py-3">
          <p className="text-xs text-muted-foreground">
            {t("adminPanel.resources.expandHint")}
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <Label>{t("adminPanel.resource.label")}</Label>
              <Input value={label} onChange={(e) => setLabel(e.target.value)} />
            </div>
            <div>
              <Label>{t("adminPanel.resource.icon")}</Label>
              <Input value={icon} onChange={(e) => setIcon(e.target.value)} />
              <FieldMessage>{t("adminPanel.resource.iconHint")}</FieldMessage>
            </div>
            <div>
              <Label>{t("adminPanel.resource.sortOrder")}</Label>
              <Input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
              />
            </div>
          </div>
          <Button
            size="sm"
            onClick={() =>
              onPatch({
                label,
                icon: icon.trim() || null,
                sortOrder,
              })
            }
          >
            <Save className="size-4" /> {t("common.save")}
          </Button>
          <FieldOverridesEditor
            projectId={projectId}
            resourceId={resource.id}
          />
        </div>
      )}
    </div>
  );
}

function FieldOverridesEditor({
  projectId,
  resourceId,
}: {
  projectId: string;
  resourceId: string;
}) {
  const api = useApi();
  const qc = useQueryClient();
  const t = useT();

  const fieldsQ = useQuery({
    queryKey: ["adminPanel", projectId, "fields", resourceId],
    queryFn: () => api.adminPanel.listFields(projectId, resourceId),
  });

  const tablesQ = useQuery({
    queryKey: ["tables", projectId],
    queryFn: () => api.tables.list(projectId),
  });

  const columnsQ = useQuery({
    queryKey: ["adminPanel", projectId, "resource-columns", resourceId],
    queryFn: async () => {
      const res = await api.adminPanel.listResources(projectId);
      const me = res.find((r) => r.id === resourceId);
      if (!me) return [] as { id: string; name: string; type: string }[];
      return api.columns.list(projectId, me.tableId);
    },
    enabled: Boolean(tablesQ.data),
  });

  const upsert = useMutation({
    mutationFn: (data: Parameters<typeof api.adminPanel.upsertField>[2]) =>
      api.adminPanel.upsertField(projectId, resourceId, data),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: ["adminPanel", projectId, "fields", resourceId],
      });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : String(err));
    },
  });

  const remove = useMutation({
    mutationFn: (overrideId: string) =>
      api.adminPanel.deleteField(projectId, resourceId, overrideId),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: ["adminPanel", projectId, "fields", resourceId],
      });
    },
  });

  const columns = columnsQ.data ?? [];

  const overrideByColumn = useMemo(
    () => new Map((fieldsQ.data ?? []).map((f) => [f.columnId, f])),
    [fieldsQ.data],
  );

  return (
    <div className="space-y-2">
      <div className="text-xs font-medium uppercase text-muted-foreground">
        {t("adminPanel.field.section")}
      </div>
      <div className="space-y-2">
        {columns.map((col) => {
          const ovr = overrideByColumn.get(col.id);
          return (
            <ColumnRow
              key={col.id}
              column={col}
              override={ovr}
              onSave={(data) => upsert.mutate({ columnId: col.id, ...data })}
              onClear={() => ovr && remove.mutate(ovr.id)}
            />
          );
        })}
        {columns.length === 0 && (
          <div className="text-xs text-muted-foreground">
            {t("adminPanel.fields.empty")}
          </div>
        )}
      </div>
    </div>
  );
}

function ColumnRow({
  column,
  override,
  onSave,
  onClear,
}: {
  column: { id: string; name: string; type: string };
  override: AdminFieldOverride | undefined;
  onSave: (data: {
    label?: string | null;
    helpText?: string | null;
    inputType?: AdminFieldOverrideInputType | null;
    visibleInList?: boolean | null;
    visibleInForm?: boolean | null;
    required?: boolean | null;
  }) => void;
  onClear: () => void;
}) {
  const t = useT();
  const [label, setLabel] = useState(override?.label ?? "");
  const [helpText, setHelpText] = useState(override?.helpText ?? "");
  const [inputType, setInputType] = useState<
    AdminFieldOverrideInputType | ""
  >(override?.inputType ?? "");
  const [visibleInList, setVisibleInList] = useState<boolean | null>(
    override?.visibleInList ?? null,
  );
  const [visibleInForm, setVisibleInForm] = useState<boolean | null>(
    override?.visibleInForm ?? null,
  );
  const [required, setRequired] = useState<boolean | null>(
    override?.required ?? null,
  );

  return (
    <div className="rounded border border-border bg-card px-3 py-2 space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm">
          <code className="text-xs bg-muted px-1.5 py-0.5 rounded">
            {column.name}
          </code>
          <span className="text-xs text-muted-foreground">{column.type}</span>
        </div>
        {override && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onClear}
            className="text-xs"
          >
            <RefreshCw className="size-3" /> {t("common.reset")}
          </Button>
        )}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-sm">
        <div className="space-y-1">
          <Label className="text-xs">{t("adminPanel.field.label")}</Label>
          <Input value={label} onChange={(e) => setLabel(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">{t("adminPanel.field.inputType")}</Label>
          <Select
            value={inputType}
            onChange={(e) =>
              setInputType(e.target.value as AdminFieldOverrideInputType | "")
            }
          >
            <option value="">{t("adminPanel.field.inputTypeAuto")}</option>
            {INPUT_TYPES.map((it) => (
              <option key={it} value={it}>
                {it}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">{t("adminPanel.field.helpText")}</Label>
          <Input
            value={helpText}
            onChange={(e) => setHelpText(e.target.value)}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4 text-xs">
        <BoolTri
          value={visibleInList}
          onChange={setVisibleInList}
          label={t("adminPanel.field.visibleInList")}
        />
        <BoolTri
          value={visibleInForm}
          onChange={setVisibleInForm}
          label={t("adminPanel.field.visibleInForm")}
        />
        <BoolTri
          value={required}
          onChange={setRequired}
          label={t("adminPanel.field.required")}
        />
      </div>
      <Button
        size="sm"
        variant="outline"
        onClick={() =>
          onSave({
            label: label.trim() || null,
            helpText: helpText.trim() || null,
            inputType: inputType || null,
            visibleInList,
            visibleInForm,
            required,
          })
        }
      >
        <Save className="size-3" /> {t("common.save")}
      </Button>
    </div>
  );
}

function BoolTri({
  value,
  onChange,
  label,
}: {
  value: boolean | null;
  onChange: (v: boolean | null) => void;
  label: string;
}) {
  const t = useT();
  return (
    <div className="flex items-center gap-1">
      <span className="text-muted-foreground">{label}:</span>
      <Select
        value={value === null ? "auto" : value ? "true" : "false"}
        onChange={(e) => {
          const v = e.target.value;
          onChange(v === "auto" ? null : v === "true");
        }}
        className="h-7 py-0 text-xs"
      >
        <option value="auto">{t("adminPanel.field.tri.auto")}</option>
        <option value="true">{t("adminPanel.field.tri.yes")}</option>
        <option value="false">{t("adminPanel.field.tri.no")}</option>
      </Select>
    </div>
  );
}
