import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { useT } from "@/i18n/useT";

async function ping(url: string): Promise<boolean> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2500);
  try {
    const res = await fetch(url, { method: "GET", signal: ctrl.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

type RuntimeHealthBannerProps = {
  url: string;
};

export function RuntimeHealthBanner({ url }: RuntimeHealthBannerProps) {
  const t = useT();
  const q = useQuery({
    queryKey: ["runtime-health", url],
    queryFn: () => ping(url),
    refetchInterval: 15_000,
    retry: false,
  });

  if (q.data !== false) return null;

  return (
    <Card className="border-destructive/50 p-3 text-sm">
      <p>{t("runtime.health.down", { url })}</p>
      <p className="mt-1 text-xs text-muted-foreground">{t("runtime.health.hint")}</p>
    </Card>
  );
}
