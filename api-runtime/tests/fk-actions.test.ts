import { describe, expect, it } from "vitest";
import {
  planOnDelete,
  type ColumnSchema,
  type FkRelationPlanInput,
} from "@dbcreate/runtime-core";

const col = (
  partial: Partial<ColumnSchema> & Pick<ColumnSchema, "id" | "name" | "type">,
): ColumnSchema => ({
  nullable: true,
  isPrimary: false,
  isUnique: false,
  defaultValue: null,
  sortOrder: 0,
  ...partial,
});

const usersCols: ColumnSchema[] = [
  col({ id: "u-id", name: "id", type: "uuid", isPrimary: true, nullable: false }),
];
const postsCols: ColumnSchema[] = [
  col({ id: "p-id", name: "id", type: "uuid", isPrimary: true, nullable: false }),
  col({ id: "p-author", name: "author_id", type: "uuid", nullable: false }),
];
const postsNullableCols: ColumnSchema[] = [
  col({ id: "p-id", name: "id", type: "uuid", isPrimary: true, nullable: false }),
  col({ id: "p-author", name: "author_id", type: "uuid", nullable: true }),
];

const cascadeRel: FkRelationPlanInput = {
  sourceTableId: "posts",
  sourceTableName: "posts",
  sourceColumnName: "author_id",
  sourceColumnNullable: false,
  sourceColumnDefault: null,
  targetTableId: "users",
  onDeleteAction: "CASCADE",
};

describe("planOnDelete", () => {
  it("cascades posts when a user is deleted", () => {
    const plan = planOnDelete({
      tableId: "users",
      row: { id: "u1", data: { id: "u1" } },
      relations: [cascadeRel],
      rowsByTable: new Map([
        ["users", [{ id: "u1", data: { id: "u1" } }]],
        ["posts", [{ id: "p1", data: { id: "p1", author_id: "u1" } }]],
      ]),
      columnsByTable: new Map([
        ["users", usersCols],
        ["posts", postsCols],
      ]),
    });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.deletes).toEqual([
      { tableId: "users", rowId: "u1" },
      { tableId: "posts", rowId: "p1" },
    ]);
    expect(plan.updates).toEqual([]);
  });

  it("blocks delete on RESTRICT when children exist", () => {
    const plan = planOnDelete({
      tableId: "users",
      row: { id: "u1", data: { id: "u1" } },
      relations: [{ ...cascadeRel, onDeleteAction: "RESTRICT" }],
      rowsByTable: new Map([
        ["users", [{ id: "u1", data: { id: "u1" } }]],
        ["posts", [{ id: "p1", data: { id: "p1", author_id: "u1" } }]],
      ]),
      columnsByTable: new Map([
        ["users", usersCols],
        ["posts", postsCols],
      ]),
    });
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.error).toContain("posts.author_id");
  });

  it("sets author_id to null on SET NULL", () => {
    const plan = planOnDelete({
      tableId: "users",
      row: { id: "u1", data: { id: "u1" } },
      relations: [
        { ...cascadeRel, onDeleteAction: "SET NULL", sourceColumnNullable: true },
      ],
      rowsByTable: new Map([
        ["users", [{ id: "u1", data: { id: "u1" } }]],
        ["posts", [{ id: "p1", data: { id: "p1", author_id: "u1" } }]],
      ]),
      columnsByTable: new Map([
        ["users", usersCols],
        ["posts", postsNullableCols],
      ]),
    });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.deletes).toEqual([{ tableId: "users", rowId: "u1" }]);
    expect(plan.updates).toEqual([
      { tableId: "posts", rowId: "p1", patch: { author_id: null } },
    ]);
  });

  it("cascades nested comments when posts are cascaded", () => {
    const commentsCols: ColumnSchema[] = [
      col({ id: "c-id", name: "id", type: "uuid", isPrimary: true, nullable: false }),
      col({ id: "c-post", name: "post_id", type: "uuid", nullable: false }),
    ];
    const plan = planOnDelete({
      tableId: "users",
      row: { id: "u1", data: { id: "u1" } },
      relations: [
        cascadeRel,
        {
          sourceTableId: "comments",
          sourceTableName: "comments",
          sourceColumnName: "post_id",
          sourceColumnNullable: false,
          sourceColumnDefault: null,
          targetTableId: "posts",
          onDeleteAction: "CASCADE",
        },
      ],
      rowsByTable: new Map([
        ["users", [{ id: "u1", data: { id: "u1" } }]],
        ["posts", [{ id: "p1", data: { id: "p1", author_id: "u1" } }]],
        ["comments", [{ id: "c1", data: { id: "c1", post_id: "p1" } }]],
      ]),
      columnsByTable: new Map([
        ["users", usersCols],
        ["posts", postsCols],
        ["comments", commentsCols],
      ]),
    });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.deletes.map((d) => d.rowId).sort()).toEqual(["c1", "p1", "u1"]);
  });
});
