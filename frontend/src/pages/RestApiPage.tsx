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
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  Hammer,
  Key,
  PowerOff,
  Power,
  RefreshCw,
  Save,
  Shield,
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
import { useT } from "@/i18n/useT";
import { useFormatDate } from "@/i18n/format";
import { RuntimeHealthBanner } from "@/components/RuntimeHealthBanner";
import { useAskConfirm } from "@/components/ui/confirm-dialog";
import type { MessageKey } from "@/i18n/messages";

const ALL_ACTIONS: RestApiAction[] = ["list", "read", "create", "update", "delete"];
const ROLES_SECTION_ID = "rest-api-roles";
const READ_ACTIONS: RestApiAction[] = ["list", "read"];
const MIN_USER_PASSWORD = 6;

const actionLabelKey = (action: RestApiAction): MessageKey =>
  `restApi.permissions.action.${action}` as MessageKey;

function isEmailLike(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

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

function suggestedRoleIds(roles: RestApiRole[]): string[] {
  const defaults = roles.filter((role) => role.isDefault).map((role) => role.id);
  if (defaults.length > 0) return defaults;
  if (roles.length === 1) return [roles[0]!.id];
  return [];
}

function scrollToRoles() {
  document.getElementById(ROLES_SECTION_ID)?.scrollIntoView({
    behavior: "smooth",
    block: "start",
  });
}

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
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["restApi", projectId, "config"] });
      toast.success(t("restApi.status.saved"));
      if ((data.schemaWarnings ?? []).length > 0) {
        toast.warning(t("restApi.status.schemaWarnings"));
      }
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
  const swaggerUrl = `${runtimeBaseUrl}/docs/${config.slug}`;
  const postmanUrl = `${runtimeBaseUrl}/postman/${config.slug}.json`;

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
        <nav className="mt-3 flex flex-wrap gap-2 text-xs">
          {(
            [
              ["rest-api-status", "restApi.jump.status"],
              ["rest-api-roles", "restApi.jump.roles"],
              ["rest-api-tokens", "restApi.jump.tokens"],
              ["rest-api-users", "restApi.jump.users"],
              ["rest-api-endpoints", "restApi.jump.endpoints"],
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

      <RuntimeHealthBanner url={`${runtimeBaseUrl}/health`} />

      <StatusCard
        config={config}
        publicUrl={publicUrl}
        openapiUrl={openapiUrl}
        swaggerUrl={swaggerUrl}
        postmanUrl={postmanUrl}
        onSave={(patch) => updateMut.mutate(patch)}
        saving={updateMut.isPending}
      />

      <RolesCard
        projectId={projectId}
        roles={rolesQ.data ?? []}
        permissions={permsQ.data?.permissions ?? []}
        tables={tablesQ.data ?? []}
        loading={rolesQ.isLoading}
      />

      <ClientsCard
        projectId={projectId}
        roles={rolesQ.data ?? []}
        clients={clientsQ.data ?? []}
        loading={clientsQ.isLoading}
        formatDate={formatDate}
      />

      <UsersCard
        projectId={projectId}
        users={usersQ.data ?? []}
        roles={rolesQ.data ?? []}
        loading={usersQ.isLoading}
      />

      <EndpointsCard
        publicUrl={publicUrl}
        openapiUrl={openapiUrl}
        swaggerUrl={swaggerUrl}
        postmanUrl={postmanUrl}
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
  swaggerUrl: string;
  postmanUrl: string;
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
  const ask = useAskConfirm();
  const { config } = props;
  const [slug, setSlug] = useState(config.slug);
  const [basePath, setBasePath] = useState(config.basePath ?? "");
  const [description, setDescription] = useState(config.description ?? "");

  return (
    <Card id="rest-api-status" className="scroll-mt-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {t("restApi.status.heading")}
          <StatusBadge enabled={config.enabled} />
        </CardTitle>
        <CardDescription>
          <span className="inline-flex flex-wrap items-center gap-2">
            <a
              className="inline-flex items-center gap-1 text-primary hover:underline"
              href={props.publicUrl}
              target="_blank"
              rel="noreferrer"
            >
              {t("restApi.status.publicUrl")}: {props.publicUrl}
              <ExternalLink className="h-3 w-3" />
            </a>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2"
              onClick={() => {
                void navigator.clipboard.writeText(props.publicUrl);
                toast.success(t("restApi.status.urlCopied"));
              }}
            >
              <Copy className="h-3 w-3" />
              {t("restApi.status.copyUrl")}
            </Button>
          </span>
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="rest-api-slug">{t("restApi.status.slug")}</Label>
            <Input
              id="rest-api-slug"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
            />
            <FieldMessage>{t("restApi.status.slugDescription")}</FieldMessage>
          </div>
          <div>
            <Label htmlFor="rest-api-base-path">{t("restApi.status.basePath")}</Label>
            <Input
              id="rest-api-base-path"
              value={basePath}
              onChange={(e) => setBasePath(e.target.value)}
              placeholder="/api/v1"
            />
            <FieldMessage>{t("restApi.status.basePathHint")}</FieldMessage>
          </div>
        </div>
        <div>
          <Label htmlFor="rest-api-description">{t("restApi.status.description")}</Label>
          <Textarea
            id="rest-api-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
          />
        </div>
        {(config.schemaWarnings ?? []).length > 0 && (
          <div
            role="status"
            className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300"
          >
            <p className="font-semibold">{t("restApi.status.schemaWarnings")}</p>
            <p className="text-amber-800/80 dark:text-amber-300/80">
              {t("restApi.status.schemaWarningsHint")}
            </p>
            <ul className="space-y-1 font-mono">
              {(config.schemaWarnings ?? []).map((w, i) => (
                <li key={i}>• {w}</li>
              ))}
            </ul>
          </div>
        )}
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
              onClick={() => {
                ask({
                  title: t("restApi.status.disable"),
                  description: t("restApi.status.disableConfirm"),
                  onConfirm: () => props.onSave({ enabled: false }),
                });
              }}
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
            onClick={() => {
              ask({
                title: t("restApi.status.rotateSecret"),
                description: t("restApi.status.rotateConfirm"),
                onConfirm: () => props.onSave({ rotateSecret: true }),
              });
            }}
          >
            <RefreshCw className="h-4 w-4" />
            {t("restApi.status.rotateSecret")}
          </Button>
          <a
            href={props.swaggerUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
          >
            <ExternalLink className="h-3 w-3" />
            {t("restApi.status.swaggerLink")}
          </a>
          <a
            href={props.openapiUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
          >
            <Download className="h-3 w-3" />
            {t("restApi.status.openapiLink")}
          </a>
          <a
            href={`${props.postmanUrl}?download=true`}
            className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
          >
            <Download className="h-3 w-3" />
            {t("restApi.status.postmanLink")}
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
  formatDate: (input: string | Date) => string;
}) {
  const t = useT();
  const ask = useAskConfirm();
  const api = useApi();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [newToken, setNewToken] = useState<string | null>(null);
  const [rolesOverride, setRolesOverride] = useState<string[] | null>(null);
  const defaultRoleIds = useMemo(
    () => suggestedRoleIds(props.roles),
    [props.roles],
  );
  const selectedRoles = rolesOverride ?? defaultRoleIds;
  const nameOk = name.trim() !== "";
  const rolesOk = selectedRoles.length > 0 && props.roles.length > 0;
  const canCreate = nameOk && rolesOk;

  const createMut = useMutation({
    mutationFn: () =>
      api.restApi.clients.create(props.projectId, {
        name: name.trim(),
        roleIds: selectedRoles,
      }),
    onSuccess: (data) => {
      setName("");
      setNameTouched(false);
      setRolesOverride(null);
      setNewToken(data.token);
      qc.invalidateQueries({ queryKey: ["restApi", props.projectId, "clients"] });
      toast.success(t("restApi.clients.created"));
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : t("restApi.clients.createError")),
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
    <Card id="rest-api-tokens" className="scroll-mt-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Key className="h-4 w-4" />
          {t("restApi.clients.heading")}
        </CardTitle>
        <CardDescription>{t("restApi.clients.subtitle")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-4 rounded-lg border border-border bg-muted/20 p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="rest-api-token-name">{t("restApi.clients.name")}</Label>
              <Input
                id="rest-api-token-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => setNameTouched(true)}
                placeholder={t("restApi.clients.namePlaceholder")}
                aria-invalid={nameTouched && !nameOk}
              />
              {nameTouched && !nameOk ? (
                <FieldMessage tone="error">{t("restApi.clients.nameRequired")}</FieldMessage>
              ) : (
                <FieldMessage>{t("restApi.clients.nameHint")}</FieldMessage>
              )}
            </div>
          </div>
          <div>
            <Label>{t("restApi.clients.roles")}</Label>
            <FieldMessage>{t("restApi.roles.selectHint")}</FieldMessage>
            <div className="mt-2">
              <RoleMultiSelect
                roles={props.roles}
                value={selectedRoles}
                onChange={setRolesOverride}
              />
            </div>
            {props.roles.length > 0 && selectedRoles.length === 0 ? (
              <FieldMessage tone="error">{t("restApi.clients.needRole")}</FieldMessage>
            ) : null}
          </div>
          <div className="flex justify-end">
            <Button
              disabled={createMut.isPending || !canCreate}
              onClick={() => createMut.mutate()}
            >
              <Key className="h-4 w-4" />
              {t("restApi.clients.create")}
            </Button>
          </div>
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

        {props.loading ? (
          <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
        ) : props.clients.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("restApi.clients.empty")}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/30 text-left text-xs uppercase">
                <tr>
                  <th className="p-2">{t("restApi.clients.name")}</th>
                  <th className="p-2">{t("restApi.clients.roles")}</th>
                  <th className="p-2">{t("restApi.clients.lastUsed")}</th>
                  <th className="p-2">{t("restApi.clients.prefix")}</th>
                  <th className="p-2"></th>
                </tr>
              </thead>
              <tbody>
                {props.clients.map((c) => (
                  <tr
                    key={c.id}
                    className={cn(
                      "border-t border-border",
                      c.revokedAt && "opacity-60",
                    )}
                  >
                    <td className="p-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {c.name}
                        {c.revokedAt ? (
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">
                            {t("restApi.clients.revoked")}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="p-2 text-xs text-muted-foreground">
                      {c.roles.join(", ") || "—"}
                    </td>
                    <td className="p-2 text-xs text-muted-foreground">
                      {c.lastUsedAt
                        ? props.formatDate(c.lastUsedAt)
                        : t("restApi.clients.never")}
                    </td>
                    <td className="p-2 font-mono text-xs">{c.prefix}</td>
                    <td className="p-2 text-right">
                      <div className="flex flex-wrap justify-end gap-1">
                        {!c.revokedAt && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              ask({
                                title: t("restApi.clients.revoke"),
                                description: t("restApi.clients.revokeConfirm", {
                                  name: c.name,
                                }),
                                onConfirm: () => revokeMut.mutate(c.id),
                              });
                            }}
                          >
                            {t("restApi.clients.revoke")}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => {
                            ask({
                              title: t("common.delete"),
                              description: t("restApi.clients.deleteConfirm", {
                                name: c.name,
                              }),
                              onConfirm: () => deleteMut.mutate(c.id),
                            });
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
  const ask = useAskConfirm();
  const api = useApi();
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [rolesOverride, setRolesOverride] = useState<string[] | null>(null);
  const defaultRoleIds = useMemo(
    () => suggestedRoleIds(props.roles),
    [props.roles],
  );
  const selectedRoles = rolesOverride ?? defaultRoleIds;
  const emailOk = isEmailLike(email);
  const passwordOk = password.length >= MIN_USER_PASSWORD;
  const rolesOk = selectedRoles.length > 0 && props.roles.length > 0;
  const canCreate = emailOk && passwordOk && rolesOk;
  const passwordTooShort = password.length > 0 && !passwordOk;

  const createMut = useMutation({
    mutationFn: () =>
      api.restApi.users.create(props.projectId, {
        email: email.trim(),
        password,
        roleIds: selectedRoles,
      }),
    onSuccess: () => {
      setEmail("");
      setPassword("");
      setEmailTouched(false);
      setPasswordTouched(false);
      setRolesOverride(null);
      qc.invalidateQueries({ queryKey: ["restApi", props.projectId, "users"] });
      toast.success(t("restApi.users.created"));
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : t("restApi.users.createError")),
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
    <Card id="rest-api-users" className="scroll-mt-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserPlus className="h-4 w-4" />
          {t("restApi.users.heading")}
        </CardTitle>
        <CardDescription>{t("restApi.users.subtitle")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-4 rounded-lg border border-border bg-muted/20 p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="rest-api-user-email">{t("restApi.users.email")}</Label>
              <Input
                id="rest-api-user-email"
                type="email"
                autoComplete="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={() => setEmailTouched(true)}
                placeholder={t("restApi.users.emailPlaceholder")}
                aria-invalid={emailTouched && !emailOk}
                className={emailTouched && !emailOk ? "border-destructive" : undefined}
              />
              {emailTouched && !emailOk ? (
                <FieldMessage tone="error">{t("restApi.users.emailInvalid")}</FieldMessage>
              ) : null}
            </div>
            <div>
              <Label htmlFor="rest-api-user-password">{t("restApi.users.password")}</Label>
              <div className="relative">
                <Input
                  id="rest-api-user-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onBlur={() => setPasswordTouched(true)}
                  aria-invalid={passwordTooShort || (passwordTouched && !passwordOk)}
                  aria-describedby="rest-api-user-password-hint"
                  className={cn(
                    "pr-10",
                    (passwordTooShort || (passwordTouched && !passwordOk)) && "border-destructive",
                  )}
                />
                <button
                  type="button"
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={
                    showPassword
                      ? t("restApi.users.passwordHide")
                      : t("restApi.users.passwordShow")
                  }
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <FieldMessage
                tone={passwordTooShort || (passwordTouched && !passwordOk) ? "error" : "hint"}
              >
                <span id="rest-api-user-password-hint">
                  {passwordTooShort
                    ? t("restApi.users.passwordShort", { count: password.length })
                    : t("restApi.users.passwordHint")}
                </span>
              </FieldMessage>
            </div>
          </div>
          <div>
            <Label>{t("restApi.users.roles")}</Label>
            <FieldMessage>{t("restApi.roles.selectHint")}</FieldMessage>
            <div className="mt-2">
              <RoleMultiSelect
                roles={props.roles}
                value={selectedRoles}
                onChange={setRolesOverride}
              />
            </div>
            {props.roles.length > 0 && selectedRoles.length === 0 ? (
              <FieldMessage tone="error">{t("restApi.users.needRole")}</FieldMessage>
            ) : null}
          </div>
          <div className="flex justify-end">
            <Button
              disabled={createMut.isPending || !canCreate}
              onClick={() => createMut.mutate()}
            >
              <UserPlus className="h-4 w-4" />
              {t("restApi.users.create")}
            </Button>
          </div>
        </div>

        {props.loading ? (
          <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
        ) : props.users.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("restApi.users.empty")}</p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-border">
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
                          {u.status === "active"
                            ? t("restApi.users.disable")
                            : t("restApi.users.enable")}
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => {
                            ask({
                              title: t("common.delete"),
                              description: t("restApi.users.deleteConfirm", {
                                email: u.email,
                              }),
                              onConfirm: () => deleteMut.mutate(u.id),
                            });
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
  const ask = useAskConfirm();
  const api = useApi();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const createMut = useMutation({
    mutationFn: () =>
      api.restApi.roles.create(props.projectId, {
        name,
        description: description || null,
        isDefault: props.roles.length === 0,
      }),
    onSuccess: () => {
      setName("");
      setDescription("");
      qc.invalidateQueries({ queryKey: ["restApi", props.projectId, "roles"] });
      qc.invalidateQueries({ queryKey: ["restApi", props.projectId, "permissions"] });
      toast.success(t("restApi.roles.created"));
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : t("restApi.status.error")),
  });

  const seedMut = useMutation({
    mutationFn: async () => {
      const admin = await api.restApi.roles.create(props.projectId, {
        name: t("restApi.roles.preset.admin.name"),
        description: t("restApi.roles.preset.admin.description"),
        isDefault: true,
      });
      await api.restApi.roles.setPermissions(
        props.projectId,
        admin.id,
        ALL_ACTIONS.map((action) => ({ tableId: null, action })),
      );
      const reader = await api.restApi.roles.create(props.projectId, {
        name: t("restApi.roles.preset.reader.name"),
        description: t("restApi.roles.preset.reader.description"),
      });
      await api.restApi.roles.setPermissions(
        props.projectId,
        reader.id,
        READ_ACTIONS.map((action) => ({ tableId: null, action })),
      );
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["restApi", props.projectId, "roles"] });
      qc.invalidateQueries({ queryKey: ["restApi", props.projectId, "permissions"] });
      toast.success(t("restApi.roles.preset.created"));
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : t("restApi.status.error")),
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
    <Card id={ROLES_SECTION_ID} className="scroll-mt-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Shield className="h-4 w-4" />
          {t("restApi.roles.heading")}
        </CardTitle>
        <CardDescription>{t("restApi.roles.subtitle")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {props.roles.length === 0 && !props.loading ? (
          <div className="space-y-3 rounded-md border border-dashed border-primary/40 bg-primary/5 p-4">
            <div>
              <p className="text-sm font-medium">{t("restApi.roles.emptyHint")}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("restApi.roles.preset.hint")}
              </p>
            </div>
            <Button
              type="button"
              disabled={seedMut.isPending}
              onClick={() => seedMut.mutate()}
            >
              <Shield className="h-4 w-4" />
              {seedMut.isPending ? t("common.saving") : t("restApi.roles.preset.create")}
            </Button>
          </div>
        ) : null}

        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[160px]">
            <Label>{t("restApi.roles.name")}</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("restApi.roles.namePlaceholder")}
            />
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

        {props.loading ? (
          <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
        ) : props.roles.length === 0 ? null : (
          <div className="space-y-3">
            {props.roles.map((role) => {
              const rolePerms = props.permissions.filter((p) => p.roleId === role.id);
              return (
              <RoleRow
                key={`${role.id}:${rolePerms.map((p) => `${p.tableId}:${p.action}`).join("|")}`}
                role={role}
                tables={props.tables}
                permissions={rolePerms}
                onDelete={() => {
                  ask({
                    title: t("common.delete"),
                    description: t("restApi.roles.deleteConfirm", {
                      name: role.name,
                    }),
                    onConfirm: () => deleteMut.mutate(role.id),
                  });
                }}
                onSave={(perms) =>
                  savePermsMut.mutate({ roleId: role.id, permissions: perms })
                }
              />
              );
            })}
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

  const toggleRow = (key: string) => {
    const allOn = ALL_ACTIONS.every((action) => isChecked(key, action));
    setState((prev) => {
      const next = new Map(prev);
      if (allOn) next.delete(key);
      else next.set(key, new Set(ALL_ACTIONS));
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
          <div className="flex items-center gap-2">
            <span className="font-medium">{props.role.name}</span>
            {props.role.isDefault ? (
              <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                {t("restApi.roles.default")}
              </span>
            ) : null}
          </div>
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
              <th className="p-1 font-normal">{t("restApi.permissions.table")}</th>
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
                <td className="p-1.5 font-medium">
                  <button
                    type="button"
                    className="text-left hover:underline"
                    title={t("restApi.roles.toggleRow")}
                    onClick={() => toggleRow(entry.key)}
                  >
                    {entry.label}
                  </button>
                </td>
                {ALL_ACTIONS.map((action) => (
                  <td key={action} className="p-1.5 text-center">
                    <input
                      type="checkbox"
                      className="h-4 w-4 cursor-pointer accent-primary"
                      checked={isChecked(entry.key, action)}
                      onChange={() => toggle(entry.key, action)}
                      aria-label={`${entry.label} ${t(actionLabelKey(action))}`}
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
  swaggerUrl: string;
  postmanUrl: string;
  tables: DbTable[];
}) {
  const t = useT();
  return (
    <Card id="rest-api-endpoints" className="scroll-mt-6">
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
            href={props.swaggerUrl}
            target="_blank"
            rel="noreferrer"
          >
            <ExternalLink className="h-3 w-3" />
            {t("restApi.endpoints.swagger")}
          </a>
          <a
            className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs"
            href={`${props.openapiUrl}?download=true`}
          >
            <Download className="h-3 w-3" />
            {t("restApi.endpoints.openapi")}
          </a>
          <a
            className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs"
            href={`${props.postmanUrl}?download=true`}
          >
            <Download className="h-3 w-3" />
            {t("restApi.endpoints.postman")}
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
        {props.loading ? (
          <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
        ) : props.entries.length === 0 ? (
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
                    <td
                      className={cn(
                        "p-2 font-medium",
                        entry.statusCode >= 500
                          ? "text-destructive"
                          : entry.statusCode >= 400
                            ? "text-amber-600"
                            : "text-green-600",
                      )}
                    >
                      {entry.statusCode}
                    </td>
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
  const t = useT();
  if (props.roles.length === 0) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-dashed border-border px-3 py-3">
        <p className="text-sm text-muted-foreground">{t("restApi.access.needRole")}</p>
        <Button type="button" size="sm" variant="outline" onClick={scrollToRoles}>
          {t("restApi.access.needRoleCta")}
        </Button>
      </div>
    );
  }
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {props.roles.map((role) => {
        const checked = props.value.includes(role.id);
        return (
          <button
            key={role.id}
            type="button"
            onClick={() => {
              props.onChange(
                checked
                  ? props.value.filter((id) => id !== role.id)
                  : [...props.value, role.id],
              );
            }}
            className={cn(
              "flex items-start gap-3 rounded-md border px-3 py-2.5 text-left transition-colors",
              checked
                ? "border-primary bg-primary/10"
                : "border-border bg-card hover:bg-accent/40",
            )}
            aria-pressed={checked}
          >
            <span
              className={cn(
                "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border",
                checked
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-muted-foreground/40",
              )}
            >
              {checked ? <CheckCircle2 className="h-3 w-3" /> : null}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="font-medium">{role.name}</span>
                {role.isDefault ? (
                  <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    {t("restApi.roles.default")}
                  </span>
                ) : null}
              </span>
              {role.description ? (
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {role.description}
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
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
    enabled: true,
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
