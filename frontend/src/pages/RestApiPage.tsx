import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Hammer,
  Key,
  PowerOff,
  Power,
  RefreshCw,
  Save,
  Trash2,
  UserPlus,
  XCircle,
} from "lucide-react";
import type {
  RestApiAction,
  RestApiClient,
  RestApiPermissionInput,
  RestApiRole,
  RestApiUser,
  Table as DbTable,
} from "@dbcreate/client";
import { useApi } from "@/lib/api";
import { useSettings } from "@/store/settings";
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
import { useT } from "@/i18n/useT";
import { useFormatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/messages";

const ALL_ACTIONS: RestApiAction[] = ["list", "read", "create", "update", "delete"];

const actionLabelKey = (action: RestApiAction): MessageKey =>
  `restApi.permissions.action.${action}` as MessageKey;

export function RestApiPage() {
  const { projectId = "" } = useParams<{ projectId: string }>();
  const api = useApi();
  const qc = useQueryClient();
  const t = useT();
  const formatDate = useFormatDate();
  const baseUrl = useSettings((s) => s.baseUrl);
  const runtimeBaseUrl = useMemo(
    () => deriveRuntimeBase(baseUrl),
    [baseUrl],
  );

  const configQ = useQuery({
    queryKey: ["restApi", projectId, "config"],
    queryFn: () => api.restApi.get(projectId),
  });

  const clientsQ = useQuery({
    queryKey: ["restApi", projectId, "clients"],
    queryFn: () => api.restApi.clients.list(projectId),
    enabled: !!configQ.data,
  });

  const usersQ = useQuery({
    queryKey: ["restApi", projectId, "users"],
    queryFn: () => api.restApi.users.list(projectId),
    enabled: !!configQ.data,
  });

  const rolesQ = useQuery({
    queryKey: ["restApi", projectId, "roles"],
    queryFn: () => api.restApi.roles.list(projectId),
    enabled: !!configQ.data,
  });

  const permsQ = useQuery({
    queryKey: ["restApi", projectId, "permissions"],
    queryFn: () => api.restApi.permissions.list(projectId),
    enabled: !!configQ.data,
  });

  const tablesQ = useQuery({
    queryKey: ["tables", projectId],
    queryFn: () => api.tables.list(projectId),
  });

  const auditQ = useQuery({
    queryKey: ["restApi", projectId, "audit"],
    queryFn: () => api.restApi.audit.list(projectId, { limit: 50 }),
    enabled: !!configQ.data,
  });

  const updateMut = useMutation({
    mutationFn: (patch: Parameters<typeof api.restApi.update>[1]) =>
      api.restApi.update(projectId, patch),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["restApi", projectId, "config"] });
      toast.success(t("restApi.status.saved"));
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : t("restApi.status.error")),
  });

  if (configQ.isLoading) {
    return (
      <div className="p-6 text-sm text-muted-foreground">{t("common.loading")}</div>
    );
  }
  if (!configQ.data) {
    return (
      <div className="p-6 text-sm text-destructive">{t("restApi.status.error")}</div>
    );
  }

  const config = configQ.data;
  const publicUrl = `${runtimeBaseUrl}/p/${config.slug}`;
  const openapiUrl = `${runtimeBaseUrl}/openapi/${config.slug}.json`;

  return (
    <div className="space-y-6 p-6">
      <Link
        to={`/projects/${projectId}`}
        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3 w-3" />
        {t("projectDetail.back")}
      </Link>

      <div>
        <h1 className="text-2xl font-semibold">{t("restApi.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("restApi.subtitle")}</p>
      </div>

      <StatusCard
        config={config}
        publicUrl={publicUrl}
        openapiUrl={openapiUrl}
        onSave={(patch) => updateMut.mutate(patch)}
        saving={updateMut.isPending}
      />

      <ClientsCard
        projectId={projectId}
        roles={rolesQ.data ?? []}
        clients={clientsQ.data ?? []}
        loading={clientsQ.isLoading}
      />

      <UsersCard
        projectId={projectId}
        users={usersQ.data ?? []}
        roles={rolesQ.data ?? []}
        loading={usersQ.isLoading}
      />

      <RolesCard
        projectId={projectId}
        roles={rolesQ.data ?? []}
        permissions={permsQ.data?.permissions ?? []}
        tables={tablesQ.data ?? []}
        loading={rolesQ.isLoading}
      />

      <EndpointsCard
        publicUrl={publicUrl}
        openapiUrl={openapiUrl}
        tables={tablesQ.data ?? []}
      />

      <AuditCard
        projectId={projectId}
        entries={auditQ.data ?? []}
        loading={auditQ.isLoading}
        onRefresh={() => auditQ.refetch()}
        formatDate={formatDate}
      />

      <CodegenCard projectId={projectId} />
    </div>
  );
}

function deriveRuntimeBase(studioBaseUrl: string): string {
  const fallback = "http://127.0.0.1:3100";
  try {
    const u = new URL(studioBaseUrl);
    u.port = "3100";
    return u.toString().replace(/\/$/, "");
  } catch {
    return fallback;
  }
}

type StatusCardProps = {
  config: ReturnType<typeof useApi> extends {
    restApi: { get: (...args: never[]) => Promise<infer R> };
  }
    ? R
    : never;
  publicUrl: string;
  openapiUrl: string;
  onSave: (patch: {
    enabled?: boolean;
    slug?: string;
    basePath?: string | null;
    description?: string | null;
    rotateSecret?: boolean;
  }) => void;
  saving: boolean;
};

function StatusCard(props: StatusCardProps) {
  const t = useT();
  const { config } = props;
  const [slug, setSlug] = useState(config.slug);
  const [basePath, setBasePath] = useState(config.basePath ?? "");
  const [description, setDescription] = useState(config.description ?? "");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {t("restApi.status.heading")}
          <StatusBadge enabled={config.enabled} />
        </CardTitle>
        <CardDescription>
          <a
            className="inline-flex items-center gap-1 text-primary hover:underline"
            href={props.publicUrl}
            target="_blank"
            rel="noreferrer"
          >
            {t("restApi.status.publicUrl")}: {props.publicUrl}
            <ExternalLink className="h-3 w-3" />
          </a>
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label>{t("restApi.status.slug")}</Label>
            <Input value={slug} onChange={(e) => setSlug(e.target.value)} />
            <p className="mt-1 text-xs text-muted-foreground">
              {t("restApi.status.slugDescription")}
            </p>
          </div>
          <div>
            <Label>{t("restApi.status.basePath")}</Label>
            <Input
              value={basePath}
              onChange={(e) => setBasePath(e.target.value)}
              placeholder="/api/v1"
            />
          </div>
        </div>
        <div>
          <Label>{t("restApi.status.description")}</Label>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            disabled={props.saving}
            onClick={() =>
              props.onSave({
                slug,
                basePath: basePath.trim() === "" ? null : basePath.trim(),
                description: description.trim() === "" ? null : description.trim(),
              })
            }
          >
            <Save className="h-4 w-4" />
            {t("common.save")}
          </Button>
          {config.enabled ? (
            <Button
              variant="outline"
              disabled={props.saving}
              onClick={() => props.onSave({ enabled: false })}
            >
              <PowerOff className="h-4 w-4" />
              {t("restApi.status.disable")}
            </Button>
          ) : (
            <Button
              variant="outline"
              disabled={props.saving}
              onClick={() => props.onSave({ enabled: true })}
            >
              <Power className="h-4 w-4" />
              {t("restApi.status.enable")}
            </Button>
          )}
          <Button
            variant="outline"
            disabled={props.saving}
            onClick={() => props.onSave({ rotateSecret: true })}
          >
            <RefreshCw className="h-4 w-4" />
            {t("restApi.status.rotateSecret")}
          </Button>
          <a
            href={props.openapiUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
          >
            <Download className="h-3 w-3" />
            {t("restApi.status.openapiLink")}
          </a>
        </div>
      </CardContent>
    </Card>
  );
}

function StatusBadge({ enabled }: { enabled: boolean }) {
  const t = useT();
  return enabled ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-green-500/10 px-2 py-0.5 text-xs text-green-600">
      <CheckCircle2 className="h-3 w-3" />
      {t("restApi.status.enabled")}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
      <XCircle className="h-3 w-3" />
      {t("restApi.status.disabled")}
    </span>
  );
}

