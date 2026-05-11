import { describe, expect, it } from "vitest";
import {
  defaultOpFor,
  findColumnType,
  inputKindFor,
  opsForType,
  OP_LABEL,
} from "./filterOps";

describe("filterOps", () => {
  it("opsForType returns text ops for string-like columns", () => {
    expect(opsForType("string")).toContain("contains");
    expect(opsForType("string")).toContain("startsWith");
    expect(opsForType("string")).not.toContain("gt");
  });

  it("opsForType returns numeric ops for int/decimal columns", () => {
    expect(opsForType("int")).toContain("gt");
    expect(opsForType("decimal")).toContain("lte");
    expect(opsForType("int")).not.toContain("contains");
  });

  it("opsForType returns bool ops for bool columns", () => {
    expect(opsForType("bool")).toEqual(
      expect.arrayContaining(["eq", "ne", "isNull", "isNotNull"]),
    );
    expect(opsForType("bool")).not.toContain("gt");
  });

  it("inputKindFor returns 'none' for null operators", () => {
    expect(inputKindFor("string", "isNull")).toBe("none");
    expect(inputKindFor("int", "isNotNull")).toBe("none");
  });

  it("inputKindFor maps date/datetime to native input kinds", () => {
    expect(inputKindFor("date", "eq")).toBe("date");
    expect(inputKindFor("datetime", "eq")).toBe("datetime");
    expect(inputKindFor("bool", "eq")).toBe("boolean");
    expect(inputKindFor("int", "eq")).toBe("number");
  });

  it("defaultOpFor returns the first valid op for that type", () => {
    expect(defaultOpFor("string")).toBe("eq");
    expect(defaultOpFor("int")).toBe("eq");
  });

  it("findColumnType locates the column by name", () => {
    const cols = [
      {
        id: "1",
        tableId: "t",
        name: "age",
        type: "int",
        nullable: true,
        isPrimary: false,
        isUnique: false,
        defaultValue: null,
        sortOrder: 0,
      },
      {
        id: "2",
        tableId: "t",
        name: "email",
        type: "string",
        nullable: false,
        isPrimary: false,
        isUnique: true,
        defaultValue: null,
        sortOrder: 1,
      },
    ];
    expect(findColumnType(cols, "age")).toBe("int");
    expect(findColumnType(cols, "missing")).toBeUndefined();
  });

  it("OP_LABEL covers every operator", () => {
    for (const op of opsForType("string")) {
      expect(OP_LABEL[op]).toBeTruthy();
    }
  });
});
