import { randomUUID } from "node:crypto";
import { getDb } from "../../db/sqlite";
import type { ExternalConnectionRow, ExternalConnectionOutput, IntrospectedTable } from "./external.schema";
import { mapConnection } from "./external.schema";
import { createDriver } from "./external.drivers";
import { normalizeRowsForImport } from "./external-import.util";
import { bulkInsertRows } from "../data/data.service";
import { createTable, createColumn } from "../schema/schema.service";
import { decryptSecret, encryptSecret } from "../../shared/secrets";

const resolveProjectTableId = async (
  projectId: string,
  tableName: string,
): Promise<string | null> => {
  const db = await getDb();
  const existing = await db.get<{ id: string }>(
    "SELECT id FROM tables_meta WHERE project_id = ? AND name = ?",
    projectId,
    tableName,
  );
  if (existing) return existing.id;

  const created = await createTable(projectId, tableName);
  if (!created.ok) return null;
  return created.data.id;
};

export const listConnections = async (projectId: string): Promise<ExternalConnectionOutput[]> => {
  const db = await getDb();
  const rows: ExternalConnectionRow[] = await db.all(
    "SELECT * FROM external_connections WHERE project_id = ? ORDER BY name ASC",
    projectId,
  );
  return rows.map(mapConnection);
};

export const getConnection = async (projectId: string, id: string): Promise<ExternalConnectionOutput | null> => {
  const db = await getDb();
  const row: ExternalConnectionRow | undefined = await db.get(
    "SELECT * FROM external_connections WHERE id = ? AND project_id = ?",
    id,
    projectId,
  );
  return row ? mapConnection(row) : null;
};

export const createConnection = async (
  projectId: string,
  input: {
    name: string;
    dbType: string;
    host?: string | undefined;
    port?: number | undefined;
    database: string;
    username?: string | undefined;
    password?: string | undefined;
    sslEnabled?: boolean | undefined;
  },
): Promise<ExternalConnectionOutput> => {
  const db = await getDb();
  const id = randomUUID();
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO external_connections (id, project_id, name, db_type, host, port, database, username, password, ssl_enabled, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    projectId,
    input.name,
    input.dbType,
    input.host ?? null,
    input.port ?? null,
    input.database,
    input.username ?? null,
    encryptSecret(input.password ?? null),
    input.sslEnabled ? 1 : 0,
    now,
    now,
  );
  return (await getConnection(projectId, id))!;
};

export const updateConnection = async (
  projectId: string,
  id: string,
  input: {
    name?: string | undefined;
    host?: string | null | undefined;
    port?: number | null | undefined;
    database?: string | undefined;
    username?: string | null | undefined;
    password?: string | null | undefined;
    sslEnabled?: boolean | undefined;
  },
): Promise<ExternalConnectionOutput | null> => {
  const db = await getDb();
  const existing = await getConnection(projectId, id);
  if (!existing) return null;

  const now = new Date().toISOString();
  const name = input.name ?? existing.name;
  const host = input.host !== undefined ? input.host : existing.host;
  const port = input.port !== undefined ? input.port : existing.port;
  const database = input.database ?? existing.database;
  const username = input.username !== undefined ? input.username : existing.username;
  const password = input.password !== undefined ? encryptSecret(input.password) : undefined;
  const sslEnabled = input.sslEnabled !== undefined ? input.sslEnabled : existing.sslEnabled;

  await db.run(
    `UPDATE external_connections SET name=?, host=?, port=?, database=?, username=?, password=COALESCE(?, password), ssl_enabled=?, updated_at=?
     WHERE id=? AND project_id=?`,
    name,
    host,
    port,
    database,
    username,
    password ?? null,
    sslEnabled ? 1 : 0,
    now,
    id,
    projectId,
  );
  return getConnection(projectId, id);
};

export const deleteConnection = async (projectId: string, id: string): Promise<boolean> => {
  const db = await getDb();
  const result = await db.run(
    "DELETE FROM external_connections WHERE id = ? AND project_id = ?",
    id,
    projectId,
  );
  return (result.changes ?? 0) > 0;
};

const getConnectionRow = async (projectId: string, id: string): Promise<ExternalConnectionRow | null> => {
  const db = await getDb();
  const row: ExternalConnectionRow | undefined = await db.get(
    "SELECT * FROM external_connections WHERE id = ? AND project_id = ?",
    id,
    projectId,
  );
  return row ?? null;
};

