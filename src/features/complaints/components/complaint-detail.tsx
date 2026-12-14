"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { useTranslations } from "next-intl";

import { QueryError } from "@/components/feedback/query-error";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { toastApiError } from "@/features/auth/components/error-toast";
import { RequiredMark } from "@/features/auth/components/form-field";
import { queryKeys } from "@/lib/api/query-keys";
import { formatLatinDateTime } from "@/lib/format/date";
import { attachmentThumbnailUrl } from "@/lib/images/thumbnail";
import { complaintsApi } from "../api";
import { ComplaintComposer } from "./complaint-composer";
import { ComplaintThread } from "./complaint-thread";

export function ComplaintDetail({ id }: { id: string }) {
  const t = useTranslations("complaints");
  const tErrors = useTranslations("errors");
  const tp4 = useTranslations("part4.complaintTimeline");
  const td = useTranslations("part4.dispute");
  const tc = useTranslations("common");
  const queryClient = useQueryClient();
  const [body, setBody] = useState("");

  const query = useQuery({
    queryKey: queryKeys.complaint(id),
    queryFn: () => complaintsApi.get(id),
  });

  const comment = useMutation({
    mutationFn: () => complaintsApi.comment(id, body.trim()),
    onSuccess: async () => {
      setBody("");
      await queryClient.invalidateQueries({ queryKey: queryKeys.complaint(id) });
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  if (query.isLoading) {
    return <Skeleton className="h-48 w-full" />;
  }
  if (query.isError || !query.data) {
    return <QueryError message={tErrors("generic")} onRetry={() => void query.refetch()} />;
  }

  const complaint = query.data;

  return (
    <div className="grid gap-5">
      <PageHeader
        title={t(`types.${complaint.type}`)}
        description={formatLatinDateTime(complaint.createdAt)}
        back={
          <Link
            href="/complaints"
            className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline"
          >
            {t("title")}
          </Link>
        }
        actions={<Badge>{t(`status.${complaint.status}`)}</Badge>}
      />

      <Card>
        <CardContent className="grid gap-2 text-sm">
          <h2 className="font-semibold">{tp4("timeline")}</h2>
          <TimelineRow label={tp4("opened")} time={complaint.createdAt} />
          {complaint.sellerRespondedAt ? (
            <TimelineRow label={tp4("sellerResponded")} time={complaint.sellerRespondedAt} />
          ) : complaint.sellerResponseDueAt && complaint.status === "OPEN" ? (
            <p className="text-xs text-muted-foreground">
              {tp4("sellerResponseDue", {
                date: formatLatinDateTime(complaint.sellerResponseDueAt),
              })}
            </p>
          ) : null}
          {complaint.decision && complaint.decision !== "PENDING" ? (
            <TimelineRow
              label={tp4("decided", { decision: complaint.decision })}
              time={complaint.decidedAt ?? complaint.updatedAt}
            />
          ) : null}
          {(complaint.refunds ?? []).map((refund) => (
            <TimelineRow
              key={refund.id}
              label={tp4("refundPaid", {
                amount: refund.amount,
                reference: refund.reference ?? tp4("pendingReference"),
              })}
              time={complaint.updatedAt}
            />
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="grid gap-2 text-sm">
          <p className="whitespace-pre-wrap">{complaint.description}</p>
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

      {(complaint.attachments ?? []).length > 0 ? (
        <section className="grid gap-2">
          <h2 className="text-lg font-semibold">{t("attachmentsTitle")}</h2>
          <div className="flex flex-wrap gap-2">
            {(complaint.attachments ?? []).map((attachment) => (
              <a
                key={attachment.url}
                href={attachment.url}
                target="_blank"
                rel="noreferrer"
                aria-label={t("attachmentsTitle")}
                className="block size-24 overflow-hidden rounded-xl border border-border/60"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={attachmentThumbnailUrl(attachment.url, 192) ?? attachment.url}
                  alt=""
                  className="size-full object-cover"
                  loading="lazy"
                  decoding="async"
                />
              </a>
            ))}
          </div>
        </section>
      ) : null}

      {complaint.decision && complaint.decision !== "PENDING" ? (
        <Card className="rounded-2xl border-primary/30">
          <CardContent className="grid gap-1 text-sm">
            <h2 className="font-semibold">{td("decision")}</h2>
            <p className="font-medium">
              {complaint.decision === "REJECTED"
                ? td("decisionReject")
                : complaint.decision === "REFUND_FULL"
                  ? td("decisionRefundFull")
                  : complaint.decision === "REFUND_PARTIAL"
                    ? td("decisionRefundPartial")
                    : td("decisionReturn")}
            </p>
            <p className="text-xs text-muted-foreground">
              {formatLatinDateTime(complaint.decidedAt ?? complaint.updatedAt)}
            </p>
            {complaint.refundAmount ? (
              <p>
                {t("resolution")}: ৳{complaint.refundAmount}
              </p>
            ) : null}
            <p className="text-muted-foreground">
              {complaint.decision === "RETURN_TO_SELLER"
                ? td("returnBuyerNote")
                : t("finalized")}
            </p>
          </CardContent>
        </Card>
      ) : complaint.sellerResponseDueAt && complaint.status === "OPEN" ? (
        <p className="rounded-xl bg-secondary/40 px-3 py-2 text-sm text-muted-foreground">
          {tp4("sellerResponseDue", {
            date: formatLatinDateTime(complaint.sellerResponseDueAt),
          })}
        </p>
      ) : null}

      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">{t("conversation")}</h2>
        <ComplaintThread
          comments={complaint.comments ?? []}
          viewerRole="CUSTOMER"
          labels={{
            you: tc("you"),
            customer: tc("customer"),
            seller: tc("seller"),
            admin: tc("admin"),
            conversation: t("conversation"),
            internal: tc("admin"),
            noMessages: t("noMessages"),
            attachments: t("attachmentsTitle"),
          }}
        />
        <ComplaintComposer
          textareaId="complaintComment"
          value={body}
          onChange={setBody}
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
        />
      </section>
    </div>
  );
}

function TimelineRow({ label, time }: { label: string; time: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span>{label}</span>
      <span className="text-xs text-muted-foreground">{formatLatinDateTime(time)}</span>
    </div>
  );
}
