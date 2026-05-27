import { describe, expect, it } from "vitest";
import { useLocale, SUPPORTED_LOCALES } from "./locale";

describe("locale store", () => {
  it("exposes the supported locales", () => {
    expect(SUPPORTED_LOCALES).toEqual(expect.arrayContaining(["tr", "en", "de", "es"]));
  });

  it("starts with a valid locale", () => {
    const initial = useLocale.getState().locale;
    expect(["tr", "en", "de", "es"]).toContain(initial);
  });

  it("setLocale updates state and reflects on <html lang>", () => {
    useLocale.getState().setLocale("en");
    expect(useLocale.getState().locale).toBe("en");
    expect(document.documentElement.lang).toBe("en");

    useLocale.getState().setLocale("de");
    expect(useLocale.getState().locale).toBe("de");
    expect(document.documentElement.lang).toBe("de");

    useLocale.getState().setLocale("es");
    expect(useLocale.getState().locale).toBe("es");
    expect(document.documentElement.lang).toBe("es");

    useLocale.getState().setLocale("tr");
    expect(useLocale.getState().locale).toBe("tr");
    expect(document.documentElement.lang).toBe("tr");
  });
});