function ClientsCard(props: {
  projectId: string;
  clients: RestApiClient[];
  roles: RestApiRole[];
  loading: boolean;
}) {
  const t = useT();
  const api = useApi();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [newToken, setNewToken] = useState<string | null>(null);
  const defaultRoleIds = useMemo(
    () => props.roles.filter((role) => role.isDefault).map((role) => role.id),
    [props.roles],
  );

  useEffect(() => {
    if (selectedRoles.length === 0 && defaultRoleIds.length > 0) {
      setSelectedRoles(defaultRoleIds);
    }
  }, [defaultRoleIds, selectedRoles.length]);

  const createMut = useMutation({
    mutationFn: () =>
      api.restApi.clients.create(props.projectId, {
        name,
        roleIds: selectedRoles,
      }),
    onSuccess: (data) => {
      setName("");
      setSelectedRoles([]);
      setNewToken(data.token);
      qc.invalidateQueries({ queryKey: ["restApi", props.projectId, "clients"] });
      toast.success(t("restApi.clients.created"));
    },
  });

  const revokeMut = useMutation({
    mutationFn: (id: string) => api.restApi.clients.revoke(props.projectId, id),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["restApi", props.projectId, "clients"] }),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => api.restApi.clients.delete(props.projectId, id),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["restApi", props.projectId, "clients"] }),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("restApi.clients.heading")}</CardTitle>
        <CardDescription>{t("restApi.clients.subtitle")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex-1 min-w-[200px]">
            <Label>{t("restApi.clients.name")}</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("restApi.clients.namePlaceholder")}
            />
          </div>
          <div className="min-w-[180px]">
            <Label>{t("restApi.clients.roles")}</Label>
            <RoleMultiSelect
              roles={props.roles}
              value={selectedRoles}
              onChange={setSelectedRoles}
            />
          </div>
          <Button
            disabled={createMut.isPending || name.trim() === ""}
            onClick={() => createMut.mutate()}
          >
            <Key className="h-4 w-4" />
            {t("restApi.clients.create")}
          </Button>
        </div>

        {newToken && (
          <div className="rounded-md border border-amber-500/40 bg-amber-500/5 p-3 text-sm">
            <p className="font-medium text-amber-700">
              {t("restApi.clients.tokenWarning")}
            </p>
            <div className="mt-2 flex items-center gap-2 font-mono text-xs">
              <code className="flex-1 break-all rounded bg-background p-2">
                {newToken}
              </code>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  void navigator.clipboard.writeText(newToken);
                  toast.success(t("restApi.clients.copied"));
                }}
              >
                <Copy className="h-3 w-3" />
                {t("restApi.clients.copyToken")}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setNewToken(null)}>
                {t("common.close")}
              </Button>
            </div>
          </div>
        )}

        {props.clients.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("restApi.clients.empty")}
          </p>
        ) : (
          <div className="rounded-md border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/30 text-left text-xs uppercase">
                <tr>
                  <th className="p-2">{t("restApi.clients.name")}</th>
                  <th className="p-2">{t("restApi.clients.roles")}</th>
                  <th className="p-2">{t("restApi.clients.lastUsed")}</th>
                  <th className="p-2">Prefix</th>
                  <th className="p-2"></th>
                </tr>
              </thead>
              <tbody>
                {props.clients.map((c) => (
                  <tr key={c.id} className="border-t border-border">
                    <td className="p-2">{c.name}</td>
                    <td className="p-2 text-xs text-muted-foreground">
                      {c.roles.join(", ") || "—"}
                    </td>
                    <td className="p-2 text-xs text-muted-foreground">
                      {c.lastUsedAt ?? t("restApi.clients.never")}
                    </td>
                    <td className="p-2 font-mono text-xs">{c.prefix}</td>
                    <td className="p-2 text-right">
                      <div className="flex flex-wrap justify-end gap-1">
                        {!c.revokedAt && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => revokeMut.mutate(c.id)}
                          >
                            {t("restApi.clients.revoke")}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => {
                            if (
                              confirm(
                                t("restApi.clients.deleteConfirm", { name: c.name }),
                              )
                            ) {
                              deleteMut.mutate(c.id);
                            }
                          }}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function UsersCard(props: {
  projectId: string;
  users: RestApiUser[];
  roles: RestApiRole[];
  loading: boolean;
}) {
  const t = useT();
  const api = useApi();
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const defaultRoleIds = useMemo(
    () => props.roles.filter((role) => role.isDefault).map((role) => role.id),
    [props.roles],
  );

  useEffect(() => {
    if (selectedRoles.length === 0 && defaultRoleIds.length > 0) {
      setSelectedRoles(defaultRoleIds);
    }
  }, [defaultRoleIds, selectedRoles.length]);

  const createMut = useMutation({
    mutationFn: () =>
      api.restApi.users.create(props.projectId, {
        email,
        password,
        roleIds: selectedRoles,
      }),
    onSuccess: () => {
      setEmail("");
      setPassword("");
      setSelectedRoles([]);
      qc.invalidateQueries({ queryKey: ["restApi", props.projectId, "users"] });
    },
  });

  const toggleStatusMut = useMutation({
    mutationFn: (input: { userId: string; status: "active" | "disabled" }) =>
      api.restApi.users.update(props.projectId, input.userId, {
        status: input.status,
      }),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["restApi", props.projectId, "users"] }),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => api.restApi.users.delete(props.projectId, id),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["restApi", props.projectId, "users"] }),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("restApi.users.heading")}</CardTitle>
        <CardDescription>{t("restApi.users.subtitle")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[200px] flex-1">
            <Label>{t("restApi.users.email")}</Label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="min-w-[150px]">
            <Label>{t("restApi.users.password")}</Label>
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div className="min-w-[150px]">
            <Label>{t("restApi.users.roles")}</Label>
            <RoleMultiSelect
              roles={props.roles}
              value={selectedRoles}
              onChange={setSelectedRoles}
            />
          </div>
          <Button
            disabled={createMut.isPending || !email || password.length < 6}
            onClick={() => createMut.mutate()}
          >
            <UserPlus className="h-4 w-4" />
            {t("restApi.users.create")}
          </Button>
        </div>

        {props.users.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("restApi.users.empty")}</p>
        ) : (
          <div className="rounded-md border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/30 text-left text-xs uppercase">
                <tr>
                  <th className="p-2">{t("restApi.users.email")}</th>
                  <th className="p-2">{t("restApi.users.status.active")}</th>
                  <th className="p-2">{t("restApi.users.roles")}</th>
                  <th className="p-2"></th>
                </tr>
              </thead>
              <tbody>
                {props.users.map((u) => (
                  <tr key={u.id} className="border-t border-border">
                    <td className="p-2">{u.email}</td>
                    <td className="p-2 text-xs">
                      {u.status === "active" ? (
                        <span className="rounded bg-green-500/10 px-2 py-0.5 text-green-600">
                          {t("restApi.users.status.active")}
                        </span>
                      ) : (
                        <span className="rounded bg-muted px-2 py-0.5 text-muted-foreground">
                          {t("restApi.users.status.disabled")}
                        </span>
                      )}
                    </td>
                    <td className="p-2 text-xs text-muted-foreground">
                      {u.roles.join(", ") || "—"}
                    </td>
                    <td className="p-2 text-right">
                      <div className="flex flex-wrap justify-end gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            toggleStatusMut.mutate({
                              userId: u.id,
                              status:
                                u.status === "active" ? "disabled" : "active",
                            })
                          }
                        >
                          {t("restApi.users.toggleStatus")}
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => {
                            if (
                              confirm(
                                t("restApi.users.deleteConfirm", {
                                  email: u.email,
                                }),
                              )
                            ) {
                              deleteMut.mutate(u.id);
                            }
                          }}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function RolesCard(props: {
  projectId: string;
  roles: RestApiRole[];
  permissions: Array<{
    roleId: string;
    tableId: string | null;
    action: RestApiAction;
  }>;
  tables: DbTable[];
  loading: boolean;
}) {
  const t = useT();
  const api = useApi();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const createMut = useMutation({
    mutationFn: () =>
      api.restApi.roles.create(props.projectId, {
        name,
        description: description || null,
      }),
    onSuccess: () => {
      setName("");
      setDescription("");
      qc.invalidateQueries({ queryKey: ["restApi", props.projectId, "roles"] });
      qc.invalidateQueries({ queryKey: ["restApi", props.projectId, "permissions"] });
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => api.restApi.roles.delete(props.projectId, id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["restApi", props.projectId, "roles"] });
      qc.invalidateQueries({ queryKey: ["restApi", props.projectId, "permissions"] });
    },
  });

  const savePermsMut = useMutation({
    mutationFn: (input: { roleId: string; permissions: RestApiPermissionInput[] }) =>
      api.restApi.roles.setPermissions(
        props.projectId,
        input.roleId,
        input.permissions,
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["restApi", props.projectId, "permissions"] });
      toast.success(t("restApi.roles.permissionsSaved"));
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("restApi.roles.heading")}</CardTitle>
        <CardDescription>{t("restApi.roles.subtitle")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[160px]">
            <Label>{t("restApi.roles.name")}</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="min-w-[240px] flex-1">
            <Label>{t("restApi.roles.description")}</Label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <Button
            disabled={createMut.isPending || name.trim() === ""}
            onClick={() => createMut.mutate()}
          >
            {t("restApi.roles.create")}
          </Button>
        </div>

        {props.roles.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("restApi.roles.empty")}</p>
        ) : (
          <div className="space-y-3">
            {props.roles.map((role) => (
              <RoleRow
                key={role.id}
                role={role}
                tables={props.tables}
                permissions={props.permissions.filter((p) => p.roleId === role.id)}
                onDelete={() => {
                  if (confirm(t("restApi.roles.deleteConfirm", { name: role.name }))) {
                    deleteMut.mutate(role.id);
                  }
                }}
                onSave={(perms) =>
                  savePermsMut.mutate({ roleId: role.id, permissions: perms })
                }
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function RoleRow(props: {
  role: RestApiRole;
  tables: DbTable[];
  permissions: Array<{ tableId: string | null; action: RestApiAction }>;
  onSave: (permissions: RestApiPermissionInput[]) => void;
  onDelete: () => void;
}) {
  const t = useT();
  const initialMap = useMemo(() => {
    const map = new Map<string, Set<RestApiAction>>();
    for (const p of props.permissions) {
      const key = p.tableId ?? "_all_";
      if (!map.has(key)) map.set(key, new Set());
      map.get(key)!.add(p.action);
    }
    return map;
  }, [props.permissions]);

  const [state, setState] = useState<Map<string, Set<RestApiAction>>>(initialMap);

  const isChecked = (key: string, action: RestApiAction) =>
    state.get(key)?.has(action) ?? false;

  const toggle = (key: string, action: RestApiAction) => {
    setState((prev) => {
      const next = new Map(prev);
      const set = new Set(next.get(key) ?? []);
      if (set.has(action)) set.delete(action);
      else set.add(action);
      if (set.size > 0) next.set(key, set);
      else next.delete(key);
      return next;
    });
  };

  const handleSave = () => {
    const list: RestApiPermissionInput[] = [];
    for (const [key, actions] of state.entries()) {
      for (const action of actions) {
        list.push({
          tableId: key === "_all_" ? null : key,
          action,
        });
      }
    }
    props.onSave(list);
  };

  const tableEntries: Array<{ key: string; label: string }> = [
    { key: "_all_", label: t("restApi.roles.allTables") },
    ...props.tables.map((tbl) => ({ key: tbl.id, label: tbl.name })),
  ];

  return (
    <div className="rounded-md border border-border p-3">
      <div className="mb-2 flex items-center justify-between">
        <div>
          <div className="font-medium">{props.role.name}</div>
          {props.role.description && (
            <div className="text-xs text-muted-foreground">{props.role.description}</div>
          )}
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={handleSave}>
            <Save className="h-3 w-3" />
            {t("restApi.roles.savePermissions")}
          </Button>
          <Button size="sm" variant="destructive" onClick={props.onDelete}>
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="text-left text-muted-foreground">
            <tr>
              <th className="p-1 font-normal">Table</th>
              {ALL_ACTIONS.map((action) => (
                <th key={action} className="p-1 text-center font-normal">
                  {t(actionLabelKey(action))}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tableEntries.map((entry) => (
              <tr key={entry.key} className="border-t border-border/40">
                <td className="p-1 font-medium">{entry.label}</td>
                {ALL_ACTIONS.map((action) => (
                  <td key={action} className="p-1 text-center">
                    <input
                      type="checkbox"
                      checked={isChecked(entry.key, action)}
                      onChange={() => toggle(entry.key, action)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function EndpointsCard(props: {
  publicUrl: string;
  openapiUrl: string;
  tables: DbTable[];
}) {
  const t = useT();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("restApi.endpoints.heading")}</CardTitle>
        <CardDescription>{t("restApi.endpoints.subtitle")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void navigator.clipboard.writeText(props.publicUrl);
              toast.success(t("restApi.clients.copied"));
            }}
          >
            <Copy className="h-3 w-3" />
            {t("restApi.endpoints.copyBase")}
          </Button>
          <a
            className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs"
            href={props.openapiUrl}
            target="_blank"
            rel="noreferrer"
          >
            <Download className="h-3 w-3" />
            {t("restApi.endpoints.openapi")}
          </a>
        </div>
        {props.tables.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("restApi.endpoints.empty")}</p>
        ) : (
          <div className="rounded-md border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/30 text-left text-xs uppercase">
                <tr>
                  <th className="p-2">{t("restApi.endpoints.tableName")}</th>
                  <th className="p-2">{t("restApi.endpoints.routes")}</th>
                </tr>
              </thead>
              <tbody>
                {props.tables.map((table) => (
                  <tr key={table.id} className="border-t border-border">
                    <td className="p-2 font-medium">{table.name}</td>
                    <td className="p-2 font-mono text-xs">
                      <div>GET, POST {props.publicUrl}/{table.name}</div>
                      <div>
                        GET, PATCH, DELETE {props.publicUrl}/{table.name}/{`{id}`}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function AuditCard(props: {
  projectId: string;
  entries: Array<{
    id: string;
    actorKind: "user" | "client" | "anonymous";
    actorLabel: string | null;
    method: string;
    path: string;
    statusCode: number;
    durationMs: number | null;
    createdAt: string;
  }>;
  loading: boolean;
  onRefresh: () => void;
  formatDate: (input: string | Date) => string;
}) {
  const t = useT();
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>{t("restApi.audit.heading")}</CardTitle>
          <Button size="sm" variant="outline" onClick={props.onRefresh}>
            <RefreshCw className="h-3 w-3" />
            {t("restApi.audit.refresh")}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {props.entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("restApi.audit.empty")}</p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full text-xs">
              <thead className="bg-muted/30 text-left uppercase">
                <tr>
                  <th className="p-2">{t("restApi.audit.time")}</th>
                  <th className="p-2">{t("restApi.audit.actor")}</th>
                  <th className="p-2">{t("restApi.audit.method")}</th>
                  <th className="p-2">{t("restApi.audit.path")}</th>
                  <th className="p-2">{t("restApi.audit.status")}</th>
                  <th className="p-2">{t("restApi.audit.duration")}</th>
                </tr>
              </thead>
              <tbody>
                {props.entries.map((entry) => (
                  <tr key={entry.id} className="border-t border-border">
                    <td className="p-2 whitespace-nowrap">
                      {props.formatDate(entry.createdAt)}
                    </td>
                    <td className="p-2">
                      {entry.actorLabel ?? entry.actorKind}
                    </td>
                    <td className="p-2 font-mono">{entry.method}</td>
                    <td className="p-2 font-mono">{entry.path}</td>
                    <td className="p-2">{entry.statusCode}</td>
                    <td className="p-2">{entry.durationMs ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function RoleMultiSelect(props: {
  roles: RestApiRole[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  if (props.roles.length === 0) {
    return (
      <Select disabled>
        <option>—</option>
      </Select>
    );
  }
  return (
    <Select
      multiple
      value={props.value}
      onChange={(e) => {
        const selected = Array.from(e.target.selectedOptions).map((o) => o.value);
        props.onChange(selected);
      }}
    >
      {props.roles.map((role) => (
        <option key={role.id} value={role.id}>
          {role.name}
        </option>
      ))}
    </Select>
  );
}

function CodegenCard({ projectId }: { projectId: string }) {
  const t = useT();
  const api = useApi();
  const [stack, setStack] = useState<"node-express">("node-express");
  const [downloading, setDownloading] = useState(false);

  const previewQ = useQuery({
    queryKey: ["restApi", projectId, "codegen", stack],
    queryFn: () => api.restApi.codegen.result(projectId, { stack }),
    enabled: false,
  });

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const blob = await api.restApi.codegen.downloadZip(projectId, { stack });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${projectId}-${stack}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(t("restApi.codegen.downloadStarted"));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("restApi.codegen.error"),
      );
    } finally {
      setDownloading(false);
    }
  };

  const files = previewQ.data?.files ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Hammer className="h-4 w-4" />
          {t("restApi.codegen.heading")}
        </CardTitle>
        <CardDescription>{t("restApi.codegen.subtitle")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-xs text-muted-foreground">
          {t("restApi.codegen.includes")}
        </p>

        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label className="text-xs">{t("restApi.codegen.stack")}</Label>
            <Select
              value={stack}
              onChange={(e) => setStack(e.target.value as "node-express")}
              className="w-[260px]"
            >
              <option value="node-express">
                {t("restApi.codegen.stack.nodeExpress")}
              </option>
            </Select>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => previewQ.refetch()}
            disabled={previewQ.isFetching}
          >
            <RefreshCw className="mr-2 h-3 w-3" />
            {previewQ.isFetching
              ? t("restApi.codegen.previewLoading")
              : t("restApi.codegen.refresh")}
          </Button>
          <Button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
          >
            <Download className="mr-2 h-3 w-3" />
            {t("restApi.codegen.download")}
          </Button>
        </div>

        {files.length > 0 ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="font-medium">
                {t("restApi.codegen.preview")}
              </span>
              <span>
                {t("restApi.codegen.fileCount", { count: files.length })}
              </span>
            </div>
            <div className="max-h-72 overflow-auto rounded-md border bg-muted/30 p-2 text-xs font-mono">
              <ul className="space-y-1">
                {files.map((f) => (
                  <li
                    key={f.path}
                    className="flex items-center gap-2 text-muted-foreground"
                  >
                    <FileCode2 className="h-3 w-3 shrink-0" />
                    <span>{f.path}</span>
                    <span className="ml-auto text-[10px]">
                      {f.content.length} B
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            {t("restApi.codegen.empty")}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
