"use client";

import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Price } from "@/components/product/price";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toastApiError } from "@/features/auth/components/error-toast";
import { RequiredMark } from "@/features/auth/components/form-field";
import { AdminWriteNotice, useIsAdminPreview } from "@/components/layout/admin-write-notice";
import { formatLatinDateTime } from "@/lib/format/date";
import { refundsApi, type CustomerRefundCase } from "../refund-case-api";
import type { ShopOrderView } from "../types";

const REASONS = [
  "DAMAGED",
  "WRONG_ITEM",
  "NOT_AS_DESCRIBED",
  "NOT_RECEIVED",
  "CHANGED_MIND",
  "OTHER",
] as const;

export function RefundCasePanel({
  shopOrder,
  refundCases,
  onRequested,
}: {
  shopOrder: ShopOrderView;
  refundCases: CustomerRefundCase[];
  onRequested: () => Promise<void>;
}) {
  const t = useTranslations("orders.refund");
  const tErrors = useTranslations("errors");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const adminPreview = useIsAdminPreview();
  const [reasonCode, setReasonCode] = useState<(typeof REASONS)[number]>("DAMAGED");
  const [reasonText, setReasonText] = useState("");
  const [orderItemId, setOrderItemId] = useState("");

  const blockingCases = refundCases.filter(
    (item) => item.status !== "REJECTED" && item.status !== "CANCELLED",
  );
  const legacyCase = blockingCases.some((item) => !item.orderItemId);
  const activeItemIds = new Set(
    blockingCases
      .map((item) => item.orderItemId)
      .filter((id): id is string => Boolean(id)),
  );
  const availableItems = legacyCase
    ? []
    : shopOrder.items.filter((item) => !activeItemIds.has(item.id));
  const selectedOrderItemId = availableItems.some((item) => item.id === orderItemId)
    ? orderItemId
    : (availableItems[0]?.id ?? "");

  const request = useMutation({
    mutationFn: () =>
      refundsApi.request({
        shopOrderId: shopOrder.id,
        orderItemId: selectedOrderItemId,
        reasonCode,
        reasonText: reasonText.trim(),
      }),
    onSuccess: async () => {
      setOpen(false);
      setReasonText("");
      toast.success(t("requested"));
      await onRequested();
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const eligibility = shopOrder.refundEligibility;

  return (
    <div className="grid gap-3">
      {refundCases.map((refundCase) => (
        <RefundCaseStatus key={refundCase.id} refundCase={refundCase} />
      ))}

      {adminPreview ? <AdminWriteNotice /> : null}
      {!adminPreview && eligibility && !eligibility.canRequestRefund ? (
        eligibility.reasonCode === "WINDOW_CLOSED" ? (
          <p className="text-xs text-muted-foreground" data-refund-closed>
            {t("windowClosed", {
              date: eligibility.deadline
                ? formatLatinDateTime(eligibility.deadline, locale)
                : "-",
            })}
          </p>
        ) : null
      ) : null}

      {!adminPreview &&
      eligibility?.canRequestRefund &&
      availableItems.length > 0 ? (
        <section className="grid gap-2" data-refund-request>
          {open ? (
            <div className="grid gap-2 rounded-xl border border-border p-3">
              {availableItems.length > 1 ? (
                <label className="grid gap-1 text-sm font-medium">
                  {t("item")}
                  <select
                    className="min-h-11 rounded-lg border border-input bg-background px-3 text-sm"
                    value={selectedOrderItemId}
                    onChange={(event) => setOrderItemId(event.target.value)}
                    data-testid="refund-item"
                  >
                    {availableItems.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.productName} · {item.variantName}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <label className="grid gap-1 text-sm font-medium">
                {t("reason")}
                <RequiredMark />
                <select
                  className="min-h-11 rounded-lg border border-input bg-background px-3 text-sm"
                  value={reasonCode}
                  onChange={(event) =>
                    setReasonCode(event.target.value as (typeof REASONS)[number])
                  }
                  data-testid="refund-reason"
                >
                  {REASONS.map((reason) => (
                    <option key={reason} value={reason}>
                      {t(`reasons.${reason}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm font-medium">
                {t("details")}
                <RequiredMark />
                <Textarea
                  value={reasonText}
                  onChange={(event) => setReasonText(event.target.value)}
                  maxLength={1000}
                  data-testid="refund-details"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="cta"
                  disabled={
                    adminPreview ||
                    request.isPending ||
                    !selectedOrderItemId ||
                    reasonText.trim().length < 3
                  }
                  data-testid="refund-submit"
                  onClick={() => request.mutate()}
                >
                  {t("submit")}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                  {t("cancel")}
                </Button>
              </div>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="w-fit"
              data-testid="refund-open"
              onClick={() => setOpen(true)}
            >
              {t("open")}
            </Button>
          )}
        </section>
      ) : null}
    </div>
  );
}

function RefundCaseStatus({ refundCase }: { refundCase: CustomerRefundCase }) {
  const t = useTranslations("orders.refund");
  const locale = useLocale();
  const called = refundCase.callDueBy
    ? formatLatinDateTime(refundCase.callDueBy, locale)
    : null;
  const confirmed = refundCase.confirmedAt
    ? formatLatinDateTime(refundCase.confirmedAt, locale)
    : null;
  const payBy = refundCase.payDueBy
    ? formatLatinDateTime(refundCase.payDueBy, locale)
    : null;
  const paid = refundCase.paidAt ? formatLatinDateTime(refundCase.paidAt, locale) : null;

  return (
    <section
      className="grid gap-2 rounded-xl border border-border/60 bg-secondary/20 p-3 text-sm"
      aria-label={t("statusTitle")}
      data-refund-case={refundCase.status}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold">{t("statusTitle")}</h3>
          {refundCase.orderItem ? (
            <p className="text-xs text-muted-foreground">
              {refundCase.orderItem.productName} · {refundCase.orderItem.variantName}
            </p>
          ) : null}
        </div>
        <Badge variant={refundCase.status === "REJECTED" ? "destructive" : "secondary"}>
          {t(`status.${refundCase.status}`)}
        </Badge>
      </div>
      <p className="text-muted-foreground">
        {refundCase.status === "PAID" && paid
          ? t("paidOn", { date: paid })
          : refundCase.status === "REJECTED"
            ? t("rejected", { reason: refundCase.rejectionReason ?? t("noReason") })
            : refundCase.status === "CANCELLED"
              ? t("cancelled", {
                  reason: refundCase.cancellationReason ?? t("noReason"),
                })
              : refundCase.status === "CONFIRMED" || refundCase.status === "PAYABLE"
                ? t("confirmedOn", { date: confirmed ?? "-", payBy: payBy ?? "-" })
                : t("callBy", { date: called ?? "-" })}
      </p>
      {refundCase.amountConfirmed && refundCase.customerRefund ? (
        <div className="grid gap-1">
          <div className="flex justify-between font-medium">
            <span>{t("refundAmount")}</span>
            <Price value={refundCase.customerRefund} locale={locale} size="sm" />
          </div>
          {refundCase.productRefund ? (
            <div className="flex justify-between text-muted-foreground">
              <span>{t("productRefund")}</span>
              <Price value={refundCase.productRefund} locale={locale} size="sm" />
            </div>
          ) : null}
          {refundCase.deliveryRefunded && Number(refundCase.deliveryRefunded) > 0 ? (
            <div className="flex justify-between text-muted-foreground">
              <span>{t("deliveryRefunded")}</span>
              <Price value={refundCase.deliveryRefunded} locale={locale} size="sm" />
            </div>
          ) : null}
          {refundCase.deliveryKeptForSeller &&
          Number(refundCase.deliveryKeptForSeller) > 0 ? (
            <p className="rounded-lg bg-muted px-2 py-1.5 text-xs text-muted-foreground">
              {t("deliveryKept")}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="rounded-lg bg-muted px-2 py-1.5 text-xs text-muted-foreground">
          {t("amountPending")}
        </p>
      )}
    </section>
  );
}
