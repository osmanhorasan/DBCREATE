import { describe, expect, it } from "vitest";
import { coerceImportValue, normalizeRowsForImport } from "../src/modules/external/external-import.util";
import type { IntrospectedColumn } from "../src/modules/external/external.schema";

const cols: IntrospectedColumn[] = [
  { name: "id", type: "int", nullable: false, isPrimary: true, isUnique: true, defaultValue: null },
  { name: "active", type: "bool", nullable: false, isPrimary: false, isUnique: false, defaultValue: null },
  { name: "created_at", type: "datetime", nullable: true, isPrimary: false, isUnique: false, defaultValue: null },
  { name: "title", type: "string", nullable: true, isPrimary: false, isUnique: false, defaultValue: null },
];

describe("external import row normalization", () => {
  it("coerces MySQL-style tinyint and Date values", () => {
    const d = new Date("2024-06-01T12:00:00.000Z");
    expect(coerceImportValue(1, "bool")).toBe(true);
    expect(coerceImportValue(0, "bool")).toBe(false);
    expect(coerceImportValue(d, "datetime")).toBe(d.toISOString());
  });

  it("maps invalid MySQL zero dates to null without throwing", () => {
    const invalid = new Date("0000-00-00");
    expect(coerceImportValue(invalid, "datetime")).toBeNull();
    expect(coerceImportValue("0000-00-00 00:00:00", "datetime")).toBeNull();
    expect(coerceImportValue("0000-00-00", "date")).toBeNull();
  });

  it("fills required datetime when MySQL zero date becomes null", () => {
    const schema: IntrospectedColumn[] = [
      { name: "id", type: "int", nullable: false, isPrimary: true, isUnique: true, defaultValue: null },
      {
        name: "created_at",
        type: "datetime",
        nullable: false,
        isPrimary: false,
        isUnique: false,
        defaultValue: null,
      },
      {
        name: "updated_at",
        type: "datetime",
        nullable: false,
        isPrimary: false,
        isUnique: false,
        defaultValue: null,
      },
    ];
    const [row] = normalizeRowsForImport(
      [{ id: 1, created_at: "0000-00-00 00:00:00", updated_at: "0000-00-00 00:00:00" }],
      schema,
    );
    expect(typeof row!.created_at).toBe("string");
    expect(typeof row!.updated_at).toBe("string");
    expect(row!.created_at).not.toBeNull();
    expect(row!.updated_at).not.toBeNull();
  });

  it("normalizes rows to schema column names only", () => {
    const normalized = normalizeRowsForImport(
      [
        {
          id: 1,
          active: 1,
          created_at: new Date("2024-06-01T12:00:00.000Z"),
          title: "Test",
          extra_col: "ignored",
        },
      ],
      cols,
    );
    expect(normalized).toHaveLength(1);
    expect(normalized[0]).toEqual({
      id: 1,
      active: true,
      created_at: "2024-06-01T12:00:00.000Z",
      title: "Test",
    });
    expect(normalized[0]).not.toHaveProperty("extra_col");
  });
});
