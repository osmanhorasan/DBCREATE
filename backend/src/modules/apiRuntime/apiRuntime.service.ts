import { randomBytes, randomUUID } from "node:crypto";
import { getDb } from "../../db/sqlite";
import { hashPassword, verifyPassword } from "../../shared/passwords";
import { slugify } from "../../shared/slug";
import { collectPhysicalSchemaWarnings, publishProject } from "../publish/publish.service";

export type RuntimeAction =
  | "list"
  | "read"
  | "create"
  | "update"
  | "delete";

export const RUNTIME_ACTIONS: RuntimeAction[] = [
  "list",
  "read",
  "create",
  "update",
  "delete",
];

export type ApiProject = {
  id: string;
  projectId: string;
  slug: string;
  enabled: boolean;
  published: boolean;
  publishedAt: string | null;
  publishedSlug: string | null;
  basePath: string | null;
  description: string | null;
  createdAt: string;
  updatedAt: string;
  schemaWarnings?: string[];
};

export type ApiClient = {
  id: string;
  apiProjectId: string;
  name: string;
  prefix: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  updatedAt: string;
  roles: string[];
};

export type ApiUser = {
  id: string;
  apiProjectId: string;
  email: string;
  status: "active" | "disabled";
  createdAt: string;
  updatedAt: string;
  roles: string[];
};

