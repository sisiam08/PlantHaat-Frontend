"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { queryKeys } from "@/lib/api/query-keys";
import { sellerApi } from "../api";

export function CourierStatsCard({ compact = false }: { compact?: boolean }) {
  const t = useTranslations();
  const stats = useQuery({
    queryKey: [...queryKeys.seller.courier, "stats"],
    queryFn: sellerApi.courierStats,
    retry: false,
    refetchInterval: 10 * 60_000,
  });

  if (stats.isLoading) {
    return <Skeleton className={compact ? "h-20 rounded-2xl" : "h-40 rounded-2xl"} />;
  }
  const data = stats.data;
  return (
    <Card className="rounded-2xl">
      <CardHeader className={compact ? "gap-1 pb-2" : "gap-1"}>
        <CardTitle className="text-sm">{t("statsTitle")}</CardTitle>
        {!compact ? <p className="text-xs text-muted-foreground">{t("statsHint")}</p> : null}
      </CardHeader>
      <CardContent className="grid gap-2 text-sm">
        {data?.available && data.stats ? (
          <>
            <div className="grid grid-cols-3 gap-2">
              <div className="grid gap-0.5">
                <span className="text-xs text-muted-foreground">{t("successRate")}</span>
                <span className="font-semibold tabular-nums">{data.stats.successRate}%</span>
              </div>
              <div className="grid gap-0.5">
                <span className="text-xs text-muted-foreground">{t("cancelRate")}</span>
                <span className="font-semibold tabular-nums">{data.stats.cancelRate}%</span>
              </div>
              <div className="grid gap-0.5">
                <span className="text-xs text-muted-foreground">{t("totalParcels")}</span>
                <span className="font-semibold tabular-nums">{data.stats.totalCount}</span>
              </div>
            </div>
            {!compact ? (
              <p className="text-xs text-muted-foreground">
                {data.stale ? t("statsRefreshing") : t("statsHint")}
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{t("statsUnavailable")}</p>
        )}
      </CardContent>
    </Card>
  );
}
