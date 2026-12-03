"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcw, Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Price } from "@/components/product/price";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toastApiError } from "@/features/auth/components/error-toast";
import { RequiredLegend, RequiredMark } from "@/features/auth/components/form-field";
import { queryKeys } from "@/lib/api/query-keys";
import { formatLatinDateTime } from "@/lib/format/date";
import { adminApi } from "../api";
import type {
  AdminRefundCase,
  RefundCallOutcome,
} from "../types";

const PAGE_SIZE = 20;
const TABS = ["call", "overdue", "awaiting_payment", "paid", "rejected"] as const;
const OUTCOMES: RefundCallOutcome[] = [
  "CONFIRMED",
  "NO_ANSWER",
  "WRONG_NUMBER",
  "NOT_REACHED",
  "REJECTED",
];
const CAUSES = ["CUSTOMER", "SELLER", "COURIER"] as const;

function statusVariant(status: AdminRefundCase["status"]) {
  if (status === "PAID") return "secondary" as const;
  if (status === "REJECTED" || status === "CANCELLED") return "outline" as const;
  if (status === "PAYABLE" || status === "CONFIRMED") return "default" as const;
  return "destructive" as const;
}

export function RefundCasesClient({
  initialTab,
  initialCase,
}: {
  initialTab: string;
  initialCase?: string | null;
}) {
  const t = useTranslations("admin.refundCases");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<(typeof TABS)[number]>(
    TABS.includes(initialTab as (typeof TABS)[number])
      ? (initialTab as (typeof TABS)[number])
      : "call",
  );
  const [search, setSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(initialCase ?? null);

  const list = useQuery({
    queryKey: queryKeys.admin.refundCases({ tab, q: submittedSearch, page }),
    queryFn: () =>
      adminApi.listRefundCases({
        tab,
        q: submittedSearch || undefined,
        page,
        limit: PAGE_SIZE,
      }),
    retry: false,
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin", "refund-cases"] });
    await queryClient.invalidateQueries({ queryKey: ["admin", "refund-case"] });
    await queryClient.invalidateQueries({ queryKey: queryKeys.admin.advanceRefunds });
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label={t("tabsLabel")} className="flex flex-wrap gap-1">
          {TABS.map((value) => (
            <Button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              variant={tab === value ? "default" : "outline"}
              size="sm"
              onClick={() => {
                setTab(value);
                setPage(1);
              }}
            >
              {t(`tabs.${value}`)}
            </Button>
          ))}
        </div>
        <form
          className="ms-auto flex w-full gap-2 sm:w-auto"
          onSubmit={(event) => {
            event.preventDefault();
            setSubmittedSearch(search.trim());
            setPage(1);
          }}
        >
          <Label htmlFor="refund-case-search" className="sr-only">
            {t("searchLabel")}
          </Label>
          <Input
            id="refund-case-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("searchPlaceholder")}
            className="sm:w-72"
          />
          <Button type="submit" size="icon" aria-label={t("search")}>
            <Search aria-hidden className="size-4" />
          </Button>
        </form>
      </div>

      {list.isLoading ? (
        <Skeleton className="h-32 w-full rounded-2xl" />
      ) : list.isError ? (
        <Card>
          <CardContent className="grid gap-3 p-6 text-sm">
            <p>{t("loadError")}</p>
            <Button className="w-fit" variant="outline" onClick={() => void list.refetch()}>
              {t("retry")}
            </Button>
          </CardContent>
        </Card>
      ) : (list.data?.data.length ?? 0) === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 p-10 text-center text-sm text-muted-foreground">
            <RotateCcw aria-hidden className="size-8" />
            <p>{t("empty")}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {(list.data?.data ?? []).map((row) => {
            const due = row.status === "PAYABLE" || row.status === "CONFIRMED" ? row.payDueBy : row.callDueBy;
            return (
              <button
                key={row.id}
                type="button"
                className="grid gap-3 rounded-2xl border border-border bg-card p-4 text-start text-sm transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                data-testid="refund-case-row"
                onClick={() => setSelected(row.id)}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{row.shopOrder.shopOrderNumber}</span>
                    <Badge variant={statusVariant(row.status)}>{t(`status.${row.status}`)}</Badge>
                    {row.source === "COURIER_FAILED" ? (
                      <Badge variant="destructive">{t("courierFailed")}</Badge>
                    ) : null}
                    {row.riskMark ? <Badge variant="outline">{t("risk")}</Badge> : null}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {t(`cause.${row.cause}`)} · {t(`stage.${row.stage}`)}
                  </span>
                </div>
                <div className="grid gap-1 text-muted-foreground sm:grid-cols-2">
                  <span>
                    {t("customer")}: {row.shopOrder.order.contactName} ·{" "}
                    {row.shopOrder.order.contactPhone ?? t("noPhone")}
                  </span>
                  <span>
                    {t("shop")}: {row.shopOrder.shop.name} · {row.shopOrder.order.orderNumber}
                  </span>
                  <span>
                    {t("dueBy")}: {due ? formatLatinDateTime(due, locale) : "—"}
                  </span>
                  <span>
                    {t("refund")}: <Price value={row.customerRefund} locale={locale} />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => setPage((current) => Math.max(1, current - 1))}
        >
          {t("previous")}
        </Button>
        <span className="text-xs text-muted-foreground">
          {t("pageOf", {
            page: list.data?.meta?.page ?? page,
            total: Math.max(1, list.data?.meta?.totalPages ?? 1),
          })}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={!list.data?.meta || page >= list.data.meta.totalPages}
          onClick={() => setPage((current) => current + 1)}
        >
          {t("next")}
        </Button>
      </div>

      <RefundCaseDialog
        id={selected}
        onClose={() => setSelected(null)}
        onChanged={invalidate}
      />
    </div>
  );
}

function RefundCaseDialog({
  id,
  onClose,
  onChanged,
}: {
  id: string | null;
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const t = useTranslations("admin.refundCases");
  const tErrors = useTranslations("errors");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const detail = useQuery({
    queryKey: queryKeys.admin.refundCase(id ?? ""),
    queryFn: () => adminApi.getRefundCase(id as string),
    enabled: Boolean(id),
    retry: false,
  });
  const row = detail.data;
  const [callOutcome, setCallOutcome] = useState<RefundCallOutcome>("CONFIRMED");
  const [callNote, setCallNote] = useState("");
  const [cause, setCause] = useState<(typeof CAUSES)[number]>("CUSTOMER");
  const [confirmNote, setConfirmNote] = useState("");
  const [override, setOverride] = useState("");
  const [password, setPassword] = useState("");
  const [trxId, setTrxId] = useState("");
  const [trxIdOverride, setTrxIdOverride] = useState(false);
  const [payNote, setPayNote] = useState("");
  const [payPassword, setPayPassword] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [cancelReason, setCancelReason] = useState("");

  const finish = async () => {
    await onChanged();
    await queryClient.invalidateQueries({ queryKey: queryKeys.admin.refundCase(id ?? "") });
  };

  const call = useMutation({
    mutationFn: () =>
      adminApi.addRefundCall(id as string, {
        outcome: callOutcome,
        note: callNote.trim() || undefined,
      }),
    onSuccess: async () => {
      setCallNote("");
      await finish();
      toast.success(t("callSaved"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const confirm = useMutation({
    mutationFn: async () => {
      let reauthToken: string | undefined;
      if (override.trim()) {
        const reauth = await adminApi.reauthenticateSettings(
          [`refund.override:${id}`],
          password,
        );
        reauthToken = reauth.token;
      }
      return adminApi.confirmRefundCase(id as string, {
        cause,
        note: confirmNote.trim() || undefined,
        amountOverride: override.trim() || undefined,
        reauthToken,
      });
    },
    onSuccess: async () => {
      setPassword("");
      await finish();
      toast.success(t("confirmed"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const pay = useMutation({
    mutationFn: async () => {
      let reauthToken: string | undefined;
      if (Number(row?.customerRefund ?? 0) > 0) {
        const reauth = await adminApi.reauthenticateSettings(
          [`refund.pay:${id}`],
          payPassword,
        );
        reauthToken = reauth.token;
      }
      return adminApi.payRefundCase(id as string, {
        trxId: trxId.trim(),
        note: payNote.trim() || undefined,
        reauthToken,
        ...(trxIdOverride ? { trxIdOverride: true } : {}),
      });
    },
    onSuccess: async () => {
      setTrxId("");
      setTrxIdOverride(false);
      setPayNote("");
      setPayPassword("");
      await finish();
      toast.success(t("paid"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const reject = useMutation({
    mutationFn: () => adminApi.rejectRefundCase(id as string, rejectReason.trim()),
    onSuccess: async () => {
      await finish();
      toast.success(t("rejected"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const cancel = useMutation({
    mutationFn: () => adminApi.cancelRefundCase(id as string, cancelReason.trim()),
    onSuccess: async () => {
      setCancelReason("");
      await finish();
      toast.success(t("cancelled"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const active = row?.status === "REQUESTED" || row?.status === "CALL_PENDING";
  const payable = row?.status === "PAYABLE" || row?.status === "CONFIRMED";
  const proposal = row?.policyProposals?.[cause];
  const requiresReason = Number(proposal?.sellerDueAmount ?? 0) > 0;
  const hasConfirmedCall = Boolean(
    row?.calls?.some((call) => call.outcome === "CONFIRMED"),
  );

  return (
    <Dialog open={Boolean(id)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{row?.shopOrder.shopOrderNumber ?? t("detail")}</DialogTitle>
          <DialogDescription>{t("detailHint")}</DialogDescription>
        </DialogHeader>
        <RequiredLegend />
        {detail.isLoading ? (
          <Skeleton className="h-48 w-full rounded-2xl" />
        ) : detail.isError || !row ? (
          <div className="grid gap-2 text-sm">
            <p>{t("loadError")}</p>
            <Button variant="outline" size="sm" onClick={() => void detail.refetch()}>
              {t("retry")}
            </Button>
          </div>
        ) : (
          <div className="grid gap-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={statusVariant(row.status)}>{t(`status.${row.status}`)}</Badge>
              <span>{t(`cause.${row.cause}`)}</span>
              <span>·</span>
              <span>{t(`stage.${row.stage}`)}</span>
              {row.riskMark ? <Badge variant="outline">{t("risk")}</Badge> : null}
              {row.claimEligible ? <Badge variant="outline">{t("claimEligible")}</Badge> : null}
            </div>

            <div className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-2">
              <p>{t("customer")}: {row.shopOrder.order.contactName}</p>
              <p>{t("phone")}: {row.shopOrder.order.contactPhone ?? t("noPhone")}</p>
              <p>{t("shop")}: {row.shopOrder.shop.name}</p>
              <p>{t("order")}: {row.shopOrder.order.orderNumber}</p>
              <p>{t("requested")}: {formatLatinDateTime(row.requestedAt, locale)}</p>
              <p>{t("callDue")}: {row.callDueBy ? formatLatinDateTime(row.callDueBy, locale) : "—"}</p>
              <p>{t("payDue")}: {row.payDueBy ? formatLatinDateTime(row.payDueBy, locale) : "—"}</p>
              <p>{t("calls")}: {row.callAttempts}</p>
              <p>
                {t("pickupSource")}:{" "}
                {row.shopOrder.pickedUpSource
                  ? t(`pickedUpSource.${row.shopOrder.pickedUpSource}`)
                  : "—"}
              </p>
              {row.status === "CANCELLED" && row.cancelReason ? (
                <p className="sm:col-span-2">
                  {t("cancelReasonLabel")}: {row.cancelReason}
                </p>
              ) : null}
              {row.shopOrder.courierIssues?.length ? (
                <div className="sm:col-span-2" data-testid="refund-deadline-issues">
                  <p className="font-medium">{t("deadlineIssues")}</p>
                  <ul className="list-disc pl-5 text-sm text-destructive">
                    {row.shopOrder.courierIssues.map((issue) => (
                      <li key={issue.id}>
                        {t(`deadlineIssueType.${issue.type}`)}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>

            <div className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-2">
              <p>{t("refund")}: <Price value={row.customerRefund} locale={locale} /></p>
              <p>{t("productRefund")}: <Price value={row.productRefund} locale={locale} /></p>
              <p>{t("deliveryRefunded")}: <Price value={row.deliveryRefunded} locale={locale} /></p>
              <p>{t("deliveryKept")}: <Price value={row.deliveryKeptForSeller} locale={locale} /></p>
              <p>{t("sellerDue")}: <Price value={row.sellerDueAmount} locale={locale} /></p>
              <p>{t("feeReversal")}: <Price value={row.feeReversal} locale={locale} /></p>
              {row.returnLossInfo ? (
                <p>
                  {t("returnLoss")}: <Price value={row.returnLossInfo.amount} locale={locale} />{" "}
                  {row.returnLossInfo.estimate ? `(${t("estimate")})` : null}
                </p>
              ) : null}
            </div>

            <div className="grid gap-2">
              <h3 className="font-semibold">{t("callLog")}</h3>
              {(row.calls ?? []).length === 0 ? (
                <p className="text-muted-foreground">{t("noCalls")}</p>
              ) : (
                <ul className="grid gap-1">
                  {row.calls?.map((attempt) => (
                    <li key={attempt.id} className="rounded-lg border border-border px-3 py-2">
                      <span className="font-medium">{t(`outcome.${attempt.outcome}`)}</span> ·{" "}
                      {formatLatinDateTime(attempt.createdAt, locale)}
                      {attempt.note ? <p className="text-muted-foreground">{attempt.note}</p> : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {active ? (
              <div className="grid gap-3 rounded-xl border border-border p-3">
                <h3 className="font-semibold">{t("logCall")}</h3>
                <div className="grid gap-2 sm:grid-cols-[180px_1fr_auto]">
                  <Label className="sr-only" htmlFor="call-outcome">{t("outcomeLabel")}</Label>
                  <select
                    id="call-outcome"
                    className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
                    value={callOutcome}
                    onChange={(event) => setCallOutcome(event.target.value as RefundCallOutcome)}
                  >
                    {OUTCOMES.map((value) => (
                      <option key={value} value={value}>{t(`outcome.${value}`)}</option>
                    ))}
                  </select>
                  <Input
                    id="refund-call-note"
                    value={callNote}
                    onChange={(event) => setCallNote(event.target.value)}
                    placeholder={t("callNote")}
                  />
                  <Button
                    type="button"
                    disabled={call.isPending}
                    data-testid="refund-call-save"
                    onClick={() => call.mutate()}
                  >
                    {t("saveCall")}
                  </Button>
                </div>
              </div>
            ) : null}

            {active ? (
              <div className="grid gap-3 rounded-xl border border-border p-3">
                <h3 className="font-semibold">{t("confirmTitle")}</h3>
                <p className="text-muted-foreground">{t("confirmHint")}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="grid gap-1">
                    <Label htmlFor="refund-cause">
                      {t("causeLabel")}
                      <RequiredMark />
                    </Label>
                    <select
                      id="refund-cause"
                      className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
                      value={cause}
                      onChange={(event) => setCause(event.target.value as (typeof CAUSES)[number])}
                    >
                      {CAUSES.map((value) => (
                        <option key={value} value={value}>{t(`cause.${value}`)}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid gap-1">
                    <Label htmlFor="refund-override">{t("override")}</Label>
                    <Input
                      id="refund-override"
                      inputMode="decimal"
                      value={override}
                      onChange={(event) => setOverride(event.target.value)}
                      placeholder={row.customerRefund}
                    />
                  </div>
                </div>
                {proposal ? (
                  <div className="grid gap-2 rounded-xl bg-muted/40 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">{t("policyPreview")}</span>
                      <span className="text-xs text-muted-foreground">{proposal.policyRow}</span>
                    </div>
                    <div className="grid gap-1 sm:grid-cols-2">
                      <span>{t("refund")}: <Price value={proposal.customerRefund} locale={locale} /></span>
                      <span>{t("productRefund")}: <Price value={proposal.productRefund} locale={locale} /></span>
                      <span>{t("deliveryRefunded")}: <Price value={proposal.deliveryRefunded} locale={locale} /></span>
                      <span>{t("deliveryKept")}: <Price value={proposal.deliveryKeptForSeller} locale={locale} /></span>
                      <span>{t("sellerDue")}: <Price value={proposal.sellerDueAmount} locale={locale} /></span>
                      <span>{t("feeReversal")}: <Price value={proposal.feeReversal} locale={locale} /></span>
                    </div>
                    {proposal.sellerReturnLossInfo ? (
                      <p>
                        {t("returnLoss")}:{" "}
                        <Price value={proposal.sellerReturnLossInfo.amount} locale={locale} />{" "}
                        {proposal.sellerReturnLossInfo.estimate ? `(${t("estimate")})` : null}
                      </p>
                    ) : null}
                    {proposal.explanation.map((line) => (
                      <p key={line} className="text-xs text-muted-foreground">{line}</p>
                    ))}
                  </div>
                ) : null}
                <div className="grid gap-1">
                  <Label htmlFor="confirm-note">{t("note")}</Label>
                  <Textarea
                    id="confirm-note"
                    value={confirmNote}
                    onChange={(event) => setConfirmNote(event.target.value)}
                    rows={2}
                  />
                </div>
                {override.trim() ? (
                  <div className="grid gap-1">
                    <Label htmlFor="refund-password">
                      {t("reauthPassword")}
                      <RequiredMark />
                    </Label>
                    <PasswordInput
                      id="refund-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      autoComplete="current-password"
                    />
                    <p className="text-xs text-muted-foreground">{t("overrideHint")}</p>
                  </div>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    disabled={
                      confirm.isPending ||
                      !hasConfirmedCall ||
                      (requiresReason && !confirmNote.trim())
                    }
                    data-testid="refund-confirm"
                    onClick={() => confirm.mutate()}
                  >
                    {t("confirm")}
                  </Button>
                  <Input
                    value={rejectReason}
                    onChange={(event) => setRejectReason(event.target.value)}
                    placeholder={t("rejectReason")}
                    className="sm:max-w-xs"
                  />
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={reject.isPending || !rejectReason.trim()}
                    onClick={() => reject.mutate()}
                  >
                    {t("reject")}
                  </Button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    id="refund-cancel-reason"
                    value={cancelReason}
                    onChange={(event) => setCancelReason(event.target.value)}
                    placeholder={t("cancelReason")}
                    className="sm:max-w-xs"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={cancel.isPending || !cancelReason.trim()}
                    data-testid="refund-cancel"
                    onClick={() => cancel.mutate()}
                  >
                    {t("cancelCase")}
                  </Button>
                </div>
                {!hasConfirmedCall ? (
                  <p className="text-xs text-destructive">
                    {t("confirmedCallFirst")}
                  </p>
                ) : null}
                {requiresReason && !confirmNote.trim() ? (
                  <p className="text-xs text-destructive">
                    {t("sellerDueReasonRequired")}
                  </p>
                ) : null}
              </div>
            ) : null}

            {payable ? (
              <div className="grid gap-3 rounded-xl border border-border p-3">
                <h3 className="font-semibold">{t("payTitle")}</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="grid gap-1">
                    <Label htmlFor="refund-trx">
                      {t("trxId")}
                      <RequiredMark />
                    </Label>
                    <Input
                      id="refund-trx"
                      value={trxId}
                      onChange={(event) => setTrxId(event.target.value)}
                    />
                  </div>
                  {Number(row.customerRefund) > 0 ? (
                    <div className="grid gap-1">
                      <Label htmlFor="refund-pay-password">
                        {t("reauthPassword")}
                        <RequiredMark />
                      </Label>
                      <PasswordInput
                        id="refund-pay-password"
                        value={payPassword}
                        onChange={(event) => setPayPassword(event.target.value)}
                        autoComplete="current-password"
                      />
                    </div>
                  ) : null}
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="refund-pay-note">{t("note")}</Label>
                  <Input
                    id="refund-pay-note"
                    value={payNote}
                    onChange={(event) => setPayNote(event.target.value)}
                  />
                </div>
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={trxIdOverride}
                    onChange={(event) => setTrxIdOverride(event.target.checked)}
                  />
                  {t("trxIdOverride")}
                </label>
                {Number(row.customerRefund) > 0 ? (
                  <p className="text-xs text-muted-foreground">{t("payReauthHint")}</p>
                ) : null}
                <Button
                  type="button"
                  className="w-fit"
                  disabled={
                    pay.isPending ||
                    (Number(row.customerRefund) > 0 &&
                      (!trxId.trim() || !payPassword.trim())) ||
                    (trxIdOverride && !payNote.trim())
                  }
                  data-testid="refund-pay"
                  onClick={() => pay.mutate()}
                >
                  {t("markPaid")}
                </Button>
              </div>
            ) : null}

            {row.confirmationNote ? (
              <p className="rounded-xl border border-border p-3 text-muted-foreground">
                {t("note")}: {row.confirmationNote}
              </p>
            ) : null}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}


