import type { Actor, PermissionEntry } from "@dbcreate/runtime-core";
import { getDb } from "./db";

export type ApiUserRow = {
  id: string;
  api_project_id: string;
  email: string;
  password_hash: string;
  status: string;
};

export type ApiClientRow = {
  id: string;
  api_project_id: string;
  name: string;
  prefix: string;
  secret_hash: string;
  revoked_at: string | null;
};

export const findUserByEmail = async (
  apiProjectId: string,
  email: string,
): Promise<ApiUserRow | null> => {
  const db = await getDb();
  const row = await db.get<ApiUserRow>(
    `SELECT id, api_project_id, email, password_hash, status FROM api_users
       WHERE api_project_id = ? AND email = ?`,
    apiProjectId,
    email.toLowerCase(),
  );
  return row ?? null;
};

export const findUserById = async (
  apiProjectId: string,
  userId: string,
): Promise<ApiUserRow | null> => {
  const db = await getDb();
  const row = await db.get<ApiUserRow>(
    `SELECT id, api_project_id, email, password_hash, status FROM api_users
       WHERE api_project_id = ? AND id = ?`,
    apiProjectId,
    userId,
  );
  return row ?? null;
};

export const findClientByPrefix = async (
  apiProjectId: string,
  prefix: string,
): Promise<ApiClientRow | null> => {
  const db = await getDb();
  const row = await db.get<ApiClientRow>(
    `SELECT id, api_project_id, name, prefix, secret_hash, revoked_at FROM api_clients
       WHERE api_project_id = ? AND prefix = ?`,
    apiProjectId,
    prefix,
  );
  return row ?? null;
};

export const loadActorForUser = async (user: ApiUserRow): Promise<Actor> => {
  const db = await getDb();
  const roles = await db.all<{ id: string; name: string }[]>(
    `SELECT r.id, r.name FROM api_user_roles ur
       JOIN api_roles r ON r.id = ur.role_id
       WHERE ur.api_user_id = ?`,
    user.id,
  );
  return {
    kind: "user",
    id: user.id,
    label: user.email,
    roleIds: roles.map((r) => r.id),
    roleNames: roles.map((r) => r.name),
  };
};

export const loadActorForClient = async (client: ApiClientRow): Promise<Actor> => {
  const db = await getDb();
  const roles = await db.all<{ id: string; name: string }[]>(
    `SELECT r.id, r.name FROM api_client_roles cr
       JOIN api_roles r ON r.id = cr.role_id
       WHERE cr.api_client_id = ?`,
    client.id,
  );
  return {
    kind: "client",
    id: client.id,
    label: client.name,
    roleIds: roles.map((r) => r.id),
    roleNames: roles.map((r) => r.name),
  };
};

export const touchClient = async (clientId: string) => {
  const db = await getDb();
  await db.run(
    `UPDATE api_clients SET last_used_at = ? WHERE id = ?`,
    new Date().toISOString(),
    clientId,
  );
};

export const loadPermissionsForRoles = async (
  apiProjectId: string,
  roleIds: string[],
): Promise<PermissionEntry[]> => {
  if (roleIds.length === 0) return [];
  const db = await getDb();
  const placeholders = roleIds.map(() => "?").join(",");
  const rows = await db.all<
    {
      role_id: string;
      table_id: string | null;
      action: string;
      condition_json: string | null;
      field_mask_json: string | null;
    }[]
  >(
    `SELECT role_id, table_id, action, condition_json, field_mask_json
       FROM api_permissions
       WHERE api_project_id = ? AND role_id IN (${placeholders})`,
    apiProjectId,
    ...roleIds,
  );
  return rows.map((row) => ({
    roleId: row.role_id,
    tableId: row.table_id,
    action: row.action as PermissionEntry["action"],
    conditionJson: row.condition_json,
    fieldMaskJson: row.field_mask_json,
  }));
};
