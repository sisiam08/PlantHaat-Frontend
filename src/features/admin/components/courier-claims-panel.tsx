"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toastApiError } from "@/features/auth/components/error-toast";
import { formatLatinDateTime } from "@/lib/format/date";
import { formatBdt } from "@/lib/format/money";
import { adminApi } from "../api";
import type { AdminCourierClaim } from "../types";

const STATUSES = ["", "OPEN", "SUBMITTED", "SETTLED", "REJECTED"] as const;
const TYPES = ["LOST", "DAMAGED", "OTHER"] as const;

export function CourierClaimsPanel() {
  const t = useTranslations("admin.courier");
  const tErrors = useTranslations("errors");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("");
  const [selected, setSelected] = useState<string | null>(null);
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
      setSelected(claim.id);
      await invalidate();
      toast.success(t("claimCreated"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const rows = claims.data?.data ?? [];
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
            <div className="grid gap-2 rounded-xl border border-border p-3">
              <Input
                aria-label={t("shopOrderId")}
                placeholder={t("shopOrderId")}
                value={manual.shopOrderId}
                onChange={(event) => setManual((value) => ({ ...value, shopOrderId: event.target.value }))}
              />
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  aria-label={t("claimTypeLabel")}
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
                <Input
                  aria-label={t("claimedAmount")}
                  placeholder={t("claimedAmount")}
                  value={manual.claimedAmount}
                  onChange={(event) => setManual((value) => ({ ...value, claimedAmount: event.target.value }))}
                />
              </div>
              <Textarea
                aria-label={t("adminNote")}
                placeholder={t("adminNote")}
                value={manual.adminNote}
                onChange={(event) => setManual((value) => ({ ...value, adminNote: event.target.value }))}
              />
              <Button
                type="button"
                size="sm"
                variant="cta"
                disabled={
                  create.isPending ||
                  !manual.shopOrderId.trim() ||
                  !manual.claimedAmount.trim()
                }
                onClick={() => create.mutate()}
              >
                {t("openClaim")}
              </Button>
            </div>
          ) : null}
          {claims.isLoading ? <p className="text-sm text-muted-foreground">{t("loading")}</p> : null}
          {!claims.isLoading && rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noClaims")}</p>
          ) : null}
          {rows.map((claim) => (
            <button
              key={claim.id}
              type="button"
              className="grid gap-1 rounded-xl border border-border p-3 text-start text-sm hover:bg-muted/40"
              onClick={() => {
                setSelected(claim.id);
                setEdit(null);
              }}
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
          ))}
        </CardContent>
      </Card>

      {current ? (
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle>
              {current.shopOrder.order.orderNumber} · {t("claimDetails")}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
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
              <label className="grid gap-1 font-medium">
                {t("claimTypeLabel")}
                <select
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
              </label>
              <label className="grid gap-1 font-medium">
                {t("claimStatusLabel")}
                <select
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
              </label>
              <label className="grid gap-1 font-medium">
                {t("claimedAmount")}
                <Input
                  value={effective.claimedAmount}
                  onChange={(event) => setEdit({ ...effective, claimedAmount: event.target.value })}
                />
              </label>
              <label className="grid gap-1 font-medium">
                {t("recoveredAmount")}
                <Input
                  value={effective.recoveredAmount}
                  onChange={(event) => setEdit({ ...effective, recoveredAmount: event.target.value })}
                />
              </label>
              <label className="grid gap-1 font-medium sm:col-span-2">
                {t("adminNote")}
                <Textarea
                  value={effective.adminNote}
                  onChange={(event) => setEdit({ ...effective, adminNote: event.target.value })}
                />
              </label>
              <label className="grid gap-1 font-medium sm:col-span-2">
                {t("sellerNote")}
                <Textarea
                  value={effective.sellerNote}
                  onChange={(event) => setEdit({ ...effective, sellerNote: event.target.value })}
                />
              </label>
            </div>
            <Button
              type="button"
              className="w-fit"
              variant="cta"
              disabled={update.isPending}
              onClick={() => update.mutate()}
            >
              {t("saveClaim")}
            </Button>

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
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
