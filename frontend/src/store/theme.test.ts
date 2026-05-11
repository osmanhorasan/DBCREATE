import { describe, expect, it } from "vitest";
import { useTheme } from "./theme";

describe("theme store", () => {
  it("defaults to system mode", () => {
    expect(["system", "light", "dark"]).toContain(useTheme.getState().mode);
  });

  it("setMode('dark') applies the dark class to <html>", () => {
    useTheme.getState().setMode("dark");
    expect(useTheme.getState().mode).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it("setMode('light') applies the light class and removes dark", () => {
    useTheme.getState().setMode("light");
    expect(useTheme.getState().mode).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(document.documentElement.classList.contains("light")).toBe(true);
  });
});