const driverPassword = (row: ExternalConnectionRow): string | undefined => {
  const plain = decryptSecret(row.password);
  return plain ?? undefined;
};

export const testConnection = async (projectId: string, connectionId: string): Promise<boolean> => {
  const row = await getConnectionRow(projectId, connectionId);
  if (!row) return false;

  const driver = createDriver(row.db_type, {
    host: row.host,
    port: row.port,
    database: row.database,
    username: row.username,
    password: driverPassword(row),
    sslEnabled: row.ssl_enabled === 1,
  });
  return driver.test();
};

export const introspectConnection = async (
  projectId: string,
  connectionId: string,
): Promise<IntrospectedTable[] | null> => {
  const row = await getConnectionRow(projectId, connectionId);
  if (!row) return null;

  const driver = createDriver(row.db_type, {
    host: row.host,
    port: row.port,
    database: row.database,
    username: row.username,
    password: driverPassword(row),
    sslEnabled: row.ssl_enabled === 1,
  });

  try {
    await driver.connect();
    const tables = await driver.introspect();
    return tables;
  } finally {
    await driver.disconnect();
  }
};

export const importFromExternal = async (
  projectId: string,
  connectionId: string,
  tableNames?: string[],
): Promise<{
  ok: boolean;
  tablesImported: number;
  rowsImported: number;
  errors: string[];
} | null> => {
  const row = await getConnectionRow(projectId, connectionId);
  if (!row) return null;

  const driver = createDriver(row.db_type, {
    host: row.host,
    port: row.port,
    database: row.database,
    username: row.username,
    password: driverPassword(row),
    sslEnabled: row.ssl_enabled === 1,
  });

  let tables: IntrospectedTable[];
  try {
    await driver.connect();
    tables = await driver.introspect();
  } catch (e) {
    return { ok: false, tablesImported: 0, rowsImported: 0, errors: [`Baglanti hatasi: ${e instanceof Error ? e.message : String(e)}`] };
  }

  if (tableNames && tableNames.length > 0) {
    tables = tables.filter((t) => tableNames.includes(t.name));
  }

  let tablesImported = 0;
  let rowsImported = 0;
  const errors: string[] = [];

  for (const table of tables) {
    try {
      const dbTableId = await resolveProjectTableId(projectId, table.name);
      if (!dbTableId) {
        errors.push(`Tablo olusturulamadi: ${table.name}`);
        continue;
      }

      for (const col of table.columns) {
        try {
          await createColumn(projectId, dbTableId, {
            name: col.name,
            type: col.type,
            nullable: col.nullable,
            isPrimary: col.isPrimary,
            isUnique: col.isUnique,
            defaultValue: col.defaultValue ?? undefined,
          });
        } catch (colErr) {
          const msg = colErr instanceof Error ? colErr.message : String(colErr);
          if (!/unique|UNIQUE/i.test(msg)) {
            errors.push(`Kolon olusturulamadi: ${table.name}.${col.name}: ${msg}`);
          }
        }
      }

      let rows: Array<Record<string, unknown>>;
      try {
        rows = await driver.readTableRows(table.name);
      } catch (rowErr) {
        errors.push(`Satirlar okunamadi: ${table.name}: ${rowErr instanceof Error ? rowErr.message : String(rowErr)}`);
        continue;
      }

      const normalizedRows = normalizeRowsForImport(rows, table.columns);

      if (normalizedRows.length > 0) {
        const insertResult = await bulkInsertRows(projectId, dbTableId, normalizedRows, true);
        if (insertResult.ok) {
          rowsImported += insertResult.inserted.length;
          for (const f of insertResult.failed) {
            errors.push(`Satir import hatasi [${table.name} @${f.index}]: ${f.errors.map((e) => e.message).join("; ")}`);
          }
        } else {
          errors.push(`Bulk insert hatasi: ${table.name}`);
        }
      }

      tablesImported++;
    } catch (e) {
      errors.push(`Beklenmeyen hata (${table.name}): ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  await driver.disconnect();
  return { ok: errors.length === 0 || tablesImported > 0, tablesImported, rowsImported, errors };
};
