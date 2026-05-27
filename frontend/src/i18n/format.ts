import { useMemo } from "react";
import { useLocale } from "@/store/locale";
import type { Locale } from "@/i18n/messages";

const BCP47: Record<Locale, string> = {
  tr: "tr-TR",
  en: "en-US",
  de: "de-DE",
  es: "es-ES",
};

function tagFor(locale: Locale): string {
  return BCP47[locale] ?? locale;
}

function toDate(value: Date | string | number | null | undefined): Date | null {
  if (value == null) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function useFormatDate(options?: Intl.DateTimeFormatOptions) {
  const locale = useLocale((s) => s.locale);
  return useMemo(() => {
    const fmt = new Intl.DateTimeFormat(
      tagFor(locale),
      options ?? {
        year: "numeric",
        month: "short",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      },
    );
    return (value: Date | string | number | null | undefined) => {
      const d = toDate(value);
      return d ? fmt.format(d) : "";
    };
  }, [locale, options]);
}

export function useFormatDateOnly() {
  return useFormatDate({ year: "numeric", month: "short", day: "2-digit" });
}

export function useFormatNumber(options?: Intl.NumberFormatOptions) {
  const locale = useLocale((s) => s.locale);
  return useMemo(() => {
    const fmt = new Intl.NumberFormat(tagFor(locale), options);
    return (value: number | bigint | null | undefined) => {
      if (value == null) return "";
      return fmt.format(value);
    };
  }, [locale, options]);
}

const RELATIVE_THRESHOLDS: { unit: Intl.RelativeTimeFormatUnit; ms: number }[] = [
  { unit: "year", ms: 365 * 24 * 60 * 60 * 1000 },
  { unit: "month", ms: 30 * 24 * 60 * 60 * 1000 },
  { unit: "day", ms: 24 * 60 * 60 * 1000 },
  { unit: "hour", ms: 60 * 60 * 1000 },
  { unit: "minute", ms: 60 * 1000 },
  { unit: "second", ms: 1000 },
];

export function useFormatRelative() {
  const locale = useLocale((s) => s.locale);
  return useMemo(() => {
    const fmt = new Intl.RelativeTimeFormat(tagFor(locale), { numeric: "auto" });
    return (value: Date | string | number | null | undefined, base: Date = new Date()) => {
      const d = toDate(value);
      if (!d) return "";
      const diffMs = d.getTime() - base.getTime();
      const absMs = Math.abs(diffMs);
      for (const { unit, ms } of RELATIVE_THRESHOLDS) {
        if (absMs >= ms || unit === "second") {
          const rounded = Math.round(diffMs / ms);
          return fmt.format(rounded, unit);
        }
      }
      return fmt.format(0, "second");
    };
  }, [locale]);
}
