import { describe, expect, it } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useT } from "./useT";
import { useLocale } from "@/store/locale";
import type { MessageKey } from "./messages";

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

  it("switches to German and returns translated key", () => {
    act(() => useLocale.getState().setLocale("de"));
    const { result } = renderHook(() => useT());
    expect(result.current("common.loading")).toContain("laden");
  });

  it("switches to Spanish and returns translated key", () => {
    act(() => useLocale.getState().setLocale("es"));
    const { result } = renderHook(() => useT());
    expect(result.current("common.loading")).toContain("Cargando");
  });

  it("falls back to English for untranslated DE key", () => {
    act(() => useLocale.getState().setLocale("de"));
    const { result } = renderHook(() => useT());
    // adminPanel.codegen.title is not in DE dictionary → falls back to EN
    const label = result.current("adminPanel.codegen.title" as MessageKey);
    expect(label).toBeTruthy();
  });

  it("applies variable interpolation with {var}", () => {
    act(() => useLocale.getState().setLocale("tr"));
    const { result } = renderHook(() => useT());
    const out = result.current("restApi.codegen.fileCount", { count: 13 });
    expect(out).toContain("13");
  });

  it("resolves first-hour and rows speed keys in TR and EN", () => {
    act(() => useLocale.getState().setLocale("tr"));
    const { result, rerender } = renderHook(() => useT());
    expect(result.current("projectDetail.firstHour.title")).toBe("İlk adımlar");
    expect(result.current("projectDetail.emptyCreateTable")).toBe("Tablo oluştur");
    expect(result.current("rows.empty.add")).toBe("İlk satırı ekle");
    expect(result.current("rows.columns")).toBe("Görünürlük");
    expect(result.current("shortcuts.newRow")).toBe("Yeni satır");

    act(() => useLocale.getState().setLocale("en"));
    rerender();
    expect(result.current("projectDetail.firstHour.title")).toBe("First steps");
    expect(result.current("projectDetail.emptyCreateTable")).toBe("Create table");
    expect(result.current("rows.empty.add")).toBe("Add the first row");
    expect(result.current("rows.columns")).toBe("Visibility");
    expect(result.current("shortcuts.newRow")).toBe("New row");
  });

  it("falls back to the provided fallback string for unknown keys", () => {
    const { result } = renderHook(() => useT());
    // @ts-expect-error: intentionally unknown key for fallback test
    const value = result.current("unknown.key", "fallback");
    expect(value).toBe("fallback");
  });
});
