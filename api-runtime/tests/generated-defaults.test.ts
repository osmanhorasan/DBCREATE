import { describe, expect, it } from "vitest";
import {
  applyGeneratedColumnDefaults,
  isAutoFilledOnCreate,
  isStampColumn,
  type ColumnSchema,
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

describe("applyGeneratedColumnDefaults", () => {
  const columns: ColumnSchema[] = [
    col({ id: "c1", name: "id", type: "uuid", isPrimary: true, nullable: false }),
    col({ id: "c2", name: "email", type: "string", nullable: false }),
    col({ id: "c3", name: "created_at", type: "datetime", nullable: false }),
    col({ id: "c4", name: "updated_at", type: "datetime", nullable: false }),
  ];

  it("fills uuid id and timestamps on create", () => {
    const out = applyGeneratedColumnDefaults(
      { email: "a@b.com" },
      columns,
      "create",
      () => "11111111-1111-4111-8111-111111111111",
      () => "2026-08-30T17:00:00.000Z",
    );
    expect(out.id).toBe("11111111-1111-4111-8111-111111111111");
    expect(out.email).toBe("a@b.com");
    expect(out.created_at).toBe("2026-08-30T17:00:00.000Z");
    expect(out.updated_at).toBe("2026-08-30T17:00:00.000Z");
  });

  it("keeps a client-supplied id", () => {
    const out = applyGeneratedColumnDefaults(
      { id: "keep-me", email: "a@b.com" },
      columns,
      "create",
      () => "generated",
      () => "2026-08-30T17:00:00.000Z",
    );
    expect(out.id).toBe("keep-me");
  });

  it("touches only updated_at on update", () => {
    const out = applyGeneratedColumnDefaults(
      { email: "new@b.com" },
      columns,
      "update",
      () => "generated",
      () => "2026-08-30T18:00:00.000Z",
    );
    expect(out.id).toBeUndefined();
    expect(out.created_at).toBeUndefined();
    expect(out.updated_at).toBe("2026-08-30T18:00:00.000Z");
  });

  it("does not fill integer primary keys", () => {
    const out = applyGeneratedColumnDefaults(
      {},
      [col({ id: "c1", name: "id", type: "int", isPrimary: true, nullable: false })],
      "create",
      () => "generated",
    );
    expect(out.id).toBeUndefined();
  });

  it("classifies stamp and auto-fill columns", () => {
    expect(isStampColumn({ name: "created_at", type: "datetime" })).toBe(true);
    expect(isAutoFilledOnCreate({ name: "id", type: "uuid", isPrimary: true })).toBe(true);
    expect(isAutoFilledOnCreate({ name: "email", type: "string", isPrimary: false })).toBe(false);
  });
});
