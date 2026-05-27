import { create } from "zustand";
import { persist } from "zustand/middleware";
import { SUPPORTED_LOCALES, type Locale } from "@/i18n/messages";

type LocaleState = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
};

function applyLocale(locale: Locale) {
  if (typeof document !== "undefined") {
    document.documentElement.lang = locale;
  }
}

function detectInitial(): Locale {
  if (typeof navigator === "undefined") return "tr";
  const nav = navigator.language?.toLowerCase() ?? "";
  if (nav.startsWith("tr")) return "tr";
  if (nav.startsWith("de")) return "de";
  if (nav.startsWith("es")) return "es";
  if (nav.startsWith("en")) return "en";
  return "en";
}

export const useLocale = create<LocaleState>()(
  persist(
    (set) => ({
      locale: detectInitial(),
      setLocale: (locale) => {
        applyLocale(locale);
        set({ locale });
      },
    }),
    {
      name: "dbcreate.locale",
      onRehydrateStorage: () => (state) => {
        if (state) applyLocale(state.locale);
      },
    },
  ),
);

export function bootstrapLocale() {
  const initial = useLocale.getState().locale;
  applyLocale(initial);
}

export { SUPPORTED_LOCALES };
export type { Locale };
