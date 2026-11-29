"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PasswordInput } from "@/components/ui/password-input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toastApiError } from "@/features/auth/components/error-toast";
import { ApiError } from "@/lib/api/common";
import { formatLatinDateTime } from "@/lib/format/date";
import { formatBdt } from "@/lib/format/money";
import { adminApi } from "../api";
import type { AdminCourierIssue } from "../types";
import { CourierClaimsPanel } from "./courier-claims-panel";

export function AdminCourierClient() {
  const t = useTranslations("admin.courier");
  const tRoot = useTranslations();
  const tErrors = useTranslations("errors");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const [issueStatus, setIssueStatus] = useState("OPEN");
  const [issueType, setIssueType] = useState("");
  const [payoutMatch, setPayoutMatch] = useState<"" | "matched" | "unmatched">("");
  const [varianceFrom, setVarianceFrom] = useState("");
  const [varianceTo, setVarianceTo] = useState("");
  const [varianceLane, setVarianceLane] = useState("");
  const [varianceOrigin, setVarianceOrigin] = useState("");
  const [varianceDestination, setVarianceDestination] = useState("");
  const [varianceSource, setVarianceSource] = useState("");
  const [partialIssue, setPartialIssue] = useState<AdminCourierIssue | null>(null);
  const [partialOutcome, setPartialOutcome] = useState<"DELIVERED" | "FAILED">("DELIVERED");
  const [partialNote, setPartialNote] = useState("");
  const [partialPassword, setPartialPassword] = useState("");
  const [partialError, setPartialError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Record<string, unknown>>({});

  const health = useQuery({
    queryKey: ["admin", "courier", "health"],
    queryFn: adminApi.courierHealth,
  });
  const connections = useQuery({
    queryKey: ["admin", "courier", "connections"],
    queryFn: () => adminApi.courierConnections({ limit: 50 }),
  });
  const issues = useQuery({
    queryKey: ["admin", "courier", "issues", issueStatus, issueType],
    queryFn: () =>
      adminApi.courierIssues({
        ...(issueStatus ? { status: issueStatus } : {}),
        ...(issueType ? { type: issueType } : {}),
        limit: 50,
      }),
  });
  const failures = useQuery({
    queryKey: ["admin", "courier", "failures"],
    queryFn: () => adminApi.courierBookingFailures({ limit: 30 }),
  });
  const webhooks = useQuery({
    queryKey: ["admin", "courier", "webhooks"],
    queryFn: () => adminApi.courierWebhooks({ limit: 30 }),
  });
  const reveal = useMutation({
    mutationFn: async ({ kind, id }: { kind: "webhook" | "attempt"; id: string }) => {
      if (kind === "webhook") {
        const data = await adminApi.revealCourierWebhook(id);
        return { key: `webhook:${id}`, value: data.rawBody };
      }
      const data = await adminApi.revealCourierBookingAttempt(id);
      return { key: `attempt:${id}`, value: data.responseRedacted };
    },
    onSuccess: ({ key, value }) => {
      setRevealed((current) => ({ ...current, [key]: value }));
    },
    onError: (error) => toastApiError(error, tErrors),
  });
  const payouts = useQuery({
    queryKey: ["admin", "courier", "payouts", payoutMatch],
    queryFn: () =>
      adminApi.courierPayouts({
        ...(payoutMatch ? { match: payoutMatch } : {}),
        limit: 20,
      }),
  });
  const variance = useQuery({
    queryKey: [
      "admin",
      "courier",
      "variance",
      varianceFrom,
      varianceTo,
      varianceLane,
      varianceOrigin,
      varianceDestination,
      varianceSource,
    ],
    queryFn: () =>
      adminApi.courierVariance({
        ...(varianceFrom ? { from: varianceFrom } : {}),
        ...(varianceTo ? { to: varianceTo } : {}),
        ...(varianceLane ? { lane: varianceLane } : {}),
        ...(varianceOrigin ? { origin: varianceOrigin } : {}),
        ...(varianceDestination ? { destination: varianceDestination } : {}),
        ...(varianceSource ? { quoteSource: varianceSource } : {}),
        limit: 50,
      }),
  });

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["admin", "courier"] });

  const setStatus = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "disable" | "enable" }) =>
      adminApi.setCourierConnectionStatus(id, action),
    onSuccess: async () => {
      await invalidate();
      toast.success(t("updated"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });
  const resolve = useMutation({
    mutationFn: ({
      issue,
      status,
    }: {
      issue: AdminCourierIssue;
      status: "RESOLVED" | "DISMISSED";
    }) => adminApi.resolveCourierIssue(issue.id, { status }),
    onSuccess: async () => {
      await invalidate();
      toast.success(t("updated"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });
  const resolvePartial = useMutation({
    mutationFn: async () => {
      if (!partialIssue) throw new Error("No issue selected");
      const scope = `courier.partial:${partialIssue.id}`;
      const reauth = await adminApi.reauthenticateSettings([scope], partialPassword);
      return adminApi.resolvePartialCourierIssue(partialIssue.id, {
        outcome: partialOutcome,
        note: partialNote.trim(),
        reauthToken: reauth.token,
      });
    },
    onSuccess: async () => {
      setPartialIssue(null);
      setPartialNote("");
      setPartialPassword("");
      setPartialError(null);
      await invalidate();
      toast.success(t("updated"));
    },
    onError: (error) => {
      const code = error instanceof ApiError ? error.code : "generic";
      setPartialError(tErrors.has(code) ? tErrors(code) : tErrors("generic"));
    },
  });
  const syncPayouts = useMutation({
    mutationFn: adminApi.syncCourierPayouts,
    onSuccess: async () => {
      await invalidate();
      toast.success(t("payoutSyncQueued"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });
  const replay = useMutation({
    mutationFn: adminApi.replayCourierWebhook,
    onSuccess: async () => {
      await invalidate();
      toast.success(t("replayQueued"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const connectionRows = connections.data?.data ?? [];
  const issueRows = issues.data?.data ?? [];
  const failureRows = failures.data?.data ?? [];
  const webhookRows = webhooks.data?.data ?? [];
  const payoutRows = payouts.data?.data ?? [];
  const varianceData = variance.data;
  const varianceRows = varianceData?.rows ?? [];
  const exportVariance = () => {
    if (!varianceRows.length) return;
    const header = [
      "order",
      "shop",
      "delivered_at",
      "lane",
      "origin",
      "destination",
      "quote_source",
      "quoted",
      "actual",
      "difference",
      "weight_kg",
      "customer_delivery",
      "free_delivery",
    ];
    const lines = varianceRows.map((row) => [
      row.shopOrderNumber,
      row.shopName,
      row.deliveredAt ?? "",
      row.lane ?? "",
      row.origin,
      row.destination,
      row.quoteSource ?? "",
      row.quotedCharge,
      row.actualCharge,
      row.difference,
      row.weightKg ?? "",
      row.customerDeliveryCharge,
      row.freeDeliveryApplied ? "yes" : "no",
    ]);
    const csv = [header, ...lines]
      .map((line) =>
        line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","),
      )
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "delivery-variance.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid min-w-0 gap-4">
      <Card className="min-w-0 rounded-2xl">
        <CardHeader>
          <CardTitle>{t("healthTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
          <HealthStat label={t("unprocessedWebhooks")} value={health.data?.unprocessedWebhooks} />
          <HealthStat label={t("failedWebhooks")} value={health.data?.failedWebhooks} />
          <HealthStat label={t("retryingJobs")} value={health.data?.retryingJobs} />
          <HealthStat label={t("oldestQueueAge")} value={health.data?.oldestQueueAgeSeconds} />
          <HealthStat label={t("signatureFailures")} value={health.data?.openSignatureFailures} />
        </CardContent>
      </Card>
      <Card className="min-w-0 rounded-2xl">
        <CardHeader>
          <CardTitle>{t("connectionsTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="w-full min-w-0 max-w-full overflow-x-auto">
          {connections.isLoading ? <Skeleton className="h-32 w-full" /> : null}
          {!connections.isLoading && connectionRows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("empty")}</p>
          ) : null}
          {connectionRows.length > 0 ? (
            <div className="w-full max-w-[calc(100vw-2rem)] overflow-x-auto"><table className="w-full table-fixed text-sm sm:min-w-[760px]">
              <thead className="bg-secondary/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">{t("shop")}</th>
                  <th className="px-3 py-2">{t("status")}</th>
                  <th className="px-3 py-2">{t("balance")}</th>
                  <th className="px-3 py-2">{tRoot("statsTitle")}</th>
                  <th className="px-3 py-2">{t("lastVerified")}</th>
                  <th className="px-3 py-2">{t("lastWebhook")}</th>
                  <th className="px-3 py-2">{t("issues")}</th>
                  <th className="px-3 py-2"><span className="sr-only">{t("actions")}</span></th>
                </tr>
              </thead>
              <tbody>
                {connectionRows.map((row) => (
                  <tr key={row.id} className="border-t border-border/60">
                    <td className="px-3 py-2 font-medium">{row.shopName}</td>
                    <td className="px-3 py-2">
                      <Badge
                        variant={
                          row.status === "ACTIVE"
                            ? "default"
                            : row.status === "INVALID"
                              ? "destructive"
                              : "outline"
                        }
                      >
                        {row.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 tabular-nums">{row.lastBalance ?? "—"}</td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">
                      {row.lastVerifiedAt
                        ? formatLatinDateTime(row.lastVerifiedAt, locale)
                        : "—"}
                    </td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">
                      {row.lastWebhookAt
                        ? formatLatinDateTime(row.lastWebhookAt, locale)
                        : t("never")}
                    </td>
                    <td className="px-3 py-2">
                      {row.openIssueCount > 0 ? (
                        <Badge variant="secondary">{row.openIssueCount}</Badge>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={setStatus.isPending}
                        onClick={() =>
                          setStatus.mutate({
                            id: row.id,
                            action:
                              row.status === "DISABLED_BY_ADMIN" ? "enable" : "disable",
                          })
                        }
                      >
                        {row.status === "DISABLED_BY_ADMIN" ? t("enable") : t("disable")}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          ) : null}
        </CardContent>
      </Card>

      <Card className="min-w-0 rounded-2xl">
        <CardHeader className="gap-2">
          <CardTitle>{t("issuesTitle")}</CardTitle>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label={t("status")}
              className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
              value={issueStatus}
              onChange={(event) => setIssueStatus(event.target.value)}
            >
              {["OPEN", "RESOLVED", "DISMISSED", ""].map((value) => (
                <option key={value} value={value}>
                  {value || t("all")}
                </option>
              ))}
            </select>
            <select
              aria-label={t("type")}
              className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
              value={issueType}
              onChange={(event) => setIssueType(event.target.value)}
            >
              <option value="">{t("allTypes")}</option>
              {[
                "HOLD",
                "EXCEPTIONAL",
                "UNKNOWN_STATUS",
                "PARTIAL_DELIVERY",
                "CONSIGNMENT_CHANGED",
                "RETURN_REQUESTED_BY_HUB",
                "PICKUP_FAILED",
                "BOOKING_REPEATEDLY_FAILED",
                "CONNECTION_INVALID",
                "WEBHOOK_SIGNATURE_FAILURES",
                "COURIER_FALLBACK_USED",
                "PICKUP_DELAYED",
                "COURIER_CONFLICT",
                "COURIER_REFUND_OVERDUE",
                "COURIER_JOB_EXHAUSTED",
                "WEBHOOK_PROCESSING_FAILED",
              ].map((value) => (
                <option key={value} value={value}>
                  {value.replace(/_/g, " ").toLowerCase()}
                </option>
              ))}
            </select>
          </div>
        </CardHeader>
        <CardContent className="w-full min-w-0 max-w-full overflow-x-auto">
          {issueRows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("empty")}</p>
          ) : (
            <div className="w-full max-w-[calc(100vw-2rem)] overflow-x-auto"><table className="w-full table-fixed text-sm sm:min-w-[760px]">
              <thead className="bg-secondary/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">{t("type")}</th>
                  <th className="px-3 py-2">{t("shop")}</th>
                  <th className="px-3 py-2">{t("order")}</th>
                  <th className="px-3 py-2">{t("created")}</th>
                  <th className="px-3 py-2"><span className="sr-only">{t("actions")}</span></th>
                </tr>
              </thead>
              <tbody>
                {issueRows.map((issue) => (
                  <tr key={issue.id} className="border-t border-border/60">
                    <td className="px-3 py-2">{issue.type.replace(/_/g, " ")}</td>
                    <td className="px-3 py-2">
                      {issue.connection?.shop.name ?? "—"}
                    </td>
                    <td className="px-3 py-2">
                      {issue.shopOrder?.shopOrderNumber ?? "—"}
                    </td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">
                      {formatLatinDateTime(issue.createdAt, locale)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {issue.status === "OPEN" ? (
                        issue.type === "PARTIAL_DELIVERY" ? (
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setPartialOutcome("DELIVERED");
                                setPartialIssue(issue);
                                setPartialNote("");
                                setPartialPassword("");
                                setPartialError(null);
                              }}
                            >
                              {t("treatDelivered")}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setPartialOutcome("FAILED");
                                setPartialIssue(issue);
                                setPartialNote("");
                                setPartialPassword("");
                                setPartialError(null);
                              }}
                            >
                              {t("treatFailed")}
                            </Button>
                          </div>
                        ) : (
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={resolve.isPending}
                              onClick={() => resolve.mutate({ issue, status: "RESOLVED" })}
                            >
                              {t("resolve")}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={resolve.isPending}
                              onClick={() => resolve.mutate({ issue, status: "DISMISSED" })}
                            >
                              {t("dismiss")}
                            </Button>
                          </div>
                        )
                      ) : (
                        <Badge variant="outline">{issue.status}</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
        </CardContent>
      </Card>

      <Card className="min-w-0 rounded-2xl">
        <CardHeader>
          <CardTitle>{t("failuresTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm">
          {failureRows.length === 0 ? (
            <p className="text-muted-foreground">{t("empty")}</p>
          ) : (
            failureRows.map((row) => (
              <div key={row.id} className="rounded-xl bg-secondary/30 px-3 py-2">
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-medium">
                    {row.shopOrder.shop.name} · {row.shopOrder.shopOrderNumber}
                  </span>
                  <Badge variant="destructive">{row.outcomeCode ?? row.state}</Badge>
                </div>
                <span className="text-xs text-muted-foreground">
                  {formatLatinDateTime(row.startedAt, locale)}
                </span>
                {row.responseRedacted ? (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-xs text-primary">
                      {t("details")}
                    </summary>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={reveal.isPending}
                      onClick={() => reveal.mutate({ kind: "attempt", id: row.id })}
                    >
                      {t("reveal")}
                    </Button>
                    <pre className="mt-1 max-h-40 overflow-auto rounded-lg bg-background p-2 text-xs">
                      {JSON.stringify(
                        revealed[`attempt:${row.id}`] ?? row.responseRedacted,
                        null,
                        2,
                      )}
                    </pre>
                  </details>
                ) : null}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card className="min-w-0 rounded-2xl">
        <CardHeader>
          <CardTitle>{t("webhooksTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm">
          {webhookRows.length === 0 ? (
            <p className="text-muted-foreground">{t("empty")}</p>
          ) : (
            webhookRows.map((row) => (
              <div key={row.id} className="rounded-xl bg-secondary/30 px-3 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">
                    {row.notificationType ?? t("unknownEvent")} · {row.connection.shop.name}
                  </span>
                  <div className="flex items-center gap-2">
                    <Badge variant={row.signatureValid ? "default" : "destructive"}>
                      {row.signatureValid ? t("validSignature") : t("invalidSignature")}
                    </Badge>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={replay.isPending}
                      onClick={() => replay.mutate(row.id)}
                    >
                      {t("replay")}
                    </Button>
                  </div>
                </div>
                <span className="text-xs text-muted-foreground">
                  {formatLatinDateTime(row.receivedAt, locale)}
                  {row.processingError ? ` · ${row.processingError}` : ""}
                </span>
                <p className="mt-1 text-xs text-warning-foreground">
                  {t("unverifiedWebhook")}
                </p>
                <details className="mt-1">
                  <summary className="cursor-pointer text-xs text-primary">
                    {t("payload")}
                  </summary>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={reveal.isPending}
                    onClick={() => reveal.mutate({ kind: "webhook", id: row.id })}
                  >
                    {t("reveal")}
                  </Button>
                  <pre className="mt-1 max-h-48 overflow-auto rounded-lg bg-background p-2 text-xs">
                    {JSON.stringify(revealed[`webhook:${row.id}`] ?? row.rawBody, null, 2)}
                  </pre>
                </details>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Tabs defaultValue="payouts" className="min-w-0">
        <TabsList>
          <TabsTrigger value="payouts">{t("payoutsTitle")}</TabsTrigger>
          <TabsTrigger value="variance">{t("varianceTitle")}</TabsTrigger>
          <TabsTrigger value="claims">{t("claimsTitle")}</TabsTrigger>
        </TabsList>

        <TabsContent value="payouts" className="mt-3 grid gap-3">
          <Card className="min-w-0 rounded-2xl">
            <CardHeader className="gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>{t("payoutsTitle")}</CardTitle>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={t("payoutMatch")}
                    className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
                    value={payoutMatch}
                    onChange={(event) =>
                      setPayoutMatch(
                        event.target.value as "" | "matched" | "unmatched",
                      )
                    }
                  >
                    <option value="">{t("all")}</option>
                    <option value="matched">{t("matched")}</option>
                    <option value="unmatched">{t("unmatched")}</option>
                  </select>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={syncPayouts.isPending}
                    onClick={() => syncPayouts.mutate()}
                  >
                    {t("syncPayouts")}
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="grid gap-3">
              {payouts.isLoading ? <Skeleton className="h-28 w-full" /> : null}
              {!payouts.isLoading && payoutRows.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("noPayouts")}</p>
              ) : null}
              {payoutRows.map((payout) => (
                <div key={payout.id} className="grid gap-2 rounded-xl border border-border p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="grid gap-0.5 text-sm">
                      <span className="font-medium">
                        #{payout.externalId} - {payout.connection.shop.name}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {payout.statusLabel ?? "-"} - {formatLatinDateTime(payout.firstSeenAt, locale)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t("payoutRawTimes", {
                          created: payout.rawCreatedAt ?? "-",
                          ready: payout.rawReadyAt ?? "-",
                          paid: payout.rawPaidAt ?? "-",
                        })}
                      </span>
                    </div>
                    <div className="grid justify-items-end text-sm">
                      <span className="font-semibold">
                        {payout.amount ? formatBdt(payout.amount, locale) : "-"}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t("payoutCounts", {
                          due: payout.dueBills ?? 0,
                          paid: payout.paidBills ?? 0,
                          charges: payout.charges
                            ? formatBdt(payout.charges, locale)
                            : "-",
                        })}
                      </span>
                    </div>
                  </div>
                  <div className="grid gap-1">
                    {payout.lines.map((line) => (
                      <div
                        key={line.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-secondary/30 px-2 py-1.5 text-xs"
                      >
                        <span className="font-mono">{line.invoice}</span>
                        <span className="flex flex-wrap items-center gap-2">
                          <Badge variant={line.matchState === "MATCHED" ? "default" : "destructive"}>
                            {line.matchState === "MATCHED" ? t("matched") : t("unmatched")}
                          </Badge>
                          {line.shopOrder ? (
                            <span>
                              {line.shopOrder.shopOrderNumber} - {line.shopOrder.status}
                            </span>
                          ) : null}
                          <span>
                            {t("payoutLineAmounts", {
                              cod: line.codAmount
                                ? formatBdt(line.codAmount, locale)
                                : "-",
                              delivery: line.deliveryCharge
                                ? formatBdt(line.deliveryCharge, locale)
                                : "-",
                            })}
                          </span>
                          {line.shopOrder?.courierChargeConflict ? (
                            <Badge variant="outline">{t("chargeConflict")}</Badge>
                          ) : null}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="variance" className="mt-3 grid gap-3">
          <Card className="min-w-0 rounded-2xl">
            <CardHeader className="gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>{t("varianceTitle")}</CardTitle>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!varianceRows.length}
                  onClick={exportVariance}
                >
                  {t("exportCsv")}
                </Button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                <Input
                  type="date"
                  aria-label={t("varianceFrom")}
                  value={varianceFrom}
                  onChange={(event) => setVarianceFrom(event.target.value)}
                />
                <Input
                  type="date"
                  aria-label={t("varianceTo")}
                  value={varianceTo}
                  onChange={(event) => setVarianceTo(event.target.value)}
                />
                <Input
                  aria-label={t("varianceLane")}
                  placeholder={t("varianceLane")}
                  value={varianceLane}
                  onChange={(event) => setVarianceLane(event.target.value)}
                />
                <Input
                  aria-label={t("varianceOrigin")}
                  placeholder={t("varianceOrigin")}
                  value={varianceOrigin}
                  onChange={(event) => setVarianceOrigin(event.target.value)}
                />
                <Input
                  aria-label={t("varianceDestination")}
                  placeholder={t("varianceDestination")}
                  value={varianceDestination}
                  onChange={(event) => setVarianceDestination(event.target.value)}
                />
                <select
                  aria-label={t("quoteSource")}
                  className="h-11 rounded-lg border border-input bg-background px-3 text-sm"
                  value={varianceSource}
                  onChange={(event) => setVarianceSource(event.target.value)}
                >
                  <option value="">{t("all")}</option>
                  {["LIVE", "CACHE", "STALE", "OVERRIDE", "FALLBACK"].map((source) => (
                    <option key={source} value={source}>
                      {source}
                    </option>
                  ))}
                </select>
              </div>
            </CardHeader>
            <CardContent className="grid gap-3">
              {variance.isLoading ? <Skeleton className="h-40 w-full" /> : null}
              {varianceData ? (
                <div className="grid gap-1 text-sm">
                  <span className="font-medium">
                    {t("varianceSummary", {
                      count: varianceData.summary.count,
                      share: varianceData.summary.shareAboveQuote,
                    })}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {varianceData.summary.worstRoutes
                      .map(
                        (route) =>
                          `${route.route} (${route.averageDifference})`,
                      )
                      .join(" | ") || t("noVariance")}
                  </span>
                </div>
              ) : null}
              {varianceRows.length ? (
                <div className="w-full max-w-[calc(100vw-2rem)] overflow-x-auto">
                  <table className="w-full text-left text-sm sm:min-w-[760px]">
                    <thead className="bg-secondary/40 text-xs text-muted-foreground">
                      <tr>
                        <th className="px-2 py-2">{t("order")}</th>
                        <th className="px-2 py-2">{t("route")}</th>
                        <th className="px-2 py-2 text-right">{t("quoted")}</th>
                        <th className="px-2 py-2 text-right">{t("actual")}</th>
                        <th className="px-2 py-2 text-right">{t("difference")}</th>
                        <th className="px-2 py-2 text-right">{t("weight")}</th>
                        <th className="px-2 py-2">{t("quoteSource")}</th>
                        <th className="px-2 py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {varianceRows.map((row) => (
                        <tr key={row.id} className="border-b border-border/60">
                          <td className="px-2 py-2">
                            <div className="grid gap-0.5">
                              <span className="font-medium">{row.shopOrderNumber}</span>
                              <span className="text-xs text-muted-foreground">
                                {row.shopName}
                                {row.freeDeliveryApplied ? ` - ${t("freeDelivery")}` : ""}
                              </span>
                            </div>
                          </td>
                          <td className="px-2 py-2">
                            {row.origin} - {row.destination}
                          </td>
                          <td className="px-2 py-2 text-right">
                            {formatBdt(row.quotedCharge, locale)}
                          </td>
                          <td className="px-2 py-2 text-right">
                            {formatBdt(row.actualCharge, locale)}
                          </td>
                          <td
                            className={
                              row.aboveQuote
                                ? "px-2 py-2 text-right font-medium text-destructive"
                                : "px-2 py-2 text-right"
                            }
                          >
                            {formatBdt(row.difference, locale)}
                          </td>
                          <td className="px-2 py-2 text-right">
                            {row.weightKg ?? "-"}
                          </td>
                          <td className="px-2 py-2">{row.quoteSource ?? "-"}</td>
                          <td className="px-2 py-2 text-right">
                            <a
                              className="text-xs font-medium text-primary underline-offset-4 hover:underline"
                              href={`/admin/delivery-rates?fromSteadfastId=${row.originSteadfastId}&toSteadfastId=${row.destinationSteadfastId}&weightStep=${row.weightKg ?? "0.5"}&charge=${row.actualCharge}`}
                            >
                              {t("createOverride")}
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="claims" className="mt-3">
          <CourierClaimsPanel />
        </TabsContent>
      </Tabs>

      <Dialog
        open={partialIssue !== null}
        onOpenChange={(open) => !open && setPartialIssue(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {partialOutcome === "DELIVERED" ? t("treatDeliveredTitle") : t("treatFailedTitle")}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <p className="text-sm text-muted-foreground">{t("partialBody")}</p>
            <div className="grid gap-1.5">
              <label className="text-sm font-medium" htmlFor="partial-note">
                {t("partialNote")}
              </label>
              <Textarea
                id="partial-note"
                value={partialNote}
                maxLength={500}
                onChange={(event) => setPartialNote(event.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <label className="text-sm font-medium" htmlFor="partial-password">
                {t("adminPassword")}
              </label>
              <PasswordInput
                id="partial-password"
                autoComplete="current-password"
                value={partialPassword}
                onChange={(event) => setPartialPassword(event.target.value)}
              />
            </div>
            {partialError ? <p className="text-sm text-destructive">{partialError}</p> : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setPartialIssue(null)}>
              {t("cancel")}
            </Button>
            <Button
              type="button"
              variant="cta"
              disabled={
                resolvePartial.isPending ||
                partialNote.trim().length < 5 ||
                partialPassword.length < 1
              }
              onClick={() => resolvePartial.mutate()}
            >
              {t("confirmPartial")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function HealthStat({ label, value }: { label: string; value?: number }) {
  return (
    <div className="rounded-xl bg-secondary/30 px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-medium tabular-nums">{value ?? "—"}</p>
    </div>
  );
}
