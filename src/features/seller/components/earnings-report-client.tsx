"use client";

import { useQuery } from "@tanstack/react-query";
import { Download, ReceiptText } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { ChartCard } from "@/components/dashboard/chart-card";
import { DataTable, type DataColumn } from "@/components/dashboard/data-table";
import { DateRangePicker, type DateRangeValue } from "@/components/dashboard/date-range-picker";
import { LineAreaChart } from "@/components/dashboard/line-area-chart";
import { dhakaInputDate } from "@/components/dashboard/range";
import { EmptyState } from "@/components/feedback/empty-state";
import { QueryError } from "@/components/feedback/query-error";
import { Price } from "@/components/product/price";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatLatinDateTime } from "@/lib/format/date";
import { Skeleton } from "@/components/ui/skeleton";
import { sellerApi } from "../api";
import type { SellerEarningsReport, SellerEarningsReportRow } from "../earnings-report-types";

export function EarningsReportClient({
  initialRange,
  initialReport,
}: {
  initialRange: DateRangeValue;
  initialReport?: SellerEarningsReport;
}) {
  const t = useTranslations("sellerEarningsReport");
  const locale = useLocale();
  const [range, setRange] = useState(initialRange);
  const from = dhakaInputDate(range.from);
  const to = dhakaInputDate(range.to);
  const report = useQuery({
    queryKey: ["seller", "earnings-report", from, to],
    queryFn: () => sellerApi.earningsReport(from, to),
    initialData:
      initialReport && initialReport.from === from && initialReport.to === to
        ? initialReport
        : undefined,
  });

  const chartLabels = report.data?.series.map((point) => point.date) ?? [];
  const chartValues = report.data?.series.map((point) => Number(point.net)) ?? [];
  const summary = report.data?.summary;
  const columns: DataColumn<SellerEarningsReportRow>[] = [
    {
      key: "order",
      header: t("order"),
      render: (row) => (
        <div className="grid gap-0.5">
          <span className="font-medium">{row.shopOrderNumber}</span>
          <span className="text-xs text-muted-foreground">{row.orderNumber}</span>
        </div>
      ),
      sortValue: (row) => row.shopOrderNumber,
    },
    {
      key: "gross",
      header: t("gross"),
      align: "end",
      render: (row) => <Price value={row.grossProductSales} locale={locale} size="sm" />,
      sortValue: (row) => Number(row.grossProductSales),
    },
    {
      key: "delivery",
      header: t("delivery"),
      align: "end",
      render: (row) => <Price value={row.deliveryCollected} locale={locale} size="sm" />,
      sortValue: (row) => Number(row.deliveryCollected),
      cardHidden: true,
    },
    {
      key: "fee",
      header: t("platformFee"),
      align: "end",
      render: (row) => <Price value={row.platformFee} locale={locale} size="sm" />,
      sortValue: (row) => Number(row.platformFee),
    },
    {
      key: "courier",
      header: t("courier"),
      align: "end",
      render: (row) => <Price value={row.courierCharge} locale={locale} size="sm" />,
      sortValue: (row) => Number(row.courierCharge),
    },
    {
      key: "cod",
      header: t("codFee"),
      align: "end",
      render: (row) => <Price value={row.codFee} locale={locale} size="sm" />,
      sortValue: (row) => Number(row.codFee),
      cardHidden: true,
    },
    {
      key: "net",
      header: t("net"),
      align: "end",
      render: (row) => (
        <span className="font-semibold">
          <Price value={row.netAfterCourier} locale={locale} size="sm" />
        </span>
      ),
      sortValue: (row) => Number(row.netAfterCourier),
    },
    {
      key: "match",
      header: t("match"),
      render: (row) => (
        <span className="text-xs text-muted-foreground">
          {row.matched ? t("matched") : t("estimate")}
        </span>
      ),
      sortValue: (row) => (row.matched ? 1 : 0),
      cardHidden: true,
    },
  ];

  function exportCsv() {
    if (!report.data) return;
    const header = [
      "shopOrderNumber",
      "orderNumber",
      "deliveredAt",
      "paymentMethod",
      "grossProductSales",
      "deliveryCollected",
      "platformFee",
      "courierCharge",
      "codFee",
      "netAfterCourier",
      "walletNet",
      "freeDelivery",
      "match",
    ];
    const escape = (value: string) =>
      /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
    const lines = report.data.rows.map((row) =>
      [
        row.shopOrderNumber,
        row.orderNumber,
        row.deliveredAt ?? "",
        row.paymentMethod,
        row.grossProductSales,
        row.deliveryCollected,
        row.platformFee,
        row.courierCharge,
        row.codFee,
        row.netAfterCourier,
        row.walletNet,
        row.freeDelivery ? "true" : "false",
        row.matched ? "matched" : "estimate",
      ]
        .map(escape)
        .join(","),
    );
    const blob = new Blob([[header.join(","), ...lines].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `earnings-${from}-to-${to}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  if (report.isError) {
    return <QueryError message={t("loadError")} onRetry={() => void report.refetch()} />;
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <DateRangePicker
          value={range}
          onChange={setRange}
          labels={{
            period: t("period"),
            today: t("today"),
            days7: t("days7"),
            days30: t("days30"),
            days90: t("days90"),
            custom: t("custom"),
            from: t("from"),
            to: t("to"),
            compare: t("compare"),
          }}
        />
        <Button
          type="button"
          variant="outline"
          onClick={exportCsv}
          disabled={!report.data || report.data.rows.length === 0}
        >
          <Download aria-hidden className="size-4" />
          {t("exportCsv")}
        </Button>
      </div>

      <p className="rounded-xl border border-border/60 bg-secondary/30 px-3 py-2 text-xs text-muted-foreground">
        {t("legend", {
          matched: report.data?.legend.matched ?? t("matched"),
          estimate: report.data?.legend.estimated ?? t("estimate"),
        })}
      </p>

      {report.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-24 rounded-2xl" />
          ))}
        </div>
      ) : report.data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <SummaryCard label={t("gross")} value={summary?.grossProductSales ?? "0"} locale={locale} />
            <SummaryCard label={t("delivery")} value={summary?.deliveryCollected ?? "0"} locale={locale} />
            <SummaryCard label={t("platformFee")} value={summary?.platformFee ?? "0"} locale={locale} />
            <SummaryCard label={t("courier")} value={summary?.courierCharge ?? "0"} locale={locale} />
            <SummaryCard label={t("codFee")} value={summary?.codFee ?? "0"} locale={locale} />
            <SummaryCard
              label={t("net")}
              value={summary?.netAfterCourier ?? "0"}
              locale={locale}
              featured
            />
          </div>

          {report.data.returnLosses.length ? (
            <Card className="rounded-2xl">
              <CardContent className="grid gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-semibold">{t("returnLossTitle")}</h2>
                  <span className="flex items-center gap-1 text-sm font-medium">
                    {t("returnLossTotal")}
                    <Price value={summary?.returnLossTotal ?? "0"} locale={locale} size="sm" />
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{t("returnLossBody")}</p>
                <div className="w-full overflow-x-auto" tabIndex={0}>
                  <table className="w-full text-left text-sm">
                    <thead className="bg-secondary/40 text-xs text-muted-foreground">
                      <tr>
                        <th className="px-2 py-2">{t("order")}</th>
                        <th className="px-2 py-2">{t("returnLossStatus")}</th>
                        <th className="px-2 py-2">{t("returnLossPickedUp")}</th>
                        <th className="px-2 py-2 text-right">{t("returnLossCharge")}</th>
                        <th className="px-2 py-2">{t("match")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.data.returnLosses.map((row) => (
                        <tr key={row.shopOrderId} className="border-b border-border/60">
                          <td className="px-2 py-2">
                            <span className="font-medium">{row.shopOrderNumber}</span>
                            <span className="block text-xs text-muted-foreground">
                              {row.orderNumber}
                            </span>
                          </td>
                          <td className="px-2 py-2">{row.status}</td>
                          <td className="px-2 py-2">
                            {row.pickedUpAt
                              ? formatLatinDateTime(row.pickedUpAt, locale)
                              : "-"}
                          </td>
                          <td className="px-2 py-2 text-right">
                            <Price value={row.courierCharge} locale={locale} size="sm" />
                          </td>
                          <td className="px-2 py-2 text-xs text-muted-foreground">
                            {row.matched ? t("matched") : t("estimate")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          ) : null}

          {report.data.rows.length === 0 ? (
            <EmptyState icon={ReceiptText} title={t("emptyTitle")} description={t("emptyBody")} />
          ) : (
            <>
              <ChartCard
                title={t("chartTitle")}
                subtitle={t("chartSubtitle")}
                summary={t("chartSummary", {
                  net: summary?.netAfterCourier ?? "0",
                  count: report.data.summary.orderCount,
                })}
                labels={{
                  viewData: t("viewData"),
                  viewChart: t("viewChart"),
                  exportCsv: t("exportCsv"),
                }}
                table={{
                  columns: [
                    { key: "date", label: t("day") },
                    { key: "net", label: t("net") },
                  ],
                  rows: report.data.series.map((point) => ({
                    date: point.date,
                    net: point.net,
                  })),
                }}
                csvName="earnings-by-day"
              >
                <LineAreaChart
                  labels={chartLabels}
                  series={[{ key: "net", label: t("net"), values: chartValues, colorIndex: 0 }]}
                  summary={t("chartSummary", {
                    net: summary?.netAfterCourier ?? "0",
                    count: report.data.summary.orderCount,
                  })}
                  formatValue={(value) => String(value)}
                  height={220}
                />
              </ChartCard>

              <Card className="rounded-2xl">
                <CardContent className="grid gap-3 pt-4">
                  <h2 className="font-heading text-base font-semibold">{t("tableTitle")}</h2>
                  <DataTable
                    columns={columns}
                    rows={report.data.rows}
                    getRowKey={(row) => row.shopOrderId}
                    emptyText={t("emptyBody")}
                    caption={t("tableTitle")}
                    labels={{ density: t("density"), sortBy: t("sortBy") }}
                  />
                  <div className="flex flex-wrap justify-between gap-2 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                    <span>{t("walletNet", { value: summary?.walletNet ?? "0" })}</span>
                    <span>{t("manualNote")}</span>
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </>
      ) : null}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  locale,
  featured = false,
}: {
  label: string;
  value: string;
  locale: string;
  featured?: boolean;
}) {
  return (
    <div
      className={
        featured
          ? "grid gap-1 rounded-2xl border border-primary/20 bg-primary px-4 py-3 text-primary-foreground"
          : "grid gap-1 rounded-2xl border border-border/60 bg-card px-4 py-3 shadow-[var(--shadow-soft)]"
      }
    >
      <span className={featured ? "text-xs text-primary-foreground/80" : "text-xs text-muted-foreground"}>
        {label}
      </span>
      <span className="font-heading text-xl font-semibold tabular-nums">
        <Price value={value} locale={locale} size="lg" />
      </span>
    </div>
  );
}