export type ApiRole = {
  id: string;
  apiProjectId: string;
  name: string;
  description: string | null;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ApiPermission = {
  id: string;
  apiProjectId: string;
  roleId: string;
  tableId: string | null;
  action: RuntimeAction;
  conditionJson: string | null;
  fieldMaskJson: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ApiAuditEntry = {
  id: string;
  apiProjectId: string;
  actorKind: "user" | "client" | "anonymous";
  actorId: string | null;
  actorLabel: string | null;
  method: string;
  path: string;
  tableName: string | null;
  action: string | null;
  statusCode: number;
  ip: string | null;
  userAgent: string | null;
  durationMs: number | null;
  createdAt: string;
};

type ApiProjectRow = {
  id: string;
  project_id: string;
  slug: string;
  enabled: number;
  published: number | null;
  published_at: string | null;
  published_slug: string | null;
  base_path: string | null;
  jwt_secret: string;
  description: string | null;
  created_at: string;
  updated_at: string;
};

type ApiClientRow = {
  id: string;
  api_project_id: string;
  name: string;
  prefix: string;
  secret_hash: string;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
  updated_at: string;
};

type ApiUserRow = {
  id: string;
  api_project_id: string;
  email: string;
  password_hash: string;
  status: string;
  created_at: string;
  updated_at: string;
};

type ApiRoleRow = {
  id: string;
  api_project_id: string;
  name: string;
  description: string | null;
  is_default: number;
  created_at: string;
  updated_at: string;
};

type ApiPermissionRow = {
  id: string;
  api_project_id: string;
  role_id: string;
  table_id: string | null;
  action: string;
  condition_json: string | null;
  field_mask_json: string | null;
  created_at: string;
  updated_at: string;
};

type ApiAuditRow = {
  id: string;
  api_project_id: string;
  actor_kind: string;
  actor_id: string | null;
  actor_label: string | null;
  method: string;
  path: string;
  table_name: string | null;
  action: string | null;
  status_code: number;
  ip: string | null;
  user_agent: string | null;
  duration_ms: number | null;
  created_at: string;
};

const mapProject = (row: ApiProjectRow): ApiProject => ({
  id: row.id,
  projectId: row.project_id,
  slug: row.slug,
  enabled: Boolean(row.enabled),
  published: Boolean(row.published),
  publishedAt: row.published_at,
  publishedSlug: row.published_slug,
  basePath: row.base_path,
  description: row.description,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const attachSchemaWarnings = async (project: ApiProject): Promise<ApiProject> => ({
  ...project,
  schemaWarnings: project.published ? await collectPhysicalSchemaWarnings(project.projectId) : [],
});

const mapClient = (row: ApiClientRow, roles: string[]): ApiClient => ({
  id: row.id,
  apiProjectId: row.api_project_id,
  name: row.name,
  prefix: row.prefix,
  lastUsedAt: row.last_used_at,
  revokedAt: row.revoked_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  roles,
});

const mapUser = (row: ApiUserRow, roles: string[]): ApiUser => ({
  id: row.id,
  apiProjectId: row.api_project_id,
  email: row.email,
  status: row.status === "disabled" ? "disabled" : "active",
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  roles,
});

const mapRole = (row: ApiRoleRow): ApiRole => ({
  id: row.id,
  apiProjectId: row.api_project_id,
  name: row.name,
  description: row.description,
  isDefault: Boolean(row.is_default),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const mapPermission = (row: ApiPermissionRow): ApiPermission => ({
  id: row.id,
  apiProjectId: row.api_project_id,
  roleId: row.role_id,
  tableId: row.table_id,
  action: row.action as RuntimeAction,
  conditionJson: row.condition_json,
  fieldMaskJson: row.field_mask_json,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const mapAudit = (row: ApiAuditRow): ApiAuditEntry => ({
  id: row.id,
  apiProjectId: row.api_project_id,
  actorKind:
    row.actor_kind === "user" || row.actor_kind === "client"
      ? row.actor_kind
      : "anonymous",
  actorId: row.actor_id,
  actorLabel: row.actor_label,
  method: row.method,
  path: row.path,
  tableName: row.table_name,
  action: row.action,
  statusCode: row.status_code,
  ip: row.ip,
  userAgent: row.user_agent,
  durationMs: row.duration_ms,
  createdAt: row.created_at,
});

const generateUniqueSlug = async (base: string, ignoreApiProjectId?: string) => {
  const db = await getDb();
  const cleaned = slugify(base);
  let candidate = cleaned;
  let suffix = 0;
  for (;;) {
    const row = await db.get<{ id: string }>(
      `SELECT id FROM api_projects WHERE slug = ?`,
      candidate,
    );
    if (!row || row.id === ignoreApiProjectId) return candidate;
    suffix += 1;
    candidate = `${cleaned}-${suffix}`;
  }
};

export const getApiProjectByProjectId = async (
  projectId: string,
): Promise<ApiProject | null> => {
  const db = await getDb();
  const row = await db.get<ApiProjectRow>(
    `SELECT * FROM api_projects WHERE project_id = ?`,
    projectId,
  );
  return row ? mapProject(row) : null;
};

export const getApiProjectInternal = async (
  projectId: string,
): Promise<ApiProjectRow | null> => {
  const db = await getDb();
  const row = await db.get<ApiProjectRow>(
    `SELECT * FROM api_projects WHERE project_id = ?`,
    projectId,
  );
  return row ?? null;
};

export const getApiProjectBySlug = async (
  slug: string,
): Promise<(ApiProject & { jwtSecret: string }) | null> => {
  const db = await getDb();
  const row = await db.get<ApiProjectRow>(
    `SELECT * FROM api_projects WHERE slug = ?`,
    slug,
  );
  if (!row) return null;
  return { ...mapProject(row), jwtSecret: row.jwt_secret };
};

export const ensureApiProject = async (
  projectId: string,
  projectName: string,
): Promise<ApiProject> => {
  const existing = await getApiProjectByProjectId(projectId);
  if (existing) return existing;

  const db = await getDb();
  const id = randomUUID();
  const now = new Date().toISOString();
  const slug = await generateUniqueSlug(projectName);
  const jwtSecret = randomBytes(48).toString("hex");

  await db.run(
    `INSERT INTO api_projects (id, project_id, slug, enabled, base_path, jwt_secret, description, created_at, updated_at)
       VALUES (?, ?, ?, 0, NULL, ?, NULL, ?, ?)`,
    id,
    projectId,
    slug,
    jwtSecret,
    now,
    now,
  );

  return {
    id,
    projectId,
    slug,
    enabled: false,
    published: false,
    publishedAt: null,
    publishedSlug: null,
    basePath: null,
    description: null,
    createdAt: now,
    updatedAt: now,
  };
};

export const updateApiProject = async (
  projectId: string,
  patch: {
    enabled?: boolean | undefined;
    slug?: string | undefined;
    basePath?: string | null | undefined;
    description?: string | null | undefined;
    rotateSecret?: boolean | undefined;
  },
): Promise<
  | { ok: true; data: ApiProject }
  | { ok: false; reason: "not_found" | "slug_conflict" | "publish_failed"; error?: string }
> => {
  const db = await getDb();
  const existing = await getApiProjectInternal(projectId);
  if (!existing) return { ok: false, reason: "not_found" };

  let nextSlug = existing.slug;
  if (patch.slug !== undefined) {
    const desired = slugify(patch.slug);
    if (desired !== existing.slug) {
      const taken = await db.get<{ id: string }>(
        `SELECT id FROM api_projects WHERE slug = ? AND id != ?`,
        desired,
        existing.id,
      );
      if (taken) return { ok: false, reason: "slug_conflict" };
      nextSlug = desired;
    }
  }

  const nextEnabled = patch.enabled === undefined ? existing.enabled : patch.enabled ? 1 : 0;
  const nextBasePath = patch.basePath === undefined ? existing.base_path : patch.basePath;
  const nextDescription =
    patch.description === undefined ? existing.description : patch.description;
  const nextJwtSecret = patch.rotateSecret
    ? randomBytes(48).toString("hex")
    : existing.jwt_secret;
  const now = new Date().toISOString();

  await db.run(
    `UPDATE api_projects
       SET slug = ?, enabled = ?, base_path = ?, description = ?, jwt_secret = ?, updated_at = ?
       WHERE id = ?`,
    nextSlug,
    nextEnabled,
    nextBasePath,
    nextDescription,
    nextJwtSecret,
    now,
    existing.id,
  );

  let publishWarnings: string[] = [];
  if (nextEnabled === 1) {
    const published = await publishProject(projectId);
    if (!published.ok) {
      if (!existing.enabled) {
        await db.run(`UPDATE api_projects SET enabled = 0, updated_at = ? WHERE id = ?`, now, existing.id);
      }
      return { ok: false, reason: "publish_failed", error: published.error };
    }
    publishWarnings = published.warnings;
  }

  const updated = await getApiProjectInternal(projectId);
  if (!updated) return { ok: false, reason: "not_found" };
  const attached = await attachSchemaWarnings(mapProject(updated));
  const schemaWarnings = [...new Set([...publishWarnings, ...(attached.schemaWarnings ?? [])])];
  return { ok: true, data: { ...attached, schemaWarnings } };
};

const loadRoleNamesForClient = async (apiClientId: string) => {
  const db = await getDb();
  const rows = await db.all<{ name: string }[]>(
    `SELECT r.name FROM api_client_roles cr
       JOIN api_roles r ON r.id = cr.role_id
       WHERE cr.api_client_id = ?
       ORDER BY r.name ASC`,
    apiClientId,
  );
  return rows.map((r) => r.name);
};

const loadRoleNamesForUser = async (apiUserId: string) => {
  const db = await getDb();
  const rows = await db.all<{ name: string }[]>(
    `SELECT r.name FROM api_user_roles ur
       JOIN api_roles r ON r.id = ur.role_id
       WHERE ur.api_user_id = ?
       ORDER BY r.name ASC`,
    apiUserId,
  );
  return rows.map((r) => r.name);
};

const loadDefaultRoleIds = async (apiProjectId: string) => {
  const db = await getDb();
  const rows = await db.all<{ id: string }[]>(
    `SELECT id FROM api_roles
       WHERE api_project_id = ? AND is_default = 1
       ORDER BY name ASC`,
    apiProjectId,
  );
  return rows.map((r) => r.id);
};

export const listClients = async (apiProjectId: string): Promise<ApiClient[]> => {
  const db = await getDb();
  const rows = await db.all<ApiClientRow[]>(
    `SELECT * FROM api_clients WHERE api_project_id = ? ORDER BY created_at DESC`,
    apiProjectId,
  );
  const list: ApiClient[] = [];
  for (const row of rows) {
    const roles = await loadRoleNamesForClient(row.id);
    list.push(mapClient(row, roles));
  }
  return list;
};

export const createClient = async (
  apiProjectId: string,
  input: { name: string; roleIds: string[] },
): Promise<{ client: ApiClient; plainSecret: string }> => {
  const db = await getDb();
  const id = randomUUID();
  const prefix = randomBytes(4).toString("hex");
  const secret = randomBytes(24).toString("hex");
  const token = `${prefix}.${secret}`;
  const secretHash = hashPassword(secret);
  const now = new Date().toISOString();

  await db.run(
    `INSERT INTO api_clients (id, api_project_id, name, prefix, secret_hash, last_used_at, revoked_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?)`,
    id,
    apiProjectId,
    input.name,
    prefix,
    secretHash,
    now,
    now,
  );

  for (const roleId of input.roleIds) {
    await db.run(
      `INSERT OR IGNORE INTO api_client_roles (api_client_id, role_id) VALUES (?, ?)`,
      id,
      roleId,
    );
  }

  const roles = await loadRoleNamesForClient(id);
  const row = await db.get<ApiClientRow>(`SELECT * FROM api_clients WHERE id = ?`, id);
  if (!row) throw new Error("client_insert_failed");
  return { client: mapClient(row, roles), plainSecret: token };
};

export const revokeClient = async (
  apiProjectId: string,
  clientId: string,
): Promise<boolean> => {
  const db = await getDb();
  const now = new Date().toISOString();
  const result = await db.run(
    `UPDATE api_clients SET revoked_at = ?, updated_at = ? WHERE id = ? AND api_project_id = ?`,
    now,
    now,
    clientId,
    apiProjectId,
  );
  return (result.changes ?? 0) > 0;
};

export const deleteClient = async (
  apiProjectId: string,
  clientId: string,
): Promise<boolean> => {
  const db = await getDb();
  const result = await db.run(
    `DELETE FROM api_clients WHERE id = ? AND api_project_id = ?`,
    clientId,
    apiProjectId,
  );
  return (result.changes ?? 0) > 0;
};

export const getClientByPrefix = async (
  apiProjectId: string,
  prefix: string,
): Promise<ApiClientRow | null> => {
  const db = await getDb();
  const row = await db.get<ApiClientRow>(
    `SELECT * FROM api_clients WHERE api_project_id = ? AND prefix = ? AND revoked_at IS NULL`,
    apiProjectId,
    prefix,
  );
  return row ?? null;
};

export const verifyClientSecret = (storedHash: string, plainSecret: string) =>
  verifyPassword(plainSecret, storedHash);

export const touchClient = async (clientId: string) => {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.run(`UPDATE api_clients SET last_used_at = ? WHERE id = ?`, now, clientId);
};

export const listUsers = async (apiProjectId: string): Promise<ApiUser[]> => {
  const db = await getDb();
  const rows = await db.all<ApiUserRow[]>(
    `SELECT * FROM api_users WHERE api_project_id = ? ORDER BY created_at DESC`,
    apiProjectId,
  );
  const list: ApiUser[] = [];
  for (const row of rows) {
    const roles = await loadRoleNamesForUser(row.id);
    list.push(mapUser(row, roles));
  }
  return list;
};

export const createUser = async (
  apiProjectId: string,
  input: { email: string; password: string; roleIds: string[] },
): Promise<
  | { ok: true; data: ApiUser }
  | { ok: false; reason: "duplicate" }
> => {
  const db = await getDb();
  const email = input.email.trim().toLowerCase();
  const existing = await db.get<{ id: string }>(
    `SELECT id FROM api_users WHERE api_project_id = ? AND email = ?`,
    apiProjectId,
    email,
  );
  if (existing) return { ok: false, reason: "duplicate" };

  const id = randomUUID();
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO api_users (id, api_project_id, email, password_hash, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'active', ?, ?)`,
    id,
    apiProjectId,
    email,
    hashPassword(input.password),
    now,
    now,
  );
  const roleIds =
    input.roleIds.length > 0 ? input.roleIds : await loadDefaultRoleIds(apiProjectId);
  for (const roleId of roleIds) {
    await db.run(
      `INSERT OR IGNORE INTO api_user_roles (api_user_id, role_id) VALUES (?, ?)`,
      id,
      roleId,
    );
  }
  const roles = await loadRoleNamesForUser(id);
  const row = await db.get<ApiUserRow>(`SELECT * FROM api_users WHERE id = ?`, id);
  if (!row) throw new Error("user_insert_failed");
  return { ok: true, data: mapUser(row, roles) };
};

export const updateUser = async (
  apiProjectId: string,
  userId: string,
  patch: {
    password?: string | undefined;
    status?: "active" | "disabled" | undefined;
    roleIds?: string[] | undefined;
  },
): Promise<{ ok: true; data: ApiUser } | { ok: false; reason: "not_found" }> => {
  const db = await getDb();
  const existing = await db.get<ApiUserRow>(
    `SELECT * FROM api_users WHERE id = ? AND api_project_id = ?`,
    userId,
    apiProjectId,
  );
  if (!existing) return { ok: false, reason: "not_found" };

  const now = new Date().toISOString();
  if (patch.password) {
    await db.run(
      `UPDATE api_users SET password_hash = ?, updated_at = ? WHERE id = ?`,
      hashPassword(patch.password),
      now,
      userId,
    );
  }
  if (patch.status) {
    await db.run(
      `UPDATE api_users SET status = ?, updated_at = ? WHERE id = ?`,
      patch.status,
      now,
      userId,
    );
  }
  if (patch.roleIds) {
    await db.run(`DELETE FROM api_user_roles WHERE api_user_id = ?`, userId);
    for (const roleId of patch.roleIds) {
      await db.run(
        `INSERT OR IGNORE INTO api_user_roles (api_user_id, role_id) VALUES (?, ?)`,
        userId,
        roleId,
      );
    }
  }

  const roles = await loadRoleNamesForUser(userId);
  const row = await db.get<ApiUserRow>(`SELECT * FROM api_users WHERE id = ?`, userId);
  if (!row) return { ok: false, reason: "not_found" };
  return { ok: true, data: mapUser(row, roles) };
};

export const deleteUser = async (
  apiProjectId: string,
  userId: string,
): Promise<boolean> => {
  const db = await getDb();
  const result = await db.run(
    `DELETE FROM api_users WHERE id = ? AND api_project_id = ?`,
    userId,
    apiProjectId,
  );
  return (result.changes ?? 0) > 0;
};

export const findUserByEmail = async (
  apiProjectId: string,
  email: string,
): Promise<ApiUserRow | null> => {
  const db = await getDb();
  const row = await db.get<ApiUserRow>(
    `SELECT * FROM api_users WHERE api_project_id = ? AND email = ?`,
    apiProjectId,
    email.toLowerCase(),
  );
  return row ?? null;
};

export const verifyUserPassword = (password: string, storedHash: string) =>
  verifyPassword(password, storedHash);

export const findUserById = async (
  apiProjectId: string,
  userId: string,
): Promise<ApiUser | null> => {
  const db = await getDb();
  const row = await db.get<ApiUserRow>(
    `SELECT * FROM api_users WHERE id = ? AND api_project_id = ?`,
    userId,
    apiProjectId,
  );
  if (!row) return null;
  const roles = await loadRoleNamesForUser(row.id);
  return mapUser(row, roles);
};

export const listRoles = async (apiProjectId: string): Promise<ApiRole[]> => {
  const db = await getDb();
  const rows = await db.all<ApiRoleRow[]>(
    `SELECT * FROM api_roles WHERE api_project_id = ? ORDER BY name ASC`,
    apiProjectId,
  );
  return rows.map(mapRole);
};

export const createRole = async (
  apiProjectId: string,
  input: {
    name: string;
    description?: string | null | undefined;
    isDefault?: boolean | undefined;
  },
): Promise<{ ok: true; data: ApiRole } | { ok: false; reason: "duplicate" }> => {
  const db = await getDb();
  const existing = await db.get<{ id: string }>(
    `SELECT id FROM api_roles WHERE api_project_id = ? AND name = ?`,
    apiProjectId,
    input.name,
  );
  if (existing) return { ok: false, reason: "duplicate" };

  const id = randomUUID();
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO api_roles (id, api_project_id, name, description, is_default, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    id,
    apiProjectId,
    input.name,
    input.description ?? null,
    input.isDefault ? 1 : 0,
    now,
    now,
  );
  const row = await db.get<ApiRoleRow>(`SELECT * FROM api_roles WHERE id = ?`, id);
  if (!row) throw new Error("role_insert_failed");
  return { ok: true, data: mapRole(row) };
};

export const updateRole = async (
  apiProjectId: string,
  roleId: string,
  patch: {
    name?: string | undefined;
    description?: string | null | undefined;
    isDefault?: boolean | undefined;
  },
): Promise<
  | { ok: true; data: ApiRole }
  | { ok: false; reason: "not_found" | "duplicate" }
> => {
  const db = await getDb();
  const existing = await db.get<ApiRoleRow>(
    `SELECT * FROM api_roles WHERE id = ? AND api_project_id = ?`,
    roleId,
    apiProjectId,
  );
  if (!existing) return { ok: false, reason: "not_found" };

  if (patch.name && patch.name !== existing.name) {
    const dup = await db.get<{ id: string }>(
      `SELECT id FROM api_roles WHERE api_project_id = ? AND name = ? AND id != ?`,
      apiProjectId,
      patch.name,
      roleId,
    );
    if (dup) return { ok: false, reason: "duplicate" };
  }

  const now = new Date().toISOString();
  await db.run(
    `UPDATE api_roles SET name = ?, description = ?, is_default = ?, updated_at = ? WHERE id = ?`,
    patch.name ?? existing.name,
    patch.description === undefined ? existing.description : patch.description,
    patch.isDefault === undefined ? existing.is_default : patch.isDefault ? 1 : 0,
    now,
    roleId,
  );
  const row = await db.get<ApiRoleRow>(`SELECT * FROM api_roles WHERE id = ?`, roleId);
  if (!row) return { ok: false, reason: "not_found" };
  return { ok: true, data: mapRole(row) };
};

export const deleteRole = async (
  apiProjectId: string,
  roleId: string,
): Promise<boolean> => {
  const db = await getDb();
  const result = await db.run(
    `DELETE FROM api_roles WHERE id = ? AND api_project_id = ?`,
    roleId,
    apiProjectId,
  );
  return (result.changes ?? 0) > 0;
};

export const listPermissions = async (
  apiProjectId: string,
): Promise<ApiPermission[]> => {
  const db = await getDb();
  const rows = await db.all<ApiPermissionRow[]>(
    `SELECT * FROM api_permissions WHERE api_project_id = ?`,
    apiProjectId,
  );
  return rows.map(mapPermission);
};

export const replacePermissionsForRole = async (
  apiProjectId: string,
  roleId: string,
  permissions: Array<{
    tableId: string | null;
    action: RuntimeAction;
    conditionJson?: string | null | undefined;
    fieldMaskJson?: string | null | undefined;
  }>,
): Promise<{ ok: true; data: ApiPermission[] } | { ok: false; reason: "role_not_found" }> => {
  const db = await getDb();
  const role = await db.get<ApiRoleRow>(
    `SELECT * FROM api_roles WHERE id = ? AND api_project_id = ?`,
    roleId,
    apiProjectId,
  );
  if (!role) return { ok: false, reason: "role_not_found" };

  const now = new Date().toISOString();
  await db.exec("BEGIN TRANSACTION;");
  try {
    await db.run(`DELETE FROM api_permissions WHERE role_id = ?`, roleId);
    for (const perm of permissions) {
      await db.run(
        `INSERT INTO api_permissions (id, api_project_id, role_id, table_id, action, condition_json, field_mask_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        randomUUID(),
        apiProjectId,
        roleId,
        perm.tableId,
        perm.action,
        perm.conditionJson ?? null,
        perm.fieldMaskJson ?? null,
        now,
        now,
      );
    }
    await db.exec("COMMIT;");
  } catch (error) {
    await db.exec("ROLLBACK;");
    throw error;
  }

  const rows = await db.all<ApiPermissionRow[]>(
    `SELECT * FROM api_permissions WHERE role_id = ?`,
    roleId,
  );
  return { ok: true, data: rows.map(mapPermission) };
};

export const writeAuditEntry = async (entry: Omit<ApiAuditEntry, "id" | "createdAt">) => {
  const db = await getDb();
  const id = randomUUID();
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO api_audit_logs (id, api_project_id, actor_kind, actor_id, actor_label, method, path, table_name, action, status_code, ip, user_agent, duration_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    entry.apiProjectId,
    entry.actorKind,
    entry.actorId,
    entry.actorLabel,
    entry.method,
    entry.path,
    entry.tableName,
    entry.action,
    entry.statusCode,
    entry.ip,
    entry.userAgent,
    entry.durationMs,
    now,
  );
};

export const listAudit = async (
  apiProjectId: string,
  options: { limit?: number; before?: string } = {},
): Promise<ApiAuditEntry[]> => {
  const db = await getDb();
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 500);
  const args: unknown[] = [apiProjectId];
  let where = `api_project_id = ?`;
  if (options.before) {
    where += ` AND created_at < ?`;
    args.push(options.before);
  }
  args.push(limit);
  const rows = await db.all<ApiAuditRow[]>(
    `SELECT * FROM api_audit_logs WHERE ${where} ORDER BY created_at DESC LIMIT ?`,
    ...args,
  );
  return rows.map(mapAudit);
};

export const listPermissionsForActor = async (
  apiProjectId: string,
  roleIds: string[],
): Promise<ApiPermission[]> => {
  if (roleIds.length === 0) return [];
  const db = await getDb();
  const placeholders = roleIds.map(() => "?").join(",");
  const rows = await db.all<ApiPermissionRow[]>(
    `SELECT * FROM api_permissions WHERE api_project_id = ? AND role_id IN (${placeholders})`,
    apiProjectId,
    ...roleIds,
  );
  return rows.map(mapPermission);
};

export const loadRoleIdsForUser = async (apiUserId: string): Promise<string[]> => {
  const db = await getDb();
  const rows = await db.all<{ role_id: string }[]>(
    `SELECT role_id FROM api_user_roles WHERE api_user_id = ?`,
    apiUserId,
  );
  return rows.map((r) => r.role_id);
};

export const loadRoleIdsForClient = async (apiClientId: string): Promise<string[]> => {
  const db = await getDb();
  const rows = await db.all<{ role_id: string }[]>(
    `SELECT role_id FROM api_client_roles WHERE api_client_id = ?`,
    apiClientId,
  );
  return rows.map((r) => r.role_id);
};
