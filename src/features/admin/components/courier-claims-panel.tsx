"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { memo, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toastApiError } from "@/features/auth/components/error-toast";
import { RequiredLegend, RequiredMark } from "@/features/auth/components/form-field";
import { useUrlDialog } from "@/lib/hooks/use-url-dialog";
import { formatLatinDateTime } from "@/lib/format/date";
import { formatBdt } from "@/lib/format/money";
import { adminApi } from "../api";
import type { AdminCourierClaim } from "../types";

const STATUSES = ["", "OPEN", "SUBMITTED", "SETTLED", "REJECTED"] as const;
const TYPES = ["LOST", "DAMAGED", "OTHER"] as const;

const ClaimRow = memo(function ClaimRow({
  claim,
  onOpen,
}: {
  claim: AdminCourierClaim;
  onOpen: (id: string) => void;
}) {
  const t = useTranslations("admin.courier");
  const locale = useLocale();
  return (
    <button
      type="button"
      data-testid="courier-claim-row"
      data-claim-id={claim.id}
      className="grid gap-1 rounded-xl border border-border p-3 text-start text-sm hover:bg-muted/40"
      onClick={() => onOpen(claim.id)}
    >
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{claim.shopOrder.shopOrderNumber}</span>
        <Badge variant={claim.status === "REJECTED" ? "destructive" : "secondary"}>
          {t(`claimStatus.${claim.status}`)}
        </Badge>
      </span>
      <span className="text-xs text-muted-foreground">
        {t(`claimType.${claim.type}`)} · {formatBdt(claim.claimedAmount, locale)} ·{" "}
        {formatLatinDateTime(claim.createdAt, locale)}
      </span>
    </button>
  );
});

