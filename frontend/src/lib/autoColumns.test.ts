import { describe, expect, it } from "vitest";
import {
  isAutoFilledOnCreate,
  isReadOnlyOnEdit,
  visibleFormColumns,
} from "./autoColumns";
import type { Column } from "@dbcreate/client";

const col = (partial: Partial<Column> & Pick<Column, "name" | "type">): Column => ({
  id: partial.id ?? partial.name,
  projectId: "p",
  tableId: "t",
  nullable: partial.nullable ?? false,
  isPrimary: partial.isPrimary ?? false,
  isUnique: partial.isUnique ?? false,
  defaultValue: partial.defaultValue ?? null,
  sortOrder: 0,
  createdAt: "",
  updatedAt: "",
  ...partial,
});

describe("autoColumns", () => {
  it("hides required uuid id and timestamps on create", () => {
    const id = col({ name: "id", type: "uuid", isPrimary: true });
    const created = col({ name: "created_at", type: "datetime" });
    const email = col({ name: "email", type: "string" });
    expect(isAutoFilledOnCreate(id, false)).toBe(true);
    expect(isAutoFilledOnCreate(created, false)).toBe(true);
    expect(isAutoFilledOnCreate(email, false)).toBe(false);
    expect(visibleFormColumns([id, email, created], "create", () => false).map((c) => c.name)).toEqual([
      "email",
    ]);
  });

  it("does not auto-fill relation uuid (FK picker)", () => {
    const userId = col({ name: "user_id", type: "uuid", nullable: false });
    expect(isAutoFilledOnCreate(userId, true)).toBe(false);
  });

  it("keeps uuid id read-only on edit and hides updated_at", () => {
    const id = col({ name: "id", type: "uuid", isPrimary: true });
    const updated = col({ name: "updated_at", type: "datetime" });
    expect(isReadOnlyOnEdit(id, false)).toBe(true);
    expect(visibleFormColumns([id, updated], "edit", () => false).map((c) => c.name)).toEqual(["id"]);
  });
});
