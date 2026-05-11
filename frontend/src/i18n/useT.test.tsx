import { describe, expect, it } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useT } from "./useT";
import { useLocale } from "@/store/locale";

describe("useT()", () => {
  it("returns Turkish translation for a known key by default", () => {
    act(() => useLocale.getState().setLocale("tr"));
    const { result } = renderHook(() => useT());
    expect(result.current("common.loading")).toMatch(/Yükleniyor/i);
  });

  it("switches to English when locale changes", () => {
    act(() => useLocale.getState().setLocale("en"));
    const { result } = renderHook(() => useT());
    expect(result.current("common.loading").toLowerCase()).toContain("loading");
  });

  it("applies variable interpolation with {var}", () => {
    act(() => useLocale.getState().setLocale("tr"));
    const { result } = renderHook(() => useT());
    const out = result.current("restApi.codegen.fileCount", { count: 13 });
    expect(out).toContain("13");
  });

  it("falls back to the provided fallback string for unknown keys", () => {
    const { result } = renderHook(() => useT());
    // @ts-expect-error: intentionally unknown key for fallback test
    const value = result.current("unknown.key", "fallback");
    expect(value).toBe("fallback");
  });
});
