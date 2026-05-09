import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { AuditStats } from "@dbcreate/client";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi } from "@/lib/api";
import { useT } from "@/i18n/useT";
import { useFormatNumber } from "@/i18n/format";
import { Activity, BarChart3, Layers, Clock } from "lucide-react";

type Props = {
  windowDays?: number;
};

export function AuditStatsPanel({ windowDays = 7 }: Props) {
  const api = useApi();
  const t = useT();
  const formatNumber = useFormatNumber();

  const q = useQuery({
    queryKey: ["audit-stats", windowDays],
    queryFn: () => api.audit.stats({ windowDays, topN: 5 }),
    staleTime: 60_000,
  });

  if (q.isLoading) {
    return (
      <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="p-4">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="mt-3 h-7 w-24" />
          </Card>
        ))}
      </div>
    );
  }

  if (q.error) {
    return (
      <Card className="mb-4 border-destructive p-4 text-sm text-destructive">
        {t("audit.stats.error")}
      </Card>
    );
  }

  const stats = q.data;
  if (!stats) return null;

  if (stats.totalSince === 0 && stats.total24h === 0 && stats.totalToday === 0) {
    return (
      <Card className="mb-4 p-4 text-sm text-muted-foreground">
        {t("audit.stats.empty")}
      </Card>
    );
  }

  const topAction = stats.byAction[0];
  const topResource = stats.byResource[0];

  return (
    <div className="mb-4 space-y-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <MetricCard
          icon={<Clock className="h-4 w-4 text-primary" />}
          label={t("audit.stats.totalToday")}
          value={formatNumber(stats.totalToday)}
        />
        <MetricCard
          icon={<Activity className="h-4 w-4 text-primary" />}
          label={t("audit.stats.total24h")}
          value={formatNumber(stats.total24h)}
        />
        <MetricCard
          icon={<BarChart3 className="h-4 w-4 text-primary" />}
          label={t("audit.stats.totalSince", { days: stats.windowDays })}
          value={formatNumber(stats.totalSince)}
        />
        <MetricCard
          icon={<Layers className="h-4 w-4 text-primary" />}
          label={t("audit.stats.topAction")}
          value={topAction ? topAction.key : "—"}
          hint={
            topAction
              ? `${formatNumber(topAction.count)} • ${topResource?.key ?? ""}`
              : undefined
          }
        />
      </div>

      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
          <span className="font-semibold uppercase tracking-wider">
            {t("audit.stats.timeline")}
          </span>
          <span>{t("audit.stats.windowLabel", { days: stats.windowDays })}</span>
        </div>
        <Sparkbars buckets={stats.buckets} />

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <BreakdownList
            title={t("audit.stats.byAction")}
            items={stats.byAction}
          />
          <BreakdownList
            title={t("audit.stats.byResource")}
            items={stats.byResource}
          />
        </div>
      </Card>
    </div>
  );
}

function MetricCard({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-2 truncate text-2xl font-semibold tracking-tight">
        {value}
      </div>
      {hint && (
        <div className="mt-1 truncate text-[11px] text-muted-foreground">
          {hint}
        </div>
      )}
    </Card>
  );
}

function Sparkbars({ buckets }: { buckets: AuditStats["buckets"] }) {
  const max = useMemo(
    () => buckets.reduce((m, b) => Math.max(m, b.count), 0),
    [buckets],
  );
  if (buckets.length === 0) {
    return <div className="text-xs text-muted-foreground">—</div>;
  }
  return (
    <div className="flex h-20 items-end gap-1">
      {buckets.map((b, i) => {
        const ratio = max > 0 ? b.count / max : 0;
        const heightPct = Math.max(ratio * 100, b.count > 0 ? 6 : 2);
        return (
          <div
            key={i}
            className="flex-1 rounded-sm bg-primary/70 transition-colors hover:bg-primary"
            style={{ height: `${heightPct}%`, opacity: b.count === 0 ? 0.25 : 1 }}
            title={`${new Date(b.bucketStart).toLocaleDateString()} • ${b.count}`}
          />
        );
      })}
    </div>
  );
}

function BreakdownList({
  title,
  items,
}: {
  title: string;
  items: AuditStats["byAction"];
}) {
  const formatNumber = useFormatNumber();
  const max = items.reduce((m, it) => Math.max(m, it.count), 0);
  return (
    <div>
      <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </div>
      {items.length === 0 ? (
        <div className="text-xs text-muted-foreground">—</div>
      ) : (
        <ul className="space-y-1.5">
          {items.map((it) => {
            const ratio = max > 0 ? (it.count / max) * 100 : 0;
            return (
              <li key={it.key} className="text-xs">
                <div className="flex items-center justify-between">
                  <span className="truncate font-medium">{it.key}</span>
                  <span className="text-muted-foreground">
                    {formatNumber(it.count)}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary/70"
                    style={{ width: `${ratio}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
