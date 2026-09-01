import { MESSAGES, type MessageKey } from "./messages";
import { useLocale } from "@/store/locale";

function applyVars(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  let out = template;
  for (const [key, value] of Object.entries(vars)) {
    out = out.split(`{${key}}`).join(String(value));
  }
  return out;
}

/** Translate outside React (CSV coerce, etc.). Falls back EN then TR. */
export function tStatic(
  key: MessageKey,
  vars?: Record<string, string | number>,
): string {
  const locale = useLocale.getState().locale;
  const table = MESSAGES[locale] as Partial<Record<MessageKey, string>> | undefined;
  const template = table?.[key] ?? MESSAGES.en[key] ?? MESSAGES.tr[key] ?? key;
  return applyVars(template, vars);
}
