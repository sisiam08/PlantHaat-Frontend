"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { queryKeys } from "@/lib/api/query-keys";
import { formatCount } from "@/lib/format/number";
import { adminApi } from "../api";
import type { AdminUserStats } from "../types";

const STAT_KEYS: (keyof AdminUserStats)[] = [
  "allUsers",
  "customers",
  "approvedSellers",
  "admins",
  "pendingApplications",
  "rejectedApplications",
  "suspendedSellers",
];

export function UserStats() {
  const t = useTranslations("admin.userStats");
  const locale = useLocale();
  const query = useQuery({
    queryKey: queryKeys.admin.userStats,
    queryFn: () => adminApi.userStats(),
    retry: false,
  });

  return (
    <section className="grid gap-3" aria-label={t("title")}>
      {query.isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {STAT_KEYS.map((key) => (
            <Skeleton key={key} className="h-20 rounded-2xl" />
          ))}
        </div>
      ) : null}

      {query.isError ? (
        <Card role="alert" className="rounded-2xl border-destructive/40">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span>{t("loadError")}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={query.isFetching}
              onClick={() => void query.refetch()}
            >
              {t("retry")}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {query.data ? (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {STAT_KEYS.map((key) => (
            <Card key={key} className="rounded-2xl">
              <CardContent className="grid gap-1 py-3">
                <dt className="text-xs text-muted-foreground">{t(key)}</dt>
                <dd
                  className="text-2xl font-semibold"
                  data-testid={`user-stat-${key}`}
                >
                  {formatCount(query.data[key], locale)}
                </dd>
              </CardContent>
            </Card>
          ))}
        </dl>
      ) : null}
    </section>
  );
}
