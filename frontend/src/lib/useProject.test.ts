import { describe, expect, it } from "vitest";
import { ApiClientError } from "@dbcreate/client";
import { isProjectMissing } from "./useProject";

describe("isProjectMissing", () => {
  it("treats 404 and 400 as missing project", () => {
    expect(isProjectMissing(new ApiClientError("gone", 404))).toBe(true);
    expect(isProjectMissing(new ApiClientError("bad id", 400))).toBe(true);
  });

  it("does not treat network or 500 as missing", () => {
    expect(isProjectMissing(new Error("network"))).toBe(false);
    expect(isProjectMissing(new ApiClientError("boom", 500))).toBe(false);
    expect(isProjectMissing(new ApiClientError("auth", 401))).toBe(false);
  });
});
