"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, Copy, RefreshCw, Truck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { QueryError } from "@/components/feedback/query-error";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatLatinDateTime } from "@/lib/format/date";
import { queryKeys } from "@/lib/api/query-keys";
import { ordersApi } from "@/features/orders/api";
import { OrderTimeline } from "./order-timeline";

export function OrderTracking({
  orderId,
  shopOrderId,
  paymentMethod,
}: {
  orderId: string;
  shopOrderId: string;
  paymentMethod: string;
}) {
  const t = useTranslations("orders");
  const locale = useLocale();
  const [now, setNow] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  const tracking = useQuery({
    queryKey: queryKeys.orderTracking(orderId, shopOrderId),
    queryFn: () => ordersApi.tracking(orderId, shopOrderId),
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data?.courier.connected || ["DELIVERED", "CANCELLED", "FAILED_DELIVERY"].includes(data.status)) {
        return false;
      }
      return 60_000;
    },
  });

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const initial = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 1_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2_000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  if (tracking.isLoading) {
    return <Skeleton className="h-72 w-full rounded-2xl" />;
  }
  if (tracking.isError || !tracking.data) {
    return (
      <QueryError
        message={t("tracking.loadError")}
        onRetry={() => void tracking.refetch()}
      />
    );
  }

  const data = tracking.data;
  const connected = data.courier.connected;
  const terminal = ["DELIVERED", "CANCELLED", "FAILED_DELIVERY"].includes(data.status);
  const nextRefresh = data.nextRefreshAt ? new Date(data.nextRefreshAt).getTime() : 0;
  const seconds = now && nextRefresh ? Math.max(0, Math.ceil((nextRefresh - now) / 1_000)) : 0;
  const canRefresh = connected && !terminal && data.canRefresh && seconds === 0;
  const expected = data.expectedDeliveryTo ?? data.expectedDeliveryFrom;

  const copyCode = async () => {
    if (!data.courier.trackingCode) return;
    try {
      await navigator.clipboard.writeText(data.courier.trackingCode);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      className="grid gap-5 border-t border-border/60 pt-4"
      aria-label={t("tracking.progressTitle")}
      data-order-tracking
    >
      {!terminal ? (
        <p
          className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-sm text-foreground"
          data-payment-notice={paymentMethod}
        >
          {paymentMethod === "ADVANCE"
            ? t("tracking.otpNotice")
            : t("tracking.codNotice")}
        </p>
      ) : null}
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">{t("tracking.progressTitle")}</h2>
          {connected && !terminal ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!canRefresh || tracking.isFetching}
              onClick={() => void tracking.refetch().then(() => setNow(Date.now()))}
            >
              <RefreshCw
                aria-hidden="true"
                className={tracking.isFetching ? "size-4 animate-spin" : "size-4"}
              />
              {tracking.isFetching
                ? t("tracking.refreshing")
                : seconds > 0
                  ? t("tracking.refreshIn", { seconds })
                  : t("tracking.refresh")}
            </Button>
          ) : null}
        </div>
        <OrderTimeline
          status={data.status}
          history={data.history}
          placedAt={data.placedAt}
          locale={locale}
        />
      </div>

      <div className="grid gap-3" data-courier-updates>
        <div className="grid gap-1">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Truck aria-hidden="true" className="size-4 text-primary" />
            {t("tracking.courierTitle")}
          </h2>
          <p className="text-xs text-muted-foreground">{t("tracking.courierNote")}</p>
          <p className="text-xs text-muted-foreground">
            {connected ? t("tracking.courierLive") : t("tracking.courierFromSeller")}
          </p>
        </div>

        <div className="grid gap-2 rounded-xl border border-border/60 bg-secondary/20 p-3 text-sm sm:grid-cols-2">
          <div className="grid gap-0.5">
            <span className="text-xs text-muted-foreground">{t("tracking.courier")}</span>
            <span className="font-medium">{data.courier.name ?? "-"}</span>
          </div>
          <div className="grid gap-0.5">
            <span className="text-xs text-muted-foreground">{t("tracking.expectedDelivery")}</span>
            <span className={expected ? "font-medium" : "text-muted-foreground"}>
              {expected ? formatLatinDateTime(expected, locale) : t("tracking.noEstimate")}
            </span>
          </div>
          <div className="grid gap-0.5">
            <span className="text-xs text-muted-foreground">{t("tracking.trackingCode")}</span>
            {data.courier.trackingCode ? (
              <span className="flex flex-wrap items-center gap-2 font-medium">
                <span className="break-all">{data.courier.trackingCode}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2"
                  onClick={() => void copyCode()}
                  aria-label={t("tracking.copyCode")}
                >
                  {copied ? (
                    <Check aria-hidden="true" className="size-4 text-success" />
                  ) : (
                    <Copy aria-hidden="true" className="size-4" />
                  )}
                  <span className="text-xs">{copied ? t("tracking.codeCopied") : t("tracking.copyCode")}</span>
                </Button>
              </span>
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </div>
          {data.courier.trackingUrl ? (
            <div className="sm:col-span-2">
              <a
                href={data.courier.trackingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                {t("tracking.openTracking")}
              </a>
            </div>
          ) : null}
        </div>

        {data.stale ? (
          <p
            role="status"
            className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning-foreground"
          >
            {data.staleReason === "REFRESH_FAILED"
              ? t("tracking.refreshFailed")
              : t("tracking.stale")}
          </p>
        ) : null}

        {data.events.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("tracking.emptyEvents")}</p>
        ) : (
          <ol className="grid gap-2" aria-label={t("tracking.courierTitle")}>
            {data.events.map((event) => (
              <li
                key={event.id}
                className="grid gap-0.5 border-l-2 border-primary/30 pl-3 text-sm"
              >
                <p className="break-words">{event.text}</p>
                <time dateTime={event.at} className="text-xs text-muted-foreground">
                  {formatLatinDateTime(event.at, locale)}
                </time>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}



