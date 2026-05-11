import { describe, expect, it } from "vitest";
import { useAuth } from "./auth";

describe("auth store", () => {
  it("starts logged out", () => {
    useAuth.getState().clear();
    expect(useAuth.getState().token).toBeNull();
    expect(useAuth.getState().user).toBeNull();
  });

  it("setSession populates token and user", () => {
    useAuth.getState().setSession({
      token: "abc.def",
      user: { id: "u1", email: "test@example.com" },
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    expect(useAuth.getState().token).toBe("abc.def");
    expect(useAuth.getState().user?.email).toBe("test@example.com");
  });

  it("clear() resets the state", () => {
    useAuth.getState().clear();
    expect(useAuth.getState().token).toBeNull();
    expect(useAuth.getState().expiresAt).toBeNull();
  });
});
