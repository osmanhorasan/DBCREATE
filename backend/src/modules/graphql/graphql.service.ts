import { buildSchema, graphql } from "graphql";
import { listTables, listColumns } from "../schema/schema.service";
import { listRows, searchRows, createRow, updateRow, deleteRow, getRowById } from "../data/data.service";
import type { FilterGroup, SortSpec } from "../data/data.schema";
import { getGraphQlCache, setGraphQlCache } from "./graphql.cache";

type ListArgs = { limit?: number; offset?: number; sortBy?: string; sortDir?: string; filterField?: string; filterOp?: string; filterValue?: string };
type SearchArgs = { limit?: number; offset?: number; sort?: string; filter?: string };
type CRUDArgs = { id?: string; data?: string };

const typeToGraphQL = (colType: string): string => {
  switch (colType) {
    case "string": case "text": case "date": case "datetime": case "json": case "uuid": case "media":
      return "String";
    case "int": return "Int";
    case "bigint": case "decimal": return "Float";
    case "bool": return "Boolean";
    default: return "String";
  }
};

const buildDynamicSchema = async (projectId: string) => {
  const tables = await listTables(projectId);
  const tableMap = new Map<string, string>();
  const typeDefs: string[] = [];
  const queryFields: string[] = [];
  const mutationFields: string[] = [];

  for (const table of tables) {
    const typeName = table.name.charAt(0).toUpperCase() + table.name.slice(1).replace(/[^a-zA-Z0-9_]/g, "_");
    tableMap.set(table.id, typeName);
    const cols = await listColumns(projectId, table.id);

    const fieldDefs = cols.map((c) => `  ${c.name}: ${typeToGraphQL(c.type)}${c.nullable ? "" : "!"}`).join("\n");
    typeDefs.push(`type ${typeName} {\n  id: String!\n${fieldDefs}\n  createdAt: String!\n  updatedAt: String!\n}`);
    typeDefs.push(`type ${typeName}ListResult {\n  data: [${typeName}!]!\n  total: Int\n  hasNext: Boolean!\n}`);
    queryFields.push(`  ${table.name}(id: String!): ${typeName}`);
    queryFields.push(`  ${table.name}List(limit: Int, offset: Int, sortBy: String, sortDir: String, filterField: String, filterOp: String, filterValue: String): ${typeName}ListResult`);
    queryFields.push(`  ${table.name}Search(limit: Int, offset: Int, sort: String, filter: String): ${typeName}ListResult`);
    mutationFields.push(`  create${typeName}(data: String!): ${typeName}`);
    mutationFields.push(`  update${typeName}(id: String!, data: String!): ${typeName}`);
    mutationFields.push(`  delete${typeName}(id: String!): Boolean!`);
  }

  const sdl = [typeDefs.join("\n"), "type Query {", queryFields.join("\n"), "}", "type Mutation {", mutationFields.join("\n"), "}"].join("\n");
  const schema = buildSchema(sdl);
  return { schema, tableMap, sdl };
};

const ensureEntry = async (projectId: string) => {
  let entry = getGraphQlCache(projectId);
  if (!entry) {
    entry = await buildDynamicSchema(projectId);
    setGraphQlCache(projectId, entry);
  }
  return entry;
};

const buildRootValue = (projectId: string, tableMap: Map<string, string>): Record<string, unknown> => {
  const root: Record<string, unknown> = {};

  for (const [tableId, typeName] of tableMap) {
    const lower = typeName.charAt(0).toLowerCase() + typeName.slice(1);

    root[lower] = async (args: CRUDArgs): Promise<Record<string, unknown> | null> => {
      if (!args.id) return null;
      const row = await getRowById(projectId, tableId, args.id);
      return row ? flattenRow(row) : null;
    };

    root[`${lower}List`] = async (args: ListArgs): Promise<{ data: Record<string, unknown>[]; total: number | null; hasNext: boolean }> => {
      const limit = args.limit ?? 50;
      const offset = args.offset ?? 0;
      const result = await listRows(projectId, tableId, limit, offset, {
        sortBy: args.sortBy,
        sortDir: args.sortDir as "asc" | "desc" | undefined,
        filterField: args.filterField,
        filterOp: args.filterOp as "eq" | "ne" | "contains" | "startsWith" | "endsWith" | "gt" | "gte" | "lt" | "lte" | undefined,
        filterValue: args.filterValue,
      });
      return { data: result.data.map(flattenRow), total: result.meta.total, hasNext: result.meta.hasNext };
    };

    root[`${lower}Search`] = async (args: SearchArgs): Promise<{ data: Record<string, unknown>[]; total: number | null; hasNext: boolean }> => {
      const limit = args.limit ?? 50;
      const offset = args.offset ?? 0;
      let filter: FilterGroup | undefined;
      let sort: SortSpec | undefined;
      if (args.filter) { try { filter = JSON.parse(args.filter) as FilterGroup; } catch { /* ignore */ } }
      if (args.sort) { try { sort = JSON.parse(args.sort) as SortSpec; } catch { /* ignore */ } }
      const result = await searchRows(projectId, tableId, { limit, offset, filter, sort });
      if (!result.ok) return { data: [], total: 0, hasNext: false };
      return { data: result.data.map(flattenRow), total: result.meta.total, hasNext: result.meta.hasNext };
    };

    root[`create${typeName}`] = async (args: CRUDArgs): Promise<Record<string, unknown> | null> => {
      let data: Record<string, unknown>;
      try { data = JSON.parse(args.data ?? "{}") as Record<string, unknown>; } catch { return null; }
      const result = await createRow(projectId, tableId, data);
      return result.ok && result.data ? flattenRow(result.data) : null;
    };

    root[`update${typeName}`] = async (args: CRUDArgs): Promise<Record<string, unknown> | null> => {
      if (!args.id) return null;
      let data: Record<string, unknown>;
      try { data = JSON.parse(args.data ?? "{}") as Record<string, unknown>; } catch { return null; }
      const result = await updateRow(projectId, tableId, args.id, data);
      return result.ok && result.data ? flattenRow(result.data) : null;
    };

    root[`delete${typeName}`] = async (args: CRUDArgs): Promise<boolean> => {
      if (!args.id) return false;
      const res = await deleteRow(projectId, tableId, args.id);
      return res.ok && "deleted" in res ? res.deleted : false;
    };
  }

  return root;
};

const flattenRow = (row: { id: string; data: Record<string, unknown>; createdAt: string; updatedAt: string }): Record<string, unknown> => ({
  id: row.id,
  ...row.data,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

export const executeGraphQL = async (
  projectId: string,
  query: string,
  variables?: Record<string, unknown>,
): Promise<{ data?: unknown; errors?: Array<{ message: string }> }> => {
  const { schema, tableMap } = await ensureEntry(projectId);
  const rootValue = buildRootValue(projectId, tableMap);

  const result = await graphql({ schema, source: query, rootValue, variableValues: variables });
  if (result.errors) {
    return { errors: result.errors.map((e) => ({ message: e.message })) };
  }
  return { data: result.data };
};

export const getGraphQlSdl = async (projectId: string): Promise<string> => {
  const entry = await ensureEntry(projectId);
  return entry.sdl;
};