export function CourierClaimsPanel() {
  const t = useTranslations("admin.courier");
  const tCommon = useTranslations("admin.common");
  const tErrors = useTranslations("errors");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("");
  const [manualOpen, setManualOpen] = useState(false);
  const [manual, setManual] = useState({
    shopOrderId: "",
    type: "OTHER" as (typeof TYPES)[number],
    claimedAmount: "",
    adminNote: "",
  });
  const [edit, setEdit] = useState<{
    type: (typeof TYPES)[number];
    status: AdminCourierClaim["status"];
    claimedAmount: string;
    recoveredAmount: string;
    adminNote: string;
    sellerNote: string;
  } | null>(null);
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const dialog = useUrlDialog("courierClaim");
  const selected = dialog.value;
  const detailReady = Boolean(selected) && readyKey === selected;

  useEffect(() => {
    if (!selected) return;
    const raf = window.requestAnimationFrame(() => setReadyKey(selected));
    return () => window.cancelAnimationFrame(raf);
  }, [selected]);

  const claims = useQuery({
    queryKey: ["admin", "courier", "claims", status],
    queryFn: () =>
      adminApi.courierClaims({ ...(status ? { status } : {}), limit: 50 }),
  });
  const detail = useQuery({
    queryKey: ["admin", "courier", "claim", selected],
    queryFn: () => adminApi.courierClaim(selected as string),
    enabled: Boolean(selected),
  });
  const packet = useQuery({
    queryKey: ["admin", "courier", "claim", selected, "packet"],
    queryFn: () => adminApi.courierClaimPacket(selected as string),
    enabled: Boolean(selected),
  });

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["admin", "courier", "claims"] });

  const update = useMutation({
    mutationFn: () =>
      adminApi.updateCourierClaim(selected as string, {
        type: edit?.type,
        status: edit?.status,
        claimedAmount: edit?.claimedAmount,
        ...(edit?.recoveredAmount ? { recoveredAmount: edit.recoveredAmount } : {}),
        adminNote: edit?.adminNote,
        sellerNote: edit?.sellerNote,
      }),
    onSuccess: async (claim) => {
      await queryClient.invalidateQueries({ queryKey: ["admin", "courier", "claim"] });
      setEdit({
        type: claim.type,
        status: claim.status,
        claimedAmount: claim.claimedAmount,
        recoveredAmount: claim.recoveredAmount ?? "",
        adminNote: claim.adminNote ?? "",
        sellerNote: claim.sellerNote ?? "",
      });
      await invalidate();
      toast.success(t("claimUpdated"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const create = useMutation({
    mutationFn: () =>
      adminApi.createCourierClaim({
        shopOrderId: manual.shopOrderId.trim(),
        type: manual.type,
        claimedAmount: manual.claimedAmount.trim(),
        adminNote: manual.adminNote.trim() || undefined,
      }),
    onSuccess: async (claim) => {
      setManualOpen(false);
      setManual({ shopOrderId: "", type: "OTHER", claimedAmount: "", adminNote: "" });
      setEdit(null);
      dialog.open(claim.id);
      await invalidate();
      toast.success(t("claimCreated"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const rows = claims.data?.data ?? [];
  const openDialog = dialog.open;
  const openClaim = useCallback(
    (id: string) => {
      setEdit(null);
      openDialog(id);
    },
    [openDialog],
  );
  const current = detail.data;
  const effective = edit ?? {
    type: current?.type ?? "OTHER",
    status: current?.status ?? "OPEN",
    claimedAmount: current?.claimedAmount ?? "",
    recoveredAmount: current?.recoveredAmount ?? "",
    adminNote: current?.adminNote ?? "",
    sellerNote: current?.sellerNote ?? "",
  };

  const downloadCsv = () => {
    if (!packet.data) return;
    const data = packet.data;
    const lines = [
      ["claim_id", data.claim.id],
      ["shop_order", data.order.shopOrderNumber],
      ["order", data.order.orderNumber],
      ["invoice", data.courier.invoice ?? ""],
      ["consignment", data.courier.consignmentId ?? ""],
      ["tracking_code", data.courier.trackingCode ?? ""],
      ["status", data.claim.status],
      ["type", data.claim.type],
      ["claimed_amount", data.claim.claimedAmount],
      ["recovered_amount", data.claim.recoveredAmount ?? ""],
      ["items", data.items.join(" | ")],
      ...data.tracking.map((event) => ["tracking", `${event.at} - ${event.text}`]),
    ];
    const csv = lines
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `courier-claim-${data.order.shopOrderNumber}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const printPacket = () => {
    window.print();
  };

  return (
    <div className="grid gap-3">
      <Card className="rounded-2xl">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>{t("claimsTitle")}</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label={t("claimStatusLabel")}
                className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
                value={status}
                onChange={(event) => setStatus(event.target.value as (typeof STATUSES)[number])}
              >
                {STATUSES.map((value) => (
                  <option key={value || "all"} value={value}>
                    {value ? t(`claimStatus.${value}`) : t("all")}
                  </option>
                ))}
              </select>
              <Button type="button" size="sm" variant="outline" onClick={() => setManualOpen((open) => !open)}>
                {t("manualClaim")}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-2">
          {manualOpen ? (
            <form
              className="grid gap-2 rounded-xl border border-border p-3"
              onSubmit={(event) => {
                event.preventDefault();
                create.mutate();
              }}
              noValidate
            >
              <RequiredLegend />
              <div className="grid gap-1">
                <Label htmlFor="claimShopOrderId">
                  {t("shopOrderId")}
                  <RequiredMark />
                </Label>
                <Input
                  id="claimShopOrderId"
                  value={manual.shopOrderId}
                  onChange={(event) => setManual((value) => ({ ...value, shopOrderId: event.target.value }))}
                />
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="grid gap-1">
                  <Label htmlFor="claimManualType">
                    {t("claimTypeLabel")}
                    <RequiredMark />
                  </Label>
                  <select
                    id="claimManualType"
                    className="h-11 rounded-lg border border-input bg-background px-3 text-sm"
                    value={manual.type}
                    onChange={(event) => setManual((value) => ({ ...value, type: event.target.value as (typeof TYPES)[number] }))}
                  >
                    {TYPES.map((type) => (
                      <option key={type} value={type}>
                        {t(`claimType.${type}`)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="claimManualAmount">
                    {t("claimedAmount")}
                    <RequiredMark />
                  </Label>
                  <Input
                    id="claimManualAmount"
                    inputMode="decimal"
                    value={manual.claimedAmount}
                    onChange={(event) => setManual((value) => ({ ...value, claimedAmount: event.target.value }))}
                  />
                </div>
              </div>
              <div className="grid gap-1">
                <Label htmlFor="claimManualNote">{t("adminNote")}</Label>
                <Textarea
                  id="claimManualNote"
                  value={manual.adminNote}
                  onChange={(event) => setManual((value) => ({ ...value, adminNote: event.target.value }))}
                />
              </div>
              <Button
                type="submit"
                size="sm"
                variant="cta"
                className="w-fit"
                disabled={
                  create.isPending ||
                  !manual.shopOrderId.trim() ||
                  !manual.claimedAmount.trim()
                }
              >
                {t("openClaim")}
              </Button>
            </form>
          ) : null}
          {claims.isLoading ? <p className="text-sm text-muted-foreground">{t("loading")}</p> : null}
          {!claims.isLoading && rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noClaims")}</p>
          ) : null}
          {rows.map((claim) => (
            <ClaimRow key={claim.id} claim={claim} onOpen={openClaim} />
          ))}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(selected)}
        onOpenChange={(next) => {
          if (!next) {
            dialog.close();
            setEdit(null);
            setReadyKey(null);
          }
        }}
      >
        <DialogContent
          data-testid="courier-claim-dialog"
          className="flex max-h-[92dvh] flex-col overflow-hidden data-open:animate-none data-closed:animate-none sm:max-w-2xl max-sm:h-dvh max-sm:w-screen max-sm:max-w-none max-sm:rounded-none"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            window.requestAnimationFrame(() => {
              document
                .querySelector<HTMLElement>(
                  '[data-testid="courier-claim-dialog"] [data-slot="dialog-close"]',
                )
                ?.focus();
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {current
                ? `${current.shopOrder.order.orderNumber} · ${t("claimDetails")}`
                : t("claimDetails")}
            </DialogTitle>
          </DialogHeader>
          <DialogBody className="px-1 pb-1">
            {detailReady ? (
            current ? (
              <div className="grid gap-3 text-sm">
                <RequiredLegend />
                <div className="grid gap-1 rounded-xl border border-border p-3">
                  <p>
                    {t("order")}: {current.shopOrder.shopOrderNumber}
                  </p>
                  <p>
                    {t("invoice")}: {current.shopOrder.courierInvoice ?? "-"} · {t("consignment")}:{" "}
                    {current.shopOrder.courierConsignmentId ?? "-"}
                  </p>
                  <p>
                    {t("trackingCode")}: {current.shopOrder.courierTrackingCode ?? "-"}
                  </p>
                  <p>
                    {t("bookedAt")}: {current.shopOrder.courierBookedAt
                      ? formatLatinDateTime(current.shopOrder.courierBookedAt, locale)
                      : "-"}{" "}
                    · {t("pickedUpAt")}:{" "}
                    {current.shopOrder.pickedUpAt
                      ? formatLatinDateTime(current.shopOrder.pickedUpAt, locale)
                      : "-"}
                  </p>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="grid gap-1 font-medium">
                    <Label htmlFor="claimType">
                      {t("claimTypeLabel")}
                      <RequiredMark />
                    </Label>
                    <select
                      id="claimType"
                      className="min-h-11 rounded-lg border border-input bg-background px-3 text-sm"
                      value={effective.type}
                      onChange={(event) =>
                        setEdit({ ...effective, type: event.target.value as (typeof TYPES)[number] })
                      }
                    >
                      {TYPES.map((type) => (
                        <option key={type} value={type}>
                          {t(`claimType.${type}`)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid gap-1 font-medium">
                    <Label htmlFor="claimStatus">
                      {t("claimStatusLabel")}
                      <RequiredMark />
                    </Label>
                    <select
                      id="claimStatus"
                      className="min-h-11 rounded-lg border border-input bg-background px-3 text-sm"
                      value={effective.status}
                      onChange={(event) =>
                        setEdit({ ...effective, status: event.target.value as AdminCourierClaim["status"] })
                      }
                    >
                      {["OPEN", "SUBMITTED", "SETTLED", "REJECTED"].map((value) => (
                        <option key={value} value={value}>
                          {t(`claimStatus.${value}`)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid gap-1 font-medium">
                    <Label htmlFor="claimAmount">
                      {t("claimedAmount")}
                      <RequiredMark />
                    </Label>
                    <Input
                      id="claimAmount"
                      inputMode="decimal"
                      value={effective.claimedAmount}
                      onChange={(event) => setEdit({ ...effective, claimedAmount: event.target.value })}
                    />
                  </div>
                  <div className="grid gap-1 font-medium">
                    <Label htmlFor="claimRecovered">{t("recoveredAmount")}</Label>
                    <Input
                      id="claimRecovered"
                      inputMode="decimal"
                      value={effective.recoveredAmount}
                      onChange={(event) => setEdit({ ...effective, recoveredAmount: event.target.value })}
                    />
                  </div>
                  <div className="grid gap-1 font-medium sm:col-span-2">
                    <Label htmlFor="claimAdminNote">{t("adminNote")}</Label>
                    <Textarea
                      id="claimAdminNote"
                      value={effective.adminNote}
                      onChange={(event) => setEdit({ ...effective, adminNote: event.target.value })}
                    />
                  </div>
                  <div className="grid gap-1 font-medium sm:col-span-2">
                    <Label htmlFor="claimSellerNote">{t("sellerNote")}</Label>
                    <Textarea
                      id="claimSellerNote"
                      value={effective.sellerNote}
                      onChange={(event) => setEdit({ ...effective, sellerNote: event.target.value })}
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    className="w-fit"
                    variant="cta"
                    disabled={update.isPending}
                    onClick={() => update.mutate()}
                  >
                    {t("saveClaim")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      dialog.close();
                      setEdit(null);
                      setReadyKey(null);
                    }}
                  >
                    {tCommon("cancel")}
                  </Button>
                </div>

                {packet.data ? (
                  <div data-print-packet className="grid gap-2 rounded-xl border border-border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-semibold">{t("packetTitle")}</h2>
                      <div className="flex flex-wrap gap-2 print:hidden">
                        <Button type="button" size="sm" variant="outline" onClick={printPacket}>
                          {t("printPacket")}
                        </Button>
                        <Button type="button" size="sm" variant="outline" onClick={downloadCsv}>
                          {t("downloadCsv")}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            void navigator.clipboard.writeText(packet.data.emailText);
                            toast.success(t("emailCopied"));
                          }}
                        >
                          {t("copyEmail")}
                        </Button>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {packet.data.order.shopName} · {packet.data.order.shopOrderNumber} ·{" "}
                      {packet.data.order.orderNumber}
                    </p>
                    <p className="text-xs">
                      {t("packetAmounts", {
                        total: formatBdt(packet.data.order.total, locale),
                        charge: packet.data.courier.deliveryCharge
                          ? formatBdt(packet.data.courier.deliveryCharge, locale)
                          : "-",
                      })}
                    </p>
                    <ul className="list-inside list-disc text-xs">
                      {packet.data.items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                    <details>
                      <summary className="cursor-pointer text-xs font-medium">
                        {t("trackingHistory")}
                      </summary>
                      <ol className="mt-1 grid gap-1 text-xs">
                        {packet.data.tracking.map((event, index) => (
                          <li key={`${event.at}-${index}`}>
                            {formatLatinDateTime(event.at, locale)} · {event.text}
                          </li>
                        ))}
                      </ol>
                    </details>
                    {packet.data.photos.length ? (
                      <div className="grid gap-1">
                        <span className="text-xs font-medium">{t("photos")}</span>
                        <div className="flex flex-wrap gap-2">
                          {packet.data.photos.map((photo) => (
                            <a
                              key={`${photo.url}-${photo.label}`}
                              href={photo.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs text-primary underline-offset-4 hover:underline"
                            >
                              {photo.label}
                            </a>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    <pre
                      tabIndex={0}
                      className="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-background p-2 text-xs"
                    >
                      {packet.data.emailText}
                    </pre>
                  </div>
                ) : null}
              </div>
            ) : null
            ) : (
              <Skeleton className="h-72 w-full rounded-2xl" />
            )}
          </DialogBody>
        </DialogContent>
      </Dialog>
    </div>
  );
}
