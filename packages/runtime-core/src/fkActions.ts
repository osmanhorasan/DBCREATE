import type { ColumnSchema } from "./types";

export type OnDeleteAction =
  | "NO ACTION"
  | "RESTRICT"
  | "CASCADE"
  | "SET NULL"
  | "SET DEFAULT";

export type FkRelationPlanInput = {
  sourceTableId: string;
  sourceTableName: string;
  sourceColumnName: string;
  sourceColumnNullable: boolean;
  sourceColumnDefault: string | null;
  targetTableId: string;
  onDeleteAction: string;
};

export type StoredRowLike = {
  id: string;
  data: Record<string, unknown>;
};

export type DeletePlan =
  | { ok: false; error: string }
  | {
      ok: true;
      deletes: Array<{ tableId: string; rowId: string }>;
      updates: Array<{ tableId: string; rowId: string; patch: Record<string, unknown> }>;
    };

export const normalizeOnDeleteAction = (action: string): OnDeleteAction => {
  const a = action.trim().toUpperCase();
  if (
    a === "CASCADE" ||
    a === "SET NULL" ||
    a === "SET DEFAULT" ||
    a === "RESTRICT" ||
    a === "NO ACTION"
  ) {
    return a;
  }
  return "NO ACTION";
};

export const referencedIdentityKeys = (
  row: StoredRowLike,
  pkColumnName: string | null,
): Set<string> => {
  const keys = new Set<string>();
  keys.add(row.id);
  if (pkColumnName) {
    const v = row.data[pkColumnName];
    if (v !== undefined && v !== null && v !== "") keys.add(String(v));
  }
  return keys;
};

export const rowMatchesFk = (
  data: Record<string, unknown>,
  sourceColumnName: string,
  keys: Set<string>,
): boolean => {
  const v = data[sourceColumnName];
  if (v === undefined || v === null || v === "") return false;
  return keys.has(String(v));
};

export const primaryKeyColumnName = (columns: ColumnSchema[]): string | null => {
  const pk = columns.find((c) => c.isPrimary) ?? columns.find((c) => c.name === "id");
  return pk?.name ?? null;
};

export const coerceColumnDefault = (raw: string | null): unknown => {
  if (raw === null || raw === "") return null;
  if (raw === "true") return true;
  if (raw === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
  return raw;
};

export const relationsToPlanInput = (
  relations: Array<{
    sourceTableId: string;
    sourceColumnId: string;
    targetTableId: string;
    onDeleteAction: string;
  }>,
  tables: Array<{ id: string; name: string; columns: ColumnSchema[] }>,
): FkRelationPlanInput[] => {
  const tableById = new Map(tables.map((t) => [t.id, t]));
  return relations.map((r) => {
    const source = tableById.get(r.sourceTableId);
    const col = source?.columns.find((c) => c.id === r.sourceColumnId);
    return {
      sourceTableId: r.sourceTableId,
      sourceTableName: source?.name ?? r.sourceTableId,
      sourceColumnName: col?.name ?? r.sourceColumnId,
      sourceColumnNullable: col?.nullable ?? true,
      sourceColumnDefault: col?.defaultValue ?? null,
      targetTableId: r.targetTableId,
      onDeleteAction: r.onDeleteAction,
    };
  });
};

const rowKey = (tableId: string, rowId: string) => `${tableId}:${rowId}`;

/**
 * SQL-like ON DELETE for JSON rows: RESTRICT/NO ACTION block, CASCADE deletes
 * children (recursively), SET NULL / SET DEFAULT patch the FK column.
 */
export const planOnDelete = (input: {
  tableId: string;
  row: StoredRowLike;
  relations: FkRelationPlanInput[];
  rowsByTable: Map<string, StoredRowLike[]>;
  columnsByTable: Map<string, ColumnSchema[]>;
}): DeletePlan => {
  const deletes: Array<{ tableId: string; rowId: string }> = [];
  const updates: Array<{ tableId: string; rowId: string; patch: Record<string, unknown> }> = [];
  const visiting = new Set<string>();
  const queuedDeletes = new Set<string>();

  const walk = (
    tableId: string,
    row: StoredRowLike,
  ): { ok: true } | { ok: false; error: string } => {
    const key = rowKey(tableId, row.id);
    if (visiting.has(key) || queuedDeletes.has(key)) return { ok: true };
    visiting.add(key);

    const columns = input.columnsByTable.get(tableId) ?? [];
    const keys = referencedIdentityKeys(row, primaryKeyColumnName(columns));
    const incoming = input.relations.filter((r) => r.targetTableId === tableId);

    for (const rel of incoming) {
      const action = normalizeOnDeleteAction(rel.onDeleteAction);
      const children = (input.rowsByTable.get(rel.sourceTableId) ?? []).filter((child) =>
        rowMatchesFk(child.data, rel.sourceColumnName, keys),
      );
      if ((action === "RESTRICT" || action === "NO ACTION") && children.length > 0) {
        return {
          ok: false,
          error: `Bagli kayitlar var (${rel.sourceTableName}.${rel.sourceColumnName}). Once onlar silin veya ON DELETE CASCADE / SET NULL kullanin.`,
        };
      }
      if (action === "SET NULL" && !rel.sourceColumnNullable && children.length > 0) {
        return {
          ok: false,
          error: `${rel.sourceTableName}.${rel.sourceColumnName} null olamaz; SET NULL icin kolonu nullable yapin veya CASCADE kullanin.`,
        };
      }
      if (action === "SET DEFAULT" && children.length > 0) {
        const def = coerceColumnDefault(rel.sourceColumnDefault);
        if ((def === null || def === undefined) && !rel.sourceColumnNullable) {
          return {
            ok: false,
            error: `${rel.sourceTableName}.${rel.sourceColumnName} icin default yok; SET DEFAULT kullanilamaz.`,
          };
        }
      }
    }

    queuedDeletes.add(key);
    deletes.push({ tableId, rowId: row.id });

    for (const rel of incoming) {
      const action = normalizeOnDeleteAction(rel.onDeleteAction);
      const children = (input.rowsByTable.get(rel.sourceTableId) ?? []).filter((child) =>
        rowMatchesFk(child.data, rel.sourceColumnName, keys),
      );
      if (action === "CASCADE") {
        for (const child of children) {
          const nested = walk(rel.sourceTableId, child);
          if (!nested.ok) return nested;
        }
      } else if (action === "SET NULL") {
        for (const child of children) {
          if (queuedDeletes.has(rowKey(rel.sourceTableId, child.id))) continue;
          updates.push({
            tableId: rel.sourceTableId,
            rowId: child.id,
            patch: { [rel.sourceColumnName]: null },
          });
        }
      } else if (action === "SET DEFAULT") {
        const def = coerceColumnDefault(rel.sourceColumnDefault);
        for (const child of children) {
          if (queuedDeletes.has(rowKey(rel.sourceTableId, child.id))) continue;
          updates.push({
            tableId: rel.sourceTableId,
            rowId: child.id,
            patch: { [rel.sourceColumnName]: def },
          });
        }
      }
    }

    visiting.delete(key);
    return { ok: true };
  };

  const result = walk(input.tableId, input.row);
  if (!result.ok) return result;
  return { ok: true, deletes, updates };
};
