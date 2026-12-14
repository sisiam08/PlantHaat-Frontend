"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { BackLink } from "@/components/layout/back-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toastApiError } from "@/features/auth/components/error-toast";
import { RequiredMark } from "@/features/auth/components/form-field";
import { queryKeys } from "@/lib/api/query-keys";
import { formatLatinDateTime } from "@/lib/format/date";
import { attachmentThumbnailUrl } from "@/lib/images/thumbnail";
import { Price } from "@/components/product/price";
import { ComplaintComposer } from "@/features/complaints/components/complaint-composer";
import { ComplaintThread } from "@/features/complaints/components/complaint-thread";
import { adminApi, adminSettlementApi } from "../api";
import { complaintStatusVariant } from "../status";
import type { ComplaintStatus } from "../types";

const STATUSES: ComplaintStatus[] = [
  "OPEN",
  "SELLER_RESPONDED",
  "UNDER_REVIEW",
  "RESOLVED_REFUND",
  "RESOLVED_REPLACEMENT",
  "REJECTED",
  "CLOSED",
];

export function ComplaintDetail({ id }: { id: string }) {
  const t = useTranslations("admin.complaints");
  const tStatus = useTranslations("admin.complaintStatus");
  const tType = useTranslations("admin.complaintType");
  const tErrors = useTranslations("errors");
  const tp4 = useTranslations("part4.dispute");
  const tc = useTranslations("common");
  const locale = useLocale();
  const queryClient = useQueryClient();

  const [newStatus, setNewStatus] = useState<ComplaintStatus>("UNDER_REVIEW");
  const [resolutionNote, setResolutionNote] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [commentBody, setCommentBody] = useState("");
  const [isInternal, setIsInternal] = useState(false);
  const [decision, setDecision] = useState<
    "REJECTED" | "REFUND_FULL" | "REFUND_PARTIAL" | "RETURN_TO_SELLER"
  >("REJECTED");
  const [decisionReason, setDecisionReason] = useState("");
  const [decisionAmount, setDecisionAmount] = useState("");
  const [refundTrxId, setRefundTrxId] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState<string | null>(null);

  const query = useQuery({
    queryKey: queryKeys.admin.complaints({ id }),
    queryFn: () => adminApi.getComplaint(id),
    retry: false,
  });

  const invalidate = async () => {
    // Include the shell's OPEN-complaint badge key, which is a sibling filter
    // object rather than a prefix of the empty filter.
    await queryClient.invalidateQueries({ queryKey: ["admin", "complaints"] });
    // Keep the buyer/seller views and dashboard counters in step as well.
    await queryClient.invalidateQueries({ queryKey: ["complaints"] });
    await queryClient.invalidateQueries({ queryKey: ["seller", "complaints"] });
    await queryClient.invalidateQueries({ queryKey: ["admin", "panels"] });
    await queryClient.invalidateQueries({ queryKey: ["admin", "analytics"] });
  };

  const invalidateRefunds = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin", "refunds"] });
    await queryClient.invalidateQueries({ queryKey: ["admin", "refund-cases"] });
  };

  const status = useMutation({
    mutationFn: () =>
      adminApi.updateComplaintStatus(id, {
        status: newStatus,
        resolutionNote: resolutionNote.trim() || undefined,
      }),
    onSuccess: async (updated) => {
      queryClient.setQueryData(queryKeys.admin.complaints({ id }), updated);
      await invalidate();
      toast.success(t("updated"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const resolve = useMutation({
    mutationFn: () =>
      adminApi.resolveComplaint(id, {
        status: newStatus,
        resolutionNote: resolutionNote.trim() || undefined,
        refundAmount: refundAmount.trim() ? Number(refundAmount) : undefined,
      }),
    onSuccess: async (updated) => {
      queryClient.setQueryData(queryKeys.admin.complaints({ id }), updated);
      await invalidate();
      await invalidateRefunds();
      toast.success(t("resolved"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const decide = useMutation({
    mutationFn: () =>
      adminSettlementApi.decideDispute(id, {
        decision,
        reason: decisionReason.trim(),
        refundAmount:
          decision === "REFUND_PARTIAL" && decisionAmount.trim()
            ? Number(decisionAmount)
            : undefined,
        refundTrxId: refundTrxId.trim() || undefined,
      }),
    onSuccess: async (updated) => {
      setDecisionReason("");
      setDecisionAmount("");
      setRefundTrxId("");
      // Apply the server's post-decision record immediately; the refetch then
      // reconciles any related order/refund panels in the background.
      queryClient.setQueryData(queryKeys.admin.complaints({ id }), updated);
      await invalidate();
      await invalidateRefunds();
      toast.success(tp4("decisionSaved"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const comment = useMutation({
    mutationFn: () => adminApi.commentComplaint(id, { body: commentBody.trim(), isInternal }),
    onSuccess: async () => {
      setCommentBody("");
      setIsInternal(false);
      await invalidate();
      toast.success(t("commentSaved"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  if (query.isLoading) {
    return <Skeleton className="h-48 w-full rounded-2xl" />;
  }
  if (query.isError || !query.data) {
    return <p className="text-sm text-muted-foreground">{t("loadError")}</p>;
  }

  const complaint = query.data;
  const decisionLabel =
    complaint.decision === "REJECTED"
      ? tp4("decisionReject")
      : complaint.decision === "REFUND_FULL"
        ? tp4("decisionRefundFull")
        : complaint.decision === "REFUND_PARTIAL"
          ? tp4("decisionRefundPartial")
          : complaint.decision === "RETURN_TO_SELLER"
            ? tp4("decisionReturn")
            : null;

  return (
    <div className="grid gap-5">
      <BackLink href="/admin/complaints">{t("title")}</BackLink>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">{complaint.ticketNumber}</h1>
          <p className="text-sm text-muted-foreground">
            {tType(complaint.type)} · {complaint.shop?.name ?? "-"} ·{" "}
            {formatLatinDateTime(complaint.createdAt)}
          </p>
        </div>
        <Badge variant={complaintStatusVariant(complaint.status)}>
          {tStatus(complaint.status)}
        </Badge>
      </div>

      {complaint.shopOrder ? (
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle>{tp4("orderSummary")}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-1 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">{tp4("orderNumber")}</span>
              <span className="font-medium">
                {complaint.shopOrder.order?.orderNumber ?? complaint.shopOrder.shopOrderNumber}
              </span>
            </div>
            {complaint.shop ? (
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">{tp4("shopName")}</span>
                <span>{complaint.shop.name}</span>
              </div>
            ) : null}
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">{tp4("orderStatus")}</span>
              <span>{complaint.shopOrder.status}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">{tp4("orderPayment")}</span>
              <span>{complaint.shopOrder.order?.paymentMethod ?? "—"}</span>
            </div>
            <div className="flex justify-between gap-3 font-medium">
              <span>{tp4("orderTotal")}</span>
              <Price value={complaint.shopOrder.total} locale={locale} size="sm" />
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card className="rounded-2xl">
        <CardContent className="grid gap-2 text-sm">
          <p className="whitespace-pre-wrap">{complaint.description}</p>
          {complaint.shopOrder?.deliveryProofs?.length ? (
            <div className="grid gap-1" data-delivery-proofs>
              <span className="text-xs font-medium">{t("deliveryProof")}</span>
              <div className="flex flex-wrap gap-2">
                {complaint.shopOrder.deliveryProofs.map((proof) => (
                  <button
                    key={proof.id}
                    type="button"
                    onClick={() => setEvidenceUrl(proof.url)}
                    className="overflow-hidden rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    aria-label={tp4("evidence")}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={attachmentThumbnailUrl(proof.url, 160) ?? proof.url}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-20 w-20 object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {complaint.attachments.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {complaint.attachments.map((attachment) => (
                <button
                  key={attachment.id}
                  type="button"
                  onClick={() => setEvidenceUrl(attachment.url)}
                  className="overflow-hidden rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  aria-label={tp4("evidence")}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={attachmentThumbnailUrl(attachment.url, 160) ?? attachment.url}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-20 w-20 object-cover"
                  />
                </button>
              ))}
            </div>
          ) : null}
          {complaint.resolutionNote ? (
            <>
              <Separator />
              <p>
                <span className="font-medium">{t("resolution")}: </span>
                {complaint.resolutionNote}
              </p>
            </>
          ) : null}
        </CardContent>
      </Card>

      <Card className="rounded-2xl border-primary/30">
        <CardHeader>
          <CardTitle>{tp4("decisionTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <div className="grid gap-1 rounded-xl bg-secondary/40 p-3 text-sm">
            <span className="text-xs text-muted-foreground">{tp4("timeline")}</span>
            <span>
              {tp4("openedAt", { date: formatLatinDateTime(complaint.createdAt) })}
            </span>
            {complaint.sellerResponseDueAt ? (
              <span>
                {tp4("sellerDue", {
                  date: formatLatinDateTime(complaint.sellerResponseDueAt),
                })}
              </span>
            ) : null}
            {complaint.sellerRespondedAt ? (
              <span>
                {tp4("sellerResponded", {
                  date: formatLatinDateTime(complaint.sellerRespondedAt),
                })}
              </span>
            ) : null}
            {complaint.fundsHeldAt ? (
              <span className="font-medium text-warning-foreground">
                {tp4("fundsHeld")}
              </span>
            ) : null}
            {complaint.decision && complaint.decision !== "PENDING" ? (
              <span className="font-medium">
                {tp4("decisionMade", { decision: decisionLabel ?? complaint.decision })}
              </span>
            ) : null}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="decision">{tp4("decision")}</Label>
            <select
              id="decision"
              className="min-h-11 rounded-full border border-input bg-background px-4 text-sm"
              value={decision}
              onChange={(event) =>
                setDecision(
                  event.target.value as
                    | "REJECTED"
                    | "REFUND_FULL"
                    | "REFUND_PARTIAL"
                    | "RETURN_TO_SELLER",
                )
              }
            >
              <option value="REJECTED">{tp4("decisionReject")}</option>
              <option value="REFUND_FULL">{tp4("decisionRefundFull")}</option>
              <option value="REFUND_PARTIAL">{tp4("decisionRefundPartial")}</option>
              <option value="RETURN_TO_SELLER">{tp4("decisionReturn")}</option>
            </select>
          </div>

          {decision === "REFUND_PARTIAL" ? (
            <div className="grid gap-1.5">
              <Label htmlFor="decisionAmount">{t("refundAmount")}</Label>
              <Input
                id="decisionAmount"
                inputMode="decimal"
                value={decisionAmount}
                onChange={(event) => setDecisionAmount(event.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                {tp4("refundMathHint")}
              </p>
            </div>
          ) : null}

          {decision === "REFUND_FULL" || decision === "REFUND_PARTIAL" ? (
            <div className="grid gap-1.5">
              <Label htmlFor="refundTrxId">{tp4("refundTrx")}</Label>
              <Input
                id="refundTrxId"
                value={refundTrxId}
                onChange={(event) => setRefundTrxId(event.target.value)}
                placeholder="BKASHREF..."
              />
              <p className="text-xs text-muted-foreground">{tp4("refundTrxHint")}</p>
            </div>
          ) : null}

          <div className="grid gap-1.5">
            <Label htmlFor="decisionReason">{tp4("reason")}</Label>
            <Textarea
              id="decisionReason"
              rows={2}
              value={decisionReason}
              onChange={(event) => setDecisionReason(event.target.value)}
            />
          </div>

          <p className="text-xs text-muted-foreground">{tp4("decisionWarning")}</p>
          {decision === "RETURN_TO_SELLER" ? (
            <p className="text-xs text-muted-foreground">{tp4("returnAdminNote")}</p>
          ) : null}
          <div>
            <Button
              type="button"
              variant="cta"
              disabled={
                decide.isPending ||
                decisionReason.trim().length < 3 ||
                (decision === "REFUND_PARTIAL" && !(Number(decisionAmount) > 0)) ||
                complaint.decision !== "PENDING"
              }
              onClick={() => decide.mutate()}
            >
              {tp4("confirmDecision")}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle>{t("resolve")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="complaintStatus">{t("status")}</Label>
            <select
              id="complaintStatus"
              className="h-10 rounded-full border border-input bg-background px-4 text-sm"
              value={newStatus}
              onChange={(event) => setNewStatus(event.target.value as ComplaintStatus)}
            >
              {STATUSES.map((value) => (
                <option key={value} value={value}>
                  {tStatus(value)}
                </option>
              ))}
            </select>
          </div>
          {newStatus === "RESOLVED_REFUND" ? (
            <div className="grid gap-1.5">
              <Label htmlFor="refundAmount">{t("refundAmount")}</Label>
              <Input
                id="refundAmount"
                inputMode="decimal"
                value={refundAmount}
                onChange={(event) => setRefundAmount(event.target.value)}
              />
            </div>
          ) : null}
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="resolutionNote">{t("resolutionNote")}</Label>
            <Textarea
              id="resolutionNote"
              rows={2}
              value={resolutionNote}
              onChange={(event) => setResolutionNote(event.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button
              type="button"
              variant="outline"
              disabled={status.isPending}
              onClick={() => status.mutate()}
            >
              {t("updateStatus")}
            </Button>
            <Button
              type="button"
              variant="cta"
              disabled={resolve.isPending}
              onClick={() => resolve.mutate()}
            >
              {t("resolveAction")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {complaint.refunds && complaint.refunds.length > 0 ? (
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle>{t("refunds")}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm">
            {complaint.refunds.map((refund) => (
              <div key={refund.id} className="flex items-center justify-between gap-3">
                <span>
                  <Price value={refund.amount} locale={locale} size="sm" />
                </span>
                <Badge variant="outline">{refund.status}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">{t("conversation")}</h2>
        <ComplaintThread
          comments={complaint.comments ?? []}
          viewerRole="ADMIN"
          labels={{
            you: tc("you"),
            customer: tc("customer"),
            seller: tc("seller"),
            admin: tc("admin"),
            conversation: t("conversation"),
            internal: t("internalNote"),
            noMessages: t("noMessages"),
            attachments: tp4("evidence"),
          }}
          onAttachment={setEvidenceUrl}
        />
        <ComplaintComposer
          textareaId="adminComplaintComment"
          value={commentBody}
          onChange={setCommentBody}
          onSend={() => comment.mutate()}
          pending={comment.isPending}
          placeholder={t("commentPlaceholder")}
          sendLabel={t("send")}
          hint={tc("messageHint")}
          required
          label={
            <>
              {t("commentLabel")}
              <RequiredMark />
            </>
          }
          leading={
            <div className="flex items-center gap-2">
              <Checkbox
                id="isInternal"
                checked={isInternal}
                onCheckedChange={(value) => setIsInternal(value === true)}
              />
              <Label htmlFor="isInternal">{t("internalNote")}</Label>
            </div>
          }
        />
      </section>

      <Dialog
        open={evidenceUrl !== null}
        onOpenChange={(open) => {
          if (!open) setEvidenceUrl(null);
        }}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{tp4("evidence")}</DialogTitle>
          </DialogHeader>
          {evidenceUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={evidenceUrl}
              alt={tp4("evidence")}
              className="max-h-[70vh] w-full rounded-xl object-contain"
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

