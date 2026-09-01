import { describe, expect, it } from "vitest";
import {
  buildAddColumnSql,
  buildCreateTableSql,
  buildIndexSql,
  buildProjectDdl,
  buildTableColumnsSql,
  filtersToSql,
  physicalTableName,
  quoteIdent,
  sanitizeIdent,
  sqliteColumnDriftWarnings,
  type ColumnSchema,
  type TableSchema,
} from "@dbcreate/runtime-core";

const col = (partial: Partial<ColumnSchema> & { name: string; type: string }): ColumnSchema => ({
  id: partial.id ?? `col-${partial.name}`,
  name: partial.name,
  type: partial.type,
  nullable: partial.nullable ?? true,
  isPrimary: partial.isPrimary ?? false,
  isUnique: partial.isUnique ?? false,
  defaultValue: partial.defaultValue ?? null,
  sortOrder: partial.sortOrder ?? 0,
});

const table = (name: string, columns: ColumnSchema[], id = `tbl-${name}`): TableSchema => ({
  id,
  projectId: "proj-1",
  name,
  columns,
});

describe("SQLite DDL from schema", () => {
  it("sanitizes identifiers and prefixes live table names", () => {
    expect(sanitizeIdent("Blog Posts!")).toBe("Blog_Posts_");
    expect(physicalTableName("my-blog", "posts")).toBe("pub_my_blog__posts");
    expect(quoteIdent('weird"name')).toBe('"weird""name"');
  });

  it("emits CREATE TABLE with UUID PK, timestamps, and user columns", () => {
    const posts = table("posts", [
      col({ name: "title", type: "string", nullable: false }),
      col({ name: "views", type: "int", nullable: false, defaultValue: "0" }),
    ]);
    const sql = buildCreateTableSql("blog", posts, { physicalNames: true });
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "pub_blog__posts"');
    expect(sql).toContain("id TEXT PRIMARY KEY");
    expect(sql).toContain("createdAt TEXT NOT NULL");
    expect(sql).toContain("updatedAt TEXT NOT NULL");
    expect(sql).toContain('"title" TEXT NOT NULL');
    expect(sql).toContain('"views" INTEGER NOT NULL DEFAULT 0');
  });

  it("shares column DDL between live tables and codegen ZIP names", () => {
    const posts = table("posts", [col({ name: "title", type: "string", nullable: false })]);
    const cols = buildTableColumnsSql(posts);
    const live = buildCreateTableSql("blog", posts, { physicalNames: true });
    const zip = buildCreateTableSql("blog", posts, { physicalNames: false });
    expect(live).toContain(cols);
    expect(zip).toContain(cols);
    expect(zip).toContain('CREATE TABLE IF NOT EXISTS "posts"');
    expect(zip).not.toContain("pub_");
  });

  it("emits CREATE INDEX on user columns", () => {
    const posts = table("posts", [col({ name: "title", type: "string" })]);
    const sql = buildIndexSql("blog", posts, {
      name: "title_idx",
      unique: true,
      columnNames: ["title"],
    });
    expect(sql).toMatch(/CREATE UNIQUE INDEX IF NOT EXISTS/);
    expect(sql).toContain("ON \"pub_blog__posts\"");
    expect(sql).toContain('"title"');
  });

  it("topologically orders FK tables and warns on cycles", () => {
    const users = table("users", [col({ name: "email", type: "string" })], "t-users");
    const posts = table("posts", [col({ name: "authorId", type: "uuid" })], "t-posts");
    const { statements, warnings } = buildProjectDdl(
      "blog",
      [posts, users],
      [
        {
          sourceTableId: "t-posts",
          sourceColumnId: "col-authorId",
          targetTableId: "t-users",
          targetColumnId: "col-email",
          onDeleteAction: "CASCADE",
          onUpdateAction: "NO ACTION",
        },
      ],
      new Map(),
      { physicalNames: true },
    );
    const joined = statements.join("\n");
    expect(joined.indexOf("pub_blog__users")).toBeLessThan(joined.indexOf("pub_blog__posts"));
    expect(joined).toContain("FOREIGN KEY");
    expect(warnings.length).toBe(0);

    const a = table("a", [col({ name: "bId", type: "uuid" })], "t-a");
    const b = table("b", [col({ name: "aId", type: "uuid" })], "t-b");
    const cyclic = buildProjectDdl(
      "cyc",
      [a, b],
      [
        {
          sourceTableId: "t-a",
          sourceColumnId: "col-bId",
          targetTableId: "t-b",
          targetColumnId: "col-aId",
          onDeleteAction: "NO ACTION",
          onUpdateAction: "NO ACTION",
        },
        {
          sourceTableId: "t-b",
          sourceColumnId: "col-aId",
          targetTableId: "t-a",
          targetColumnId: "col-bId",
          onDeleteAction: "NO ACTION",
          onUpdateAction: "NO ACTION",
        },
      ],
      new Map(),
    );
    expect(cyclic.warnings.some((w) => /Dongusel|FK atlandi/.test(w))).toBe(true);
  });

  it("adds columns with ALTER and a default when NOT NULL", () => {
    const posts = table("posts", []);
    const sql = buildAddColumnSql("blog", posts, col({ name: "subtitle", type: "string", nullable: false }), {
      physicalNames: true,
    });
    expect(sql).toContain('ALTER TABLE "pub_blog__posts" ADD COLUMN "subtitle" TEXT DEFAULT \'\'');
  });

  it("compiles equality and contains filters to SQL", () => {
    const { sql, params } = filtersToSql([
      { field: "title", op: "eq", value: "Hello" },
      { field: "title", op: "contains", value: "el" },
    ]);
    expect(sql).toBe('WHERE "title" = ? AND "title" LIKE ?');
    expect(params).toEqual(["Hello", "%el%"]);
  });
});

describe("sqliteColumnDriftWarnings", () => {
  it("warns on type and nullability drift, ignores matching TEXT aliases", () => {
    const posts = table("posts", [
      col({ name: "title", type: "string", nullable: false }),
      col({ name: "body", type: "text", nullable: true }),
    ]);
    const none = sqliteColumnDriftWarnings(posts, [
      { name: "title", type: "TEXT", notnull: 1 },
      { name: "body", type: "TEXT", notnull: 0 },
    ]);
    expect(none).toEqual([]);

    const drifted = sqliteColumnDriftWarnings(posts, [
      { name: "title", type: "INTEGER", notnull: 1 },
      { name: "body", type: "TEXT", notnull: 1 },
    ]);
    expect(drifted.some((w) => /posts\.title/.test(w) && /recreate/.test(w))).toBe(true);
    expect(drifted.some((w) => /posts\.body/.test(w) && /NULL/.test(w))).toBe(true);
  });
});
