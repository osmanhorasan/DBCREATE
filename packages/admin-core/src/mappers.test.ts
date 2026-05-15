import { describe, expect, it } from "vitest";
import {
  ADMIN_ACTIONS,
  AdminFieldOverride,
  AdminResource,
  ColumnDescriptor,
  RelationDescriptor,
  buildResourceFields,
  canPerform,
  humanize,
  inferInputType,
} from "./index";

const col = (
  partial: Partial<ColumnDescriptor> & Pick<ColumnDescriptor, "id" | "name" | "type">,
): ColumnDescriptor => ({
  nullable: true,
  isPrimary: false,
  isUnique: false,
  defaultValue: null,
  sortOrder: 0,
  ...partial,
});

const resource: AdminResource = {
  id: "res-1",
  adminProjectId: "ap-1",
  tableId: "tbl-1",
  tableName: "users",
  label: "Users",
  icon: null,
  visible: true,
  sortOrder: 0,
  listConfigJson: null,
  formConfigJson: null,
  createdAt: "",
  updatedAt: "",
};

describe("humanize", () => {
  it("camelizes snake_case", () => {
    expect(humanize("first_name")).toBe("First Name");
  });
  it("preserves single words", () => {
    expect(humanize("email")).toBe("Email");
  });
  it("handles kebab-case", () => {
    expect(humanize("first-name")).toBe("First Name");
  });
});

describe("inferInputType", () => {
  it("maps int to number", () => {
    expect(inferInputType(col({ id: "c1", name: "age", type: "int" }), false)).toBe("number");
  });
  it("maps boolean", () => {
    expect(inferInputType(col({ id: "c1", name: "flag", type: "boolean" }), false)).toBe("boolean");
  });
  it("uses email by name heuristic", () => {
    expect(inferInputType(col({ id: "c1", name: "email", type: "string" }), false)).toBe("email");
  });
  it("uses textarea for description-like fields", () => {
    expect(inferInputType(col({ id: "c1", name: "body", type: "string" }), false)).toBe("textarea");
  });
  it("returns relation when hasRelation is true regardless of type", () => {
    expect(inferInputType(col({ id: "c1", name: "user_id", type: "string" }), true)).toBe("relation");
  });
});

describe("buildResourceFields", () => {
  const columns: ColumnDescriptor[] = [
    col({ id: "c1", name: "id", type: "string", isPrimary: true, nullable: false, sortOrder: 0 }),
    col({ id: "c2", name: "email", type: "string", nullable: false, sortOrder: 1 }),
    col({ id: "c3", name: "password", type: "string", nullable: false, sortOrder: 2 }),
    col({ id: "c4", name: "role_id", type: "string", nullable: false, sortOrder: 3 }),
  ];

  const relations: RelationDescriptor[] = [
    {
      id: "r1",
      fromTableId: "tbl-1",
      fromColumnId: "c4",
      toTableId: "tbl-roles",
      toColumnId: "id",
    },
  ];

  it("infers defaults: primary readonly, password hidden in list, relation type", () => {
    const fields = buildResourceFields(resource, columns, [], relations);
    const byCol = Object.fromEntries(fields.map((f) => [f.columnId, f]));
    expect(byCol.c1.readonly).toBe(true);
    expect(byCol.c1.visibleInForm).toBe(false);
    expect(byCol.c3.inputType).toBe("password");
    expect(byCol.c3.visibleInList).toBe(false);
    expect(byCol.c4.inputType).toBe("relation");
    expect(byCol.c4.relation).toEqual({ toTableId: "tbl-roles", toColumnId: "id" });
    expect(byCol.c2.required).toBe(true);
  });

  it("applies overrides on top of inference", () => {
    const overrides: AdminFieldOverride[] = [
      {
        id: "o1",
        adminResourceId: resource.id,
        columnId: "c3",
        columnName: "password",
        label: "Sifre",
        helpText: null,
        inputType: "password",
        visibleInList: true,
        visibleInForm: true,
        readonly: false,
        required: true,
        optionsJson: null,
        sortOrder: 99,
        createdAt: "",
        updatedAt: "",
      },
    ];
    const fields = buildResourceFields(resource, columns, overrides, relations);
    const pwd = fields.find((f) => f.columnId === "c3")!;
    expect(pwd.label).toBe("Sifre");
    expect(pwd.visibleInList).toBe(true);
    expect(pwd.sortOrder).toBe(99);
    expect(fields[fields.length - 1].columnId).toBe("c3");
  });
});

describe("canPerform", () => {
  it("allows wildcard tableId rule", () => {
    expect(canPerform([{ tableId: null, action: "list" }], "any", "list")).toBe(true);
  });
  it("allows specific tableId rule", () => {
    expect(canPerform([{ tableId: "t1", action: "delete" }], "t1", "delete")).toBe(true);
    expect(canPerform([{ tableId: "t1", action: "delete" }], "t2", "delete")).toBe(false);
  });
  it("rejects different action", () => {
    expect(canPerform([{ tableId: null, action: "list" }], "t1", "delete")).toBe(false);
  });
  it("exposes all 5 actions", () => {
    expect(ADMIN_ACTIONS).toHaveLength(5);
  });
});
