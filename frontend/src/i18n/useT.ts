import { useCallback } from "react";
import { useLocale } from "@/store/locale";
import { MESSAGES, type MessageKey } from "./messages";

type Vars = Record<string, string | number>;

function applyVars(template: string, vars?: Vars): string {
  if (!vars) return template;
  let out = template;
  for (const [key, value] of Object.entries(vars)) {
    out = out.split(`{${key}}`).join(String(value));
  }
  return out;
}

export function useT() {
  const locale = useLocale((s) => s.locale);
  return useCallback(
    (
      key: MessageKey,
      varsOrFallback?: Vars | string,
      maybeFallback?: string,
    ): string => {
      const dict = MESSAGES[locale] ?? MESSAGES.tr;
      const value = dict[key];
      let vars: Vars | undefined;
      let fallback: string | undefined;
      if (typeof varsOrFallback === "string") {
        fallback = varsOrFallback;
      } else {
        vars = varsOrFallback;
        fallback = maybeFallback;
      }
      const template = value ?? fallback ?? key;
      return applyVars(template, vars);
    },
    [locale],
  );
}
